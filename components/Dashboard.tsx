import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Product, Unit, ListRow, DailySales, Expense, Shift } from '../types';
import { db } from '../services/supabase';
import { ReportLayout } from './ReportLayout';
import { useNotification } from './Notifications';
import { SegmentedProgress } from './SegmentedProgress';
import {
  Package, FileText, Clock,
  ShoppingBag, Plus, DollarSign, Crown,
  AlertTriangle, CheckCircle, Calendar, Zap, Printer, Wallet, TrendingUp, TrendingDown,
  LogOut, LogIn, Copy, Share2, X, Bell, BellRing, BellOff, Monitor, RefreshCw, ArrowUpLeft,
  ArrowUpRight, ArrowDownRight, Activity
} from 'lucide-react';

interface DashboardProps {
  products: Product[];
  units: Unit[];
  switchToTab: (tab: any) => void;
  onNavigateToList?: (listId: string, rowId?: string) => void;
  currentUser: any;
}

interface ExpiryAlert {
  listId: string;
  rowId: string;
  productName: string;
  productCode: string;
  expiryDate: string;
  daysLeft: number;
  qty: number;
  cartonQty?: number | '';
  unitId?: string;
  listType: string;
}

const sumCurrency = (values: number[]): number => {
  const cents = values.reduce((acc, v) => acc + Math.round((Number(v) || 0) * 100), 0);
  return cents / 100;
};

const V2_CARD =
  'bg-white dark:bg-[#1A1A1E] border border-[#EEEEEE] dark:border-white/10 rounded-[24px] shadow-[0_4px_20px_-6px_rgba(0,0,0,0.05)] dark:shadow-[0_14px_32px_-16px_rgba(0,0,0,0.45)]';

const MUSE_KPI_CARD =
  'bg-[#F7F7FA] dark:bg-white/5 border border-[#EEEEEE] dark:border-white/10 rounded-[22px] shadow-[0_2px_12px_-4px_rgba(0,0,0,0.04)] hover:bg-[#F2F2F6] dark:hover:bg-white/8 hover:-translate-y-0.5 transition-all';

export const Dashboard: React.FC<DashboardProps> = ({
  products,
  units,
  switchToTab,
  onNavigateToList,
  currentUser,
}) => {
  const [stats, setStats] = useState({ lists: 0, sales: 0, expenses: 0 });
  const [recentLists, setRecentLists] = useState<any[]>([]);
  const [expiryAlerts, setExpiryAlerts] = useState<ExpiryAlert[]>([]);
  const [expiryFilter, setExpiryFilter] = useState<'7' | '30' | '60' | 'all'>('30');
  const [expiryMonthFilter, setExpiryMonthFilter] = useState<string>('all');
  const [lowStockAlerts, setLowStockAlerts] = useState<Product[]>([]);
  const [isUpdatingAlert, setIsUpdatingAlert] = useState<string | null>(null);
  const [selectedAlertKeys, setSelectedAlertKeys] = useState<string[]>([]);
  const [lastSelectedAlertIdx, setLastSelectedAlertIdx] = useState<number | null>(null);
  const [isBulkDismissing, setIsBulkDismissing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [salesData, setSalesData] = useState<DailySales[]>([]);
  const [currentShift, setCurrentShift] = useState<Shift | null>(null);
  const { notify } = useNotification();
  const [showExpiryPrint, setShowExpiryPrint] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [shiftAmount, setShiftAmount] = useState('');
  const [showCashDrawerModal, setShowCashDrawerModal] = useState(false);
  const [cashDrawerAction, setCashDrawerAction] = useState<'deposit' | 'withdraw'>('deposit');
  const [cashDrawerAmount, setCashDrawerAmount] = useState('');
  const [showExtraColumns, setShowExtraColumns] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<string>('default');
  const [hasNotifiedThisSession, setHasNotifiedThisSession] = useState<boolean>(false);
  const [rankingTab, setRankingTab] = useState<'products' | 'customers'>('products');
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  useEffect(() => {
    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }
  }, []);

  useEffect(() => {
    if (
      expiryAlerts.length > 0 &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      !hasNotifiedThisSession
    ) {
      const criticalAlerts = expiryAlerts.filter(a => a.daysLeft <= 15);
      if (criticalAlerts.length > 0) {
        const expiredCount = criticalAlerts.filter(a => a.daysLeft <= 0).length;
        const nearCount = criticalAlerts.filter(a => a.daysLeft > 0 && a.daysLeft <= 15).length;

        let bodyText = '';
        if (expiredCount > 0 && nearCount > 0) {
          bodyText = `تنبيه: يوجد عدد ${expiredCount} منتج منتهي الصلاحية و ${nearCount} منتج قريب من الانتهاء.`;
        } else if (expiredCount > 0) {
          bodyText = `تنبيه: يوجد عدد ${expiredCount} منتج منتهي الصلاحية يجب مراجعتها.`;
        } else if (nearCount > 0) {
          bodyText = `تنبيه: يوجد عدد ${nearCount} منتج قريب من الانتهاء (أقل من 15 يوم).`;
        }

        try {
          new Notification('تنبيه صلاحية المنتجات', { body: bodyText, dir: 'rtl' });
          setHasNotifiedThisSession(true);
        } catch (e) {
          console.error('Failed to trigger notification:', e);
        }
      }
    }
  }, [expiryAlerts, hasNotifiedThisSession]);

  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      notify('متصفحك لا يدعم إشعارات سطح المكتب.', 'warning');
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission === 'granted') {
        notify('تم تفعيل إشعارات سطح المكتب بنجاح.', 'success');
        new Notification('نظام StoreFlow', {
          body: 'تم تفعيل إشعارات الصلاحية لسطح المكتب بنجاح.',
          dir: 'rtl',
        });
      } else if (permission === 'denied') {
        notify('تم رفض صلاحية الإشعارات. يمكنك تفعيلها من إعدادات المتصفح.', 'warning');
      }
    } catch {
      notify('تعذر طلب صلاحية الإشعارات داخل هذه النافذة.', 'error');
    }
  };

  const testDesktopNotification = () => {
    if (!('Notification' in window)) {
      notify('متصفحك لا يدعم إشعارات سطح المكتب.', 'warning');
      return;
    }
    if (Notification.permission !== 'granted') {
      requestNotificationPermission();
      return;
    }
    try {
      new Notification('إشعارات StoreFlow', {
        body: 'نظام تنبيهات صلاحية المنتجات يعمل بشكل طبيعي.',
        dir: 'rtl',
      });
      notify('تم إرسال إشعار تجريبي لسطح المكتب.', 'success');
    } catch {
      notify('حدث خطأ أثناء إرسال الإشعار التجريبي.', 'error');
    }
  };

  const getAlertYearMonth = (expiryDate: string): string | null => {
    if (!expiryDate) return null;
    const isoMatch = expiryDate.match(/^(\d{4})[-/](\d{1,2})/);
    if (isoMatch) {
      return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}`;
    }
    const dmyMatch = expiryDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}`;
    }
    const parsed = new Date(expiryDate);
    if (!isNaN(parsed.getTime())) {
      return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
    }
    return null;
  };

  const availableExpiryMonths = useMemo(() => {
    const counts = new Map<string, number>();
    expiryAlerts.forEach(alert => {
      const ym = getAlertYearMonth(alert.expiryDate);
      if (ym) {
        counts.set(ym, (counts.get(ym) || 0) + 1);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, count]) => {
        const [yearStr, monthStr] = ym.split('-');
        const monthNum = parseInt(monthStr, 10);
        const dateObj = new Date(parseInt(yearStr, 10), monthNum - 1, 1);
        const monthName = dateObj.toLocaleDateString('ar-EG', { month: 'long' });
        return {
          ym,
          monthNum,
          label: `شهر ${monthNum} (${monthName}) ${yearStr} · ${count}`,
          shortLabel: `شهر ${monthNum}`,
          count,
        };
      });
  }, [expiryAlerts]);

  useEffect(() => {
    if (
      expiryMonthFilter !== 'all' &&
      !availableExpiryMonths.some(m => m.ym === expiryMonthFilter)
    ) {
      setExpiryMonthFilter('all');
    }
  }, [availableExpiryMonths, expiryMonthFilter]);

  const filteredExpiryAlerts = useMemo(() => {
    return expiryAlerts.filter(alert => {
      if (expiryMonthFilter !== 'all') {
        return getAlertYearMonth(alert.expiryDate) === expiryMonthFilter;
      }
      if (expiryFilter === 'all') return true;
      const days = parseInt(expiryFilter, 10);
      return alert.daysLeft <= days;
    });
  }, [expiryAlerts, expiryFilter, expiryMonthFilter]);

  const handlePrintExpiry = () => {
    setShowExpiryPrint(true);
    setTimeout(() => {
      const afterPrint = () => {
        setShowExpiryPrint(false);
        window.removeEventListener('afterprint', afterPrint);
      };
      window.addEventListener('afterprint', afterPrint);
      window.print();
    }, 100);
  };

  const handleCopyExpiry = () => {
    const header = 'المنتج\tالكود\tتاريخ الانتهاء\tالأيام المتبقية\tالكمية\n';
    const text = filteredExpiryAlerts
      .map(a => `${a.productName}\t${a.productCode}\t${a.expiryDate}\t${a.daysLeft}\t${a.qty}`)
      .join('\n');
    navigator.clipboard.writeText(header + text);
    notify('تم نسخ التقرير للحافظة', 'success');
  };

  const handleShareExpiry = async () => {
    const text = filteredExpiryAlerts
      .map(a => `- ${a.productName} (${a.expiryDate}) [باقي ${a.daysLeft} يوم]`)
      .join('\n');

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'تنبيهات صلاحية المنتجات',
          text: `تقرير تنبيهات الصلاحية:\n\n${text}`,
        });
      } catch (err) {
        console.error(err);
      }
    } else {
      handleCopyExpiry();
    }
  };

  const checkOpenShift = async () => {
    if (!currentUser) return;
    try {
      const shifts = await db.shifts.getAll();
      const open = shifts.find((s: Shift) => s.userId === currentUser.id && s.status === 'open');
      setCurrentShift(open || null);
    } catch (e) {
      console.error(e);
    }
  };

  const handleShiftAction = () => {
    setShiftAmount('');
    setShowShiftModal(true);
  };

  const confirmShiftAction = async () => {
    if (!currentUser) return;
    const amount = shiftAmount === '' ? 0 : parseFloat(shiftAmount);
    if (isNaN(amount) || amount < 0) {
      notify('المبلغ غير صحيح', 'error');
      return;
    }

    if (currentShift) {
      const expectedCash = sumCurrency([currentShift.startCash || 0, stats.sales, -stats.expenses]);
      const difference = Math.round((amount - expectedCash) * 100) / 100;
      const updatedShift: Shift = {
        ...currentShift,
        endTime: new Date().toISOString(),
        status: 'closed',
        endCash: amount,
        expectedCash,
        difference,
      };
      await db.shifts.upsert(updatedShift);
      setCurrentShift(null);
      window.dispatchEvent(new Event('shiftChanged'));
      notify(`تم إغلاق الوردية. الفارق: ${difference.toFixed(2)} ر.س`, 'success');

      await db.activityLogs.add({
        action: 'إغلاق وردية',
        details: `تم إغلاق الوردية رقم ${updatedShift.id.substring(0, 8)} - الفارق: ${difference}`,
        user: currentUser.fullName,
        type: 'info',
      });
    } else {
      const newShift: Shift = {
        id: crypto.randomUUID(),
        userId: currentUser.id,
        userName: currentUser.fullName,
        startTime: new Date().toISOString(),
        startCash: amount,
        status: 'open',
      };
      await db.shifts.upsert(newShift);
      setCurrentShift(newShift);
      window.dispatchEvent(new Event('shiftChanged'));
      notify('تم فتح وردية جديدة', 'success');

      await db.activityLogs.add({
        action: 'فتح وردية',
        details: `تم فتح وردية جديدة - رصيد افتتاحي: ${amount}`,
        user: currentUser.fullName,
        type: 'info',
      });
    }
    setShowShiftModal(false);
  };

  const confirmCashDrawerAction = async () => {
    const val = parseFloat(cashDrawerAmount);
    if (isNaN(val) || val <= 0) {
      notify('المبلغ غير صحيح', 'error');
      return;
    }
    if (currentShift) {
      const nextStartCash =
        cashDrawerAction === 'deposit'
          ? sumCurrency([currentShift.startCash, val])
          : sumCurrency([currentShift.startCash, -val]);
      await db.shifts.upsert({ ...currentShift, startCash: nextStartCash });
      setCurrentShift({ ...currentShift, startCash: nextStartCash });
      window.dispatchEvent(new Event('shiftChanged'));
      notify(
        cashDrawerAction === 'deposit' ? `تم إيداع ${val} ر.س` : `تم سحب ${val} ر.س`,
        'success'
      );
    }
    setShowCashDrawerModal(false);
  };

  const fetchStats = async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const [lists, sales, expenses, settings] = await Promise.all([
        db.lists.getAll(),
        db.dailySales.getAll(),
        db.expenses.getAll(),
        db.settings.get(),
      ]);

      const threshold = settings?.expiryAlertDays || 60;
      const typedSales = sales as DailySales[];
      const typedExpenses = expenses as Expense[];
      setSalesData(typedSales);

      const totalSales = sumCurrency(typedSales.map(s => s.totalAmount ?? s.amount ?? 0));
      const totalExpenses = sumCurrency(typedExpenses.map(e => e.amount ?? 0));

      setStats({
        lists: lists.length,
        sales: totalSales,
        expenses: totalExpenses,
      });
      setRecentLists(lists.slice(0, 5));

      const alerts: ExpiryAlert[] = [];
      const today = new Date();

      lists.forEach((list: any) => {
        if (list.rows && Array.isArray(list.rows)) {
          list.rows.forEach((row: ListRow) => {
            if (row.expiryDate && !row.isDismissed) {
              const exp = new Date(row.expiryDate);
              const timeDiff = exp.getTime() - today.getTime();
              const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
              const maxThreshold = Math.max(threshold, 180);
              if (daysDiff <= maxThreshold) {
                alerts.push({
                  listId: list.id,
                  rowId: row.id,
                  productName: row.name,
                  productCode: row.code,
                  expiryDate: row.expiryDate,
                  daysLeft: daysDiff,
                  qty: Number(row.qty) || 0,
                  cartonQty: row.cartonQty,
                  unitId: row.unitId,
                  listType: list.type || 'inventory',
                });
              }
            }
          });
        }
      });
      setExpiryAlerts(alerts.sort((a, b) => a.daysLeft - b.daysLeft));

      const lowStock = products.filter(p => {
        const minThreshold = p.lowStockThreshold ?? 5;
        return minThreshold > 0 && (p.stock || 0) <= minThreshold;
      });
      setLowStockAlerts(lowStock);
    } catch (e) {
      console.error(e);
    } finally {
      if (manual) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();
    checkOpenShift();
  }, [products, currentUser]);

  const getAlertKey = (alertItem: ExpiryAlert) =>
    `${alertItem.listId}::${alertItem.rowId || `${alertItem.productCode}::${alertItem.expiryDate}`}`;

  const handleDismissAlert = async (e: React.MouseEvent, alertItem: ExpiryAlert) => {
    e.stopPropagation();
    if (!alertItem.listId) {
      notify('لا يمكن تحديث هذا العنصر لعدم وجود معرف القائمة.', 'error');
      return;
    }
    const itemKey = getAlertKey(alertItem);
    setIsUpdatingAlert(alertItem.rowId || alertItem.productCode);
    try {
      await db.lists.updateRowDismissed(
        alertItem.listId,
        alertItem.rowId,
        alertItem.productCode,
        alertItem.expiryDate
      );
      setExpiryAlerts(prev => prev.filter(a => getAlertKey(a) !== itemKey));
      setSelectedAlertKeys(prev => prev.filter(k => k !== itemKey));
      notify('تم تجاهل التنبيه', 'info');
    } catch (error) {
      console.error(error);
      notify('فشل تحديث الحالة', 'error');
    } finally {
      setIsUpdatingAlert(null);
    }
  };

  const toggleSelectAlert = (e: React.MouseEvent, idx: number, alertItem: ExpiryAlert) => {
    e.stopPropagation();
    const key = getAlertKey(alertItem);

    if (e.shiftKey && lastSelectedAlertIdx !== null && filteredExpiryAlerts[lastSelectedAlertIdx]) {
      const start = Math.min(lastSelectedAlertIdx, idx);
      const end = Math.max(lastSelectedAlertIdx, idx);
      const rangeKeys = filteredExpiryAlerts.slice(start, end + 1).map(getAlertKey);
      setSelectedAlertKeys(prev => Array.from(new Set([...prev, ...rangeKeys])));
    } else {
      setSelectedAlertKeys(prev =>
        prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
      );
      setLastSelectedAlertIdx(idx);
    }
  };

  const toggleSelectAllVisibleAlerts = () => {
    const visibleKeys = filteredExpiryAlerts.map(getAlertKey);
    if (visibleKeys.length === 0) return;
    const allSelected = visibleKeys.every(k => selectedAlertKeys.includes(k));
    if (allSelected) {
      setSelectedAlertKeys(prev => prev.filter(k => !visibleKeys.includes(k)));
    } else {
      setSelectedAlertKeys(prev => Array.from(new Set([...prev, ...visibleKeys])));
    }
  };

  const handleBulkDismissAlerts = async () => {
    const targets = expiryAlerts.filter(a => selectedAlertKeys.includes(getAlertKey(a)));
    if (targets.length === 0) return;
    setIsBulkDismissing(true);
    try {
      await db.lists.updateRowsDismissedBatch(
        targets.map(a => ({
          listId: a.listId,
          rowId: a.rowId,
          productCode: a.productCode,
          expiryDate: a.expiryDate,
        }))
      );
      const dismissedSet = new Set(targets.map(getAlertKey));
      setExpiryAlerts(prev => prev.filter(a => !dismissedSet.has(getAlertKey(a))));
      setSelectedAlertKeys([]);
      setLastSelectedAlertIdx(null);
      notify(`تم تجاهل ${targets.length} تنبيه بنجاح`, 'success');
    } catch (error) {
      console.error(error);
      notify('حدث خطأ أثناء تجاهل التنبيهات المحددة', 'error');
    } finally {
      setIsBulkDismissing(false);
    }
  };

  const chartData = useMemo(() => {
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toISOString().split('T')[0]);
    }
    return days.map(day => {
      const matching = salesData.filter(s => (s.date || '').startsWith(day));
      const total = sumCurrency(matching.map(s => s.totalAmount ?? s.amount ?? 0));
      return { day, total, count: matching.length };
    });
  }, [salesData]);

  const maxVal = Math.max(...chartData.map(d => d.total), 1);
  const weekSalesTotal = sumCurrency(chartData.map(d => d.total));
  const points = chartData
    .map((d, i) => `${(i / 6) * 100},${100 - (d.total / maxVal) * 85}`)
    .join(' ');

  const topCustomers = useMemo(() => {
    const map: Record<string, { id: string; name: string; total: number; count: number }> = {};
    salesData.forEach(sale => {
      if (!sale.customerId || !sale.customerName) return;
      if (!map[sale.customerId]) {
        map[sale.customerId] = { id: sale.customerId, name: sale.customerName, total: 0, count: 0 };
      }
      map[sale.customerId].total = sumCurrency([
        map[sale.customerId].total,
        sale.totalAmount ?? sale.amount ?? 0,
      ]);
      map[sale.customerId].count += 1;
    });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [salesData]);

  const topProducts = useMemo(() => {
    const map: Record<string, { id: string; name: string; total: number; count: number }> = {};
    salesData.forEach(sale => {
      if (!sale.cart) return;
      sale.cart.forEach(item => {
        if (!map[item.productId]) {
          map[item.productId] = {
            id: item.productId,
            name: item.name || 'منتج',
            total: 0,
            count: 0,
          };
        }
        map[item.productId].total = sumCurrency([
          map[item.productId].total,
          (item.price || 0) * (item.quantity || 0),
        ]);
        map[item.productId].count += item.quantity || 0;
      });
    });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [salesData]);

  // Real derived KPI metrics & segmented progress ratios (100% real data)
  const netProfit = sumCurrency([stats.sales, -stats.expenses]);
  const expectedDrawer = currentShift
    ? sumCurrency([currentShift.startCash || 0, stats.sales, -stats.expenses])
    : 0;

  const todayBucket = chartData[chartData.length - 1] || { total: 0, count: 0 };
  const yesterdayBucket = chartData[chartData.length - 2] || { total: 0, count: 0 };
  const dailyDiff = sumCurrency([todayBucket.total, -yesterdayBucket.total]);
  const dailyDeltaPct =
    yesterdayBucket.total > 0
      ? Math.round((dailyDiff / yesterdayBucket.total) * 100)
      : null;

  const weekShareOfTotalPct =
    stats.sales > 0 ? Math.min(100, Math.round((weekSalesTotal / stats.sales) * 100)) : 0;

  const profitMarginPct =
    stats.sales > 0
      ? Math.round((netProfit / stats.sales) * 100)
      : stats.expenses > 0
      ? -100
      : 0;

  const healthyProductsCount = Math.max(0, products.length - lowStockAlerts.length);
  const stockHealthPct =
    products.length > 0 ? Math.round((healthyProductsCount / products.length) * 100) : 100;

  const expiredCount = expiryAlerts.filter(a => a.daysLeft <= 0).length;
  const nearExpiryCount = expiryAlerts.filter(a => a.daysLeft > 0 && a.daysLeft <= 30).length;
  const expirySafePct =
    products.length > 0
      ? Math.max(0, Math.min(100, Math.round(((products.length - expiryAlerts.length) / products.length) * 100)))
      : expiryAlerts.length === 0
      ? 100
      : 0;

  const topProductsTotal = sumCurrency(topProducts.map(p => p.total));
  const topCustomersTotal = sumCurrency(topCustomers.map(c => c.total));

  const todayFormatted = new Date().toLocaleDateString('ar-SA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const printContainer = document.getElementById('print-container');
  const printContent = showExpiryPrint ? (
    <div className="bg-white z-[9999] overflow-auto print:static print:h-auto print:overflow-visible">
      <ReportLayout
        printOnly={true}
        title="تقرير تنبيهات صلاحية المنتجات"
        subtitle={`تاريخ التقرير: ${new Date().toLocaleDateString('ar-SA')}`}
      >
        <div className="p-4 print:p-0">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-gray-100 border-b border-gray-300 print:bg-gray-200">
                <th className="p-3 border border-gray-200">المنتج</th>
                <th className="p-3 border border-gray-200">الكود</th>
                <th className="p-3 border border-gray-200">تاريخ الانتهاء</th>
                <th className="p-3 border border-gray-200">الأيام المتبقية</th>
                <th className="p-3 border border-gray-200">الكمية</th>
              </tr>
            </thead>
            <tbody>
              {filteredExpiryAlerts.map((alert, idx) => (
                <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                  <td className="p-3 border border-gray-200 font-bold">{alert.productName}</td>
                  <td className="p-3 border border-gray-200 font-mono">{alert.productCode}</td>
                  <td className="p-3 border border-gray-200 font-mono" dir="ltr">
                    {alert.expiryDate}
                  </td>
                  <td className="p-3 border border-gray-200 font-bold text-red-600 tabular-nums">
                    {alert.daysLeft} يوم
                  </td>
                  <td className="p-3 border border-gray-200 font-mono tabular-nums">{alert.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-8 pt-4 border-t border-gray-200 flex justify-between text-sm text-gray-500">
            <span>عدد التنبيهات: {filteredExpiryAlerts.length}</span>
            <span>تقرير الصلاحية</span>
          </div>
        </div>
      </ReportLayout>
    </div>
  ) : null;

  return (
    <>
      {showExpiryPrint && printContainer && createPortal(printContent, printContainer)}

      <div
        className="min-h-full bg-[#FAFAFC] dark:bg-[#111113] p-4 sm:p-6 lg:p-7 text-[#111111] dark:text-slate-100"
        dir="rtl"
      >
        <div className="max-w-[1480px] mx-auto space-y-6 pb-8">
          {/* TOP HEADER */}
          <div className={`${V2_CARD} px-5 sm:px-6 py-4 sm:py-5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4`}>
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-full bg-[#EEF4FF] dark:bg-blue-500/15 border border-[#DCE8FF] dark:border-blue-400/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                <Activity size={20} />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black text-[#111111] dark:text-white tracking-tight">
                  لوحة القيادة
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#777777] dark:text-slate-400 mt-0.5">
                  <span>ملخص الأداء والعمليات اليومية</span>
                  <span className="text-[#CCCCCC]" aria-hidden="true">•</span>
                  <span>{todayFormatted}</span>
                  {currentShift && (
                    <>
                      <span className="text-[#CCCCCC]" aria-hidden="true">•</span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400 font-bold">
                        وردية نشطة ({currentShift.userName})
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => fetchStats(true)}
                disabled={isRefreshing}
                className="px-4 py-2.5 rounded-full border border-[#EEEEEE] dark:border-white/15 bg-[#F4F4F6] dark:bg-white/6 hover:bg-[#EAEAEF] dark:hover:bg-white/12 text-[#111111] dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                title="تحديث البيانات"
              >
                <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-[#111111]' : 'text-[#555555] dark:text-slate-300'} />
                <span>تحديث</span>
              </button>

              <button
                type="button"
                onClick={handleShiftAction}
                className={`px-4 py-2.5 rounded-full text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-all ${
                  currentShift
                    ? 'bg-[#FFF1F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-300 border border-[#FECDD3] dark:border-red-500/30 hover:bg-[#FFE4E6]'
                    : 'bg-[#111111] hover:bg-[#262626] text-white border border-[#111111]'
                }`}
              >
                {currentShift ? <LogOut size={15} /> : <LogIn size={15} />}
                <span>{currentShift ? 'إغلاق الوردية' : 'بدء وردية جديدة'}</span>
              </button>
            </div>
          </div>

          {/* 4-COLUMN MUSE KPI CARDS (#F7F7FA) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
            {/* KPI 1: Total Sales */}
            <button
              type="button"
              onClick={() => switchToTab('reports_center')}
              className={`${MUSE_KPI_CARD} p-5 sm:p-6 text-right group flex flex-col justify-between gap-4`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#777777] dark:text-slate-400">
                    إجمالي المبيعات
                  </span>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums text-[#111111] dark:text-white mt-1.5 tracking-tight">
                    {stats.sales.toLocaleString()}
                    <span className="text-xs font-semibold text-[#777777] mr-1.5">ر.س</span>
                  </div>
                </div>
                <span className="w-11 h-11 rounded-2xl bg-[#EEF4FF] dark:bg-blue-500/15 border border-[#DCE8FF] dark:border-blue-400/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                  <DollarSign size={20} />
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#777777] dark:text-slate-400 tabular-nums">
                    {salesData.length.toLocaleString()} فاتورة · اليوم {todayBucket.total.toLocaleString()} ر.س
                  </span>
                  {dailyDiff > 0 ? (
                    <span className="inline-flex items-center gap-0.5 text-[#16A34A] dark:text-emerald-400 font-bold tabular-nums shrink-0">
                      <ArrowUpRight size={13} />
                      {dailyDeltaPct !== null ? `+${dailyDeltaPct}%` : `+${dailyDiff.toLocaleString()}`}
                    </span>
                  ) : dailyDiff < 0 ? (
                    <span className="inline-flex items-center gap-0.5 text-[#DC2626] dark:text-red-400 font-bold tabular-nums shrink-0">
                      <ArrowDownRight size={13} />
                      {dailyDeltaPct !== null ? `${dailyDeltaPct}%` : dailyDiff.toLocaleString()}
                    </span>
                  ) : (
                    <ArrowUpLeft size={13} className="text-[#111111] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                  )}
                </div>

                <SegmentedProgress
                  percent={weekShareOfTotalPct}
                  segments={12}
                  tone="blue"
                  size="sm"
                  label="حصة آخر 7 أيام"
                  valueLabel={`${weekShareOfTotalPct}%`}
                />
              </div>
            </button>

            {/* KPI 2: Net Income (Surplus = Green / Deficit = Red) */}
            <button
              type="button"
              onClick={() => switchToTab('expenses')}
              className={`${MUSE_KPI_CARD} p-5 sm:p-6 text-right group flex flex-col justify-between gap-4`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#777777] dark:text-slate-400">
                    صافي الدخل التقريبي
                  </span>
                  <div
                    className={`text-2xl sm:text-3xl font-black tabular-nums mt-1.5 tracking-tight ${
                      netProfit >= 0
                        ? 'text-[#111111] dark:text-white'
                        : 'text-[#DC2626] dark:text-red-400'
                    }`}
                  >
                    {netProfit.toLocaleString()}
                    <span className="text-xs font-semibold text-[#777777] mr-1.5">ر.س</span>
                  </div>
                </div>
                <span
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                    netProfit >= 0
                      ? 'bg-[#ECFDF5] dark:bg-emerald-500/15 border-[#D1FAE5] dark:border-emerald-400/20 text-[#16A34A] dark:text-emerald-400'
                      : 'bg-[#FFF1F2] dark:bg-red-500/15 border-[#FFE4E6] dark:border-red-400/20 text-[#DC2626] dark:text-red-400'
                  }`}
                >
                  <Wallet size={20} />
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-[#777777] dark:text-slate-400 tabular-nums">
                    المصروفات: {stats.expenses.toLocaleString()} ر.س
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full font-bold tabular-nums shrink-0 ${
                      netProfit >= 0
                        ? 'bg-[#ECFDF5] dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400'
                        : 'bg-[#FFF1F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                    }`}
                  >
                    {netProfit >= 0 ? 'فائض' : 'عجز'}
                  </span>
                </div>

                <SegmentedProgress
                  percent={Math.min(100, Math.abs(profitMarginPct))}
                  segments={12}
                  tone={netProfit >= 0 ? 'green' : 'red'}
                  size="sm"
                  label={netProfit >= 0 ? 'هامش الفائض' : 'نسبة العجز'}
                  valueLabel={`${profitMarginPct > 0 ? '+' : ''}${profitMarginPct}%`}
                />
              </div>
            </button>

            {/* KPI 3: Registered Products & Stock Availability Health */}
            <button
              type="button"
              onClick={() => switchToTab('products')}
              className={`${MUSE_KPI_CARD} p-5 sm:p-6 text-right group flex flex-col justify-between gap-4`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#777777] dark:text-slate-400">
                    المنتجات المسجلة
                  </span>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums text-[#111111] dark:text-white mt-1.5 tracking-tight">
                    {products.length.toLocaleString()}
                    <span className="text-xs font-semibold text-[#777777] mr-1.5">صنف</span>
                  </div>
                </div>
                <span className="w-11 h-11 rounded-2xl bg-[#ECFDF5] dark:bg-emerald-500/15 border border-[#D1FAE5] dark:border-emerald-400/20 text-[#059669] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Package size={20} />
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span
                    className={`tabular-nums ${
                      lowStockAlerts.length > 0
                        ? 'text-[#DC2626] dark:text-red-400'
                        : 'text-[#16A34A] dark:text-emerald-400'
                    }`}
                  >
                    {lowStockAlerts.length > 0
                      ? `نقص في ${lowStockAlerts.length.toLocaleString()} صنف`
                      : `المخزون متوفر بالكامل (${units.length} وحدة)`}
                  </span>
                  <ArrowUpLeft size={13} className="text-[#111111] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>

                <SegmentedProgress
                  percent={stockHealthPct}
                  segments={12}
                  tone={lowStockAlerts.length === 0 ? 'green' : stockHealthPct < 75 ? 'red' : 'blue'}
                  size="sm"
                  label="جاهزية توفر المخزون"
                  valueLabel={`${stockHealthPct}%`}
                />
              </div>
            </button>

            {/* KPI 4: Inventory Lists & Expiry Health */}
            <button
              type="button"
              onClick={() => switchToTab('list')}
              className={`${MUSE_KPI_CARD} p-5 sm:p-6 text-right group flex flex-col justify-between gap-4`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#777777] dark:text-slate-400">
                    سجلات الجرد والصلاحية
                  </span>
                  <div className="text-2xl sm:text-3xl font-black tabular-nums text-[#111111] dark:text-white mt-1.5 tracking-tight">
                    {stats.lists.toLocaleString()}
                    <span className="text-xs font-semibold text-[#777777] mr-1.5">مستند</span>
                  </div>
                </div>
                <span
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                    expiredCount > 0
                      ? 'bg-[#FFF1F2] dark:bg-red-500/15 border-[#FFE4E6] dark:border-red-400/20 text-[#DC2626] dark:text-red-400'
                      : 'bg-[#FFF4ED] dark:bg-orange-500/15 border-[#FFEDD5] dark:border-orange-400/20 text-[#EA580C] dark:text-orange-400'
                  }`}
                >
                  <FileText size={20} />
                </span>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span
                    className={`tabular-nums ${
                      expiryAlerts.length > 0
                        ? 'text-[#DC2626] dark:text-red-400'
                        : 'text-[#16A34A] dark:text-emerald-400'
                    }`}
                  >
                    {expiryAlerts.length > 0
                      ? `${expiryAlerts.length} تنبيه (${expiredCount} منتهي · ${nearExpiryCount} قريب)`
                      : 'لا توجد تنبيهات صلاحية'}
                  </span>
                  <ArrowUpLeft size={13} className="text-[#111111] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>

                <SegmentedProgress
                  percent={expirySafePct}
                  segments={12}
                  tone={expiredCount > 0 ? 'red' : expiryAlerts.length === 0 ? 'green' : 'blue'}
                  size="sm"
                  label="نسبة الأصناف السليمة"
                  valueLabel={`${expirySafePct}%`}
                />
              </div>
            </button>
          </div>

          {/* QUICK ACTIONS STRIP */}
          <div className={`${V2_CARD} p-3`}>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {[
                { label: 'نقطة البيع', icon: ShoppingBag, action: 'pos', tileBg: 'bg-[#FFF4ED] text-[#EA580C]' },
                { label: 'جرد جديد', icon: Plus, action: 'list', tileBg: 'bg-[#ECFDF5] text-[#059669]' },
                { label: 'استوديو الشاشات', icon: Monitor, action: 'price_groups', tileBg: 'bg-[#EEF4FF] text-[#2563EB]' },
                { label: 'المصروفات', icon: TrendingDown, action: 'expenses', tileBg: 'bg-[#FFF1F2] text-[#E11D48]' },
                { label: 'ملصقات الباركود', icon: Printer, action: 'price_tags', tileBg: 'bg-[#FFFBEB] text-[#D97706]' },
                { label: 'التقارير', icon: FileText, action: 'reports_center', tileBg: 'bg-[#EEF2FF] text-[#4338CA]' },
              ].map(item => (
                <button
                  key={item.action}
                  type="button"
                  onClick={() => switchToTab(item.action)}
                  className="flex items-center justify-center gap-2.5 px-3 py-2.5 rounded-2xl bg-[#F7F7FA] dark:bg-white/5 hover:bg-[#111111] text-[#111111] dark:text-slate-200 hover:text-white border border-[#EEEEEE] dark:border-white/8 hover:border-[#111111] text-xs font-bold transition-all whitespace-nowrap shrink-0 group"
                >
                  <span className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors group-hover:bg-white/15 group-hover:text-white ${item.tileBg}`}>
                    <item.icon size={14} />
                  </span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* EXPIRY ALERTS TABLE */}
          {expiryAlerts.length > 0 && (
            <div className={`${V2_CARD} overflow-hidden`}>
              <div className="px-5 sm:px-6 py-4 border-b border-[#EEEEEE] dark:border-white/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#FFF1F2] dark:bg-red-500/15 border border-[#FFE4E6] dark:border-red-400/20 text-[#DC2626] dark:text-red-400 flex items-center justify-center shrink-0">
                    <AlertTriangle size={18} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-black text-sm sm:text-base text-[#111111] dark:text-white">
                        تنبيهات صلاحية المنتجات
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-red-500/15 text-xs font-black text-[#DC2626] dark:text-red-400 tabular-nums">
                        {filteredExpiryAlerts.length} تنبيه
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#777777] dark:text-slate-400 mt-0.5">
                      اضغط على أي صف للانتقال مباشرة إلى سطر الصنف في قائمة الجرد
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="flex p-1 bg-[#F4F4F6] dark:bg-white/8 rounded-full text-xs font-bold border border-[#EEEEEE] dark:border-white/10">
                    {[
                      { id: '7' as const, label: '7 أيام' },
                      { id: '30' as const, label: '30 يوم' },
                      { id: '60' as const, label: '60 يوم' },
                      { id: 'all' as const, label: 'الكل' },
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setExpiryFilter(tab.id);
                          setExpiryMonthFilter('all');
                        }}
                        className={`px-3 py-1 rounded-full transition-colors whitespace-nowrap shrink-0 ${
                          expiryMonthFilter === 'all' && expiryFilter === tab.id
                            ? 'bg-[#111111] text-white font-bold'
                            : 'text-[#777777] dark:text-slate-300 hover:text-[#111111] dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {availableExpiryMonths.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={expiryMonthFilter}
                        onChange={e => setExpiryMonthFilter(e.target.value)}
                        aria-label="تصفية حسب الشهر"
                        className={`px-3 py-1.5 rounded-full border text-xs font-bold outline-none transition-colors cursor-pointer ${
                          expiryMonthFilter !== 'all'
                            ? 'bg-[#111111] border-[#111111] text-white'
                            : 'bg-[#F4F4F6] dark:bg-[#25252B] border-[#EEEEEE] dark:border-white/12 text-[#111111] dark:text-slate-200'
                        }`}
                      >
                        <option value="all">كل الشهور</option>
                        {availableExpiryMonths.map(m => (
                          <option key={m.ym} value={m.ym}>
                            {m.label}
                          </option>
                        ))}
                      </select>

                      {expiryMonthFilter !== 'all' && filteredExpiryAlerts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const monthKeys = filteredExpiryAlerts.map(getAlertKey);
                            setSelectedAlertKeys(prev => Array.from(new Set([...prev, ...monthKeys])));
                          }}
                          className="px-3 py-1.5 rounded-full bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                        >
                          تحديد {availableExpiryMonths.find(m => m.ym === expiryMonthFilter)?.shortLabel || 'الشهر'} ({filteredExpiryAlerts.length})
                        </button>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowExtraColumns(!showExtraColumns)}
                    className={`px-3 py-1.5 rounded-full border text-xs font-bold whitespace-nowrap transition-colors ${
                      showExtraColumns
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'border-[#EEEEEE] dark:border-white/12 bg-[#F4F4F6] dark:bg-white/6 text-[#111111] dark:text-slate-300 hover:bg-[#EAEAEF] dark:hover:bg-white/10'
                    }`}
                  >
                    {showExtraColumns ? 'إخفاء الكميات' : 'عرض الكميات'}
                  </button>

                  <button
                    type="button"
                    onClick={
                      notificationPermission === 'granted'
                        ? testDesktopNotification
                        : requestNotificationPermission
                    }
                    className="p-2 rounded-full border border-[#EEEEEE] dark:border-white/12 bg-[#F4F4F6] dark:bg-white/6 text-[#555555] dark:text-slate-300 hover:bg-[#EAEAEF] dark:hover:bg-white/10 transition-colors"
                    title="إشعارات سطح المكتب"
                  >
                    {notificationPermission === 'granted' ? (
                      <BellRing size={15} className="text-[#16A34A] dark:text-emerald-400" />
                    ) : notificationPermission === 'denied' ? (
                      <BellOff size={15} className="text-[#DC2626]" />
                    ) : (
                      <Bell size={15} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintExpiry}
                    className="p-2 rounded-full border border-[#EEEEEE] dark:border-white/12 bg-[#F4F4F6] dark:bg-white/6 text-[#555555] dark:text-slate-300 hover:bg-[#EAEAEF] hover:text-[#111111] transition-colors"
                    title="طباعة التقرير"
                  >
                    <Printer size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyExpiry}
                    className="p-2 rounded-full border border-[#EEEEEE] dark:border-white/12 bg-[#F4F4F6] dark:bg-white/6 text-[#555555] dark:text-slate-300 hover:bg-[#EAEAEF] hover:text-[#111111] transition-colors"
                    title="نسخ"
                  >
                    <Copy size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={handleShareExpiry}
                    className="p-2 rounded-full border border-[#EEEEEE] dark:border-white/12 bg-[#F4F4F6] dark:bg-white/6 text-[#555555] dark:text-slate-300 hover:bg-[#EAEAEF] hover:text-[#111111] transition-colors"
                    title="مشاركة"
                  >
                    <Share2 size={15} />
                  </button>
                </div>
              </div>

              {selectedAlertKeys.length > 0 && (
                <div className="px-5 py-2.5 bg-[#FFF1F2] dark:bg-red-950/30 border-b border-[#FECDD3] dark:border-red-900/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#111111] dark:text-slate-100 tabular-nums">
                    تم تحديد <span className="font-black text-[#DC2626] dark:text-red-400">{selectedAlertKeys.length}</span> صف
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAlertKeys([]);
                        setLastSelectedAlertIdx(null);
                      }}
                      disabled={isBulkDismissing}
                      className="px-3 py-1 rounded-full border border-[#EEEEEE] dark:border-white/15 bg-white dark:bg-white/8 text-xs font-bold text-[#111111] dark:text-slate-200 hover:bg-[#F7F7FA] transition-colors"
                    >
                      إلغاء التحديد
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDismissAlerts}
                      disabled={isBulkDismissing}
                      className="px-3.5 py-1 rounded-full bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap"
                    >
                      {isBulkDismissing ? 'جاري التجاهل...' : `تجاهل المحدد (${selectedAlertKeys.length})`}
                    </button>
                  </div>
                </div>
              )}

              {filteredExpiryAlerts.length === 0 ? (
                <div className="p-8 text-center text-[#777777] dark:text-slate-400 font-semibold flex flex-col items-center justify-center gap-2">
                  <CheckCircle className="text-[#16A34A]" size={28} />
                  <span className="text-xs">لا توجد منتجات منتهية أو قريبة من الانتهاء ضمن هذه المدة.</span>
                </div>
              ) : (
                <div className="max-h-[270px] overflow-auto custom-scrollbar">
                  <table className="w-full text-right text-xs min-w-[640px]">
                    <thead className="text-[#777777] dark:text-slate-400 font-bold sticky top-0 bg-[#F7F7FA] dark:bg-[#222228] border-b border-[#EEEEEE] dark:border-white/10 z-10">
                      <tr>
                        <th className="px-3 py-3 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={
                              filteredExpiryAlerts.length > 0 &&
                              filteredExpiryAlerts.every(a => selectedAlertKeys.includes(getAlertKey(a)))
                            }
                            onChange={toggleSelectAllVisibleAlerts}
                            aria-label="تحديد الكل"
                            title="تحديد أو إلغاء تحديد جميع الصفوف الظاهرة"
                            className="w-4 h-4 rounded border-slate-300 dark:border-white/25 accent-[#111111] cursor-pointer align-middle"
                          />
                        </th>
                        <th className="px-4 py-3">الكود</th>
                        <th className="px-4 py-3">اسم المنتج</th>
                        {showExtraColumns && <th className="px-4 py-3">الكراتين</th>}
                        {showExtraColumns && <th className="px-4 py-3">الكمية</th>}
                        {showExtraColumns && <th className="px-4 py-3">الوحدة</th>}
                        <th className="px-4 py-3">تاريخ الانتهاء</th>
                        <th className="px-4 py-3">الحالة</th>
                        <th className="px-4 py-3 text-center">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F2F2F5] dark:divide-white/6">
                      {filteredExpiryAlerts.map((alert, idx) => {
                        const rowKey = getAlertKey(alert);
                        const isRowSelected = selectedAlertKeys.includes(rowKey);
                        return (
                          <tr
                            key={`${rowKey}-${idx}`}
                            onClick={() => onNavigateToList?.(alert.listId, alert.rowId)}
                            className={`transition-colors cursor-pointer ${
                              isRowSelected
                                ? 'bg-[#FFF1F2] dark:bg-red-950/25 hover:bg-[#FFE4E6]'
                                : 'hover:bg-[#FAFAFC] dark:hover:bg-white/5'
                            }`}
                          >
                            <td
                              className="px-3 py-2.5 text-center"
                              onClick={e => toggleSelectAlert(e, idx, alert)}
                            >
                              <input
                                type="checkbox"
                                checked={isRowSelected}
                                onChange={() => {}}
                                aria-label={`تحديد ${alert.productName}`}
                                className="w-4 h-4 rounded border-slate-300 dark:border-white/25 accent-[#111111] cursor-pointer align-middle"
                              />
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[#777777] dark:text-slate-400 tabular-nums">
                              {alert.productCode || '-'}
                            </td>
                            <td className="px-4 py-2.5 font-bold text-[#111111] dark:text-slate-100">
                              {alert.productName}
                            </td>
                            {showExtraColumns && (
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {alert.cartonQty || '-'}
                              </td>
                            )}
                            {showExtraColumns && (
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {alert.qty || '-'}
                              </td>
                            )}
                            {showExtraColumns && (
                              <td className="px-4 py-2.5 text-slate-500 dark:text-slate-400">
                                {units.find(u => u.id === alert.unitId)?.name || '-'}
                              </td>
                            )}
                            <td className="px-4 py-2.5 font-mono font-bold text-red-600 dark:text-red-400 tabular-nums">
                              {alert.expiryDate}
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums ${
                                  alert.daysLeft <= 0
                                    ? 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400'
                                    : alert.daysLeft <= 30
                                    ? 'bg-red-50/70 dark:bg-red-500/10 text-red-600 dark:text-red-400'
                                    : 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                }`}
                              >
                                {alert.daysLeft <= 0 ? 'منتهي الصلاحية' : `باقي ${alert.daysLeft} يوم`}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center" onClick={e => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={e => handleDismissAlert(e, alert)}
                                disabled={isUpdatingAlert === (alert.rowId || alert.productCode) || isBulkDismissing}
                                className="text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 px-2.5 py-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                              >
                                تجاهل
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* BALANCED 2-COLUMN WORKSPACE SPLIT */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Primary Analytics & Inventory Operations (8 cols) */}
            <div className="lg:col-span-8 space-y-5">
              {/* 7-Day Sales Curve */}
              <div className={`${V2_CARD} p-5 sm:p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-2xl bg-[#EEF4FF] dark:bg-blue-500/15 border border-[#DCE8FF] dark:border-blue-400/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                      <TrendingUp size={18} />
                    </span>
                    <div>
                      <h3 className="font-black text-sm sm:text-base text-[#111111] dark:text-white">
                        منحنى المبيعات (آخر 7 أيام)
                      </h3>
                      <p className="text-[11px] font-medium text-[#777777] dark:text-slate-400 mt-0.5 tabular-nums">
                        إجمالي الأسبوع: <span className="text-[#111111] dark:text-white font-black">{weekSalesTotal.toLocaleString()} ر.س</span>
                      </p>
                    </div>
                  </div>

                  {hoveredDayIdx !== null && chartData[hoveredDayIdx] ? (
                    <div className="px-3 py-1.5 rounded-full bg-[#F4F4F6] dark:bg-white/10 border border-[#EEEEEE] dark:border-white/15 text-xs font-bold text-[#111111] dark:text-white tabular-nums">
                      {new Date(chartData[hoveredDayIdx].day).toLocaleDateString('ar-SA', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'short',
                      })}{' '}
                      — {chartData[hoveredDayIdx].total.toLocaleString()} ر.س (
                      {chartData[hoveredDayIdx].count} فاتورة)
                    </div>
                  ) : (
                    <div
                      className={`px-3 py-1.5 rounded-full text-xs font-bold tabular-nums flex items-center gap-1 ${
                        dailyDiff > 0
                          ? 'bg-[#ECFDF5] dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400'
                          : dailyDiff < 0
                          ? 'bg-[#FFF1F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                          : 'bg-[#F4F4F6] dark:bg-white/8 text-[#777777] dark:text-slate-300'
                      }`}
                    >
                      {dailyDiff > 0 ? (
                        <>
                          <ArrowUpRight size={14} />
                          <span>زيادة عن الأمس +{dailyDiff.toLocaleString()} ر.س</span>
                        </>
                      ) : dailyDiff < 0 ? (
                        <>
                          <ArrowDownRight size={14} />
                          <span>انخفاض عن الأمس {dailyDiff.toLocaleString()} ر.س</span>
                        </>
                      ) : (
                        <span>اليوم: {todayBucket.total.toLocaleString()} ر.س</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="h-52 relative px-2">
                  {/* Subtle neutral guide lines */}
                  <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                    <div className="border-b border-dashed border-[#EEEEEE] dark:border-white/10" />
                    <div className="border-b border-dashed border-[#EEEEEE] dark:border-white/10" />
                    <div className="border-b border-dashed border-[#EEEEEE] dark:border-white/10" />
                  </div>

                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full overflow-visible relative z-10">
                    <defs>
                      <linearGradient id="dashSalesGradV2" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#111111" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#111111" stopOpacity="0.01" />
                      </linearGradient>
                    </defs>
                    <path
                      d={`M0,100 ${points.split(' ').map(p => 'L' + p).join(' ')} L100,100 Z`}
                      fill="url(#dashSalesGradV2)"
                    />
                    <polyline
                      points={points}
                      fill="none"
                      stroke="#111111"
                      strokeWidth="2.6"
                      vectorEffect="non-scaling-stroke"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {chartData.map((d, i) => (
                      <circle
                        key={d.day}
                        cx={`${(i / 6) * 100}`}
                        cy={`${100 - (d.total / maxVal) * 85}`}
                        r={hoveredDayIdx === i ? '6' : '4'}
                        fill="#ffffff"
                        stroke="#111111"
                        strokeWidth="2.6"
                        vectorEffect="non-scaling-stroke"
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDayIdx(i)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                      />
                    ))}
                  </svg>
                </div>

                <div className="grid grid-cols-7 gap-1.5 mt-4 pt-3.5 border-t border-[#EEEEEE] dark:border-white/10 text-[11px]">
                  {chartData.map((d, idx) => (
                    <button
                      key={d.day}
                      type="button"
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      className={`text-center py-1.5 px-1 rounded-xl transition-colors ${
                        hoveredDayIdx === idx
                          ? 'bg-[#111111] text-white'
                          : 'hover:bg-[#F7F7FA] dark:hover:bg-white/6'
                      }`}
                    >
                      <div className={`font-semibold ${hoveredDayIdx === idx ? 'text-white/75' : 'text-[#777777] dark:text-slate-400'}`}>
                        {new Date(d.day).toLocaleDateString('ar-SA', { weekday: 'short' })}
                      </div>
                      <div className={`font-mono font-black tabular-nums mt-0.5 ${hoveredDayIdx === idx ? 'text-white' : 'text-[#111111] dark:text-slate-100'}`}>
                        {d.total > 0 ? d.total.toLocaleString() : '-'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Operational Lists Pair: Low Stock + Recent Inventory Lists */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Low Stock List with Segmented Deficit Bars */}
                <div className={`${V2_CARD} p-5 flex flex-col`}>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                          lowStockAlerts.length > 0
                            ? 'bg-[#FFF1F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                            : 'bg-[#ECFDF5] dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400'
                        }`}
                      >
                        {lowStockAlerts.length > 0 ? <AlertTriangle size={16} /> : <CheckCircle size={16} />}
                      </span>
                      <h3 className="font-black text-sm text-[#111111] dark:text-white">
                        نواقص المخزون
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchToTab('products')}
                      className="text-[11px] font-bold text-[#777777] hover:text-[#111111] dark:text-slate-300 transition-colors"
                    >
                      إدارة المنتجات
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar flex-1">
                    {lowStockAlerts.length === 0 ? (
                      <div className="text-center py-10 text-[#16A34A] dark:text-emerald-400 text-xs flex flex-col items-center gap-2">
                        <CheckCircle size={26} />
                        <span className="font-bold">جميع المنتجات متوفرة بكميات جيدة</span>
                      </div>
                    ) : (
                      lowStockAlerts.slice(0, 8).map(p => {
                        const threshold = Math.max(1, p.lowStockThreshold ?? 5);
                        const stockVal = Math.max(0, p.stock || 0);
                        const ratioPct = Math.min(100, Math.round((stockVal / threshold) * 100));
                        return (
                          <div
                            key={p.id}
                            onClick={() => switchToTab('products')}
                            className="p-3 rounded-2xl bg-[#F7F7FA] dark:bg-white/5 hover:bg-[#FFF1F2]/70 dark:hover:bg-red-500/10 border border-[#EEEEEE] dark:border-white/8 cursor-pointer transition-colors space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-xs text-[#111111] dark:text-slate-100 truncate">
                                  {p.name}
                                </div>
                                <div className="text-[10.5px] text-[#777777] dark:text-slate-400 font-mono tabular-nums">
                                  {p.code} · الحد الأدنى {threshold}
                                </div>
                              </div>
                              <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] dark:bg-red-500/15 text-xs font-black font-mono tabular-nums text-[#DC2626] dark:text-red-400 shrink-0">
                                {stockVal} متبقي
                              </span>
                            </div>
                            <SegmentedProgress
                              percent={ratioPct}
                              segments={8}
                              tone="red"
                              size="xs"
                              valueLabel={`${ratioPct}%`}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Recent Inventory & Receipt Lists */}
                <div className={`${V2_CARD} p-5 flex flex-col`}>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-2xl bg-[#EEF4FF] dark:bg-blue-500/15 text-[#2563EB] dark:text-blue-400 flex items-center justify-center shrink-0">
                        <FileText size={16} />
                      </span>
                      <h3 className="font-black text-sm text-[#111111] dark:text-white">
                        أحدث قوائم الجرد
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => switchToTab('list')}
                      className="text-[11px] font-bold text-[#777777] hover:text-[#111111] dark:text-slate-300 transition-colors"
                    >
                      جرد جديد
                    </button>
                  </div>

                  <div className="space-y-2.5 max-h-72 overflow-y-auto custom-scrollbar flex-1">
                    {recentLists.length === 0 ? (
                      <div className="text-center py-10 text-[#777777] dark:text-slate-400 text-xs flex flex-col items-center gap-3">
                        <FileText size={24} className="text-[#CCCCCC] dark:text-slate-600" />
                        <span className="font-bold">لا توجد قوائم جرد محفوظة بعد</span>
                        <button
                          type="button"
                          onClick={() => switchToTab('list')}
                          className="px-4 py-2 rounded-full bg-[#111111] hover:bg-[#262626] text-white text-xs font-bold transition-colors"
                        >
                          إنشاء أول قائمة جرد
                        </button>
                      </div>
                    ) : (
                      recentLists.map(list => (
                        <div
                          key={list.id}
                          onClick={() => onNavigateToList?.(list.id)}
                          className="flex items-center justify-between gap-3 py-2.5 px-3.5 rounded-2xl bg-[#F7F7FA] dark:bg-white/5 hover:bg-[#F0F0F5] dark:hover:bg-white/10 border border-[#EEEEEE] dark:border-white/8 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-[#111111] dark:text-slate-100 truncate">
                              {list.name || 'قائمة جرد'}
                            </div>
                            <div className="text-[11px] text-[#777777] dark:text-slate-400 flex items-center gap-1.5 tabular-nums mt-0.5">
                              <Calendar size={11} className="text-[#777777]" />
                              <span>{list.date}</span>
                              <span>·</span>
                              <span>{list.type === 'receipt' ? 'استلام' : 'جرد'}</span>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/10 text-xs font-black font-mono tabular-nums text-[#111111] dark:text-slate-200 shrink-0">
                            {list.rows?.length || 0} صنف
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Side Column: POS Launch, Shift Cash & Rankings (4 cols) */}
            <div className="lg:col-span-4 space-y-5">
              {/* POS Launch & Active Shift Card */}
              <div className={`${V2_CARD} p-6 flex flex-col justify-between gap-5 relative overflow-hidden`}>
                <div className="relative">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF4ED] border border-[#FFEDD5] text-[#EA580C] flex items-center justify-center">
                      <Zap size={20} />
                    </div>
                    {currentShift ? (
                      <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] dark:bg-emerald-500/15 text-[11px] font-bold text-[#16A34A] dark:text-emerald-400 tabular-nums">
                        مفتوحة · {new Date(currentShift.startTime).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-[#F4F4F6] dark:bg-white/8 text-[11px] font-bold text-[#777777] dark:text-slate-300">
                        جاهز للعمل
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-black text-[#111111] dark:text-white mb-1">
                    نقطة البيع والكاشير
                  </h3>
                  <p className="text-[#777777] dark:text-slate-400 text-xs font-medium leading-relaxed">
                    ابدأ إصدار الفواتير ومراجعة الدرج النقدي بسرعة وسلاسة.
                  </p>
                </div>

                {currentShift && (
                  <div className="relative pt-3.5 border-t border-[#EEEEEE] dark:border-white/10 space-y-3 text-xs">
                    <div className="flex items-center justify-between bg-[#F7F7FA] dark:bg-white/5 px-3.5 py-2.5 rounded-2xl border border-[#EEEEEE] dark:border-white/8">
                      <span className="text-[#777777] dark:text-slate-300 font-semibold">الرصيد المتوقع بالدرج</span>
                      <span
                        className={`font-mono font-black tabular-nums ${
                          expectedDrawer >= 0
                            ? 'text-[#16A34A] dark:text-emerald-400'
                            : 'text-[#DC2626] dark:text-red-400'
                        }`}
                      >
                        {expectedDrawer.toLocaleString()} ر.س
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCashDrawerAction('deposit');
                          setCashDrawerAmount('');
                          setShowCashDrawerModal(true);
                        }}
                        className="py-2 px-3 rounded-xl bg-[#ECFDF5] dark:bg-emerald-500/15 hover:bg-emerald-100 border border-[#D1FAE5] dark:border-emerald-500/30 text-[#16A34A] dark:text-emerald-400 font-bold text-xs transition-colors"
                      >
                        + إيداع نقدي
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCashDrawerAction('withdraw');
                          setCashDrawerAmount('');
                          setShowCashDrawerModal(true);
                        }}
                        className="py-2 px-3 rounded-xl bg-[#FFF1F2] dark:bg-red-500/15 hover:bg-red-100 border border-[#FECDD3] dark:border-red-500/30 text-[#DC2626] dark:text-red-400 font-bold text-xs transition-colors"
                      >
                        - سحب نقدي
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => switchToTab('pos')}
                  className="relative w-full py-3 bg-[#111111] hover:bg-[#262626] text-white rounded-full font-bold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ShoppingBag size={16} />
                  <span>فتح الكاشير</span>
                </button>
              </div>

              {/* Recent Transactions */}
              <div className={`${V2_CARD} p-5`}>
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-black text-[#111111] dark:text-white text-sm flex items-center gap-2">
                    <span className="w-8 h-8 rounded-2xl bg-[#F4F4F6] dark:bg-white/10 text-[#111111] dark:text-white flex items-center justify-center">
                      <Clock size={14} />
                    </span>
                    <span>آخر العمليات</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => switchToTab('reports_center')}
                    className="text-[11px] font-bold text-[#777777] hover:text-[#111111] dark:text-slate-300 transition-colors"
                  >
                    السجل الكامل
                  </button>
                </div>

                <div className="space-y-2">
                  {salesData.slice(0, 5).map(sale => {
                    const val = sale.totalAmount ?? sale.amount ?? 0;
                    return (
                      <div
                        key={sale.id}
                        className="flex justify-between items-center py-2.5 px-3 bg-[#F7F7FA] dark:bg-white/5 border border-[#EEEEEE] dark:border-white/6 rounded-2xl"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#111111] dark:text-slate-100 text-xs truncate">
                            {sale.customerName || 'مبيعات عامة'}
                          </div>
                          <div className="text-[10px] text-[#777777] dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {sale.date?.split('T')[0]}
                          </div>
                        </div>
                        <div
                          className={`px-2.5 py-0.5 rounded-full font-black font-mono text-xs tabular-nums shrink-0 ${
                            val >= 0
                              ? 'bg-[#ECFDF5] dark:bg-emerald-500/15 text-[#16A34A] dark:text-emerald-400'
                              : 'bg-[#FFF1F2] dark:bg-red-500/15 text-[#DC2626] dark:text-red-400'
                          }`}
                        >
                          {val >= 0 ? `+${val.toLocaleString()}` : val.toLocaleString()} ر.س
                        </div>
                      </div>
                    );
                  })}
                  {salesData.length === 0 && (
                    <div className="text-center text-[#777777] text-xs py-6 font-semibold">
                      لا توجد عمليات مسجلة بعد
                    </div>
                  )}
                </div>
              </div>

              {/* Unified Rankings Card: Top Products / Top Customers with Segmented Share Bars */}
              <div className={`${V2_CARD} p-5`}>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="font-black text-sm text-[#111111] dark:text-white flex items-center gap-2">
                    <span className="w-8 h-8 rounded-2xl bg-[#FFFBEB] dark:bg-amber-500/15 text-[#D97706] dark:text-amber-400 flex items-center justify-center">
                      <Crown size={14} />
                    </span>
                    <span>الأعلى أداءً</span>
                  </h3>
                  <div className="flex p-0.5 bg-[#F4F4F6] dark:bg-white/8 border border-[#EEEEEE] dark:border-white/10 rounded-full text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setRankingTab('products')}
                      className={`px-3 py-1 rounded-full transition-colors whitespace-nowrap ${
                        rankingTab === 'products'
                          ? 'bg-[#111111] text-white'
                          : 'text-[#777777] dark:text-slate-300'
                      }`}
                    >
                      المنتجات
                    </button>
                    <button
                      type="button"
                      onClick={() => setRankingTab('customers')}
                      className={`px-3 py-1 rounded-full transition-colors whitespace-nowrap ${
                        rankingTab === 'customers'
                          ? 'bg-[#111111] text-white'
                          : 'text-[#777777] dark:text-slate-300'
                      }`}
                    >
                      العملاء
                    </button>
                  </div>
                </div>

                {rankingTab === 'products' ? (
                  <div className="space-y-2.5">
                    {topProducts.length === 0 ? (
                      <div className="text-center text-[#777777] text-xs py-6 font-semibold">
                        لا توجد بيانات مبيعات منتجات كافية
                      </div>
                    ) : (
                      topProducts.map((p, idx) => {
                        const sharePct =
                          topProductsTotal > 0 ? Math.round((p.total / topProductsTotal) * 100) : 0;
                        return (
                          <div
                            key={p.id}
                            className="p-3 rounded-2xl bg-[#F7F7FA] dark:bg-white/5 border border-[#EEEEEE] dark:border-white/6 space-y-2"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/10 text-[#111111] dark:text-white text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-xs text-[#111111] dark:text-slate-100 truncate">
                                    {p.name}
                                  </div>
                                  <div className="text-[10px] text-[#777777] dark:text-slate-400 font-mono tabular-nums">
                                    {p.count} قطعة مباعة
                                  </div>
                                </div>
                              </div>
                              <span className="font-black text-xs font-mono tabular-nums text-[#111111] dark:text-white shrink-0">
                                {p.total.toLocaleString()} ر.س
                              </span>
                            </div>
                            <SegmentedProgress
                              percent={sharePct}
                              segments={10}
                              tone="blue"
                              size="xs"
                              valueLabel={`${sharePct}%`}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {topCustomers.length === 0 ? (
                      <div className="text-center text-[#777777] text-xs py-6 font-semibold">
                        لا توجد مبيعات مرتبطة بعملاء بعد
                      </div>
                    ) : (
                      topCustomers.map((c, idx) => {
                        const sharePct =
                          topCustomersTotal > 0 ? Math.round((c.total / topCustomersTotal) * 100) : 0;
                        return (
                          <div
                            key={c.id}
                            className="p-3 rounded-2xl bg-[#F7F7FA] dark:bg-white/5 border border-[#EEEEEE] dark:border-white/6 space-y-2"
                          >
                            <div className="flex justify-between items-center gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-full bg-white dark:bg-white/10 border border-[#EEEEEE] dark:border-white/10 text-[#111111] dark:text-white text-[11px] font-black flex items-center justify-center shrink-0 tabular-nums">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-bold text-xs text-[#111111] dark:text-slate-100 truncate">
                                    {c.name}
                                  </div>
                                  <div className="text-[10px] text-[#777777] dark:text-slate-400 font-mono tabular-nums">
                                    {c.count} عملية شراء
                                  </div>
                                </div>
                              </div>
                              <span className="font-black text-xs font-mono tabular-nums text-[#111111] dark:text-white shrink-0">
                                {c.total.toLocaleString()} ر.س
                              </span>
                            </div>
                            <SegmentedProgress
                              percent={sharePct}
                              segments={10}
                              tone="blue"
                              size="xs"
                              valueLabel={`${sharePct}%`}
                            />
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Shift Modal */}
      {showShiftModal && (
        <div
          className="fixed inset-0 bg-black/35 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setShowShiftModal(false)}
        >
          <div
            className="bg-white dark:bg-[#1A1A1E] w-full max-w-md rounded-[24px] shadow-2xl border border-[#EEEEEE] dark:border-white/12 overflow-hidden flex flex-col text-[#111111] dark:text-slate-100"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 bg-[#F7F7FA] dark:bg-[#222228] border-b border-[#EEEEEE] dark:border-white/10 flex justify-between items-center">
              <h3 className="font-black text-sm flex items-center gap-2">
                {currentShift ? (
                  <LogOut size={18} className="text-[#DC2626]" />
                ) : (
                  <LogIn size={18} className="text-[#111111] dark:text-white" />
                )}
                {currentShift ? 'إغلاق الوردية الحالية' : 'بدء وردية جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
                className="text-[#777777] hover:text-[#111111] dark:hover:text-white p-1.5 rounded-full hover:bg-[#EAEAEF] dark:hover:bg-white/10 transition-colors"
              >
                <X size={17} />
              </button>
            </div>
            <div className="p-6">
              <label className="block text-xs font-bold text-[#111111] dark:text-slate-300 mb-2">
                {currentShift ? 'المبلغ النقدي في الدرج عند الإغلاق:' : 'المبلغ النقدي الافتتاحي:'}
              </label>
              <input
                type="number"
                value={shiftAmount}
                onChange={e => setShiftAmount(e.target.value)}
                className="w-full p-3 bg-[#F4F4F6] dark:bg-[#111113] border border-[#EEEEEE] dark:border-white/15 rounded-2xl focus:outline-none focus:border-[#111111] focus:bg-white mb-6 text-xl font-mono text-center tabular-nums"
                placeholder="0.00"
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') confirmShiftAction();
                }}
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(false)}
                  className="flex-1 py-2.5 px-4 bg-[#F4F4F6] dark:bg-white/10 text-[#111111] dark:text-slate-200 rounded-full font-bold text-xs hover:bg-[#EAEAEF] dark:hover:bg-white/15 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={confirmShiftAction}
                  className={`flex-1 py-2.5 px-4 text-white rounded-full font-bold text-xs transition-colors ${
                    currentShift ? 'bg-[#DC2626] hover:bg-red-700' : 'bg-[#111111] hover:bg-[#262626]'
                  }`}
                >
                  تأكيد
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cash Drawer Modal */}
      {showCashDrawerModal && (
        <div
          className="fixed inset-0 bg-black/35 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          onClick={() => setShowCashDrawerModal(false)}
        >
          <div
            className="bg-white dark:bg-[#1A1A1E] w-full max-w-md rounded-[24px] shadow-2xl border border-[#EEEEEE] dark:border-white/12 overflow-hidden flex flex-col text-[#111111] dark:text-slate-100"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 bg-[#F7F7FA] dark:bg-[#222228] border-b border-[#EEEEEE] dark:border-white/10 flex justify-between items-center">
              <h3 className="font-black text-sm flex items-center gap-2">
                <Wallet
                  size={18}
                  className={cashDrawerAction === 'deposit' ? 'text-[#16A34A]' : 'text-[#DC2626]'}
                />
                {cashDrawerAction === 'deposit' ? 'إيداع نقدي (نثريات واردة)' : 'سحب نقدي (نثريات صادرة)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCashDrawerModal(false)}
                className="text-[#777777] hover:text-[#111111] dark:hover:text-white p-1.5 rounded-full hover:bg-[#EAEAEF] dark:hover:bg-white/10 transition-colors"
              >
                <X size={17} />
              </button>
            </div>
            <div className="p-6">
              <label className="block text-xs font-bold text-[#111111] dark:text-slate-300 mb-2">
                المبلغ:
              </label>
              <input
                type="number"
                value={cashDrawerAmount}
                onChange={e => setCashDrawerAmount(e.target.value)}
                className="w-full p-3 bg-[#F4F4F6] dark:bg-[#111113] border border-[#EEEEEE] dark:border-white/15 rounded-2xl focus:outline-none focus:border-[#111111] focus:bg-white mb-6 text-xl font-mono text-center tabular-nums"
                placeholder="0.00"
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') confirmCashDrawerAction();
                }}
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowCashDrawerModal(false)}
                  className="flex-1 py-2.5 px-4 bg-[#F4F4F6] dark:bg-white/10 text-[#111111] dark:text-slate-200 rounded-full font-bold text-xs hover:bg-[#EAEAEF] dark:hover:bg-white/15 transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={confirmCashDrawerAction}
                  className={`flex-1 py-2.5 px-4 text-white rounded-full font-bold text-xs transition-colors ${
                    cashDrawerAction === 'deposit'
                      ? 'bg-[#16A34A] hover:bg-emerald-700'
                      : 'bg-[#DC2626] hover:bg-red-700'
                  }`}
                >
                  تأكيد
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
