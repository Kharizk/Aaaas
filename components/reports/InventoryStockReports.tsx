import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import { DailySales, Product, PurchaseOrder, SavedList, Supplier, Unit } from '../../types';
import { ReportLayout } from '../ReportLayout';
import { useReportPrintSettings } from '../ReportPrintContext';
import { db } from '../../services/supabase';
import { useNotification, useConfirm } from '../Notifications';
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
  Printer,
  FileSpreadsheet,
  Search,
  Package,
  ClipboardList,
  AlertTriangle,
  TrendingDown,
  Trash2,
  Settings,
} from 'lucide-react';

// Shared live stock calculator from Inventory Lists, Purchase Orders, and Sales
const useComputedStockMap = (
  products: Product[],
  lists: SavedList[],
  sales: DailySales[],
  purchaseOrders: PurchaseOrder[]
) => {
  return useMemo(() => {
    const stockMap = new Map<string, Decimal>();
    products.forEach((p) => stockMap.set(p.id, new Decimal(0)));

    const codeToId = new Map<string, string>();
    products.forEach((p) => {
      if (p.code) codeToId.set(p.code, p.id);
    });

    lists.forEach((list) => {
      if (Array.isArray(list.rows)) {
        list.rows.forEach((row) => {
          const pId = codeToId.get(row.code);
          if (pId) {
            stockMap.set(pId, (stockMap.get(pId) || new Decimal(0)).plus(toDec(row.qty)));
          }
        });
      }
    });

    purchaseOrders.forEach((po) => {
      if (po.status === 'received' && Array.isArray(po.items)) {
        po.items.forEach((item) => {
          stockMap.set(
            item.productId,
            (stockMap.get(item.productId) || new Decimal(0)).plus(toDec(item.quantity))
          );
        });
      }
    });

    sales.forEach((sale) => {
      if (Array.isArray(sale.cart)) {
        const isRet = isReturnTxn(sale);
        sale.cart.forEach((item) => {
          const qty = toDec(item.quantity);
          const cur = stockMap.get(item.productId) || new Decimal(0);
          stockMap.set(item.productId, isRet ? cur.plus(qty) : cur.minus(qty));
        });
      }
    });

    // If a product has explicit stock field and zero movement from lists/POs, keep computed or fallback cleanly
    products.forEach((p) => {
      const computed = stockMap.get(p.id) || new Decimal(0);
      if (computed.isZero() && typeof p.stock === 'number' && p.stock !== 0) {
        stockMap.set(p.id, toDec(p.stock));
      }
    });

    return stockMap;
  }, [products, lists, sales, purchaseOrders]);
};

export const InventoryValuationReport: React.FC<{
  products: Product[];
  units: Unit[];
  lists: SavedList[];
  sales: DailySales[];
  purchaseOrders: PurchaseOrder[];
}> = ({ products, units, lists, sales, purchaseOrders }) => {
  const { notify } = useNotification();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'zero_or_neg'>('all');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const unitMap = useMemo(() => {
    const m = new Map<string, string>();
    units.forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const stockMap = useComputedStockMap(products, lists, sales, purchaseOrders);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set).sort();
  }, [products]);

  const valuationRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .map((p) => {
        const stockDec = stockMap.get(p.id) || new Decimal(0);
        const costPrice = toDec(p.costPrice);
        const sellPrice = toDec(p.price);
        const stockForValue = stockDec.gt(0) ? stockDec : new Decimal(0);
        const costValue = stockForValue.times(costPrice);
        const retailValue = stockForValue.times(sellPrice);
        const expectedProfit = retailValue.minus(costValue);
        const marginPct = sellPrice.gt(0)
          ? sellPrice.minus(costPrice).dividedBy(sellPrice).times(100).toDecimalPlaces(1).toNumber()
          : 0;

        return {
          product: p,
          unitName: unitMap.get(p.unitId) || 'قطعة',
          stock: roundMoney(stockDec, 2),
          costPrice: roundMoney(costPrice),
          sellPrice: roundMoney(sellPrice),
          costValue: roundMoney(costValue),
          retailValue: roundMoney(retailValue),
          expectedProfit: roundMoney(expectedProfit),
          marginPct,
        };
      })
      .filter((row) => {
        if (categoryFilter !== 'all' && (row.product.category || '') !== categoryFilter) return false;
        if (stockFilter === 'in_stock' && row.stock <= 0) return false;
        if (stockFilter === 'zero_or_neg' && row.stock > 0) return false;
        if (q) {
          const match =
            row.product.name.toLowerCase().includes(q) ||
            (row.product.code || '').toLowerCase().includes(q) ||
            (row.product.category || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      });
  }, [products, stockMap, unitMap, search, categoryFilter, stockFilter]);

  const totals = useMemo(() => {
    let totalUnits = new Decimal(0);
    let totalCostVal = new Decimal(0);
    let totalRetailVal = new Decimal(0);
    valuationRows.forEach((r) => {
      if (r.stock > 0) totalUnits = totalUnits.plus(toDec(r.stock));
      totalCostVal = totalCostVal.plus(toDec(r.costValue));
      totalRetailVal = totalRetailVal.plus(toDec(r.retailValue));
    });
    return {
      itemCount: valuationRows.length,
      totalUnits: roundMoney(totalUnits, 2),
      totalCostVal: roundMoney(totalCostVal),
      totalRetailVal: roundMoney(totalRetailVal),
      expectedProfit: roundMoney(totalRetailVal.minus(totalCostVal)),
    };
  }, [valuationRows]);

  const handleExportExcel = () => {
    if (valuationRows.length === 0) {
      notify('لا توجد أصناف للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      valuationRows.map((r) => ({
        'الكود': r.product.code || '-',
        'اسم الصنف': r.product.name,
        'التصنيف': r.product.category || 'عام',
        'الوحدة': r.unitName,
        'الرصيد الحالي': r.stock,
        'سعر التكلفة': r.costPrice,
        'سعر البيع': r.sellPrice,
        'قيمة المخزون بالتكلفة': r.costValue,
        'قيمة المخزون بسعر البيع': r.retailValue,
        'هامش الربح المتوقع %': `${r.marginPct}%`,
      })),
      `تقييم_المخزون_${new Date().toISOString().slice(0, 10)}`,
      'تقييم المخزون'
    );
    notify('تم تصدير تقرير تقييم المخزون إلى Excel', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير أرصدة وتقييم المخزون المالي"
      subtitle={`إجمالي الأصناف: ${totals.itemCount} · القيمة البيعية: ${formatMoney(totals.totalRetailVal)} ر.س`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Control Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Package size={20} className="text-sap-primary" />
                <span>دليل الأصناف وتقييم المخزون</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                احتساب الأرصدة الحية والقيمة المالية للمخزون بالتكلفة وسعر البيع
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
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
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث بالكود أو اسم الصنف..."
                className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">جميع التصنيفات</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'in_stock', label: 'متوفر برصيد' },
                { id: 'zero_or_neg', label: 'رصيد صفري / سالب' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStockFilter(st.id as any)}
                  className={`px-3 py-1 text-xs font-bold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    stockFilter === st.id
                      ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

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

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">الأصناف وإجمالي الوحدات</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {totals.itemCount}{' '}
              <span className="text-xs font-semibold text-slate-400">
                صنف ({formatQty(totals.totalUnits)} وحدة)
              </span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">إجمالي قيمة المخزون بالتكلفة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(totals.totalCostVal)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">القيمة السوقية بسعر البيع</div>
            <div className="text-2xl font-black text-sap-primary dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(totals.totalRetailVal)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">الربح المتوقع من المخزون</div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-1.5">
              {formatMoney(totals.expectedProfit)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
        </div>

        {/* High-Density Valuation Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                  <th className="px-4 py-3">الكود</th>
                  <th className="px-4 py-3">اسم الصنف</th>
                  <th className="px-4 py-3">الوحدة</th>
                  <th className="px-4 py-3 text-center">الرصيد</th>
                  <th className="px-4 py-3 text-left">التكلفة</th>
                  <th className="px-4 py-3 text-left">سعر البيع</th>
                  <th className="px-4 py-3 text-left">القيمة بالتكلفة</th>
                  <th className="px-4 py-3 text-left">القيمة بالبيع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                {valuationRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      لا توجد منتجات مطابقة للفلاتر الحالية
                    </td>
                  </tr>
                ) : (
                  valuationRows.map((r) => (
                    <tr key={r.product.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                        {r.product.code || '-'}
                      </td>
                      <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                        {r.product.name}
                        {r.product.category && (
                          <span className="text-[11px] font-normal text-slate-400 mr-1.5">
                            · {r.product.category}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-500">{r.unitName}</td>
                      <td
                        className={`px-4 py-2.5 text-center font-mono tabular-nums font-black ${
                          r.stock <= 0 ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {formatQty(r.stock)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums text-slate-500">
                        {formatMoney(r.costPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                        {formatMoney(r.sellPrice)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums">
                        {formatMoney(r.costValue)}
                      </td>
                      <td className="px-4 py-2.5 text-left font-mono tabular-nums font-black text-emerald-700 dark:text-emerald-400">
                        {formatMoney(r.retailValue)}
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

export const InventoryListsReport: React.FC<{
  lists: SavedList[];
  units: Unit[];
  loading: boolean;
}> = ({ lists, units, loading }) => {
  const { notify } = useNotification();
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 2);
    return d.toISOString().split('T')[0];
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedListId, setSelectedListId] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'inventory' | 'receipt'>('all');
  const [itemSearch, setItemSearch] = useState('');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const unitMap = useMemo(() => {
    const m = new Map<string, string>();
    units.forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const filteredData = useMemo(() => {
    const relevantLists = lists.filter((l) => {
      const listDate = normalizeDateStr(l.date);
      if (listDate < dateFrom || listDate > dateTo) return false;
      if (selectedListId !== 'all' && l.id !== selectedListId) return false;
      if (typeFilter !== 'all' && (l.type || 'inventory') !== typeFilter) return false;
      return true;
    });

    const rows: Array<{
      listName: string;
      listDate: string;
      listType: 'inventory' | 'receipt';
      code: string;
      name: string;
      qty: number;
      cartonQty: number;
      unitName: string;
      expiryDate: string;
    }> = [];

    const q = itemSearch.trim().toLowerCase();
    relevantLists.forEach((l) => {
      (l.rows || []).forEach((r) => {
        if (!r.name) return;
        if (q && !r.name.toLowerCase().includes(q) && !(r.code || '').toLowerCase().includes(q)) {
          return;
        }
        rows.push({
          listName: l.name,
          listDate: normalizeDateStr(l.date),
          listType: l.type === 'receipt' ? 'receipt' : 'inventory',
          code: r.code || '-',
          name: r.name,
          qty: Number(r.qty) || 0,
          cartonQty: Number(r.cartonQty) || 0,
          unitName: unitMap.get(r.unitId) || '-',
          expiryDate: r.expiryDate || '-',
        });
      });
    });

    return rows;
  }, [lists, dateFrom, dateTo, selectedListId, typeFilter, itemSearch, unitMap]);

  const totalQty = useMemo(
    () => roundMoney(filteredData.reduce((acc, r) => acc.plus(toDec(r.qty)), new Decimal(0)), 2),
    [filteredData]
  );

  const handleExportExcel = () => {
    if (filteredData.length === 0) {
      notify('لا توجد سجلات جرد للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      filteredData.map((r) => ({
        'التاريخ': r.listDate,
        'نوع المستند': r.listType === 'inventory' ? 'جرد' : 'استلام',
        'اسم القائمة': r.listName,
        'الكود': r.code,
        'اسم الصنف': r.name,
        'الكرتون': r.cartonQty,
        'الكمية': r.qty,
        'الوحدة': r.unitName,
        'تاريخ الصلاحية': r.expiryDate,
      })),
      `سجل_الجرد_والاستلام_${dateFrom}_${dateTo}`,
      'حركة الجرد'
    );
    notify('تم تصدير أرشيف الجرد إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير أرشيف الجرد وسندات الاستلام"
      subtitle={`الفترة من ${dateFrom} إلى ${dateTo}`}
      dateRange={`${dateFrom} إلى ${dateTo}`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList size={20} className="text-sap-primary" />
                <span>أرشيف الجرد والاستلام</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {filteredData.length} سطر · إجمالي الكميات: {formatQty(totalQty)}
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
                <span>طباعة</span>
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
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">الكل (جرد + استلام)</option>
              <option value="inventory">قوائم الجرد فقط</option>
              <option value="receipt">سندات الاستلام فقط</option>
            </select>
            <select
              value={selectedListId}
              onChange={(e) => setSelectedListId(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold max-w-[220px]"
            >
              <option value="all">جميع المستندات ({lists.length})</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({normalizeDateStr(l.date)})
                </option>
              ))}
            </select>
            <div className="relative flex-1 min-w-[160px] max-w-xs mr-auto">
              <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="بحث في الأصناف..."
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

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">جاري تحميل قوائم الجرد...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">التاريخ</th>
                    <th className="px-4 py-3">النوع</th>
                    <th className="px-4 py-3">المستند</th>
                    <th className="px-4 py-3">الكود</th>
                    <th className="px-4 py-3">اسم الصنف</th>
                    <th className="px-4 py-3 text-center">الكمية</th>
                    <th className="px-4 py-3">الوحدة</th>
                    <th className="px-4 py-3">الصلاحية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {filteredData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        لا توجد بيانات جرد مطابقة للفترة والبحث
                      </td>
                    </tr>
                  ) : (
                    filteredData.map((r, i) => (
                      <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">{r.listDate}</td>
                        <td className="px-4 py-2.5">
                          <span
                            className={
                              r.listType === 'inventory'
                                ? 'text-sky-700 dark:text-sky-400 font-bold'
                                : 'text-amber-700 dark:text-amber-400 font-bold'
                            }
                          >
                            {r.listType === 'inventory' ? 'جرد' : 'استلام'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">{r.listName}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">{r.code}</td>
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{r.name}</td>
                        <td className="px-4 py-2.5 text-center font-mono tabular-nums font-black">{formatQty(r.qty)}</td>
                        <td className="px-4 py-2.5 text-slate-500">{r.unitName}</td>
                        <td className="px-4 py-2.5 font-mono tabular-nums text-red-600 dark:text-red-400">
                          {r.expiryDate}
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

export const LowStockReport: React.FC<{
  products: Product[];
  lists: SavedList[];
  sales: DailySales[];
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  loading: boolean;
}> = ({ products, lists, sales, purchaseOrders, suppliers, loading }) => {
  const { notify } = useNotification();
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });
  const stockMap = useComputedStockMap(products, lists, sales, purchaseOrders);
  const supplierMap = useMemo(() => {
    const m = new Map<string, Supplier>();
    suppliers.forEach((s) => m.set(s.id, s));
    return m;
  }, [suppliers]);

  const lowStockRows = useMemo(() => {
    return products
      .map((p) => {
        const currentStock = roundMoney(stockMap.get(p.id) || new Decimal(0), 2);
        const threshold = p.lowStockThreshold || 0;
        const suggestedReorder = Math.max(0, threshold * 2 - Math.max(0, currentStock));
        const estCost = roundMoney(toDec(suggestedReorder).times(toDec(p.costPrice)));
        const supplier = p.supplierId ? supplierMap.get(p.supplierId) : undefined;
        return {
          product: p,
          currentStock,
          threshold,
          suggestedReorder,
          estCost,
          supplierName: supplier?.name || '-',
        };
      })
      .filter((r) => r.threshold > 0 && r.currentStock <= r.threshold)
      .sort((a, b) => a.currentStock - b.currentStock);
  }, [products, stockMap, supplierMap]);

  const totalReorderCost = useMemo(
    () => roundMoney(lowStockRows.reduce((acc, r) => acc.plus(toDec(r.estCost)), new Decimal(0))),
    [lowStockRows]
  );

  const handleExportExcel = () => {
    if (lowStockRows.length === 0) {
      notify('المخزون سليم ولا توجد نواقص للتصدير', 'info');
      return;
    }
    exportReportToExcel(
      lowStockRows.map((r) => ({
        'الكود': r.product.code || '-',
        'اسم الصنف': r.product.name,
        'المورد': r.supplierName,
        'المخزون الحالي': r.currentStock,
        'الحد الأدنى': r.threshold,
        'الكمية المقترحة للطلب': r.suggestedReorder,
        'التكلفة التقديرية (ر.س)': r.estCost,
      })),
      `تقرير_نواقص_المخزون_${new Date().toISOString().slice(0, 10)}`,
      'نواقص المخزون'
    );
    notify('تم تصدير تقرير النواقص إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير نواقص المخزون وإعادة الطلب"
      subtitle={`الأصناف التي وصلت للحد الأدنى (${lowStockRows.length})`}
      showHeader={showHeader}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingDown size={20} className="text-amber-600" />
              <span>نواقص المخزون وإعادة الطلب</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              الأصناف التي بلغ رصيدها الحد الأدنى للتنبيه أو نفدت بالكامل
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer ml-2">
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
              <span>طباعة</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">نفدت من المخزون</div>
            <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums mt-1.5">
              {lowStockRows.filter((r) => r.currentStock <= 0).length}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">تحت الحد الأدنى</div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-1.5">
              {lowStockRows.filter((r) => r.currentStock > 0).length}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">التكلفة التقديرية للطلب</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {formatMoney(totalReorderCost)} <span className="text-xs text-slate-400">ر.س</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">جاري فحص أرصدة المخزون...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    <th className="px-4 py-3">الكود</th>
                    <th className="px-4 py-3">اسم الصنف</th>
                    <th className="px-4 py-3">المورد</th>
                    <th className="px-4 py-3 text-center">الحالي</th>
                    <th className="px-4 py-3 text-center">الحد الأدنى</th>
                    <th className="px-4 py-3 text-center">مقترح الطلب</th>
                    <th className="px-4 py-3 text-center">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {lowStockRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        جميع الأصناف فوق الحد الأدنى المحدد للمخزون
                      </td>
                    </tr>
                  ) : (
                    lowStockRows.map((r) => {
                      const isZero = r.currentStock <= 0;
                      return (
                        <tr
                          key={r.product.id}
                          className={isZero ? 'bg-red-50/40 dark:bg-red-950/15' : ''}
                        >
                          <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                            {r.product.code || '-'}
                          </td>
                          <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                            {r.product.name}
                          </td>
                          <td className="px-4 py-2.5 text-slate-500">{r.supplierName}</td>
                          <td
                            className={`px-4 py-2.5 text-center font-mono tabular-nums font-black ${
                              isZero ? 'text-red-600 dark:text-red-400' : 'text-amber-600'
                            }`}
                          >
                            {formatQty(r.currentStock)}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono tabular-nums text-slate-500">
                            {r.threshold}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            +{formatQty(r.suggestedReorder)}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <span className={isZero ? 'text-red-600 dark:text-red-400 font-black' : 'text-amber-600 font-bold'}>
                              {isZero ? 'نفذت الكمية' : 'منخفض'}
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

export const ExpiryAlertsReport: React.FC<{
  products: Product[];
  units: Unit[];
  lists: SavedList[];
  setLists: React.Dispatch<React.SetStateAction<SavedList[]>>;
  sales: DailySales[];
  purchaseOrders: PurchaseOrder[];
  loading: boolean;
}> = ({ products, units, lists, setLists, sales, purchaseOrders, loading }) => {
  const { notify } = useNotification();
  const { confirm } = useConfirm();

  const [daysThreshold, setDaysThreshold] = useState(90);
  const [targetMonth, setTargetMonth] = useState<string>('all');
  const [targetYear, setTargetYear] = useState<string>('all');
  const [hideZeroStock, setHideZeroStock] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });
  const showFooter = printPrefs.showSignatures;
  const setShowFooter = (val: boolean) => updatePrintPrefs({ showSignatures: val });
  const [visibleColumns, setVisibleColumns] = useState({
    code: true,
    productName: true,
    cartonQty: true,
    qty: true,
    unitName: true,
    expiryDate: true,
    daysRemaining: true,
    currentStock: false,
    listName: false,
    actions: true,
  });

  const stockMap = useComputedStockMap(products, lists, sales, purchaseOrders);
  const unitMap = useMemo(() => {
    const m = new Map<string, string>();
    units.forEach((u) => m.set(u.id, u.name));
    return m;
  }, [units]);

  const handleDismiss = async (listId: string, rowId: string) => {
    try {
      const target = lists.find((l) => l.id === listId);
      if (!target) return;
      const updated = {
        ...target,
        rows: target.rows.map((r) => (r.id === rowId ? { ...r, isDismissed: true } : r)),
      };
      await db.lists.upsert(updated);
      setLists((prev) => prev.map((l) => (l.id === listId ? updated : l)));
      notify('تم إخفاء السجل من تنبيهات الصلاحية', 'success');
    } catch {
      notify('حدث خطأ أثناء إخفاء السجل', 'error');
    }
  };

  const handleUpdateQtyField = async (
    listId: string,
    rowId: string,
    field: 'qty' | 'cartonQty',
    val: number
  ) => {
    try {
      const target = lists.find((l) => l.id === listId);
      if (!target) return;
      const updated = {
        ...target,
        rows: target.rows.map((r) => (r.id === rowId ? { ...r, [field]: val } : r)),
      };
      await db.lists.upsert(updated);
      setLists((prev) => prev.map((l) => (l.id === listId ? updated : l)));
    } catch {
      notify('تعذر تحديث الكمية', 'error');
    }
  };

  const expiryRows = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const codeToProd = new Map<string, Product>();
    products.forEach((p) => {
      if (p.code) codeToProd.set(p.code, p);
    });

    const alerts: Array<{
      listId: string;
      rowId: string;
      productName: string;
      code: string;
      expiryDate: string;
      daysRemaining: number;
      qty: number;
      cartonQty: number;
      currentStock: number;
      listName: string;
      listDate: string;
      unitName: string;
    }> = [];

    lists.forEach((list) => {
      (list.rows || []).forEach((row) => {
        if (!row.expiryDate || row.isDismissed) return;
        const exp = new Date(row.expiryDate);
        if (Number.isNaN(exp.getTime())) return;
        exp.setHours(0, 0, 0, 0);

        if (targetMonth !== 'all') {
          const expMonth = String(exp.getMonth() + 1).padStart(2, '0');
          if (expMonth !== targetMonth) return;
        }
        if (targetYear !== 'all') {
          if (String(exp.getFullYear()) !== targetYear) return;
        }

        const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const prod = codeToProd.get(row.code);
        const currentStock = prod ? roundMoney(stockMap.get(prod.id) || new Decimal(0), 2) : 0;

        if (hideZeroStock && currentStock <= 0) return;

        if (targetMonth !== 'all' || targetYear !== 'all' || diffDays <= daysThreshold) {
          alerts.push({
            listId: list.id,
            rowId: row.id,
            productName: row.name,
            code: row.code || '-',
            expiryDate: row.expiryDate,
            daysRemaining: diffDays,
            qty: Number(row.qty) || 0,
            cartonQty: Number(row.cartonQty) || 0,
            currentStock,
            listName: list.name,
            listDate: normalizeDateStr(list.date),
            unitName: unitMap.get(row.unitId) || '-',
          });
        }
      });
    });

    return alerts.sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [lists, products, stockMap, unitMap, daysThreshold, targetMonth, targetYear, hideZeroStock]);

  const handleExportExcel = () => {
    if (expiryRows.length === 0) {
      notify('لا توجد سجلات صلاحية للتصدير', 'warning');
      return;
    }
    exportReportToExcel(
      expiryRows.map((r) => ({
        'الكود': r.code,
        'اسم الصنف': r.productName,
        'الكرتون': r.cartonQty,
        'كمية الجرد': r.qty,
        'الوحدة': r.unitName,
        'تاريخ الانتهاء': r.expiryDate,
        'الأيام المتبقية': r.daysRemaining,
        'الرصيد الحالي': r.currentStock,
        'المصدر': `${r.listName} (${r.listDate})`,
      })),
      `تقرير_الصلاحية_${new Date().toISOString().slice(0, 10)}`,
      'تنبيهات الصلاحية'
    );
    notify('تم تصدير تقرير الصلاحية إلى Excel بنجاح', 'success');
  };

  return (
    <ReportLayout
      printOnly={true}
      title="تقرير صلاحية المنتجات وتواريخ الانتهاء"
      subtitle={
        targetMonth !== 'all'
          ? `المنتجات التي تنتهي في شهر ${targetMonth}${targetYear !== 'all' ? ` / ${targetYear}` : ''}`
          : `المنتجات التي تنتهي خلال ${daysThreshold} يوم`
      }
      showHeader={showHeader}
      showSignatures={showFooter}
    >
      <div className="space-y-6 pb-12 print:pb-0">
        {/* Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle size={20} className="text-red-600" />
                <span>تنبيهات تواريخ الصلاحية</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                متابعة الأصناف المنتهية والقريبة من الانتهاء حسب النطاق أو الشهر المحدد
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Settings size={15} />
                <span>أعمدة التقرير</span>
              </button>

              {showSettings && (
                <div className="absolute top-full left-0 mt-2 w-64 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-700 p-4 z-50">
                  <div className="text-xs font-black mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    خيارات الطباعة
                  </div>
                  <div className="space-y-1.5 mb-3">
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showHeader}
                        onChange={(e) => setShowHeader(e.target.checked)}
                        className="rounded accent-sap-primary"
                      />
                      <span>عرض الترويسة العلوية</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showFooter}
                        onChange={(e) => setShowFooter(e.target.checked)}
                        className="rounded accent-sap-primary"
                      />
                      <span>عرض التوقيعات السفلية</span>
                    </label>
                  </div>
                  <div className="text-xs font-black mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    الأعمدة الظاهرة
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {Object.entries({
                      code: 'كود الصنف',
                      productName: 'اسم المنتج',
                      cartonQty: 'الكرتون',
                      qty: 'كمية الجرد',
                      unitName: 'الوحدة',
                      expiryDate: 'تاريخ الانتهاء',
                      daysRemaining: 'المتبقي (يوم)',
                      currentStock: 'الرصيد الحالي',
                      listName: 'المصدر',
                      actions: 'إجراء',
                    }).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={visibleColumns[key as keyof typeof visibleColumns]}
                          onChange={(e) =>
                            setVisibleColumns((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="rounded accent-sap-primary"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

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
                <span>طباعة</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
            <select
              value={daysThreshold}
              onChange={(e) => {
                setDaysThreshold(Number(e.target.value));
                setTargetMonth('all');
              }}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 font-bold"
            >
              <option value={30}>خلال 30 يوم</option>
              <option value={60}>خلال 60 يوم</option>
              <option value={90}>خلال 90 يوم</option>
              <option value={180}>خلال 6 أشهر</option>
              <option value={365}>خلال سنة</option>
            </select>

            <span className="text-slate-400 font-semibold">أو حسب الشهر/السنة:</span>
            <select
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 font-bold"
            >
              <option value="all">كل الأشهر</option>
              {[
                ['01', 'يناير (1)'],
                ['02', 'فبراير (2)'],
                ['03', 'مارس (3)'],
                ['04', 'أبريل (4)'],
                ['05', 'مايو (5)'],
                ['06', 'يونيو (6)'],
                ['07', 'يوليو (7)'],
                ['08', 'أغسطس (8)'],
                ['09', 'سبتمبر (9)'],
                ['10', 'أكتوبر (10)'],
                ['11', 'نوفمبر (11)'],
                ['12', 'ديسمبر (12)'],
              ].map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>

            <select
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 font-bold tabular-nums"
            >
              <option value="all">كل السنوات</option>
              {Array.from({ length: 8 }, (_, i) => String(new Date().getFullYear() - 1 + i)).map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-400 cursor-pointer mr-auto">
              <input
                type="checkbox"
                checked={hideZeroStock}
                onChange={(e) => setHideZeroStock(e.target.checked)}
                className="rounded accent-sap-primary"
              />
              <span>إخفاء المنتهي رصيده (0)</span>
            </label>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">منتهية الصلاحية</div>
            <div className="text-2xl font-black text-red-600 dark:text-red-400 font-mono tabular-nums mt-1.5">
              {expiryRows.filter((i) => i.daysRemaining < 0).length}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">تنتهي خلال 30 يوم</div>
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400 font-mono tabular-nums mt-1.5">
              {expiryRows.filter((i) => i.daysRemaining >= 0 && i.daysRemaining <= 30).length}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs font-bold text-slate-500">إجمالي السجلات المعروضة</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tabular-nums mt-1.5">
              {expiryRows.length}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">جاري فحص تواريخ الصلاحية...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-black">
                    {visibleColumns.code && <th className="px-4 py-3">الكود</th>}
                    {visibleColumns.productName && <th className="px-4 py-3">اسم الصنف</th>}
                    {visibleColumns.cartonQty && <th className="px-4 py-3 text-center">الكرتون</th>}
                    {visibleColumns.qty && <th className="px-4 py-3 text-center">كمية الجرد</th>}
                    {visibleColumns.unitName && <th className="px-4 py-3">الوحدة</th>}
                    {visibleColumns.expiryDate && <th className="px-4 py-3">تاريخ الانتهاء</th>}
                    {visibleColumns.daysRemaining && <th className="px-4 py-3">المتبقي</th>}
                    {visibleColumns.currentStock && <th className="px-4 py-3 text-center">الرصيد</th>}
                    {visibleColumns.listName && <th className="px-4 py-3">المصدر</th>}
                    {visibleColumns.actions && <th className="px-4 py-3 text-center print:hidden">إجراء</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-semibold">
                  {expiryRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Object.values(visibleColumns).filter(Boolean).length}
                        className="py-12 text-center text-slate-400"
                      >
                        لا توجد أصناف مطابقة لمعايير الصلاحية المحددة
                      </td>
                    </tr>
                  ) : (
                    expiryRows.map((item) => {
                      const isExpired = item.daysRemaining < 0;
                      const isUrgent = item.daysRemaining >= 0 && item.daysRemaining <= 30;
                      return (
                        <tr
                          key={`${item.listId}_${item.rowId}`}
                          className={isExpired ? 'bg-red-50/40 dark:bg-red-950/15' : ''}
                        >
                          {visibleColumns.code && (
                            <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500">
                              {item.code}
                            </td>
                          )}
                          {visibleColumns.productName && (
                            <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">
                              {item.productName}
                            </td>
                          )}
                          {visibleColumns.cartonQty && (
                            <td className="px-4 py-2.5 text-center">
                              <input
                                type="number"
                                value={item.cartonQty || ''}
                                onChange={(e) =>
                                  handleUpdateQtyField(
                                    item.listId,
                                    item.rowId,
                                    'cartonQty',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 text-center font-mono tabular-nums bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:border-sap-primary focus:outline-none print:border-none"
                              />
                            </td>
                          )}
                          {visibleColumns.qty && (
                            <td className="px-4 py-2.5 text-center">
                              <input
                                type="number"
                                value={item.qty}
                                onChange={(e) =>
                                  handleUpdateQtyField(
                                    item.listId,
                                    item.rowId,
                                    'qty',
                                    Number(e.target.value)
                                  )
                                }
                                className="w-16 text-center font-mono tabular-nums font-bold bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:border-sap-primary focus:outline-none print:border-none"
                              />
                            </td>
                          )}
                          {visibleColumns.unitName && (
                            <td className="px-4 py-2.5 text-slate-500">{item.unitName}</td>
                          )}
                          {visibleColumns.expiryDate && (
                            <td className="px-4 py-2.5 font-mono tabular-nums">{item.expiryDate}</td>
                          )}
                          {visibleColumns.daysRemaining && (
                            <td
                              className={`px-4 py-2.5 font-mono tabular-nums font-bold ${
                                isExpired
                                  ? 'text-red-600 dark:text-red-400'
                                  : isUrgent
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {isExpired
                                ? `منتهي منذ ${Math.abs(item.daysRemaining)} يوم`
                                : `باقي ${item.daysRemaining} يوم`}
                            </td>
                          )}
                          {visibleColumns.currentStock && (
                            <td className="px-4 py-2.5 text-center font-mono tabular-nums">
                              {formatQty(item.currentStock)}
                            </td>
                          )}
                          {visibleColumns.listName && (
                            <td className="px-4 py-2.5 text-slate-500">
                              {item.listName} ({item.listDate})
                            </td>
                          )}
                          {visibleColumns.actions && (
                            <td className="px-4 py-2.5 text-center print:hidden">
                              <button
                                type="button"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: 'إخفاء السجل',
                                    message: 'هل تريد إخفاء هذا الصنف من تنبيهات الصلاحية؟',
                                    confirmLabel: 'إخفاء',
                                    variant: 'warning',
                                  });
                                  if (ok) handleDismiss(item.listId, item.rowId);
                                }}
                                title="إخفاء من التقرير"
                                className="p-1 text-slate-400 hover:text-red-600 rounded"
                              >
                                <Trash2 size={15} />
                              </button>
                            </td>
                          )}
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
