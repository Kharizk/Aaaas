import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import { DailySales, Branch } from '../types';
import { ReportLayout } from './ReportLayout';
import { useReportPrintSettings } from './ReportPrintContext';
import { useSystemSettings } from './SystemSettingsContext';
import { useNotification } from './Notifications';
import {
  toDec,
  roundMoney,
  formatMoney,
  calcGrowthPercent,
  calcVatSplitFromGross,
  normalizeDateStr,
  getSignedSaleAmount,
  getGrossSaleAmount,
  isReturnTxn,
  getPreviousPeriodRange,
  exportReportToExcel,
  exportReportToCsv,
} from '../utils/financialMath';
import {
  AreaChart,
  Area,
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
  Download,
  FileSpreadsheet,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  BarChart3,
} from 'lucide-react';

interface SalesReportsProps {
  branches: Branch[];
  sales: DailySales[];
}

export const SalesReports: React.FC<SalesReportsProps> = ({ branches, sales }) => {
  const { settings } = useSystemSettings();
  const { notify } = useNotification();
  const taxRate = settings.taxRate ?? 15;

  const [reportType, setReportType] = useState<'range' | 'monthly' | 'yearly' | 'all'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear().toString());
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const getBranchName = (id?: string) => branches.find((b) => b.id === id)?.name || 'الفرع الرئيسي';

  const branchFilteredSales = useMemo(() => {
    if (!sales) return [];
    return sales.filter((s) => {
      if (selectedBranch !== 'all' && s.branchId !== selectedBranch) return false;
      if (paymentFilter !== 'all' && s.paymentMethod !== paymentFilter) return false;
      return true;
    });
  }, [sales, selectedBranch, paymentFilter]);

  const activeRangeBounds = useMemo(() => {
    if (reportType === 'monthly') {
      const [y, m] = selectedMonth.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const curFrom = `${selectedMonth}-01`;
      const curTo = `${selectedMonth}-${String(lastDay).padStart(2, '0')}`;
      const prevDate = new Date(y, m - 2, 1);
      const prevYm = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
      const prevLastDay = new Date(prevDate.getFullYear(), prevDate.getMonth() + 1, 0).getDate();
      return {
        curFrom,
        curTo,
        prevFrom: `${prevYm}-01`,
        prevTo: `${prevYm}-${String(prevLastDay).padStart(2, '0')}`,
        label: `شهر ${selectedMonth}`,
      };
    }
    if (reportType === 'yearly') {
      const prevY = String(Number(selectedYear) - 1);
      return {
        curFrom: `${selectedYear}-01-01`,
        curTo: `${selectedYear}-12-31`,
        prevFrom: `${prevY}-01-01`,
        prevTo: `${prevY}-12-31`,
        label: `السنة المالية ${selectedYear}`,
      };
    }
    if (reportType === 'range') {
      const { prevFrom, prevTo } = getPreviousPeriodRange(dateFrom, dateTo);
      return {
        curFrom: dateFrom,
        curTo: dateTo,
        prevFrom,
        prevTo,
        label: `من ${dateFrom} إلى ${dateTo}`,
      };
    }
    return {
      curFrom: '0000-01-01',
      curTo: '9999-12-31',
      prevFrom: '',
      prevTo: '',
      label: 'السجل التراكمي الكامل',
    };
  }, [reportType, selectedMonth, selectedYear, dateFrom, dateTo]);

  const currentRecords = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return branchFilteredSales
      .filter((s) => {
        const d = normalizeDateStr(s.date);
        if (reportType !== 'all' && (d < activeRangeBounds.curFrom || d > activeRangeBounds.curTo)) {
          return false;
        }
        if (q) {
          const branchLabel = getBranchName(s.branchId).toLowerCase();
          const customer = (s.customerName || '').toLowerCase();
          const notes = (s.notes || '').toLowerCase();
          if (!branchLabel.includes(q) && !customer.includes(q) && !notes.includes(q) && !d.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => normalizeDateStr(a.date).localeCompare(normalizeDateStr(b.date)));
  }, [branchFilteredSales, reportType, activeRangeBounds, searchTerm, branches]);

  const previousRecords = useMemo(() => {
    if (reportType === 'all' || !activeRangeBounds.prevFrom) return [];
    return branchFilteredSales.filter((s) => {
      const d = normalizeDateStr(s.date);
      return d >= activeRangeBounds.prevFrom && d <= activeRangeBounds.prevTo;
    });
  }, [branchFilteredSales, reportType, activeRangeBounds]);

  // Precision Ledger Summary using Decimal.js
  const summary = useMemo(() => {
    let grossSales = new Decimal(0);
    let totalReturns = new Decimal(0);
    let totalDiscounts = new Decimal(0);
    let totalCollected = new Decimal(0);
    let totalCreditOutstanding = new Decimal(0);
    let cashTotal = new Decimal(0);
    let cardTotal = new Decimal(0);
    let transferTotal = new Decimal(0);
    let creditTotal = new Decimal(0);
    let splitTotal = new Decimal(0);

    const dailyMap = new Map<string, Decimal>();

    currentRecords.forEach((s) => {
      const signed = getSignedSaleAmount(s);
      const gross = getGrossSaleAmount(s);
      const dayKey = normalizeDateStr(s.date);

      if (isReturnTxn(s)) {
        totalReturns = totalReturns.plus(gross);
      } else {
        grossSales = grossSales.plus(gross);
        totalDiscounts = totalDiscounts.plus(toDec(s.discount));
        const paid = s.paidAmount !== undefined ? toDec(s.paidAmount) : gross;
        const rem = s.remainingAmount !== undefined ? toDec(s.remainingAmount) : new Decimal(0);
        totalCollected = totalCollected.plus(paid);
        totalCreditOutstanding = totalCreditOutstanding.plus(rem);

        if (s.paymentMethod === 'cash') cashTotal = cashTotal.plus(gross);
        else if (s.paymentMethod === 'card') cardTotal = cardTotal.plus(gross);
        else if (s.paymentMethod === 'transfer') transferTotal = transferTotal.plus(gross);
        else if (s.paymentMethod === 'credit') creditTotal = creditTotal.plus(gross);
        else if (s.paymentMethod === 'split') splitTotal = splitTotal.plus(gross);
      }

      dailyMap.set(dayKey, (dailyMap.get(dayKey) || new Decimal(0)).plus(signed));
    });

    const netSalesGross = grossSales.minus(totalReturns);
    const vatSplit = calcVatSplitFromGross(netSalesGross, taxRate);

    let prevNetSales = new Decimal(0);
    previousRecords.forEach((s) => {
      prevNetSales = prevNetSales.plus(getSignedSaleAmount(s));
    });

    const growth = reportType === 'all' ? null : calcGrowthPercent(netSalesGross, prevNetSales);

    let bestDay = { date: '-', amount: 0 };
    dailyMap.forEach((val, dt) => {
      const num = roundMoney(val);
      if (num > bestDay.amount) bestDay = { date: dt, amount: num };
    });

    const activeDaysCount = Math.max(dailyMap.size, 1);
    const avgDaily = netSalesGross.dividedBy(activeDaysCount);
    const invoiceCount = currentRecords.filter((r) => !isReturnTxn(r)).length;
    const returnCount = currentRecords.filter((r) => isReturnTxn(r)).length;
    const avgTicket = invoiceCount > 0 ? grossSales.dividedBy(invoiceCount) : new Decimal(0);

    return {
      grossSales,
      totalReturns,
      netSalesGross,
      netBeforeVat: vatSplit.net,
      vatAmount: vatSplit.vat,
      totalDiscounts,
      totalCollected,
      totalCreditOutstanding,
      growth,
      prevNetSales,
      bestDay,
      avgDaily,
      invoiceCount,
      returnCount,
      avgTicket,
      methods: [
        { key: 'cash', label: 'نقدي', amount: cashTotal },
        { key: 'card', label: 'شبكة / بطاقة', amount: cardTotal },
        { key: 'transfer', label: 'تحويل بنكي', amount: transferTotal },
        { key: 'credit', label: 'آجل (ذمم)', amount: creditTotal },
        { key: 'split', label: 'دفع مقسم', amount: splitTotal },
      ].filter((m) => m.amount.gt(0)),
      dailyMap,
    };
  }, [currentRecords, previousRecords, reportType, taxRate]);

  // Yearly summary when reportType === 'yearly'
  const yearlySummary = useMemo(() => {
    if (reportType !== 'yearly') return [];
    const months = Array.from({ length: 12 }, (_, i) => `${selectedYear}-${String(i + 1).padStart(2, '0')}`);
    return months.map((ym, idx) => {
      const mRecords = branchFilteredSales.filter((s) => normalizeDateStr(s.date).startsWith(ym));
      let net = new Decimal(0);
      let returns = new Decimal(0);
      let count = 0;
      mRecords.forEach((s) => {
        net = net.plus(getSignedSaleAmount(s));
        if (isReturnTxn(s)) returns = returns.plus(getGrossSaleAmount(s));
        else count += 1;
      });
      const vatSplit = calcVatSplitFromGross(net, taxRate);

      let momGrowth: number | null = null;
      if (idx > 0) {
        const prevYm = months[idx - 1];
        const prevRecords = branchFilteredSales.filter((s) => normalizeDateStr(s.date).startsWith(prevYm));
        let prevNet = new Decimal(0);
        prevRecords.forEach((s) => {
          prevNet = prevNet.plus(getSignedSaleAmount(s));
        });
        momGrowth = calcGrowthPercent(net, prevNet);
      }

      return {
        month: ym,
        monthLabel: new Date(`${ym}-01`).toLocaleDateString('ar-SA', { month: 'long' }),
        count,
        returns: roundMoney(returns),
        netBeforeVat: roundMoney(vatSplit.net),
        vatAmount: roundMoney(vatSplit.vat),
        netGross: roundMoney(net),
        momGrowth,
      };
    });
  }, [reportType, selectedYear, branchFilteredSales, taxRate]);

  // Chart data
  const chartData = useMemo(() => {
    if (reportType === 'yearly') {
      return yearlySummary.map((m) => ({
        label: m.monthLabel,
        revenue: m.netGross,
        vat: m.vatAmount,
      }));
    }
    return Array.from(summary.dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, amount]) => ({
        label: date.slice(5),
        revenue: roundMoney(amount),
      }));
  }, [reportType, yearlySummary, summary.dailyMap]);

  // Running balance ledger rows (descending display with true cumulative running balance)
  const ledgerRowsWithRunning = useMemo(() => {
    let running = new Decimal(0);
    const computed = currentRecords.map((sale) => {
      const signed = getSignedSaleAmount(sale);
      running = running.plus(signed);
      const vatSplit = calcVatSplitFromGross(signed, taxRate);
      return {
        sale,
        signed: roundMoney(signed),
        netExclVat: roundMoney(vatSplit.net),
        vat: roundMoney(vatSplit.vat),
        runningBalance: roundMoney(running),
        isReturn: isReturnTxn(sale),
      };
    });
    return computed.reverse();
  }, [currentRecords, taxRate]);

  const handleExportExcel = () => {
    if (reportType === 'yearly') {
      const ok = exportReportToExcel(
        yearlySummary.map((m) => ({
          'الشهر المالي': m.monthLabel,
          'الفترة': m.month,
          'عدد العمليات': m.count,
          'المرتجعات (ر.س)': m.returns,
          'صافي قبل الضريبة (ر.س)': m.netBeforeVat,
          [`ضريبة القيمة المضافة ${taxRate}% (ر.س)`]: m.vatAmount,
          'الإجمالي شامل الضريبة (ر.س)': m.netGross,
        })),
        `تقرير_المبيعات_السنوي_${selectedYear}`,
        `مبيعات ${selectedYear}`
      );
      if (ok) notify('تم تصدير التقرير إلى Excel بنجاح', 'success');
      else notify('لا توجد بيانات للتصدير', 'warning');
      return;
    }

    const ok = exportReportToExcel(
      ledgerRowsWithRunning.map((row) => ({
        'التاريخ': normalizeDateStr(row.sale.date),
        'الفرع': getBranchName(row.sale.branchId),
        'نوع القيد': row.isReturn ? 'مرتجع' : 'مبيعات',
        'طريقة الدفع':
          row.sale.paymentMethod === 'cash'
            ? 'نقدي'
            : row.sale.paymentMethod === 'card'
            ? 'شبكة'
            : row.sale.paymentMethod === 'transfer'
            ? 'تحويل'
            : row.sale.paymentMethod === 'credit'
            ? 'آجل'
            : 'مقسم',
        'الصافي قبل الضريبة': row.netExclVat,
        [`الضريبة (${taxRate}%)`]: row.vat,
        'الإجمالي شامل الضريبة': row.signed,
        'الرصيد التراكمي': row.runningBalance,
        'البيان / الملاحظات': row.sale.notes || row.sale.customerName || '-',
      })),
      `تقرير_المبيعات_${activeRangeBounds.curFrom}_${activeRangeBounds.curTo}`,
      'دفتر المبيعات'
    );
    if (ok) notify('تم تصدير التقرير إلى Excel بنجاح', 'success');
    else notify('لا توجد بيانات للتصدير', 'warning');
  };

  const handleExportCsv = () => {
    if (ledgerRowsWithRunning.length === 0) {
      notify('لا توجد بيانات للتصدير', 'warning');
      return;
    }
    exportReportToCsv(
      ['التاريخ', 'الفرع', 'النوع', 'الصافي قبل الضريبة', 'الضريبة', 'الإجمالي', 'الرصيد التراكمي', 'ملاحظات'],
      ledgerRowsWithRunning.map((r) => [
        normalizeDateStr(r.sale.date),
        getBranchName(r.sale.branchId),
        r.isReturn ? 'مرتجع' : 'مبيعات',
        r.netExclVat,
        r.vat,
        r.signed,
        r.runningBalance,
        r.sale.notes || '-',
      ]),
      `sales_ledger_${activeRangeBounds.curFrom}`
    );
    notify('تم تصدير ملف CSV بنجاح', 'success');
  };

  const paymentLabel = (method?: string) => {
    if (method === 'cash') return 'نقدي';
    if (method === 'card') return 'شبكة';
    if (method === 'transfer') return 'تحويل';
    if (method === 'credit') return 'آجل';
    if (method === 'split') return 'مقسم';
    return 'نقدي';
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير المبيعات والإيرادات التحليلي"
      subtitle={activeRangeBounds.label}
      branchName={selectedBranch === 'all' ? 'كافة الفروع' : getBranchName(selectedBranch)}
      dateRange={activeRangeBounds.label}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0 print:space-y-4">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <BarChart3 size={20} className="text-sap-primary" />
                <span>تقرير المبيعات والنمو</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {activeRangeBounds.label} · ضريبة القيمة المضافة ({taxRate}%) · حسابات عشرية دقيقة
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet size={15} className="text-emerald-600" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download size={15} />
                <span>CSV</span>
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
            {/* Period Type Segmented Control */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              {[
                { id: 'range', label: 'فترة مخصصة' },
                { id: 'monthly', label: 'شهري' },
                { id: 'yearly', label: 'سنوي' },
                { id: 'all', label: 'تراكمي' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportType(tab.id as any)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    reportType === tab.id
                      ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {reportType === 'range' && (
              <div className="flex items-center gap-2">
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
              </div>
            )}

            {reportType === 'monthly' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums"
              />
            )}

            {reportType === 'yearly' && (
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums"
              >
                {Array.from({ length: 6 }, (_, i) => String(new Date().getFullYear() - i)).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">جميع الفروع ({branches.length})</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">كل طرق الدفع</option>
              <option value="cash">نقدي</option>
              <option value="card">شبكة / بطاقة</option>
              <option value="transfer">تحويل بنكي</option>
              <option value="credit">آجل</option>
              <option value="split">دفع مقسم</option>
            </select>

            {reportType !== 'yearly' && (
              <div className="relative flex-1 min-w-[180px] max-w-xs mr-auto">
                <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="بحث بالفرع أو العميل أو البيان..."
                  className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
                />
              </div>
            )}

            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showHeader}
                onChange={(e) => setShowHeader(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>ترويسة الطباعة</span>
            </label>
          </div>
        </div>

        {/* 4-Column Financial KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 print:grid-cols-4 print:gap-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              صافي المبيعات (شامل الضريبة)
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(summary.netSalesGross)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs font-bold tabular-nums">
              {summary.growth !== null ? (
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    summary.growth >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {summary.growth >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  {Math.abs(summary.growth)}% مقارنة بالفترة السابقة
                </span>
              ) : (
                <span className="text-slate-400 font-medium">
                  مرتجعات الفترة: {formatMoney(summary.totalReturns)} ر.س
                </span>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              المبيعات قبل الضريبة والضريبة ({taxRate}%)
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(summary.netBeforeVat)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2 text-xs font-bold text-slate-600 dark:text-slate-400 tabular-nums">
              ضريبة القيمة المضافة: {formatMoney(summary.vatAmount)} ر.س
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              العمليات ومتوسط الفاتورة
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {summary.invoiceCount}{' '}
              <span className="text-xs font-bold text-slate-400">عملية</span>
            </div>
            <div className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              متوسط الفاتورة: {formatMoney(summary.avgTicket)} ر.س · مرتجعات: {summary.returnCount}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              التحصيل الفعلي والآجل
            </div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(summary.totalCollected)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              متبقي آجل: {formatMoney(summary.totalCreditOutstanding)} ر.س · أعلى يوم: {summary.bestDay.date}
            </div>
          </div>
        </div>

        {/* Payment Methods Breakdown Strip */}
        {summary.methods.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                توزيع التحصيل حسب وسيلة الدفع:
              </span>
              <div className="flex flex-wrap items-center gap-6">
                {summary.methods.map((m) => (
                  <div key={m.key} className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400 font-semibold">{m.label}:</span>
                    <span className="font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(m.amount)} ر.س
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Revenue Trend Chart */}
        {chartData.length > 0 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 print:hidden">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {reportType === 'yearly' ? `التوزيع الشهري للمبيعات (${selectedYear})` : 'منحنى الإيرادات اليومية'}
              </h3>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                متوسط يومي: {formatMoney(summary.avgDaily)} ر.س
              </span>
            </div>
            <div className="h-[260px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                {reportType === 'yearly' ? (
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v: any) => [`${formatMoney(Number(v))} ر.س`, 'الإيرادات']}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                    />
                    <Bar dataKey="revenue" fill="#800020" radius={[4, 4, 0, 0]} barSize={28} />
                  </BarChart>
                ) : (
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="salesTrendGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#800020" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#800020" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      formatter={(v: any) => [`${formatMoney(Number(v))} ر.س`, 'المبيعات']}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="#800020" strokeWidth={2.5} fill="url(#salesTrendGrad)" />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Main High-Density Data Grid */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print:border-slate-300 print:rounded-none">
          {reportType === 'yearly' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">الشهر المالي</th>
                    <th className="px-4 py-3 text-center">العمليات</th>
                    <th className="px-4 py-3 text-left">صافي قبل الضريبة</th>
                    <th className="px-4 py-3 text-left">الضريبة ({taxRate}%)</th>
                    <th className="px-4 py-3 text-left">المرتجعات</th>
                    <th className="px-4 py-3 text-left">الإجمالي شامل الضريبة</th>
                    <th className="px-4 py-3 text-center">النمو الشهري</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {yearlySummary.map((m) => (
                    <tr key={m.month} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 text-slate-900 dark:text-white font-bold">
                        {m.monthLabel}{' '}
                        <span className="text-[11px] font-mono text-slate-400 mr-1">{m.month}</span>
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono tabular-nums">{m.count}</td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums">{formatMoney(m.netBeforeVat)}</td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">{formatMoney(m.vatAmount)}</td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-red-600 dark:text-red-400">
                        {m.returns > 0 ? `-${formatMoney(m.returns)}` : '0.00'}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black text-slate-900 dark:text-white">
                        {formatMoney(m.netGross)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                        {m.momGrowth !== null ? (
                          <span
                            className={
                              m.momGrowth >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }
                          >
                            {m.momGrowth >= 0 ? '+' : ''}
                            {m.momGrowth}%
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">التاريخ</th>
                    <th className="px-4 py-3">الفرع</th>
                    <th className="px-4 py-3">النوع / الدفع</th>
                    <th className="px-4 py-3 text-left">قبل الضريبة</th>
                    <th className="px-4 py-3 text-left">الضريبة ({taxRate}%)</th>
                    <th className="px-4 py-3 text-left">الإجمالي</th>
                    <th className="px-4 py-3 text-left">الرصيد التراكمي</th>
                    <th className="px-4 py-3">البيان / العميل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {ledgerRowsWithRunning.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                        لا توجد قيود مبيعات مطابقة للفترة أو الفلاتر المحددة
                      </td>
                    </tr>
                  ) : (
                    ledgerRowsWithRunning.map(({ sale, signed, netExclVat, vat, runningBalance, isReturn }) => (
                      <tr
                        key={sale.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          isReturn ? 'bg-red-50/40 dark:bg-red-950/15' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {normalizeDateStr(sale.date)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-900 dark:text-white font-bold">
                          {getBranchName(sale.branchId)}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span className={isReturn ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-600 dark:text-slate-300'}>
                            {isReturn ? 'مرتجع' : 'مبيعات'} · {paymentLabel(sale.paymentMethod)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {formatMoney(netExclVat)}
                        </td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                          {formatMoney(vat)}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-left font-mono tabular-nums font-black ${
                            isReturn ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatMoney(signed)}
                        </td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatMoney(runningBalance)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          {sale.customerName && sale.customerName !== 'عميل عام'
                            ? `${sale.customerName}${sale.notes ? ` · ${sale.notes}` : ''}`
                            : sale.notes || '-'}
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
