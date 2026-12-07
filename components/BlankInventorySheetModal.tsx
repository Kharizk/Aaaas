import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Check, RotateCcw, Columns3, FileSpreadsheet } from 'lucide-react';

export interface BlankColumnConfig {
  key: string;
  label: string;
  widthPercent: number;
  align?: 'center' | 'right';
}

interface BlankInventorySheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialVisibleColumns: {
    code: boolean;
    name: boolean;
    cartonQty: boolean;
    qty: boolean;
    unit: boolean;
    expiry: boolean;
    note: boolean;
  };
  customColumns?: { id: string; name: string }[];
}

export const BlankInventorySheetModal: React.FC<BlankInventorySheetModalProps> = ({
  isOpen,
  onClose,
  initialVisibleColumns,
  customColumns = [],
}) => {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [rowsPerPage, setRowsPerPage] = useState<number>(25);
  const [pagesCount, setPagesCount] = useState<number>(1);
  const [continuousNumbering, setContinuousNumbering] = useState<boolean>(true);
  const [rowHeight, setRowHeight] = useState<number>(34);
  const [headerFontSize, setHeaderFontSize] = useState<number>(11);
  const [showColumnHeaders, setShowColumnHeaders] = useState<boolean>(true);
  const [showRowNumbers, setShowRowNumbers] = useState<boolean>(true);
  const [stripedRows, setStripedRows] = useState<boolean>(false);
  const [borderStyle, setBorderStyle] = useState<'crisp' | 'medium'>('crisp');

  const [columnsState, setColumnsState] = useState({
    serial: true,
    code: initialVisibleColumns.code,
    name: initialVisibleColumns.name,
    cartonQty: initialVisibleColumns.cartonQty,
    qty: initialVisibleColumns.qty,
    unit: initialVisibleColumns.unit,
    cartonPrice: false,
    piecePrice: false,
    expiry: initialVisibleColumns.expiry,
    note: initialVisibleColumns.note,
  });

  const activeColumns = useMemo(() => {
    const baseDefs: BlankColumnConfig[] = [
      { key: 'serial', label: '#', widthPercent: 5, align: 'center' },
      { key: 'code', label: 'كود الصنف / الباركود', widthPercent: 15, align: 'center' },
      { key: 'name', label: 'اسم الصنف', widthPercent: 31, align: 'right' },
      { key: 'cartonQty', label: 'الكرتون', widthPercent: 9, align: 'center' },
      { key: 'qty', label: 'الكمية', widthPercent: 9, align: 'center' },
      { key: 'unit', label: 'الوحدة', widthPercent: 9, align: 'center' },
      { key: 'cartonPrice', label: 'سعر الكرتون', widthPercent: 10, align: 'center' },
      { key: 'piecePrice', label: 'سعر الحبة', widthPercent: 10, align: 'center' },
      { key: 'expiry', label: 'الصلاحية', widthPercent: 11, align: 'center' },
      { key: 'note', label: 'ملاحظات', widthPercent: 14, align: 'right' },
    ];

    const chosen = baseDefs.filter(
      (col) => columnsState[col.key as keyof typeof columnsState]
    );

    const customDefs: BlankColumnConfig[] = customColumns.map((c) => ({
      key: c.id,
      label: c.name,
      widthPercent: 11,
      align: 'center',
    }));

    const all = [...chosen, ...customDefs];
    if (all.length === 0) return [baseDefs[2]];

    const totalWeight = all.reduce((sum, c) => sum + c.widthPercent, 0);
    return all.map((c) => ({
      ...c,
      widthPercent: (c.widthPercent / totalWeight) * 100,
    }));
  }, [columnsState, customColumns]);

  if (!isOpen) return null;

  const lineColor = borderStyle === 'crisp' ? '#1E293B' : '#94A3B8';
  const headerBg = borderStyle === 'crisp' ? '#F1F5F9' : '#F8FAFC';

  const handleReset = () => {
    setOrientation('portrait');
    setRowsPerPage(25);
    setPagesCount(1);
    setContinuousNumbering(true);
    setRowHeight(34);
    setHeaderFontSize(11);
    setShowColumnHeaders(true);
    setShowRowNumbers(true);
    setStripedRows(false);
    setBorderStyle('crisp');
    setColumnsState({
      serial: true,
      code: true,
      name: true,
      cartonQty: true,
      qty: true,
      unit: true,
      cartonPrice: false,
      piecePrice: false,
      expiry: true,
      note: true,
    });
  };

  const renderBlankSheetTable = (pageIndex: number) => {
    const startNumber = continuousNumbering ? pageIndex * rowsPerPage + 1 : 1;

    return (
      <div
        key={`blank-page-${pageIndex}`}
        dir="rtl"
        style={{
          pageBreakAfter: pageIndex < pagesCount - 1 ? 'always' : 'auto',
          breakAfter: pageIndex < pagesCount - 1 ? 'page' : 'auto',
        }}
      >
        <table
          className="w-full border-collapse"
          style={{
            tableLayout: 'fixed',
            borderCollapse: 'collapse',
            border: `1.5px solid ${lineColor}`,
          }}
        >
          {showColumnHeaders && (
            <thead>
              <tr>
                {activeColumns.map((col) => (
                  <th
                    key={col.key}
                    style={{
                      width: `${col.widthPercent.toFixed(2)}%`,
                      height: `${Math.max(28, rowHeight - 2)}px`,
                      fontSize: `${headerFontSize}px`,
                      textAlign: col.align || 'center',
                      backgroundColor: headerBg,
                      color: '#0F172A',
                      border: `1px solid ${lineColor}`,
                      borderBottom: `1.5px solid ${lineColor}`,
                      padding: '4px 6px',
                      fontWeight: 800,
                      WebkitPrintColorAdjust: 'exact',
                      printColorAdjust: 'exact',
                    }}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {Array.from({ length: rowsPerPage }).map((_, rowIdx) => {
              const serialNum = startNumber + rowIdx;
              const isOdd = rowIdx % 2 === 1;
              return (
                <tr
                  key={rowIdx}
                  style={{
                    backgroundColor: stripedRows && isOdd ? '#F8FAFC' : '#FFFFFF',
                    WebkitPrintColorAdjust: 'exact',
                    printColorAdjust: 'exact',
                  }}
                >
                  {activeColumns.map((col) => (
                    <td
                      key={col.key}
                      className="tabular-nums"
                      style={{
                        width: `${col.widthPercent.toFixed(2)}%`,
                        height: `${rowHeight}px`,
                        border: `1px solid ${lineColor}`,
                        padding: '2px 6px',
                        textAlign: col.key === 'serial' ? 'center' : col.align || 'right',
                        fontSize: `${Math.max(10, headerFontSize - 1)}px`,
                        fontWeight: 700,
                        color: '#475569',
                      }}
                    >
                      {col.key === 'serial' && showRowNumbers ? serialNum : ''}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const printPortalNode =
    typeof document !== 'undefined' ? document.getElementById('print-container') : null;

  const columnOptions: { key: keyof typeof columnsState; label: string }[] = [
    { key: 'serial', label: 'الرقم (#)' },
    { key: 'code', label: 'كود الصنف' },
    { key: 'name', label: 'اسم الصنف' },
    { key: 'cartonQty', label: 'الكرتون' },
    { key: 'qty', label: 'الكمية' },
    { key: 'unit', label: 'الوحدة' },
    { key: 'cartonPrice', label: 'سعر الكرتون' },
    { key: 'piecePrice', label: 'سعر الحبة' },
    { key: 'expiry', label: 'الصلاحية' },
    { key: 'note', label: 'ملاحظات' },
  ];

  return (
    <>
      {/* Dedicated Print-Only Output: 100% Pure Table With Zero Headers/Footers */}
      {printPortalNode &&
        createPortal(
          <div className="bg-white text-black w-full" dir="rtl">
            <style>{`
              @page {
                size: A4 ${orientation};
                margin: 8mm;
              }
            `}</style>
            {Array.from({ length: pagesCount }).map((_, pIdx) =>
              renderBlankSheetTable(pIdx)
            )}
          </div>,
          printPortalNode
        )}

      {/* Interactive Designer & Paper Preview Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 md:p-6"
            dir="rtl"
          >
            <div className="bg-white w-full max-w-6xl h-[92vh] rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
              {/* Top Modal Bar */}
              <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-6 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <FileSpreadsheet size={20} className="text-slate-700 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-slate-900 truncate">
                      صفحة جرد يدوي فارغة
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold tabular-nums">
                      <span>بدون ترويسة</span>
                      <span aria-hidden="true">·</span>
                      <span>{orientation === 'portrait' ? 'A4 عمودي' : 'A4 أفقي'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{rowsPerPage} صف × {pagesCount} صفحة</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw size={14} />
                    <span>إعادة ضبط</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-5 py-2 text-xs font-black text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <Printer size={15} />
                    <span>طباعة الورقة الفارغة</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="إغلاق"
                    className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Body: Settings Controls + Live A4 Sheet Preview */}
              <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* Right Controls Panel (RTL) */}
                <aside className="w-full lg:w-80 border-b lg:border-b-0 lg:border-l border-slate-200 bg-slate-50/70 p-5 overflow-y-auto custom-scrollbar shrink-0 space-y-5">
                  {/* Orientation */}
                  <div className="space-y-2">
                    <label className="block text-xs font-black text-slate-800">
                      اتجاه الورقة (A4)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setOrientation('portrait')}
                        className={`py-2 px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                          orientation === 'portrait'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        عمودي
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientation('landscape')}
                        className={`py-2 px-3 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                          orientation === 'landscape'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        أفقي (عريض)
                      </button>
                    </div>
                  </div>

                  {/* Rows & Pages */}
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-slate-800">
                        عدد الصفوف في الصفحة
                      </label>
                      <span className="text-xs font-mono font-black text-slate-700 tabular-nums">
                        {rowsPerPage}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[15, 20, 25, 30, 35].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setRowsPerPage(count)}
                          className={`py-1.5 rounded-md text-xs font-bold tabular-nums border transition-colors ${
                            rowsPerPage === count
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {count}
                        </button>
                      ))}
                    </div>
                    <input
                      type="range"
                      min="10"
                      max="45"
                      value={rowsPerPage}
                      onChange={(e) => setRowsPerPage(Number(e.target.value))}
                      className="w-full accent-slate-900"
                    />
                  </div>

                  {/* Row Height */}
                  <div className="pt-4 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-slate-800">
                        مساحة الكتابة (ارتفاع الصف)
                      </label>
                      <span className="text-xs font-mono font-bold text-slate-600 tabular-nums">
                        {rowHeight}px
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-lg">
                      {[
                        { label: 'مضغوط', val: 26 },
                        { label: 'مريح', val: 34 },
                        { label: 'واسع', val: 42 },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setRowHeight(opt.val)}
                          className={`py-1.5 px-2 rounded-md text-xs font-bold transition-colors whitespace-nowrap ${
                            rowHeight === opt.val
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pages Count */}
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-black text-slate-800">
                        عدد الصفحات للطباعة
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={pagesCount}
                        onChange={(e) =>
                          setPagesCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                        }
                        className="w-16 px-2 py-1 border border-slate-300 bg-white rounded-md text-center font-mono text-xs font-black tabular-nums outline-none focus:border-slate-900"
                      />
                    </div>
                    {pagesCount > 1 && columnsState.serial && showRowNumbers && (
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={continuousNumbering}
                          onChange={(e) => setContinuousNumbering(e.target.checked)}
                          className="rounded border-slate-300 accent-slate-900"
                        />
                        <span>ترقيم متسلسل عبر الصفحات (1، 26...)</span>
                      </label>
                    )}
                  </div>

                  {/* Columns Checklist */}
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                      <Columns3 size={14} className="text-slate-600" />
                      <span>أعمدة الجدول</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {columnOptions.map((col) => {
                        const checked = columnsState[col.key];
                        return (
                          <label
                            key={col.key}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                              checked
                                ? 'bg-white border-slate-400 text-slate-900'
                                : 'bg-slate-100/70 border-slate-200 text-slate-500'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setColumnsState((prev) => ({
                                  ...prev,
                                  [col.key]: e.target.checked,
                                }))
                              }
                              className="sr-only"
                            />
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                checked
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {checked && <Check size={11} strokeWidth={3} />}
                            </span>
                            <span className="truncate">{col.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Formatting Toggles */}
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer">
                      <span>إظهار أسماء الأعمدة أعلى الجدول</span>
                      <input
                        type="checkbox"
                        checked={showColumnHeaders}
                        onChange={(e) => setShowColumnHeaders(e.target.checked)}
                        className="rounded border-slate-300 accent-slate-900"
                      />
                    </label>
                    {columnsState.serial && (
                      <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer">
                        <span>تعبئة الأرقام التسلسلية تلقائياً</span>
                        <input
                          type="checkbox"
                          checked={showRowNumbers}
                          onChange={(e) => setShowRowNumbers(e.target.checked)}
                          className="rounded border-slate-300 accent-slate-900"
                        />
                      </label>
                    )}
                    <label className="flex items-center justify-between text-xs font-bold text-slate-700 cursor-pointer">
                      <span>تظليل خفيف للسطور المتبادلة</span>
                      <input
                        type="checkbox"
                        checked={stripedRows}
                        onChange={(e) => setStripedRows(e.target.checked)}
                        className="rounded border-slate-300 accent-slate-900"
                      />
                    </label>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-bold text-slate-700">حدة خطوط الجدول</span>
                      <div className="flex gap-1 bg-slate-200/70 p-0.5 rounded-md">
                        <button
                          type="button"
                          onClick={() => setBorderStyle('crisp')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                            borderStyle === 'crisp'
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600'
                          }`}
                        >
                          واضحة
                        </button>
                        <button
                          type="button"
                          onClick={() => setBorderStyle('medium')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors ${
                            borderStyle === 'medium'
                              ? 'bg-white text-slate-900'
                              : 'text-slate-600'
                          }`}
                        >
                          هادئة
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-bold text-slate-700">حجم خط الأعمدة</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min="9"
                          max="15"
                          value={headerFontSize}
                          onChange={(e) => setHeaderFontSize(Number(e.target.value))}
                          className="w-24 accent-slate-900"
                        />
                        <span className="text-xs font-mono font-bold text-slate-700 w-6 text-center tabular-nums">
                          {headerFontSize}
                        </span>
                      </div>
                    </div>
                  </div>
                </aside>

                {/* Live Paper Preview Stage */}
                <div className="flex-1 bg-slate-200/75 overflow-y-auto p-6 md:p-8 flex flex-col items-center gap-6 custom-scrollbar">
                  {Array.from({ length: Math.min(pagesCount, 3) }).map((_, pIdx) => (
                    <div
                      key={pIdx}
                      className="bg-white border border-slate-300 shadow-lg shrink-0"
                      style={{
                        width: orientation === 'portrait' ? '210mm' : '297mm',
                        minHeight: orientation === 'portrait' ? '297mm' : '210mm',
                        padding: '8mm',
                        maxWidth: '100%',
                      }}
                    >
                      {renderBlankSheetTable(pIdx)}
                    </div>
                  ))}
                  {pagesCount > 3 && (
                    <div className="text-xs font-bold text-slate-600 pb-4 tabular-nums">
                      سيتم طباعة جميع الصفحات ({pagesCount} صفحات إجمالاً) بنفس التنسيق عند الضغط على طباعة
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
