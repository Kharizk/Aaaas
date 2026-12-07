import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, Check, RotateCcw, Columns3, FileSpreadsheet } from 'lucide-react';
import { Branch } from '../types';
import { useSystemSettings } from './SystemSettingsContext';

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
  branches?: Branch[];
  defaultListName?: string;
  defaultDate?: string;
}

const DEFAULT_COLUMN_LABELS: Record<string, string> = {
  serial: '#',
  code: 'كود الصنف / الباركود',
  name: 'اسم الصنف',
  cartonQty: 'الكرتون',
  qty: 'الكمية',
  unit: 'الوحدة',
  cartonPrice: 'سعر الكرتون',
  piecePrice: 'سعر الحبة',
  expiry: 'الصلاحية',
  note: 'ملاحظات',
};

export const BlankInventorySheetModal: React.FC<BlankInventorySheetModalProps> = ({
  isOpen,
  onClose,
  initialVisibleColumns,
  customColumns = [],
  branches = [],
  defaultListName = '',
  defaultDate = '',
}) => {
  const { settings } = useSystemSettings();
  const todayStr = new Date().toISOString().split('T')[0];

  const [showSimpleHeader, setShowSimpleHeader] = useState<boolean>(true);
  const [companyName, setCompanyName] = useState<string>('');
  const [branchName, setBranchName] = useState<string>('');
  const [warehouseName, setWarehouseName] = useState<string>('');
  const [listTitle, setListTitle] = useState<string>('');
  const [sheetDate, setSheetDate] = useState<string>(defaultDate || todayStr);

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
  const [columnLabels, setColumnLabels] = useState<Record<string, string>>(DEFAULT_COLUMN_LABELS);

  const handleColumnLabelChange = (key: string, value: string) => {
    setColumnLabels((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const activeColumns = useMemo(() => {
    const baseDefs: BlankColumnConfig[] = [
      { key: 'serial', label: columnLabels.serial ?? DEFAULT_COLUMN_LABELS.serial, widthPercent: 5, align: 'center' },
      { key: 'code', label: columnLabels.code ?? DEFAULT_COLUMN_LABELS.code, widthPercent: 15, align: 'center' },
      { key: 'name', label: columnLabels.name ?? DEFAULT_COLUMN_LABELS.name, widthPercent: 31, align: 'right' },
      { key: 'cartonQty', label: columnLabels.cartonQty ?? DEFAULT_COLUMN_LABELS.cartonQty, widthPercent: 9, align: 'center' },
      { key: 'qty', label: columnLabels.qty ?? DEFAULT_COLUMN_LABELS.qty, widthPercent: 9, align: 'center' },
      { key: 'unit', label: columnLabels.unit ?? DEFAULT_COLUMN_LABELS.unit, widthPercent: 9, align: 'center' },
      { key: 'cartonPrice', label: columnLabels.cartonPrice ?? DEFAULT_COLUMN_LABELS.cartonPrice, widthPercent: 10, align: 'center' },
      { key: 'piecePrice', label: columnLabels.piecePrice ?? DEFAULT_COLUMN_LABELS.piecePrice, widthPercent: 10, align: 'center' },
      { key: 'expiry', label: columnLabels.expiry ?? DEFAULT_COLUMN_LABELS.expiry, widthPercent: 11, align: 'center' },
      { key: 'note', label: columnLabels.note ?? DEFAULT_COLUMN_LABELS.note, widthPercent: 14, align: 'right' },
    ];

    const chosen = baseDefs.filter(
      (col) => columnsState[col.key as keyof typeof columnsState]
    );

    const customDefs: BlankColumnConfig[] = customColumns.map((c) => ({
      key: c.id,
      label: columnLabels[c.id] ?? c.name,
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
  }, [columnsState, columnLabels, customColumns]);

  useEffect(() => {
    if (!isOpen) return;
    setCompanyName((prev) => prev || settings.orgName || '');
    setBranchName((prev) => prev || (branches.length === 1 ? branches[0].name : ''));
    setListTitle((prev) => prev || defaultListName || '');
    setSheetDate((prev) => prev || defaultDate || new Date().toISOString().split('T')[0]);
  }, [isOpen, settings.orgName, branches, defaultListName, defaultDate]);

  if (!isOpen) return null;

  const lineColor = borderStyle === 'crisp' ? '#1E293B' : '#94A3B8';
  const headerBg = borderStyle === 'crisp' ? '#F1F5F9' : '#F8FAFC';

  const handleReset = () => {
    setShowSimpleHeader(true);
    setCompanyName(settings.orgName || '');
    setBranchName(branches.length === 1 ? branches[0].name : '');
    setWarehouseName('');
    setListTitle(defaultListName || '');
    setSheetDate(defaultDate || new Date().toISOString().split('T')[0]);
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
    setColumnLabels(DEFAULT_COLUMN_LABELS);
  };

  const renderBlankSheetTable = (pageIndex: number, isPreview: boolean = false) => {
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
        {showSimpleHeader && (
          <div
            style={{
              border: `1.5px solid ${lineColor}`,
              borderBottom: 'none',
              backgroundColor: '#FFFFFF',
              WebkitPrintColorAdjust: 'exact',
              printColorAdjust: 'exact',
            }}
          >
            {/* Row 1: Company Name & Date */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '7px 10px',
                backgroundColor: headerBg,
                borderBottom: `1px solid ${lineColor}`,
                WebkitPrintColorAdjust: 'exact',
                printColorAdjust: 'exact',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', minWidth: 0 }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                  اسم الشركة:
                </span>
                <span style={{ fontSize: '13px', fontWeight: 900, color: '#0F172A' }}>
                  {companyName.trim() || '........................................'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', flexShrink: 0 }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                  التاريخ:
                </span>
                <span
                  className="tabular-nums font-mono"
                  style={{ fontSize: '11px', fontWeight: 800, color: '#0F172A', direction: 'ltr' }}
                >
                  {sheetDate.trim() || '____ / ____ / 20__'}
                </span>
              </div>
            </div>

            {/* Row 2: List Name | Branch | Warehouse */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              }}
            >
              <div
                style={{
                  padding: '6px 10px',
                  borderLeft: `1px solid ${lineColor}`,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '5px',
                }}
              >
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                  اسم القائمة:
                </span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F172A' }}>
                  {listTitle.trim() || '........................'}
                </span>
              </div>
              <div
                style={{
                  padding: '6px 10px',
                  borderLeft: `1px solid ${lineColor}`,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '5px',
                }}
              >
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                  الفرع:
                </span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F172A' }}>
                  {branchName.trim() || '........................'}
                </span>
              </div>
              <div
                style={{
                  padding: '6px 10px',
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: '5px',
                }}
              >
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>
                  اسم المخزن:
                </span>
                <span style={{ fontSize: '11px', fontWeight: 800, color: '#0F172A' }}>
                  {warehouseName.trim() || '........................'}
                </span>
              </div>
            </div>
          </div>
        )}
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
                    {isPreview ? (
                      <input
                        type="text"
                        value={col.label}
                        onChange={(e) => handleColumnLabelChange(col.key, e.target.value)}
                        title="اضغط لتعديل اسم العمود"
                        aria-label={`تعديل اسم عمود ${col.label}`}
                        style={{
                          width: '100%',
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          padding: 0,
                          margin: 0,
                          fontSize: 'inherit',
                          fontWeight: 'inherit',
                          color: 'inherit',
                          textAlign: col.align || 'center',
                        }}
                        className="focus:bg-white focus:ring-1 focus:ring-slate-400 rounded-xs transition-colors"
                      />
                    ) : (
                      col.label
                    )}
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

  const columnOptions: { key: keyof typeof columnsState; defaultLabel: string }[] = [
    { key: 'serial', defaultLabel: DEFAULT_COLUMN_LABELS.serial },
    { key: 'code', defaultLabel: DEFAULT_COLUMN_LABELS.code },
    { key: 'name', defaultLabel: DEFAULT_COLUMN_LABELS.name },
    { key: 'cartonQty', defaultLabel: DEFAULT_COLUMN_LABELS.cartonQty },
    { key: 'qty', defaultLabel: DEFAULT_COLUMN_LABELS.qty },
    { key: 'unit', defaultLabel: DEFAULT_COLUMN_LABELS.unit },
    { key: 'cartonPrice', defaultLabel: DEFAULT_COLUMN_LABELS.cartonPrice },
    { key: 'piecePrice', defaultLabel: DEFAULT_COLUMN_LABELS.piecePrice },
    { key: 'expiry', defaultLabel: DEFAULT_COLUMN_LABELS.expiry },
    { key: 'note', defaultLabel: DEFAULT_COLUMN_LABELS.note },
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
                      ورقة جرد يدوي فارغة
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold tabular-nums">
                      <span>{showSimpleHeader ? 'بترويسة بسيطة' : 'بدون ترويسة'}</span>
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
                    <span>طباعة الورقة</span>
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
                  {/* Simple Header Section */}
                  <div className="space-y-3">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-xs font-black text-slate-800">
                        ترويسة بسيطة أعلى الورقة
                      </span>
                      <input
                        type="checkbox"
                        checked={showSimpleHeader}
                        onChange={(e) => setShowSimpleHeader(e.target.checked)}
                        className="rounded border-slate-300 accent-slate-900"
                      />
                    </label>

                    {showSimpleHeader && (
                      <div className="space-y-2.5 pt-1">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            اسم الشركة
                          </label>
                          <input
                            type="text"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            placeholder="اتركه فارغاً للكتابة يدوياً..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              الفرع
                            </label>
                            <input
                              type="text"
                              list="blank-sheet-branches"
                              value={branchName}
                              onChange={(e) => setBranchName(e.target.value)}
                              placeholder="اسم الفرع..."
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                            />
                            {branches.length > 0 && (
                              <datalist id="blank-sheet-branches">
                                {branches.map((b) => (
                                  <option key={b.id} value={b.name} />
                                ))}
                              </datalist>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              اسم المخزن
                            </label>
                            <input
                              type="text"
                              value={warehouseName}
                              onChange={(e) => setWarehouseName(e.target.value)}
                              placeholder="اسم المخزن..."
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-600 mb-1">
                            اسم القائمة
                          </label>
                          <input
                            type="text"
                            value={listTitle}
                            onChange={(e) => setListTitle(e.target.value)}
                            placeholder="مثال: جرد المخزون الشهري..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-bold text-slate-600">
                              التاريخ
                            </label>
                            {sheetDate && (
                              <button
                                type="button"
                                onClick={() => setSheetDate('')}
                                className="text-[10px] font-bold text-slate-500 hover:text-slate-900"
                              >
                                جعل التاريخ فارغاً
                              </button>
                            )}
                          </div>
                          <input
                            type="date"
                            value={sheetDate}
                            onChange={(e) => setSheetDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-slate-900 tabular-nums outline-none focus:border-slate-900"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Orientation */}
                  <div className="pt-4 border-t border-slate-200 space-y-2">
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

                  {/* Columns Checklist & Rename */}
                  <div className="pt-4 border-t border-slate-200 space-y-2.5">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-800">
                        <Columns3 size={14} className="text-slate-600" />
                        <span>أعمدة الجدول وتسمياتها</span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-semibold mt-0.5">
                        عدّل اسم أي عمود هنا أو بالضغط عليه في المعاينة
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      {columnOptions.map((col) => {
                        const checked = columnsState[col.key];
                        const currentLabel = columnLabels[col.key] ?? col.defaultLabel;
                        const isRenamed = currentLabel !== col.defaultLabel;
                        return (
                          <div
                            key={col.key}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border transition-colors ${
                              checked
                                ? 'bg-white border-slate-300'
                                : 'bg-slate-100/70 border-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setColumnsState((prev) => ({
                                  ...prev,
                                  [col.key]: !prev[col.key],
                                }))
                              }
                              aria-label={checked ? `إخفاء عمود ${currentLabel}` : `إظهار عمود ${currentLabel}`}
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                checked
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {checked && <Check size={11} strokeWidth={3} />}
                            </button>
                            <input
                              type="text"
                              value={currentLabel}
                              onChange={(e) => handleColumnLabelChange(col.key, e.target.value)}
                              placeholder={col.defaultLabel}
                              className={`flex-1 min-w-0 bg-transparent text-xs font-bold outline-none px-1 py-0.5 rounded focus:bg-slate-50 ${
                                checked ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            />
                            {isRenamed && (
                              <button
                                type="button"
                                onClick={() => handleColumnLabelChange(col.key, col.defaultLabel)}
                                title={`استعادة الاسم الافتراضي (${col.defaultLabel})`}
                                aria-label={`استعادة الاسم الافتراضي ${col.defaultLabel}`}
                                className="p-1 text-slate-400 hover:text-slate-800 rounded transition-colors shrink-0"
                              >
                                <RotateCcw size={12} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                      {customColumns.map((col) => {
                        const currentLabel = columnLabels[col.id] ?? col.name;
                        const isRenamed = currentLabel !== col.name;
                        return (
                          <div
                            key={col.id}
                            className="flex items-center gap-2 px-2 py-1.5 rounded-lg border bg-white border-slate-300"
                          >
                            <span className="w-4 h-4 rounded flex items-center justify-center border bg-slate-900 border-slate-900 text-white shrink-0">
                              <Check size={11} strokeWidth={3} />
                            </span>
                            <input
                              type="text"
                              value={currentLabel}
                              onChange={(e) => handleColumnLabelChange(col.id, e.target.value)}
                              placeholder={col.name}
                              className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-900 outline-none px-1 py-0.5 rounded focus:bg-slate-50"
                            />
                            {isRenamed && (
                              <button
                                type="button"
                                onClick={() => handleColumnLabelChange(col.id, col.name)}
                                title={`استعادة الاسم الافتراضي (${col.name})`}
                                className="p-1 text-slate-400 hover:text-slate-800 rounded transition-colors shrink-0"
                              >
                                <RotateCcw size={12} />
                              </button>
                            )}
                          </div>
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
                      {renderBlankSheetTable(pIdx, true)}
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
