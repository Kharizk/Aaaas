import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import { DailySales, Product, Unit, Branch } from '../types';
import { ReportLayout } from './ReportLayout';
import { ReportPrintToolbar } from './ReportPrintContext';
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
} from '../utils/financialMath';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import {
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Printer,
  FileSpreadsheet,
  Activity,
} from 'lucide-react';

interface AdvancedReportsProps {
  sales: DailySales[];
  products: Product[];
  units: Unit[];
  branches: Branch[];
}

const CHART_COLORS = ['#800020', '#059669', '#0284C7', '#D97706', '#475569', '#0F766E'];

export const AdvancedReports: React.FC<AdvancedReportsProps> = ({
  sales,
  products,
  units,
  branches,
}) => {
  const { settings } = useSystemSettings();
  const { notify } = useNotification();
  const taxRate = settings.taxRate ?? 15;

  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'year' | 'all'>('month');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const branchName = useMemo(
    () => (selectedBranch === 'all' ? 'جميع الفروع' : branches.find((b) => b.id === selectedBranch)?.name || 'فرع'),
    [selectedBranch, branches]
  );

  const bounds = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (dateRange === 'today') {
      const yest = new Date(now);
      yest.setDate(yest.getDate() - 1);
      const yestStr = yest.toISOString().slice(0, 10);
      return { curFrom: todayStr, curTo: todayStr, prevFrom: yestStr, prevTo: yestStr, label: 'اليوم' };
    }
    if (dateRange === 'week') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      const curFrom = start.toISOString().slice(0, 10);
      const prev = getPreviousPeriodRange(curFrom, todayStr);
      return { curFrom, curTo: todayStr, ...prev, label: 'آخر 7 أيام' };
    }
    if (dateRange === 'month') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      const curFrom = start.toISOString().slice(0, 10);
      const prev = getPreviousPeriodRange(curFrom, todayStr);
      return { curFrom, curTo: todayStr, ...prev, label: 'آخر 30 يوماً' };
    }
    if (dateRange === 'year') {
      const start = new Date(now);
      start.setFullYear(start.getFullYear() - 1);
      const curFrom = start.toISOString().slice(0, 10);
      const prev = getPreviousPeriodRange(curFrom, todayStr);
      return { curFrom, curTo: todayStr, ...prev, label: 'آخر 12 شهراً' };
    }
    return { curFrom: '0000-01-01', curTo: '9999-12-31', prevFrom: '', prevTo: '', label: 'كافة الفترات' };
  }, [dateRange]);

  const branchSales = useMemo(
    () => sales.filter((s) => selectedBranch === 'all' || s.branchId === selectedBranch),
    [sales, selectedBranch]
  );

  const filteredSales = useMemo(() => {
    if (dateRange === 'all') return branchSales;
    return branchSales.filter((s) => {
      const d = normalizeDateStr(s.date);
      return d >= bounds.curFrom && d <= bounds.curTo;
    });
  }, [branchSales, dateRange, bounds]);

  const prevPeriodSales = useMemo(() => {
    if (dateRange === 'all' || !bounds.prevFrom) return [];
    return branchSales.filter((s) => {
      const d = normalizeDateStr(s.date);
      return d >= bounds.prevFrom && d <= bounds.prevTo;
    });
  }, [branchSales, dateRange, bounds]);

  // Real Period vs Previous Period Metrics (Decimal.js)
  const kpis = useMemo(() => {
    const computeMetrics = (list: DailySales[]) => {
      let netRevenue = new Decimal(0);
      let grossSales = new Decimal(0);
      let returnsVal = new Decimal(0);
      let orderCount = 0;
      let itemsQty = new Decimal(0);
      let estimatedCogs = new Decimal(0);

      list.forEach((s) => {
        const signed = getSignedSaleAmount(s);
        netRevenue = netRevenue.plus(signed);
        if (isReturnTxn(s)) {
          returnsVal = returnsVal.plus(getGrossSaleAmount(s));
        } else {
          grossSales = grossSales.plus(getGrossSaleAmount(s));
          orderCount += 1;
          if (Array.isArray(s.cart)) {
            s.cart.forEach((item) => {
              itemsQty = itemsQty.plus(toDec(item.quantity));
              const prod = productMap.get(item.productId);
              if (prod?.costPrice) {
                estimatedCogs = estimatedCogs.plus(toDec(prod.costPrice).times(toDec(item.quantity)));
              }
            });
          }
        }
      });

      const avgOrder = orderCount > 0 ? grossSales.dividedBy(orderCount) : new Decimal(0);
      const vatSplit = calcVatSplitFromGross(netRevenue, taxRate);
      return {
        netRevenue,
        grossSales,
        returnsVal,
        orderCount,
        itemsQty,
        avgOrder,
        estimatedCogs,
        netBeforeVat: vatSplit.net,
        vatAmount: vatSplit.vat,
      };
    };

    const cur = computeMetrics(filteredSales);
    const prev = computeMetrics(prevPeriodSales);

    return {
      ...cur,
      revenueGrowth: dateRange === 'all' ? null : calcGrowthPercent(cur.netRevenue, prev.netRevenue),
      ordersGrowth: dateRange === 'all' ? null : calcGrowthPercent(cur.orderCount, prev.orderCount),
      avgOrderGrowth: dateRange === 'all' ? null : calcGrowthPercent(cur.avgOrder, prev.avgOrder),
      itemsGrowth: dateRange === 'all' ? null : calcGrowthPercent(cur.itemsQty, prev.itemsQty),
    };
  }, [filteredSales, prevPeriodSales, dateRange, productMap, taxRate]);

  // Daily Revenue Timeline
  const salesOverTimeData = useMemo(() => {
    const grouped = new Map<string, { dateKey: string; dateLabel: string; revenue: number; orders: number }>();
    filteredSales.forEach((sale) => {
      const dateKey = normalizeDateStr(sale.date);
      if (!dateKey) return;
      const existing = grouped.get(dateKey) || {
        dateKey,
        dateLabel: dateKey.slice(5),
        revenue: 0,
        orders: 0,
      };
      existing.revenue = roundMoney(toDec(existing.revenue).plus(getSignedSaleAmount(sale)));
      if (!isReturnTxn(sale)) existing.orders += 1;
      grouped.set(dateKey, existing);
    });
    return Array.from(grouped.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  }, [filteredSales]);

  // Payment Methods Breakdown
  const paymentMethodsData = useMemo(() => {
    const map = new Map<string, Decimal>();
    filteredSales.forEach((s) => {
      if (isReturnTxn(s)) return;
      const label =
        s.paymentMethod === 'cash'
          ? 'نقدي'
          : s.paymentMethod === 'card'
          ? 'بطاقة / شبكة'
          : s.paymentMethod === 'transfer'
          ? 'تحويل بنكي'
          : s.paymentMethod === 'split'
          ? 'مقسم'
          : 'آجل';
      map.set(label, (map.get(label) || new Decimal(0)).plus(getGrossSaleAmount(s)));
    });
    return Array.from(map.entries()).map(([name, val]) => ({
      name,
      value: roundMoney(val),
    }));
  }, [filteredSales]);

  // Top Products by Revenue
  const topProductsData = useMemo(() => {
    const productSales: Record<string, { name: string; unit: string; quantity: number; revenue: number }> = {};
    filteredSales.forEach((sale) => {
      if (isReturnTxn(sale) || !sale.cart) return;
      sale.cart.forEach((item) => {
        const prod = productMap.get(item.productId);
        const name = prod?.name || item.name || 'صنف غير معرف';
        const unit = prod?.unitId ? units.find((u) => u.id === prod.unitId)?.name || '' : '';
        if (!productSales[item.productId]) {
          productSales[item.productId] = { name, unit, quantity: 0, revenue: 0 };
        }
        productSales[item.productId].quantity = roundMoney(
          toDec(productSales[item.productId].quantity).plus(toDec(item.quantity)),
          2
        );
        productSales[item.productId].revenue = roundMoney(
          toDec(productSales[item.productId].revenue).plus(toDec(item.price).times(toDec(item.quantity)))
        );
      });
    });
    return Object.values(productSales)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [filteredSales, productMap, units]);

  // Real Branch Comparison Leaderboard
  const branchPerformance = useMemo(() => {
    const map = new Map<
      string,
      { branchId: string; branchName: string; revenue: Decimal; orders: number; creditPending: Decimal }
    >();
    branches.forEach((b) => {
      map.set(b.id, {
        branchId: b.id,
        branchName: b.name,
        revenue: new Decimal(0),
        orders: 0,
        creditPending: new Decimal(0),
      });
    });

    filteredSales.forEach((s) => {
      const key = s.branchId || 'unassigned';
      const entry = map.get(key) || {
        branchId: key,
        branchName: branches.find((b) => b.id === key)?.name || 'فرع رئيسي',
        revenue: new Decimal(0),
        orders: 0,
        creditPending: new Decimal(0),
      };
      entry.revenue = entry.revenue.plus(getSignedSaleAmount(s));
      if (!isReturnTxn(s)) {
        entry.orders += 1;
        entry.creditPending = entry.creditPending.plus(toDec(s.remainingAmount));
      }
      map.set(key, entry);
    });

    return Array.from(map.values())
      .filter((b) => b.orders > 0 || !b.revenue.isZero())
      .map((b) => ({
        branchName: b.branchName,
        revenue: roundMoney(b.revenue),
        orders: b.orders,
        avgOrder: b.orders > 0 ? roundMoney(b.revenue.dividedBy(b.orders)) : 0,
        creditPending: roundMoney(b.creditPending),
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [branches, filteredSales]);

  const handleExportExcel = () => {
    const rows = branchPerformance.map((b, idx) => ({
      'الترتيب': idx + 1,
      'الفرع': b.branchName,
      'عدد الفواتير': b.orders,
      'صافي المبيعات (ر.س)': b.revenue,
      'متوسط الفاتورة (ر.س)': b.avgOrder,
      'ذمم آجلة معلقة (ر.س)': b.creditPending,
    }));
    if (rows.length === 0) {
      notify('لا توجد بيانات للتصدير في هذه الفترة', 'warning');
      return;
    }
    exportReportToExcel(rows, `التقرير_التحليلي_للفروع_${bounds.curTo}`, 'أداء الفروع');
    notify('تم تصدير التقرير المتقدم إلى Excel بنجاح', 'success');
  };

  const renderGrowth = (growth: number | null) => {
    if (growth === null) {
      return <span className="text-xs text-slate-400 font-medium">لا توجد مقارنة سابقة</span>;
    }
    const positive = growth >= 0;
    return (
      <span
        className={`inline-flex items-center gap-1 text-xs font-bold tabular-nums ${
          positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
        }`}
      >
        {positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
        {Math.abs(growth)}% مقارنة بالفترة السابقة
      </span>
    );
  };

  return (
    <ReportLayout
      printOnly={true}
      title="التقرير التنفيذي وأداء الفروع المقارن"
      subtitle={bounds.label}
      branchName={branchName}
      dateRange={`${bounds.curFrom} إلى ${bounds.curTo}`}
    >
      <div className="p-4 md:p-6 space-y-4 pb-12 print:p-0 print:pb-0 print:space-y-0">
        <ReportPrintToolbar reportTitle="التقرير التنفيذي وأداء الفروع المقارن" />
        {/* Header & Filter Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Activity size={20} className="text-sap-primary" />
              <span>التحليلات التنفيذية والمقارنات</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {branchName} · {bounds.label} · مقارنة فعلية بالفترة السابقة المماثلة
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="all">جميع الفروع ({branches.length})</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              {[
                { id: 'today', label: 'اليوم' },
                { id: 'week', label: 'أسبوع' },
                { id: 'month', label: 'شهر' },
                { id: 'year', label: 'سنة' },
                { id: 'all', label: 'الكل' },
              ].map((range) => (
                <button
                  key={range.id}
                  type="button"
                  onClick={() => setDateRange(range.id as any)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    dateRange === range.id
                      ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {range.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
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

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">صافي الإيرادات</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.netRevenue)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2">{renderGrowth(kpis.revenueGrowth)}</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">عدد الفواتير</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {kpis.orderCount}
            </div>
            <div className="mt-2">{renderGrowth(kpis.ordersGrowth)}</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">متوسط قيمة الفاتورة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.avgOrder)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2">{renderGrowth(kpis.avgOrderGrowth)}</div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              الضريبة المحصلة ({taxRate}%)
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(kpis.vatAmount)}{' '}
              <span className="text-xs font-bold text-slate-400">ر.س</span>
            </div>
            <div className="mt-2 text-xs font-semibold text-slate-500 tabular-nums">
              صافي قبل الضريبة: {formatMoney(kpis.netBeforeVat)} ر.س
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 lg:col-span-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
              <TrendingUp size={16} className="text-sap-primary" />
              <span>مسار الإيرادات اليومية</span>
            </h3>
            {salesOverTimeData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
                لا توجد بيانات مبيعات في هذه الفترة لعرض الرسم البياني
              </div>
            ) : (
              <div className="h-[260px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={salesOverTimeData}>
                    <defs>
                      <linearGradient id="advRevGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#059669" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <RechartsTooltip
                      formatter={(val: any) => [`${formatMoney(Number(val))} ر.س`, 'الإيرادات']}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0' }}
                    />
                    <Area type="monotone" dataKey="revenue" stroke="#059669" strokeWidth={2.5} fill="url(#advRevGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4">
              توزيع وسائل الدفع
            </h3>
            {paymentMethodsData.length === 0 ? (
              <div className="h-[260px] flex items-center justify-center text-xs text-slate-400">
                لا توجد مدفوعات مسجلة
              </div>
            ) : (
              <div className="h-[260px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMethodsData}
                      cx="50%"
                      cy="45%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {paymentMethodsData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip formatter={(v: any) => [`${formatMoney(Number(v))} ر.س`, 'المبلغ']} />
                    <Legend verticalAlign="bottom" height={36} iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Branch Performance Comparison + Top Products */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">ترتيب وأداء الفروع</h3>
              <span className="text-xs font-semibold text-slate-400 tabular-nums">
                {branchPerformance.length} فروع نشطة
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-2.5">الفرع</th>
                    <th className="px-4 py-2.5 text-center">الفواتير</th>
                    <th className="px-4 py-2.5 text-left">متوسط الفاتورة</th>
                    <th className="px-4 py-2.5 text-left">صافي المبيعات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {branchPerformance.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-10 text-center text-slate-400">
                        لا توجد حركات فروع في الفترة المحددة
                      </td>
                    </tr>
                  ) : (
                    branchPerformance.map((b, i) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                          {i + 1}. {b.branchName}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono tabular-nums">{b.orders}</td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                          {formatMoney(b.avgOrder)}
                        </td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black text-slate-900 dark:text-white">
                          {formatMoney(b.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">الأصناف الأعلى إيراداً</h3>
              <span className="text-xs font-semibold text-slate-400">من فواتير نقاط البيع</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-2.5">الصنف</th>
                    <th className="px-4 py-2.5 text-center">الكمية المباعة</th>
                    <th className="px-4 py-2.5 text-left">إجمالي الإيراد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {topProductsData.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-10 text-center text-slate-400">
                        لا توجد مبيعات أصناف مفصلة في هذه الفترة
                      </td>
                    </tr>
                  ) : (
                    topProductsData.map((p, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                          {p.name}{' '}
                          {p.unit && <span className="text-[11px] text-slate-400 font-normal">({p.unit})</span>}
                        </td>
                        <td className="px-4 py-2.5 text-center font-mono tabular-nums">{p.quantity}</td>
                        <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black text-emerald-700 dark:text-emerald-400">
                          {formatMoney(p.revenue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </ReportLayout>
  );
};
