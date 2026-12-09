import React, { useState, useMemo } from 'react';
import Decimal from 'decimal.js';
import { DailySales, Branch } from '../types';
import { ReportLayout } from './ReportLayout';
import { useReportPrintSettings } from './ReportPrintContext';
import { useNotification } from './Notifications';
import {
  formatMoney,
  getSignedSaleAmount,
  normalizeDateStr,
  roundMoney,
  exportReportToExcel,
} from '../utils/financialMath';
import {
  Printer,
  LayoutGrid,
  RectangleVertical,
  RectangleHorizontal,
  FileSpreadsheet,
} from 'lucide-react';

interface SalesMatrixReportProps {
  branches: Branch[];
  sales: DailySales[];
}

export const SalesMatrixReport: React.FC<SalesMatrixReportProps> = ({ branches, sales }) => {
  const { notify } = useNotification();
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [reportMode, setReportMode] = useState<'range' | 'compare'>('compare');
  const { settings: printPrefs, updateSettings: updatePrintPrefs } = useReportPrintSettings();
  const printOrientation = printPrefs.orientation;
  const setPrintOrientation = (val: 'portrait' | 'landscape') => updatePrintPrefs({ orientation: val });
  const showHeader = printPrefs.showHeader;
  const setShowHeader = (val: boolean) => updatePrintPrefs({ showHeader: val });

  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const [startMonth, setStartMonth] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 2);
    return d.toISOString().slice(0, 7);
  });
  const [endMonth, setEndMonth] = useState(currentMonthStr);
  const [compareMonth, setCompareMonth] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });

  const monthsToDisplay = useMemo(() => {
    if (reportMode === 'compare') {
      return compareMonth === currentMonthStr ? [currentMonthStr] : [compareMonth, currentMonthStr];
    }
    const months: string[] = [];
    const current = new Date(`${startMonth}-01`);
    const last = new Date(`${endMonth}-01`);
    while (current <= last && months.length < 12) {
      months.push(current.toISOString().slice(0, 7));
      current.setMonth(current.getMonth() + 1);
    }
    return months.length > 0 ? months : [currentMonthStr];
  }, [reportMode, startMonth, endMonth, compareMonth, currentMonthStr]);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => selectedBranch === 'all' || s.branchId === selectedBranch);
  }, [sales, selectedBranch]);

  const matrixData = useMemo(() => {
    const data: Record<string, Record<number, Decimal>> = {};
    monthsToDisplay.forEach((m) => {
      data[m] = {};
      for (let i = 1; i <= 31; i++) data[m][i] = new Decimal(0);
    });
    filteredSales.forEach((s) => {
      const dateStr = normalizeDateStr(s.date);
      const sMonth = dateStr.slice(0, 7);
      const sDay = parseInt(dateStr.split('-')[2], 10);
      if (data[sMonth] && sDay >= 1 && sDay <= 31) {
        data[sMonth][sDay] = data[sMonth][sDay].plus(getSignedSaleAmount(s));
      }
    });
    return data;
  }, [filteredSales, monthsToDisplay]);

  const monthStats = useMemo(() => {
    const stats: Record<string, { total: number; avg: number; activeDays: number; maxDay: number }> = {};
    let globalMax = 1;

    monthsToDisplay.forEach((m) => {
      let total = new Decimal(0);
      let activeDays = 0;
      let maxVal = 0;
      let maxDay = 0;
      for (let d = 1; d <= 31; d++) {
        const val = roundMoney(matrixData[m][d]);
        if (val !== 0) activeDays += 1;
        total = total.plus(matrixData[m][d]);
        if (val > maxVal) {
          maxVal = val;
          maxDay = d;
        }
        if (val > globalMax) globalMax = val;
      }
      const totalNum = roundMoney(total);
      stats[m] = {
        total: totalNum,
        avg: activeDays > 0 ? roundMoney(total.dividedBy(activeDays)) : 0,
        activeDays,
        maxDay,
      };
    });

    return { stats, globalMax };
  }, [matrixData, monthsToDisplay]);

  const getHeatmapBg = (amount: number) => {
    if (amount <= 0) return 'transparent';
    const intensity = Math.min(amount / (monthStats.globalMax * 0.85), 1);
    const opacity = 0.06 + intensity * 0.22;
    return `rgba(5, 150, 105, ${opacity})`;
  };

  const getBranchName = (id: string) => branches.find((b) => b.id === id)?.name || 'كافة الفروع';

  const handleExportExcel = () => {
    const rows: Record<string, string | number>[] = [];
    for (let day = 1; day <= 31; day++) {
      const row: Record<string, string | number> = { اليوم: day };
      monthsToDisplay.forEach((m) => {
        const label = new Date(`${m}-01`).toLocaleDateString('ar-SA', {
          month: 'short',
          year: 'numeric',
        });
        row[label] = roundMoney(matrixData[m][day]);
      });
      rows.push(row);
    }
    const totalRow: Record<string, string | number> = { اليوم: 'الإجمالي' };
    monthsToDisplay.forEach((m) => {
      const label = new Date(`${m}-01`).toLocaleDateString('ar-SA', {
        month: 'short',
        year: 'numeric',
      });
      totalRow[label] = monthStats.stats[m].total;
    });
    rows.push(totalRow);

    exportReportToExcel(rows, `مصفوفة_المبيعات_${monthsToDisplay[0]}_${monthsToDisplay[monthsToDisplay.length - 1]}`, 'المصفوفة');
    notify('تم تصدير مصفوفة المبيعات إلى Excel', 'success');
  };

  return (
    <div className="space-y-6 pb-12 print:pb-0">
      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <LayoutGrid size={20} className="text-sap-primary" />
              <span>مصفوفة المقارنة اليومية بين الأشهر</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {getBranchName(selectedBranch)} · {monthsToDisplay.length} أشهر معروضة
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
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-sap-primary hover:bg-sap-primary-hover text-white text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Printer size={15} />
              <span>طباعة المصفوفة</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setReportMode('compare')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  reportMode === 'compare'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                مقارنة شهرين
              </button>
              <button
                type="button"
                onClick={() => setReportMode('range')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  reportMode === 'range'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                نطاق زمني
              </button>
            </div>

            {reportMode === 'compare' ? (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="text-slate-500">مقارنة الشهر الحالي مع:</span>
                <input
                  type="month"
                  value={compareMonth}
                  onChange={(e) => setCompareMonth(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
                />
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="month"
                  value={startMonth}
                  onChange={(e) => setStartMonth(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
                />
                <span className="text-slate-400">إلى</span>
                <input
                  type="month"
                  value={endMonth}
                  onChange={(e) => setEndMonth(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
                />
              </div>
            )}

            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold"
            >
              <option value="all">كل الفروع</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg border border-slate-200/80 dark:border-slate-700">
              <button
                type="button"
                title="طولي"
                onClick={() => setPrintOrientation('portrait')}
                className={`p-1.5 rounded-md ${
                  printOrientation === 'portrait'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-400'
                }`}
              >
                <RectangleVertical size={15} />
              </button>
              <button
                type="button"
                title="عرضي"
                onClick={() => setPrintOrientation('landscape')}
                className={`p-1.5 rounded-md ${
                  printOrientation === 'landscape'
                    ? 'bg-white dark:bg-slate-700 text-sap-primary dark:text-white shadow-xs'
                    : 'text-slate-400'
                }`}
              >
                <RectangleHorizontal size={15} />
              </button>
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
      </div>

      {/* Matrix Table */}
      <ReportLayout
        printOnly={true}
        title="مصفوفة المبيعات اليومية المقارنة"
        branchName={getBranchName(selectedBranch)}
        dateRange={`${monthsToDisplay[0]} - ${monthsToDisplay[monthsToDisplay.length - 1]}`}
        showSignatures={true}
        orientation={printOrientation}
        showHeader={showHeader}
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto print:border-slate-300 print:rounded-none">
          <table className="w-full text-right border-collapse table-fixed min-w-[600px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-black text-xs">
                <th className="p-2.5 border-l border-slate-200 dark:border-slate-700 w-16 text-center">
                  اليوم
                </th>
                {monthsToDisplay.map((m) => (
                  <th
                    key={m}
                    className="p-2.5 border-l border-slate-200 dark:border-slate-700 text-center"
                  >
                    {new Date(`${m}-01`).toLocaleDateString('ar-SA', {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {Array.from({ length: 31 }).map((_, idx) => {
                const day = idx + 1;
                return (
                  <tr key={day} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="p-1.5 border-l border-slate-200 dark:border-slate-800 text-center bg-slate-50/70 dark:bg-slate-800/50 text-slate-500 font-mono font-bold tabular-nums">
                      {day}
                    </td>
                    {monthsToDisplay.map((m) => {
                      const amount = roundMoney(matrixData[m][day]);
                      const isPeak = monthStats.stats[m].maxDay === day && amount > 0;
                      return (
                        <td
                          key={m}
                          style={{ backgroundColor: getHeatmapBg(amount) }}
                          className={`p-1.5 border-l border-slate-100 dark:border-slate-800 text-center font-mono tabular-nums ${
                            isPeak
                              ? 'font-black text-emerald-700 dark:text-emerald-300'
                              : amount !== 0
                              ? 'font-bold text-slate-800 dark:text-slate-200'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        >
                          {amount !== 0 ? formatMoney(amount, 0) : '-'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-xs font-black">
              <tr>
                <td className="p-2.5 border-l border-slate-200 dark:border-slate-700 text-center text-slate-600 dark:text-slate-300">
                  المتوسط
                </td>
                {monthsToDisplay.map((m) => (
                  <td
                    key={m}
                    className="p-2.5 border-l border-slate-200 dark:border-slate-700 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300"
                  >
                    {formatMoney(monthStats.stats[m].avg)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-3 border-l border-slate-200 dark:border-slate-700 text-center bg-slate-900 text-white">
                  الإجمالي
                </td>
                {monthsToDisplay.map((m) => (
                  <td
                    key={m}
                    className="p-3 border-l border-slate-200 dark:border-slate-700 text-center font-mono tabular-nums text-sm text-sap-primary dark:text-emerald-400"
                  >
                    {formatMoney(monthStats.stats[m].total)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </ReportLayout>
    </div>
  );
};
