import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Branch,
  Cashier,
  Customer,
  DailySales,
  Expense,
  POSPoint,
  Product,
  PurchaseOrder,
  ReturnRecord,
  SavedList,
  Settlement,
  Supplier,
  Unit,
} from '../types';
import { db } from '../services/supabase';
import { useNotification } from './Notifications';
import { ReportPrintToolbar } from './ReportPrintContext';
import { SalesReports } from './SalesReports';
import { SalesMatrixReport } from './SalesMatrixReport';
import { IncomeStatementReport, VatTaxReport } from './reports/FinancialVatPnlReports';
import {
  InventoryValuationReport,
  InventoryListsReport,
  LowStockReport,
  ExpiryAlertsReport,
} from './reports/InventoryStockReports';
import {
  PartiesBalancesReport,
  SettlementsReport,
  ProductsAnalyticsReport,
} from './reports/PartiesOperationsReports';
import {
  FileLineChart,
  Wallet,
  Receipt,
  LayoutGrid,
  Package,
  ClipboardList,
  TrendingDown,
  AlertTriangle,
  PieChart,
  Users,
  Calculator,
  RefreshCw,
  LucideIcon,
} from 'lucide-react';

interface ReportsCenterProps {
  branches: Branch[];
  sales: DailySales[];
  products: Product[];
  units: Unit[];
}

export type ReportTabId =
  | 'sales'
  | 'pnl'
  | 'vat'
  | 'matrix'
  | 'valuation'
  | 'inventory_lists'
  | 'low_stock'
  | 'expiry'
  | 'products_analytics'
  | 'parties'
  | 'settlements';

interface ReportNavItem {
  id: ReportTabId;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export const ReportsCenter: React.FC<ReportsCenterProps> = ({
  branches,
  sales,
  products,
  units,
}) => {
  const { notify } = useNotification();
  const [activeReport, setActiveReport] = useState<ReportTabId>('sales');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [lists, setLists] = useState<SavedList[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [cashiers, setCashiers] = useState<Cashier[]>([]);
  const [posPoints, setPosPoints] = useState<POSPoint[]>([]);

  const loadAllReportData = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      else setLoading(true);

      try {
        const results = await Promise.allSettled([
          db.expenses.getAll(),
          db.lists.getAll(),
          db.returns.getAll(),
          db.customers.getAll(),
          db.suppliers.getAll(),
          db.settlements.getAll(),
          db.purchaseOrders.getAll(),
          db.cashiers.getAll(),
          db.posPoints.getAll(),
        ]);

        const getVal = <T,>(idx: number, fallback: T): T => {
          const r = results[idx];
          return r && r.status === 'fulfilled' && Array.isArray(r.value)
            ? (r.value as unknown as T)
            : fallback;
        };

        setExpenses(getVal<Expense[]>(0, []));
        setLists(getVal<SavedList[]>(1, []));
        setReturns(getVal<ReturnRecord[]>(2, []));
        setCustomers(getVal<Customer[]>(3, []));
        setSuppliers(getVal<Supplier[]>(4, []));
        setSettlements(getVal<Settlement[]>(5, []));
        setPurchaseOrders(getVal<PurchaseOrder[]>(6, []));
        setCashiers(getVal<Cashier[]>(7, []));
        setPosPoints(getVal<POSPoint[]>(8, []));

        const now = new Date();
        setLastSyncedAt(
          now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })
        );

        if (isManual) {
          notify('تم تحديث بيانات كافة التقارير', 'success');
        }
      } catch (err) {
        console.error('Failed to load report datasets:', err);
        if (isManual) notify('تعذر تحديث بعض بيانات التقارير', 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    loadAllReportData(false);
  }, [loadAllReportData]);

  // Live lightweight alert counters for the rail (real counts, zero mock)
  const urgentExpiryCount = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let count = 0;
    lists.forEach((l) => {
      (l.rows || []).forEach((r) => {
        if (!r.expiryDate || r.isDismissed) return;
        const exp = new Date(r.expiryDate);
        if (Number.isNaN(exp.getTime())) return;
        exp.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 30) count += 1;
      });
    });
    return count;
  }, [lists]);

  const navGroups: Array<{ title: string; items: ReportNavItem[] }> = useMemo(
    () => [
      {
        title: 'المالية والمبيعات',
        items: [
          { id: 'sales', label: 'المبيعات والتدفقات', icon: FileLineChart },
          { id: 'pnl', label: 'قائمة الدخل (P&L)', icon: Wallet },
          { id: 'vat', label: 'ضريبة القيمة المضافة', icon: Receipt },
          { id: 'matrix', label: 'مصفوفة المبيعات', icon: LayoutGrid },
        ],
      },
      {
        title: 'المخزون والأصناف',
        items: [
          { id: 'valuation', label: 'أرصدة وتقييم المخزون', icon: Package },
          { id: 'inventory_lists', label: 'أرشيف الجرد والاستلام', icon: ClipboardList },
          { id: 'low_stock', label: 'نواقص المخزون', icon: TrendingDown },
          {
            id: 'expiry',
            label: 'تنبيهات الصلاحية',
            icon: AlertTriangle,
            badge: urgentExpiryCount > 0 ? urgentExpiryCount : undefined,
          },
        ],
      },
      {
        title: 'الذمم والتشغيل',
        items: [
          { id: 'products_analytics', label: 'تحليل الأصناف والتصنيفات', icon: PieChart },
          { id: 'parties', label: 'أرصدة العملاء والموردين', icon: Users },
          { id: 'settlements', label: 'إقفال الصناديق (POS)', icon: Calculator },
        ],
      },
    ],
    [urgentExpiryCount]
  );

  const flatItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  return (
    <div className="h-full flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 print:h-auto print:block print:bg-white">
      {/* Navigation Sidebar Rail */}
      <aside className="w-full lg:w-64 shrink-0 bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col print:hidden">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-black text-slate-900 dark:text-white">مركز التقارير</h1>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {lastSyncedAt ? `تحديث ${lastSyncedAt}` : 'جاري المزامنة...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadAllReportData(true)}
            disabled={refreshing || loading}
            title="تحديث كافة بيانات التقارير"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshing || loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Mobile Compact Horizontal Nav */}
        <div className="lg:hidden flex items-center gap-1.5 px-3 py-2.5 overflow-x-auto border-b border-slate-100 dark:border-slate-800">
          {flatItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeReport === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveReport(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-sap-primary text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon size={14} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop Grouped Sidebar Rail */}
        <nav className="hidden lg:flex flex-col flex-1 overflow-y-auto p-3 space-y-5">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-black text-slate-400 dark:text-slate-500 tracking-wide">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeReport === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveReport(item.id)}
                    className={`w-full px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                      isActive
                        ? 'bg-sap-primary/10 dark:bg-emerald-950/50 text-sap-primary dark:text-emerald-400 font-black'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon
                        size={16}
                        className={
                          isActive
                            ? 'text-sap-primary dark:text-emerald-400 shrink-0'
                            : 'text-slate-400 shrink-0'
                        }
                      />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="text-[11px] font-mono tabular-nums font-black text-red-600 dark:text-red-400 shrink-0">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Workspace Metadata */}
        <div className="hidden lg:block px-4 py-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 font-semibold tabular-nums">
          {branches.length} فرع · {products.length} صنف · {sales.length} عملية
        </div>
      </aside>

      {/* Main Scrollable Report Canvas */}
      <main className="flex-1 overflow-y-auto p-4 md:p-6 print:p-0 print:overflow-visible">
        <div className="max-w-[1400px] mx-auto space-y-4 print:max-w-none print:space-y-0">
          <ReportPrintToolbar
            reportTitle={flatItems.find((i) => i.id === activeReport)?.label}
          />
          {activeReport === 'sales' && (
            <SalesReports branches={branches} sales={sales} />
          )}

          {activeReport === 'pnl' && (
            <IncomeStatementReport
              branches={branches}
              sales={sales}
              products={products}
              expenses={expenses}
              returns={returns}
              loading={loading}
            />
          )}

          {activeReport === 'vat' && (
            <VatTaxReport branches={branches} sales={sales} />
          )}

          {activeReport === 'matrix' && (
            <SalesMatrixReport branches={branches} sales={sales} />
          )}

          {activeReport === 'valuation' && (
            <InventoryValuationReport
              products={products}
              units={units}
              lists={lists}
              sales={sales}
              purchaseOrders={purchaseOrders}
            />
          )}

          {activeReport === 'inventory_lists' && (
            <InventoryListsReport
              lists={lists}
              units={units}
              loading={loading}
            />
          )}

          {activeReport === 'low_stock' && (
            <LowStockReport
              products={products}
              lists={lists}
              sales={sales}
              purchaseOrders={purchaseOrders}
              suppliers={suppliers}
              loading={loading}
            />
          )}

          {activeReport === 'expiry' && (
            <ExpiryAlertsReport
              products={products}
              units={units}
              lists={lists}
              setLists={setLists}
              sales={sales}
              purchaseOrders={purchaseOrders}
              loading={loading}
            />
          )}

          {activeReport === 'products_analytics' && (
            <ProductsAnalyticsReport
              branches={branches}
              sales={sales}
              products={products}
              units={units}
            />
          )}

          {activeReport === 'parties' && (
            <PartiesBalancesReport
              customers={customers}
              suppliers={suppliers}
              purchaseOrders={purchaseOrders}
              loading={loading}
            />
          )}

          {activeReport === 'settlements' && (
            <SettlementsReport
              settlements={settlements}
              branches={branches}
              cashiers={cashiers}
              posPoints={posPoints}
              loading={loading}
            />
          )}
        </div>
      </main>
    </div>
  );
};
