import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import {
  Branch,
  Cashier,
  Customer,
  DailySales,
  POSPoint,
  Product,
  PurchaseOrder,
  Settlement,
  Supplier,
  Unit,
} from '../../types';
import { ReportLayout } from '../ReportLayout';
import { useReportPrintSettings } from '../ReportPrintContext';
import { useNotification } from '../Notifications';
import {
  toDec,
  roundMoney,
  formatMoney,
  formatQty,
  normalizeDateStr,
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
  ResponsiveContainer,
} from 'recharts';
import {
  Printer,
  FileSpreadsheet,
  Search,
  Users,
  Calculator,
  PieChart,
} from 'lucide-react';

export const PartiesBalancesReport: React.FC<{
  customers: Customer[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  loading: boolean;
}> = ({ customers, suppliers, purchaseOrders, loading }) => {
  const { notify } = useNotification();
  const [partyType, setPartyType] = useState<'all' | 'customers' | 'suppliers'>('all');
  const [search, setSearch] = useState('');
  const [hideZeroBalances, setHideZeroBalances] = useState(false);
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const supplierPoTotals = useMemo(() => {
    const m = new Map<string, { count: number; total: Decimal }>();
    purchaseOrders.forEach((po) => {
      if (po.status === 'cancelled') return;
      const cur = m.get(po.supplierId) || { count: 0, total: new Decimal(0) };
      cur.count += 1;
      cur.total = cur.total.plus(toDec(po.totalAmount));
      m.set(po.supplierId, cur);
    });
    return m;
  }, [purchaseOrders]);

  const metrics = useMemo(() => {
    let totalReceivables = new Decimal(0);
    let totalPayables = new Decimal(0);
    let overCreditCount = 0;

    customers.forEach((c) => {
      const bal = toDec(c.balance);
      if (bal.gt(0)) totalReceivables = totalReceivables.plus(bal);
      if (c.creditLimit && c.creditLimit > 0 && bal.gt(c.creditLimit)) {
        overCreditCount += 1;
      }
    });

    suppliers.forEach((s) => {
      const bal = toDec(s.balance);
      if (bal.gt(0)) totalPayables = totalPayables.plus(bal);
    });

    return {
      totalReceivables: roundMoney(totalReceivables),
      totalPayables: roundMoney(totalPayables),
      netPosition: roundMoney(totalReceivables.minus(totalPayables)),
      overCreditCount,
    };
  }, [customers, suppliers]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const unified: Array<{
      id: string;
      kind: 'customer' | 'supplier';
      name: string;
      phone: string;
      volumeLabel: string;
      volumeValue: number;
      balance: number;
      creditLimit: number | null;
      isOverCredit: boolean;
      extraNote: string;
    }> = [];

    if (partyType === 'all' || partyType === 'customers') {
      customers.forEach((c) => {
        const bal = roundMoney(toDec(c.balance));
        const limit = c.creditLimit && c.creditLimit > 0 ? c.creditLimit : null;
        unified.push({
          id: `cust_${c.id}`,
          kind: 'customer',
          name: c.name,
          phone: c.phone || '-',
          volumeLabel: 'إجمالي المشتريات',
          volumeValue: roundMoney(toDec(c.totalPurchases)),
          balance: bal,
          creditLimit: limit,
          isOverCredit: limit !== null && bal > limit,
          extraNote: c.lastVisit ? `آخر زيارة: ${normalizeDateStr(c.lastVisit)}` : '-',
        });
      });
    }

    if (partyType === 'all' || partyType === 'suppliers') {
      suppliers.forEach((s) => {
        const poInfo = supplierPoTotals.get(s.id);
        unified.push({
          id: `supp_${s.id}`,
          kind: 'supplier',
          name: s.name,
          phone: s.phone || s.contactPerson || '-',
          volumeLabel: poInfo ? `${poInfo.count} أوامر شراء` : 'أوامر شراء',
          volumeValue: poInfo ? roundMoney(poInfo.total) : 0,
          balance: roundMoney(toDec(s.balance)),
          creditLimit: null,
          isOverCredit: false,
          extraNote: s.address || s.contactPerson || '-',
        });
      });
    }

    return unified
      .filter((r) => {
        if (hideZeroBalances && r.balance === 0) return false;
        if (q) {
          const hit =
            r.name.toLowerCase().includes(q) ||
            r.phone.toLowerCase().includes(q) ||
            r.extraNote.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [customers, suppliers, supplierPoTotals, partyType, search, hideZeroBalances]);

  const handleExportExcel = () => {
    if (rows.length === 0) {
      notify('لا توجد حسابات مطابقة للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      rows.map((r) => ({
        'التصنيف': r.kind === 'customer' ? 'عميل' : 'مورد',
        'الاسم': r.name,
        'التواصل / الجوال': r.phone,
        'حجم التعامل (ر.س)': r.volumeValue,
        'الرصيد القائم (ر.س)': r.balance,
        'حد الائتمان (ر.س)': r.creditLimit ?? '-',
        'الحالة': r.isOverCredit ? 'تجاوز حد الائتمان' : r.balance === 0 ? 'مسوى' : 'رصيد نشط',
      })),
      `تقرير_أرصدة_العملاء_والموردين_${new Date().toISOString().slice(0, 10)}`,
      'الذمم'
    );
    notify('تم تصدير تقرير أرصدة الذمم إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير أرصدة العملاء والموردين (الذمم)"
      subtitle={`مستحقات العملاء: ${formatMoney(metrics.totalReceivables)} ر.س · مستحقات الموردين: ${formatMoney(metrics.totalPayables)} ر.س`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Users size={20} className="text-sap-primary" />
                <span>أرصدة العملاء والموردين</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                متابعة الذمم المدينة (على العملاء) والذمم الدائنة (للموردين) وحدود الائتمان
              </p>
            </div>
            <div className="flex items-center gap-2">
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

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              {[
                { id: 'all', label: `الكل (${customers.length + suppliers.length})` },
                { id: 'customers', label: `العملاء (${customers.length})` },
                { id: 'suppliers', label: `الموردين (${suppliers.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPartyType(t.id as any)}
                  className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    partyType === t.id
                      ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو الجوال..."
                className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
              />
            </div>

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={hideZeroBalances}
                onChange={(e) => setHideZeroBalances(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>إخفاء الأرصدة الصفرية</span>
            </label>

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer mr-auto">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>الترويسة</span>
            </label>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">مستحقاتنا على العملاء (مدين)</div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(metrics.totalReceivables)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">مستحقات الموردين (دائن)</div>
            <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums mt-1.5">
              {formatMoney(metrics.totalPayables)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">صافي الموقف المالي للذمم</div>
            <div
              className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${
                metrics.netPosition >= 0
                  ? 'text-slate-900 dark:text-white'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {formatMoney(metrics.netPosition)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">تجاوزات حد الائتمان</div>
            <div
              className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${
                metrics.overCreditCount > 0 ? 'text-amber-600' : 'text-slate-900 dark:text-white'
              }`}
            >
              {metrics.overCreditCount}{' '}
              <span className="text-xs font-semibold text-slate-400">حساب عميل</span>
            </div>
          </div>
        </div>

        {/* Unified Ledger Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">
              جاري تحميل أرصدة العملاء والموردين...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">التصنيف</th>
                    <th className="px-4 py-3">الاسم</th>
                    <th className="px-4 py-3">التواصل</th>
                    <th className="px-4 py-3 text-left">حجم التعامل</th>
                    <th className="px-4 py-3 text-left">الرصيد الحالي</th>
                    <th className="px-4 py-3 text-center">الحالة / الحد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        لا توجد حسابات عملاء أو موردين مطابقة للبحث
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr
                        key={r.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          r.isOverCredit ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <span
                            className={`font-bold ${
                              r.kind === 'customer'
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {r.kind === 'customer' ? 'عميل' : 'مورد'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                          {r.name}
                          {r.extraNote !== '-' && (
                            <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                              · {r.extraNote}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                          {r.phone}
                        </td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatMoney(r.volumeValue)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-left font-mono tabular-nums font-black ${
                            r.balance === 0
                              ? 'text-slate-400'
                              : r.kind === 'customer'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatMoney(r.balance)}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {r.isOverCredit ? (
                            <span className="text-red-600 dark:text-red-400 font-black">
                              تجاوز الحد ({formatMoney(r.creditLimit || 0)})
                            </span>
                          ) : r.balance === 0 ? (
                            <span className="text-slate-400">مسوى</span>
                          ) : r.creditLimit ? (
                            <span className="text-slate-500 tabular-nums">
                              سقف {formatMoney(r.creditLimit)}
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-300">رصيد نشط</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ReportLayout>
  );
};

export const SettlementsReport: React.FC<{
  settlements: Settlement[];
  branches: Branch[];
  cashiers: Cashier[];
  posPoints: POSPoint[];
  loading: boolean;
}> = ({ settlements, branches, cashiers, posPoints, loading }) => {
  const { notify } = useNotification();
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'closed' | 'open'>('all');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const getBranchName = (id: string) => branches.find((b) => b.id === id)?.name || 'الفرع الرئيسي';
  const getCashierName = (id: string) => cashiers.find((c) => c.id === id)?.name || 'كاشير';
  const getPosName = (id: string) => posPoints.find((p) => p.id === id)?.name || 'نقطة بيع';

  const filtered = useMemo(() => {
    return settlements
      .filter((s) => {
        const d = normalizeDateStr(s.date);
        if (d < dateFrom || d > dateTo) return false;
        if (selectedBranch !== 'all' && s.branchId !== selectedBranch) return false;
        if (statusFilter !== 'all' && s.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => normalizeDateStr(b.date).localeCompare(normalizeDateStr(a.date)));
  }, [settlements, dateFrom, dateTo, selectedBranch, statusFilter]);

  const kpis = useMemo(() => {
    let totalCashSales = new Decimal(0);
    let totalElectronic = new Decimal(0);
    let totalExpenses = new Decimal(0);
    let netVariance = new Decimal(0);

    filtered.forEach((s) => {
      totalCashSales = totalCashSales.plus(toDec(s.totalCashSales));
      const networksSum = (s.networks || []).reduce((acc, n) => acc.plus(toDec(n.amount)), new Decimal(0));
      const transfersSum = (s.transfers || []).reduce((acc, t) => acc.plus(toDec(t.amount)), new Decimal(0));
      totalElectronic = totalElectronic.plus(toDec(s.bankDeposit)).plus(networksSum).plus(transfersSum);
      totalExpenses = totalExpenses.plus(toDec(s.totalExpenses));
      netVariance = netVariance.plus(toDec(s.variance));
    });

    return {
      totalCashSales: roundMoney(totalCashSales),
      totalElectronic: roundMoney(totalElectronic),
      totalExpenses: roundMoney(totalExpenses),
      netVariance: roundMoney(netVariance),
    };
  }, [filtered]);

  const handleExportExcel = () => {
    if (filtered.length === 0) {
      notify('لا توجد تسويات صندوق للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      filtered.map((s) => ({
        'التاريخ': normalizeDateStr(s.date),
        'الفرع': getBranchName(s.branchId),
        'نقطة البيع': getPosName(s.posId),
        'الكاشير': getCashierName(s.cashierId),
        'الرصيد الافتتاحي': roundMoney(s.openingBalance),
        'مبيعات الكاش': roundMoney(s.totalCashSales),
        'المصروفات': roundMoney(s.totalExpenses),
        'الإيداع البنكي': roundMoney(s.bankDeposit),
        'النقد المتوقع': roundMoney(s.theoreticalCash),
        'النقد الفعلي': roundMoney(s.actualCash),
        'الفارق (عجز / زيادة)': roundMoney(s.variance),
        'الحالة': s.status === 'closed' ? 'مغلق' : 'مفتوح',
      })),
      `تقرير_تسويات_الصناديق_${dateFrom}_${dateTo}`,
      'إقفال الصناديق'
    );
    notify('تم تصدير تقرير تسويات الصناديق إلى Excel', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير مراجعة إقفال الصناديق والعهدة النقدية"
      subtitle={`الفترة من ${dateFrom} إلى ${dateTo}`}
      branchName={selectedBranch === 'all' ? 'كافة الفروع' : getBranchName(selectedBranch)}
      dateRange={`${dateFrom} إلى ${dateTo}`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Calculator size={20} className="text-sap-primary" />
                <span>مراجعة تسويات الصناديق (POS)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                مطابقة النقد المتوقع مع الجرد الفعلي ورصد فروقات العجز والزيادة
              </p>
            </div>
            <div className="flex items-center gap-2">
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

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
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
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">جميع الحالات</option>
              <option value="closed">مغلق فقط</option>
              <option value="open">مفتوح فقط</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer mr-auto">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>الترويسة</span>
            </label>
          </div>
        </div>

        {/* 4-Col KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">إجمالي المبيعات النقدية</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.totalCashSales)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">الشبكات والإيداع البنكي</div>
            <div className="text-2xl font-black text-sky-700 dark:text-sky-400 font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.totalElectronic)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">مصروفات من الصناديق</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.totalExpenses)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">صافي العجز / الزيادة</div>
            <div
              className={`text-2xl font-black font-mono tabular-nums mt-1.5 ${
                kpis.netVariance === 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : kpis.netVariance > 0
                  ? 'text-sky-700 dark:text-sky-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {kpis.netVariance > 0 ? '+' : ''}
              {formatMoney(kpis.netVariance)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
        </div>

        {/* Settlements Audit Ledger */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">
              جاري تحميل سجلات إقفال الصناديق...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">التاريخ</th>
                    <th className="px-4 py-3">الفرع / النقطة</th>
                    <th className="px-4 py-3">الكاشير</th>
                    <th className="px-4 py-3 text-left">مبيعات الكاش</th>
                    <th className="px-4 py-3 text-left">المتوقع</th>
                    <th className="px-4 py-3 text-left">الفعلي</th>
                    <th className="px-4 py-3 text-left">الفارق</th>
                    <th className="px-4 py-3 text-center">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        لا توجد تسويات صناديق مسجلة في هذه الفترة
                      </td>
                    </tr>
                  ) : (
                    filtered.map((s) => {
                      const v = roundMoney(s.variance);
                      return (
                        <tr
                          key={s.id}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                            v < 0 ? 'bg-red-50/35 dark:bg-red-950/15' : ''
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                            {normalizeDateStr(s.date)}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                            {getBranchName(s.branchId)}{' '}
                            <span className="text-[11px] font-normal text-slate-400">
                              · {getPosName(s.posId)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                            {getCashierName(s.cashierId)}
                          </td>
                          <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                            {formatMoney(s.totalCashSales)}
                          </td>
                          <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                            {formatMoney(s.theoreticalCash)}
                          </td>
                          <td className="px-4 py-2.5 text-left font-mono tabular-nums font-bold">
                            {formatMoney(s.actualCash)}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-left font-mono tabular-nums font-black ${
                              v === 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : v > 0
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {v === 0 ? 'متطابق (0.00)' : `${v > 0 ? '+' : ''}${formatMoney(v)}`}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span
                              className={
                                s.status === 'closed'
                                  ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                                  : 'text-amber-600 font-bold'
                              }
                            >
                              {s.status === 'closed' ? 'مغلق' : 'مفتوح'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </ReportLayout>
  );
};

export const ProductsAnalyticsReport: React.FC<{
  branches: Branch[];
  sales: DailySales[];
  products: Product[];
  units: Unit[];
}> = ({ branches, sales, products, units }) => {
  const { notify } = useNotification();
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [groupBy, setGroupBy] = useState<'product' | 'category'>('product');
  const [search, setSearch] = useState('');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    products.forEach((p) => m.set(p.id, p));
    return m;
  }, [products]);

  const unitMap = useMemo(() => {
    const m = new Map<string, string>();
    units.forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const analytics = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        subLabel: string;
        qty: Decimal;
        revenue: Decimal;
        cost: Decimal;
      }
    >();

    sales.forEach((s) => {
      const d = normalizeDateStr(s.date);
      if (d < dateFrom || d > dateTo) return;
      if (selectedBranch !== 'all' && s.branchId !== selectedBranch) return;
      if (!Array.isArray(s.cart)) return;

      const sign = isReturnTxn(s) ? new Decimal(-1) : new Decimal(1);

      s.cart.forEach((item) => {
        const prod = productMap.get(item.productId);
        const key =
          groupBy === 'category'
            ? prod?.category?.trim() || 'غير مصنف'
            : item.productId;
        const name =
          groupBy === 'category'
            ? key
            : prod?.name || item.name || 'صنف غير معروف';
        const subLabel =
          groupBy === 'category'
            ? 'تصنيف منتجات'
            : unitMap.get(prod?.unitId || '') || prod?.code || '-';

        const qty = toDec(item.quantity).times(sign);
        const lineRev = toDec(item.price).times(toDec(item.quantity)).minus(toDec(item.discount)).times(sign);
        const lineCost = toDec(prod?.costPrice).times(toDec(item.quantity)).times(sign);

        const cur = map.get(key) || {
          key,
          name,
          subLabel,
          qty: new Decimal(0),
          revenue: new Decimal(0),
          cost: new Decimal(0),
        };
        cur.qty = cur.qty.plus(qty);
        cur.revenue = cur.revenue.plus(lineRev);
        cur.cost = cur.cost.plus(lineCost);
        map.set(key, cur);
      });
    });

    const totalRevenue = Array.from(map.values()).reduce(
      (acc, r) => acc.plus(r.revenue),
      new Decimal(0)
    );
    const totalQty = Array.from(map.values()).reduce((acc, r) => acc.plus(r.qty), new Decimal(0));
    const totalCost = Array.from(map.values()).reduce((acc, r) => acc.plus(r.cost), new Decimal(0));

    const q = search.trim().toLowerCase();
    const list = Array.from(map.values())
      .map((r) => {
        const profit = r.revenue.minus(r.cost);
        const marginPct = r.revenue.gt(0)
          ? profit.dividedBy(r.revenue).times(100).toDecimalPlaces(1).toNumber()
          : 0;
        const sharePct = totalRevenue.gt(0)
          ? r.revenue.dividedBy(totalRevenue).times(100).toDecimalPlaces(1).toNumber()
          : 0;
        return {
          key: r.key,
          name: r.name,
          subLabel: r.subLabel,
          qty: roundMoney(r.qty, 2),
          revenue: roundMoney(r.revenue),
          cost: roundMoney(r.cost),
          profit: roundMoney(profit),
          marginPct,
          sharePct,
        };
      })
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.subLabel.toLowerCase().includes(q))
      .sort((a, b) => b.revenue - a.revenue);

    return {
      rows: list,
      totalRevenue: roundMoney(totalRevenue),
      totalQty: roundMoney(totalQty, 2),
      totalProfit: roundMoney(totalRevenue.minus(totalCost)),
      topItemName: list[0]?.name || '-',
      chartData: list.slice(0, 10).map((r) => ({
        name: r.name.length > 18 ? `${r.name.slice(0, 18)}…` : r.name,
        revenue: r.revenue,
        profit: r.profit,
      })),
    };
  }, [sales, productMap, unitMap, dateFrom, dateTo, selectedBranch, groupBy, search]);

  const handleExportExcel = () => {
    if (analytics.rows.length === 0) {
      notify('لا توجد مبيعات أصناف للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      analytics.rows.map((r, idx) => ({
        '#': idx + 1,
        [groupBy === 'category' ? 'التصنيف' : 'اسم الصنف']: r.name,
        'الوحدة / المرجع': r.subLabel,
        'الكمية المباعة': r.qty,
        'الإيرادات (ر.س)': r.revenue,
        'التكلفة (ر.س)': r.cost,
        'الربح (ر.س)': r.profit,
        'الهامش %': `${r.marginPct}%`,
        'الحصة من المبيعات %': `${r.sharePct}%`,
      })),
      `تحليل_مبيعات_${groupBy === 'category' ? 'التصنيفات' : 'الأصناف'}_${dateFrom}_${dateTo}`,
      'تحليل الأصناف'
    );
    notify('تم تصدير تحليل المبيعات إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title={groupBy === 'category' ? 'تحليل المبيعات حسب التصنيف' : 'تحليل مبيعات الأصناف والربحية'}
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <PieChart size={20} className="text-sap-primary" />
                <span>تحليل مبيعات الأصناف والتصنيفات</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ترتيب الأصناف والتصنيفات الأكثر مبيعاً وربحية مع الحصة النسبية لكل بند
              </p>
            </div>
            <div className="flex items-center gap-2">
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

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3">
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setGroupBy('product')}
                className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  groupBy === 'product'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                حسب الصنف
              </button>
              <button
                type="button"
                onClick={() => setGroupBy('category')}
                className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  groupBy === 'category'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                حسب التصنيف
              </button>
            </div>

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

            <div className="relative flex-1 min-w-[160px] max-w-xs mr-auto">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث..."
                className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
              />
            </div>

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>الترويسة</span>
            </label>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">إيرادات الفواتير المفصلة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(analytics.totalRevenue)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">إجمالي الكميات المباعة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatQty(analytics.totalQty)}{' '}
              <span className="text-xs font-semibold text-slate-400">وحدة</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">مجمل الربح التقديري</div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(analytics.totalProfit)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">
              {groupBy === 'category' ? 'أعلى تصنيف مبيعاً' : 'الأكثر مبيعاً'}
            </div>
            <div className="text-base font-black text-sap-primary dark:text-emerald-400 truncate mt-2">
              {analytics.topItemName}
            </div>
          </div>
        </div>

        {/* Chart */}
        {analytics.chartData.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 print:hidden">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4">
              أعلى 10 {groupBy === 'category' ? 'تصنيفات' : 'أصناف'} من حيث الإيراد والربح
            </h3>
            <div className="h-[260px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(v: any) => `${formatMoney(Number(v))} ر.س`}
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                  />
                  <Bar dataKey="revenue" name="الإيرادات" fill="#006C35" radius={[4, 4, 0, 0]} barSize={20} />
                  <Bar dataKey="profit" name="الربح" fill="#0ea5e9" radius={[4, 4, 0, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Ranked Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                  <th className="px-4 py-3 w-12 text-center">#</th>
                  <th className="px-4 py-3">{groupBy === 'category' ? 'التصنيف' : 'اسم الصنف'}</th>
                  <th className="px-4 py-3 text-center">الكمية</th>
                  <th className="px-4 py-3 text-left">الإيرادات</th>
                  <th className="px-4 py-3 text-left">التكلفة</th>
                  <th className="px-4 py-3 text-left">الربح</th>
                  <th className="px-4 py-3 text-left">الحصة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                {analytics.rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-400">
                      لا توجد مبيعات تفصيلية لأصناف في هذه الفترة
                    </td>
                  </tr>
                ) : (
                  analytics.rows.map((r, idx) => (
                    <tr key={r.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 text-center font-mono tabular-nums text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {r.name}
                        <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                          · {r.subLabel}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                        {formatQty(r.qty)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black text-slate-900 dark:text-white">
                        {formatMoney(r.revenue)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                        {formatMoney(r.cost)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatMoney(r.profit)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-600 dark:text-slate-300 w-32">
                        <div className="flex items-center justify-end gap-2">
                          <span>{r.sharePct}%</span>
                          <div className="w-12 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-sap-primary rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, r.sharePct))}%` }}
                            />
                          </div>
                        </div>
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
