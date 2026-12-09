import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import { Branch, DailySales, Expense, Product, ReturnRecord } from '../../types';
import { ReportLayout } from '../ReportLayout';
import { useReportPrintSettings } from '../ReportPrintContext';
import { useSystemSettings } from '../SystemSettingsContext';
import { useNotification } from '../Notifications';
import {
  toDec,
  roundMoney,
  formatMoney,
  calcVatSplitFromGross,
  normalizeDateStr,
  getSignedSaleAmount,
  getGrossSaleAmount,
  isReturnTxn,
  exportReportToExcel,
} from '../../utils/financialMath';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Printer, FileSpreadsheet, Wallet, Receipt } from 'lucide-react';

interface FinancialReportCommonProps {
  branches: Branch[];
  sales: DailySales[];
  products: Product[];
  expenses: Expense[];
  returns: ReturnRecord[];
  loading: boolean;
}

export const IncomeStatementReport: React.FC<FinancialReportCommonProps> = ({
  branches,
  sales,
  products,
  expenses,
  returns,
  loading,
}) => {
  const { settings } = useSystemSettings();
  const { notify } = useNotification();
  const taxRate = settings.taxRate ?? 15;

  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const pnl = useMemo(() => {
    const filteredSales = sales.filter((s) => {
      const d = normalizeDateStr(s.date);
      if (d < dateFrom || d > dateTo) return false;
      if (selectedBranch !== 'all' && s.branchId !== selectedBranch) return false;
      return true;
    });

    const filteredExpenses = expenses.filter((e) => {
      const d = normalizeDateStr(e.date);
      return d >= dateFrom && d <= dateTo;
    });

    const filteredReturns = returns.filter((r) => {
      const d = normalizeDateStr(r.date);
      if (d < dateFrom || d > dateTo) return false;
      if (selectedBranch !== 'all' && r.branchId !== selectedBranch) return false;
      return true;
    });

    let grossSalesInclVat = new Decimal(0);
    let saleReturnsFromDaily = new Decimal(0);
    let cogsTotal = new Decimal(0);
    let hasCostData = false;

    const dailyMap = new Map<string, { date: string; sales: Decimal; expenses: Decimal; profit: Decimal }>();

    const ensureDay = (dateKey: string) => {
      if (!dailyMap.has(dateKey)) {
        dailyMap.set(dateKey, {
          date: dateKey,
          sales: new Decimal(0),
          expenses: new Decimal(0),
          profit: new Decimal(0),
        });
      }
      return dailyMap.get(dateKey)!;
    };

    filteredSales.forEach((s) => {
      const dateKey = normalizeDateStr(s.date);
      const dayEntry = ensureDay(dateKey);
      const gross = getGrossSaleAmount(s);

      if (isReturnTxn(s)) {
        saleReturnsFromDaily = saleReturnsFromDaily.plus(gross);
        dayEntry.sales = dayEntry.sales.minus(gross);
      } else {
        grossSalesInclVat = grossSalesInclVat.plus(gross);
        dayEntry.sales = dayEntry.sales.plus(gross);

        if (Array.isArray(s.cart)) {
          s.cart.forEach((item) => {
            const prod = productMap.get(item.productId);
            if (prod?.costPrice && Number(prod.costPrice) > 0) {
              hasCostData = true;
              cogsTotal = cogsTotal.plus(toDec(prod.costPrice).times(toDec(item.quantity)));
            }
          });
        }
      }
    });

    const standaloneReturns = filteredReturns.reduce(
      (acc, r) => acc.plus(toDec(r.totalAmount)),
      new Decimal(0)
    );
    const totalReturnsInclVat = saleReturnsFromDaily.gt(0)
      ? saleReturnsFromDaily
      : standaloneReturns;

    const netSalesInclVat = grossSalesInclVat.minus(totalReturnsInclVat);
    const vatSplit = calcVatSplitFromGross(netSalesInclVat, taxRate);
    const netSalesExclVat = vatSplit.net;

    const grossProfit = netSalesExclVat.minus(cogsTotal);
    const grossMarginPct = netSalesExclVat.gt(0)
      ? grossProfit.dividedBy(netSalesExclVat).times(100).toDecimalPlaces(1).toNumber()
      : 0;

    const expenseByCat = new Map<string, Decimal>();
    let totalExpenses = new Decimal(0);

    filteredExpenses.forEach((e) => {
      const amt = toDec(e.amount);
      totalExpenses = totalExpenses.plus(amt);
      const cat = e.category || 'مصروفات عامة';
      expenseByCat.set(cat, (expenseByCat.get(cat) || new Decimal(0)).plus(amt));

      const dayEntry = ensureDay(normalizeDateStr(e.date));
      dayEntry.expenses = dayEntry.expenses.plus(amt);
    });

    const netOperatingProfit = grossProfit.minus(totalExpenses);
    const netMarginPct = netSalesExclVat.gt(0)
      ? netOperatingProfit.dividedBy(netSalesExclVat).times(100).toDecimalPlaces(1).toNumber()
      : 0;

    const chartData = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => {
        const netDaySales = calcVatSplitFromGross(d.sales, taxRate).net;
        return {
          date: d.date.slice(5),
          sales: roundMoney(netDaySales),
          expenses: roundMoney(d.expenses),
          profit: roundMoney(netDaySales.minus(d.expenses)),
        };
      });

    const expenseCategories = Array.from(expenseByCat.entries())
      .map(([category, amount]) => ({
        category,
        amount: roundMoney(amount),
        sharePct: totalExpenses.gt(0)
          ? amount.dividedBy(totalExpenses).times(100).toDecimalPlaces(1).toNumber()
          : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return {
      grossSalesInclVat,
      totalReturnsInclVat,
      netSalesInclVat,
      netSalesExclVat,
      vatAmount: vatSplit.vat,
      cogsTotal,
      hasCostData,
      grossProfit,
      grossMarginPct,
      totalExpenses,
      netOperatingProfit,
      netMarginPct,
      expenseCategories,
      chartData,
    };
  }, [sales, expenses, returns, products, productMap, dateFrom, dateTo, selectedBranch, taxRate]);

  const handleExportExcel = () => {
    const rows = [
      { 'البند المحاسبي': 'إجمالي المبيعات (شامل الضريبة)', 'القيمة (ر.س)': roundMoney(pnl.grossSalesInclVat) },
      { 'البند المحاسبي': 'مرتجعات المبيعات', 'القيمة (ر.س)': -roundMoney(pnl.totalReturnsInclVat) },
      { 'البند المحاسبي': `ضريبة القيمة المضافة (${taxRate}%)`, 'القيمة (ر.س)': -roundMoney(pnl.vatAmount) },
      { 'البند المحاسبي': 'صافي المبيعات (قبل الضريبة)', 'القيمة (ر.س)': roundMoney(pnl.netSalesExclVat) },
      { 'البند المحاسبي': 'تكلفة البضاعة المباعة (COGS)', 'القيمة (ر.س)': -roundMoney(pnl.cogsTotal) },
      { 'البند المحاسبي': 'مجمل الربح (Gross Profit)', 'القيمة (ر.س)': roundMoney(pnl.grossProfit) },
      ...pnl.expenseCategories.map((c) => ({
        'البند المحاسبي': `مصروف: ${c.category}`,
        'القيمة (ر.س)': -c.amount,
      })),
      { 'البند المحاسبي': 'إجمالي المصروفات التشغيلية', 'القيمة (ر.س)': -roundMoney(pnl.totalExpenses) },
      { 'البند المحاسبي': 'صافي الربح التشغيلي (Net Profit)', 'القيمة (ر.س)': roundMoney(pnl.netOperatingProfit) },
    ];
    exportReportToExcel(rows, `قائمة_الدخل_${dateFrom}_${dateTo}`, 'قائمة الدخل');
    notify('تم تصدير قائمة الدخل إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="قائمة الدخل وتحليل الربحية (P&L)"
      subtitle={`الفترة من ${dateFrom} إلى ${dateTo}`}
      branchName={
        selectedBranch === 'all'
          ? 'كافة الفروع'
          : branches.find((b) => b.id === selectedBranch)?.name || 'فرع'
      }
      dateRange={`${dateFrom} إلى ${dateTo}`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet size={20} className="text-emerald-600" />
              <span>قائمة الدخل والربحية (IFRS)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              صافي المبيعات قبل الضريبة مطروحاً منه التكلفة والمصروفات التشغيلية
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
            <span className="text-xs text-slate-400">إلى</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">جميع الفروع</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>الترويسة</span>
            </label>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet size={15} className="text-emerald-600" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-sap-primary hover:bg-sap-primary-hover text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer size={15} />
              <span>طباعة / PDF</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-xs text-slate-500">
            جاري احتساب قائمة الدخل والمصروفات...
          </div>
        ) : (
          <>
            {/* 4-Column Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  صافي المبيعات (قبل الضريبة)
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
                  {formatMoney(pnl.netSalesExclVat)}{' '}
                  <span className="text-xs text-slate-400">ر.س</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  شامل الضريبة: {formatMoney(pnl.netSalesInclVat)} ر.س
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  تكلفة المبيعات ومجمل الربح
                </div>
                <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
                  {formatMoney(pnl.grossProfit)}{' '}
                  <span className="text-xs text-slate-400">ر.س</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  تكلفة البضاعة: {formatMoney(pnl.cogsTotal)} ر.س · هامش {pnl.grossMarginPct}%
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  المصروفات التشغيلية
                </div>
                <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums mt-1.5">
                  {formatMoney(pnl.totalExpenses)}{' '}
                  <span className="text-xs text-slate-400">ر.س</span>
                </div>
                <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
                  {pnl.expenseCategories.length} بنود مصروفات مسجلة
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  صافي الربح / الخسارة
                </div>
                <div
                  className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${
                    pnl.netOperatingProfit.gte(0)
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {formatMoney(pnl.netOperatingProfit)}{' '}
                  <span className="text-xs text-slate-400">ر.س</span>
                </div>
                <div className="mt-1.5 text-xs font-bold text-slate-500 tabular-nums">
                  هامش صافي الربح: {pnl.netMarginPct}%
                </div>
              </div>
            </div>

            {/* Structured Accounting Income Statement + Expense Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden lg:col-span-2">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    بيان قائمة الدخل التفصيلي
                  </h3>
                  {!pnl.hasCostData && (
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      ملاحظة: أضف سعر التكلفة في بطاقة المنتج لاحتساب تكلفة المبيعات آلياً
                    </span>
                  )}
                </div>
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                      <th className="px-4 py-2.5">البند المحاسبي</th>
                      <th className="px-4 py-2.5 text-left">المبلغ (ر.س)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                    <tr>
                      <td className="px-4 py-2.5 text-slate-700 dark:text-slate-200">
                        إجمالي المبيعات (شامل الضريبة)
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                        {formatMoney(pnl.grossSalesInclVat)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-red-600 dark:text-red-400">
                        يُطرح: مرتجعات المبيعات
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-red-600 dark:text-red-400">
                        ({formatMoney(pnl.totalReturnsInclVat)})
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-500">
                        يُطرح: ضريبة القيمة المضافة ({taxRate}%)
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                        ({formatMoney(pnl.vatAmount)})
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40 font-black">
                      <td className="px-4 py-2.5 text-slate-900 dark:text-white">
                        صافي المبيعات (بدون ضريبة)
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(pnl.netSalesExclVat)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                        يُطرح: تكلفة البضاعة المباعة (COGS)
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-red-600 dark:text-red-400">
                        ({formatMoney(pnl.cogsTotal)})
                      </td>
                    </tr>
                    <tr className="bg-slate-50/70 dark:bg-slate-800/40 font-black">
                      <td className="px-4 py-2.5 text-slate-900 dark:text-white">
                        مجمل الربح ({pnl.grossMarginPct}%)
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-900 dark:text-white">
                        {formatMoney(pnl.grossProfit)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 text-red-600 dark:text-red-400">
                        يُطرح: إجمالي المصروفات التشغيلية
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-red-600 dark:text-red-400">
                        ({formatMoney(pnl.totalExpenses)})
                      </td>
                    </tr>
                    <tr className="bg-slate-900 text-white font-black">
                      <td className="px-4 py-3">
                        صافي الربح / الخسارة التشغيلي ({pnl.netMarginPct}%)
                      </td>
                      <td className="px-4 py-3 text-left font-mono tabular-nums text-sm">
                        {formatMoney(pnl.netOperatingProfit)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Expenses by Category */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    تحليل المصروفات حسب البند
                  </h3>
                </div>
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                      <th className="px-4 py-2.5">البند</th>
                      <th className="px-4 py-2.5 text-left">المبلغ</th>
                      <th className="px-4 py-2.5 text-left">النسبة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                    {pnl.expenseCategories.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center text-slate-400">
                          لا توجد مصروفات مسجلة في هذه الفترة
                        </td>
                      </tr>
                    ) : (
                      pnl.expenseCategories.map((c) => (
                        <tr key={c.category}>
                          <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-slate-200">
                            {c.category}
                          </td>
                          <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                            {formatMoney(c.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                            {c.sharePct}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Daily Profit Chart */}
            {pnl.chartData.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 print:hidden">
                <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4">
                  مقارنة المبيعات (صافي قبل الضريبة) والمصروفات اليومية
                </h3>
                <div className="h-[260px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pnl.chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        formatter={(v: any) => `${formatMoney(Number(v))} ر.س`}
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                      />
                      <Legend />
                      <Bar dataKey="sales" name="المبيعات (صافي)" fill="#059669" radius={[4, 4, 0, 0]} barSize={18} />
                      <Bar dataKey="expenses" name="المصروفات" fill="#dc2626" radius={[4, 4, 0, 0]} barSize={18} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ReportLayout>
  );
};

export const VatTaxReport: React.FC<{
  branches: Branch[];
  sales: DailySales[];
}> = ({ branches, sales }) => {
  const { settings } = useSystemSettings();
  const { notify } = useNotification();
  const taxRate = settings.taxRate ?? 15;

  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const getBranchName = (id?: string) => branches.find((b) => b.id === id)?.name || 'الفرع الرئيسي';

  const vatData = useMemo(() => {
    const filtered = sales
      .filter((s) => {
        const d = normalizeDateStr(s.date);
        if (d < dateFrom || d > dateTo) return false;
        if (selectedBranch !== 'all' && s.branchId !== selectedBranch) return false;
        return true;
      })
      .sort((a, b) => normalizeDateStr(b.date).localeCompare(normalizeDateStr(a.date)));

    let grossSales = new Decimal(0);
    let salesVat = new Decimal(0);
    let grossReturns = new Decimal(0);
    let returnsVat = new Decimal(0);

    const byBranchMap = new Map<
      string,
      { branchName: string; count: number; netExclVat: Decimal; vat: Decimal; grossInclVat: Decimal }
    >();

    const rows = filtered.map((s) => {
      const signed = getSignedSaleAmount(s);
      const isRet = isReturnTxn(s);
      const split = calcVatSplitFromGross(signed, taxRate);

      if (isRet) {
        grossReturns = grossReturns.plus(split.gross.abs());
        returnsVat = returnsVat.plus(split.vat.abs());
      } else {
        grossSales = grossSales.plus(split.gross);
        salesVat = salesVat.plus(split.vat);
      }

      const bKey = s.branchId || 'main';
      const bEntry = byBranchMap.get(bKey) || {
        branchName: getBranchName(s.branchId),
        count: 0,
        netExclVat: new Decimal(0),
        vat: new Decimal(0),
        grossInclVat: new Decimal(0),
      };
      bEntry.count += 1;
      bEntry.netExclVat = bEntry.netExclVat.plus(split.net);
      bEntry.vat = bEntry.vat.plus(split.vat);
      bEntry.grossInclVat = bEntry.grossInclVat.plus(split.gross);
      byBranchMap.set(bKey, bEntry);

      return {
        id: s.id,
        date: normalizeDateStr(s.date),
        branchName: getBranchName(s.branchId),
        type: isRet ? 'إشعار دائن (مرتجع)' : 'فاتورة مبيعات',
        isReturn: isRet,
        netExclVat: roundMoney(split.net),
        vat: roundMoney(split.vat),
        grossInclVat: roundMoney(split.gross),
      };
    });

    const netTaxableGross = grossSales.minus(grossReturns);
    const netVatDue = salesVat.minus(returnsVat);
    const netTaxableExclVat = netTaxableGross.minus(netVatDue);

    return {
      grossSales,
      salesVat,
      grossReturns,
      returnsVat,
      netTaxableExclVat,
      netVatDue,
      netTaxableGross,
      byBranch: Array.from(byBranchMap.values()),
      rows,
    };
  }, [sales, branches, dateFrom, dateTo, selectedBranch, taxRate]);

  const handleExportExcel = () => {
    if (vatData.rows.length === 0) {
      notify('لا توجد فواتير في الفترة المحددة للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      vatData.rows.map((r) => ({
        'التاريخ': r.date,
        'الفرع': r.branchName,
        'نوع المستند': r.type,
        'المبلغ الخاضع للضريبة (قبل الضريبة)': r.netExclVat,
        [`ضريبة القيمة المضافة (${taxRate}%)`]: r.vat,
        'الإجمالي شامل الضريبة': r.grossInclVat,
      })),
      `تقرير_ضريبة_القيمة_المضافة_${dateFrom}_${dateTo}`,
      'الضريبة'
    );
    notify('تم تصدير تقرير ضريبة القيمة المضافة إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title={`تقرير الإقرار وضريبة القيمة المضافة (${taxRate}%)`}
      subtitle={`الفترة الضريبية من ${dateFrom} إلى ${dateTo}`}
      branchName={selectedBranch === 'all' ? 'كافة الفروع' : getBranchName(selectedBranch)}
      dateRange={`${dateFrom} إلى ${dateTo}`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt size={20} className="text-sap-primary" />
              <span>ملخص ضريبة القيمة المضافة ({taxRate}%)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {settings.taxNumber ? `الرقم الضريبي: ${settings.taxNumber} · ` : ''}
              صافي الضريبة المستحقة عن المبيعات بعد تسوية المرتجعات
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
            <span className="text-xs text-slate-400">إلى</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">جميع الفروع</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>الترويسة</span>
            </label>
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet size={15} className="text-emerald-600" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-sap-primary hover:bg-sap-primary-hover text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer size={15} />
              <span>طباعة / PDF</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">المبيعات الخاضعة (قبل الضريبة)</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(vatData.netTaxableExclVat)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">ضريبة المبيعات المخرجة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(vatData.salesVat)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">تسوية ضريبة المرتجعات</div>
            <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums mt-1.5">
              -{formatMoney(vatData.returnsVat)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">صافي الضريبة المستحقة</div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(vatData.netVatDue)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
        </div>

        {/* Branch Breakdown */}
        {vatData.byBranch.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                توزيع الضريبة حسب الفرع
              </h3>
            </div>
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                  <th className="px-4 py-2.5">الفرع</th>
                  <th className="px-4 py-2.5 text-center">القيود</th>
                  <th className="px-4 py-2.5 text-left">صافي قبل الضريبة</th>
                  <th className="px-4 py-2.5 text-left">الضريبة ({taxRate}%)</th>
                  <th className="px-4 py-2.5 text-left">الإجمالي شامل الضريبة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                {vatData.byBranch.map((b, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                      {b.branchName}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono tabular-nums">{b.count}</td>
                    <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                      {formatMoney(b.netExclVat)}
                    </td>
                    <td className="px-4 py-2.5 text-left font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(b.vat)}
                    </td>
                    <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black">
                      {formatMoney(b.grossInclVat)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Detailed VAT Ledger */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              سجل الفواتير والضريبة التفصيلي ({vatData.rows.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                  <th className="px-4 py-2.5">التاريخ</th>
                  <th className="px-4 py-2.5">الفرع</th>
                  <th className="px-4 py-2.5">نوع المستند</th>
                  <th className="px-4 py-2.5 text-left">قبل الضريبة</th>
                  <th className="px-4 py-2.5 text-left">الضريبة ({taxRate}%)</th>
                  <th className="px-4 py-2.5 text-left">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                {vatData.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-400">
                      لا توجد عمليات خاضعة للضريبة في هذه الفترة
                    </td>
                  </tr>
                ) : (
                  vatData.rows.slice(0, 200).map((r) => (
                    <tr
                      key={r.id}
                      className={r.isReturn ? 'bg-red-50/40 dark:bg-red-950/15' : ''}
                    >
                      <td className="px-4 py-2 font-mono tabular-nums text-slate-500">{r.date}</td>
                      <td className="px-4 py-2 font-bold text-slate-900 dark:text-white">{r.branchName}</td>
                      <td className={`px-4 py-2 ${r.isReturn ? 'text-red-600 dark:text-red-400 font-bold' : ''}`}>
                        {r.type}
                      </td>
                      <td className="px-4 py-2 text-left font-mono tabular-nums">{formatMoney(r.netExclVat)}</td>
                      <td className="px-4 py-2 text-left font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatMoney(r.vat)}
                      </td>
                      <td className="px-4 py-2 text-left font-mono tabular-nums font-black">
                        {formatMoney(r.grossInclVat)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </ReportLayout>
  );
};
