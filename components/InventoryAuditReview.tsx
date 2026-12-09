import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as XLSX from 'xlsx';
import Decimal from 'decimal.js';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  Printer,
  Search,
  RotateCcw,
  ArrowUpCircle,
  ArrowDownCircle,
  CheckCircle2,
  SlidersHorizontal,
  X,
  ArrowUpDown,
  FileCheck2,
  Columns3,
  AlertTriangle,
} from 'lucide-react';
import { Product } from '../types';
import { ReportLayout } from './ReportLayout';
import { ReportPrintToolbar } from './ReportPrintContext';
import { useNotification } from './Notifications';

interface InventoryAuditReviewProps {
  products?: Product[];
}

interface ColumnMapping {
  code: number;
  name: number;
  unit: number;
  availableQty: number;
  actualQty: number;
  diff: number;
}

interface ParsedAuditRow {
  id: string;
  rowIndex: number;
  code: string;
  name: string;
  unit: string;
  availableQty: number | null;
  actualQty: number | null;
  fileDiff: number | null;
  matchedProduct?: Product;
}

interface EvaluatedAuditRow extends ParsedAuditRow {
  variance: number;
  status: 'surplus' | 'shortage' | 'matched';
  estimatedValueImpact: number | null;
}

type ViewMode = 'split' | 'surplus' | 'shortage' | 'matched' | 'all';
type SortMode = 'file' | 'variance_desc' | 'name_asc';
type CalcMode = 'actual_minus_available' | 'file_diff';
type PrintScope = 'split' | 'surplus' | 'shortage' | 'all';

const HEADER_ALIASES: Record<keyof ColumnMapping, string[]> = {
  code: [
    'رقم الصنف',
    'كود الصنف',
    'رقم المنتج',
    'كود المنتج',
    'الباركود',
    'باركود',
    'رمز الصنف',
    'كود',
    'item code',
    'item no',
    'code',
    'sku',
    'barcode',
  ],
  name: [
    'اسم الصنف',
    'اسم المنتج',
    'الصنف',
    'البيان',
    'الوصف',
    'المادة',
    'item name',
    'product name',
    'description',
    'name',
  ],
  unit: ['الوحدة', 'وحدة القياس', 'وحدة', 'unit', 'uom'],
  availableQty: [
    'الكمية المتوفرة',
    'الكمية المتوفر',
    'الكميه المتوفره',
    'الكميه المتوفر',
    'الكمية الدفترية',
    'الرصيد الدفتري',
    'رصيد النظام',
    'الكمية بالنظام',
    'المتوفرة',
    'المتوفر',
    'الرصيد',
    'available qty',
    'available',
    'system qty',
    'book qty',
    'on hand',
  ],
  actualQty: [
    'الجرد الفعلي',
    'الكمية الفعلية',
    'الكميه الفعليه',
    'الفعلي',
    'الجرد',
    'الكمية المجردة',
    'المجرد',
    'actual count',
    'actual qty',
    'actual',
    'counted',
    'physical',
  ],
  diff: [
    'الفرق',
    'الفروقات',
    'الفرق في الكمية',
    'الزيادة / النقصان',
    'الزيادة والنقصان',
    'difference',
    'variance',
    'diff',
  ],
};

function normalizeHeaderText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/أ|إ|آ/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeArabicDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function parseAuditNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }

  let str = normalizeArabicDigits(String(raw)).trim();
  if (!str || str === '-' || str === '--' || str === '—') return null;

  let sign = 1;
  if (/^\(.*\)$/.test(str)) {
    sign = -1;
    str = str.slice(1, -1).trim();
  }
  if (/نقص|عجز|shortage|deficit/i.test(str)) {
    sign = -1;
  } else if (/زيادة|فائض|surplus/i.test(str)) {
    sign = 1;
  }

  if (str.endsWith('-') && !str.startsWith('-')) {
    sign = -1;
    str = str.slice(0, -1).trim();
  }

  const cleaned = str
    .replace(/[,٬\s]/g, '')
    .replace(/[^\d.+-]/g, '');

  if (!cleaned || cleaned === '-' || cleaned === '+') return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return parsed < 0 ? parsed : parsed * sign;
}

function formatQty(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const dec = new Decimal(val).toDecimalPlaces(3);
  return dec.toString();
}

function formatSignedVariance(val: number): string {
  if (val === 0) return '0';
  const formatted = new Decimal(Math.abs(val)).toDecimalPlaces(3).toString();
  return val > 0 ? `+${formatted}` : `-${formatted}`;
}

function detectHeaderAndMapping(rawRows: unknown[][]): {
  headerRowIndex: number;
  headers: string[];
  mapping: ColumnMapping;
} {
  let bestRowIdx = 0;
  let bestScore = -1;

  const scanLimit = Math.min(rawRows.length, 15);
  for (let r = 0; r < scanLimit; r++) {
    const row = rawRows[r] || [];
    const normalizedCells = row.map(normalizeHeaderText);
    let score = 0;
    (Object.keys(HEADER_ALIASES) as (keyof ColumnMapping)[]).forEach((field) => {
      const aliases = HEADER_ALIASES[field].map(normalizeHeaderText);
      const matched = normalizedCells.some(
        (cell) =>
          cell.length > 0 &&
          aliases.some((alias) => cell === alias || cell.includes(alias))
      );
      if (matched) score += 1;
    });
    if (score > bestScore) {
      bestScore = score;
      bestRowIdx = r;
    }
  }

  const rawHeaderRow = rawRows[bestRowIdx] || [];
  const maxLen = Math.max(
    rawHeaderRow.length,
    ...rawRows.slice(bestRowIdx, bestRowIdx + 5).map((r) => (r ? r.length : 0))
  );
  const headers = Array.from({ length: maxLen }, (_, idx) => {
    const label = String(rawHeaderRow[idx] ?? '').trim();
    return label || `عمود ${idx + 1}`;
  });

  const normalizedHeaders = headers.map(normalizeHeaderText);
  const usedCols = new Set<number>();

  const findColumn = (field: keyof ColumnMapping): number => {
    const aliases = HEADER_ALIASES[field].map(normalizeHeaderText);
    for (const alias of aliases) {
      const exactIdx = normalizedHeaders.findIndex(
        (h, idx) => !usedCols.has(idx) && h === alias
      );
      if (exactIdx !== -1) {
        usedCols.add(exactIdx);
        return exactIdx;
      }
    }
    for (const alias of aliases) {
      const partialIdx = normalizedHeaders.findIndex(
        (h, idx) => !usedCols.has(idx) && h.length > 0 && (h.includes(alias) || alias.includes(h))
      );
      if (partialIdx !== -1) {
        usedCols.add(partialIdx);
        return partialIdx;
      }
    }
    return -1;
  };

  const mapping: ColumnMapping = {
    code: findColumn('code'),
    name: findColumn('name'),
    unit: findColumn('unit'),
    availableQty: findColumn('availableQty'),
    actualQty: findColumn('actualQty'),
    diff: findColumn('diff'),
  };

  return { headerRowIndex: bestRowIdx, headers, mapping };
}

function isSummaryOrEmptyRow(code: string, name: string): boolean {
  const cleanCode = code.trim();
  const cleanName = normalizeHeaderText(name);
  if (!cleanCode && !cleanName) return true;
  const totalKeywords = ['الاجمالي', 'المجموع', 'اجمالي', 'مجموع', 'total', 'grand total', 'sum'];
  if (!cleanCode && totalKeywords.some((k) => cleanName === normalizeHeaderText(k))) {
    return true;
  }
  return false;
}

export const InventoryAuditReview: React.FC<InventoryAuditReviewProps> = ({ products = [] }) => {
  const { notify } = useNotification();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [rawSheetRows, setRawSheetRows] = useState<unknown[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [headerRowIndex, setHeaderRowIndex] = useState<number>(0);
  const [mapping, setMapping] = useState<ColumnMapping>({
    code: -1,
    name: -1,
    unit: -1,
    availableQty: -1,
    actualQty: -1,
    diff: -1,
  });

  const [parsedRows, setParsedRows] = useState<ParsedAuditRow[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [calcMode, setCalcMode] = useState<CalcMode>('actual_minus_available');
  const [sortMode, setSortMode] = useState<SortMode>('variance_desc');
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [showMappingDrawer, setShowMappingDrawer] = useState(false);
  const [printScope, setPrintScope] = useState<PrintScope | null>(null);

  const productLookup = useMemo(() => {
    const byCode = new Map<string, Product>();
    const byName = new Map<string, Product>();
    products.forEach((p) => {
      if (p.code) byCode.set(p.code.trim().toLowerCase(), p);
      if (p.name) byName.set(normalizeHeaderText(p.name), p);
    });
    return { byCode, byName };
  }, [products]);

  const buildRowsFromSheet = (
    rowsMatrix: unknown[][],
    hdrIdx: number,
    colMap: ColumnMapping
  ): ParsedAuditRow[] => {
    const dataSlice = rowsMatrix.slice(hdrIdx + 1);
    const result: ParsedAuditRow[] = [];

    dataSlice.forEach((row, idx) => {
      const cells = Array.isArray(row) ? row : [];
      const code = colMap.code >= 0 ? String(cells[colMap.code] ?? '').trim() : '';
      const name = colMap.name >= 0 ? String(cells[colMap.name] ?? '').trim() : '';
      const unit = colMap.unit >= 0 ? String(cells[colMap.unit] ?? '').trim() : '';
      const availableQty =
        colMap.availableQty >= 0 ? parseAuditNumber(cells[colMap.availableQty]) : null;
      const actualQty = colMap.actualQty >= 0 ? parseAuditNumber(cells[colMap.actualQty]) : null;
      const fileDiff = colMap.diff >= 0 ? parseAuditNumber(cells[colMap.diff]) : null;

      if (isSummaryOrEmptyRow(code, name)) return;
      if (
        availableQty === null &&
        actualQty === null &&
        fileDiff === null &&
        !code &&
        !name
      ) {
        return;
      }

      const matchedProduct =
        (code ? productLookup.byCode.get(code.toLowerCase()) : undefined) ||
        (name ? productLookup.byName.get(normalizeHeaderText(name)) : undefined);

      result.push({
        id: `audit-${idx}-${code || name}`,
        rowIndex: idx + 1,
        code,
        name: name || code || `صنف #${idx + 1}`,
        unit: unit || '—',
        availableQty,
        actualQty,
        fileDiff,
        matchedProduct,
      });
    });

    return result;
  };

  const loadSheetIntoView = (wb: XLSX.WorkBook, sheetName: string) => {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) return;
    const matrix = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: '',
      raw: true,
    }) as unknown[][];

    if (matrix.length === 0) {
      setRawSheetRows([]);
      setHeaders([]);
      setParsedRows([]);
      notify('ورقة العمل المحددة فارغة', 'warning');
      return;
    }

    const detected = detectHeaderAndMapping(matrix);
    setRawSheetRows(matrix);
    setHeaderRowIndex(detected.headerRowIndex);
    setHeaders(detected.headers);
    setMapping(detected.mapping);
    setSelectedSheet(sheetName);

    const rows = buildRowsFromSheet(matrix, detected.headerRowIndex, detected.mapping);
    setParsedRows(rows);
    setUnitFilter('all');
    setSearchQuery('');

    const hasComparableCols =
      (detected.mapping.availableQty >= 0 && detected.mapping.actualQty >= 0) ||
      detected.mapping.diff >= 0;
    if (!hasComparableCols) {
      setShowMappingDrawer(true);
      notify('تم استيراد الملف — يرجى التحقق من مطابقة الأعمدة', 'warning');
    } else {
      setShowMappingDrawer(false);
      notify(`تم تحليل ${rows.length} صنف وفصل الزيادة عن النقصان`, 'success');
    }
  };

  const handleFileProcess = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['xlsx', 'xls', 'csv'].includes(ext)) {
      notify('يرجى اختيار ملف Excel (.xlsx / .xls) أو CSV فقط', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result;
        const wb = XLSX.read(buffer, { type: 'array' });
        if (!wb.SheetNames.length) {
          notify('ملف الإكسل لا يحتوي على أي أوراق عمل', 'error');
          return;
        }
        setWorkbook(wb);
        setFileName(file.name);
        setSheetNames(wb.SheetNames);
        loadSheetIntoView(wb, wb.SheetNames[0]);
      } catch (err) {
        console.error(err);
        notify('تعذر قراءة ملف الإكسل، تأكد من سلامة الملف', 'error');
      }
    };
    reader.onerror = () => {
      notify('حدث خطأ أثناء فتح الملف', 'error');
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileProcess(file);
    e.target.value = '';
  };

  const handleMappingChange = (field: keyof ColumnMapping, colIndex: number) => {
    const nextMap = { ...mapping, [field]: colIndex };
    setMapping(nextMap);
    setParsedRows(buildRowsFromSheet(rawSheetRows, headerRowIndex, nextMap));
  };

  const handleInlineActualEdit = (rowId: string, newValStr: string) => {
    const parsedVal = newValStr.trim() === '' ? null : parseAuditNumber(newValStr);
    setParsedRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, actualQty: parsedVal } : row))
    );
  };

  const evaluatedRows = useMemo<EvaluatedAuditRow[]>(() => {
    return parsedRows.map((row) => {
      let variance = 0;

      if (calcMode === 'actual_minus_available') {
        if (row.actualQty !== null && row.availableQty !== null) {
          variance = new Decimal(row.actualQty).minus(row.availableQty).toNumber();
        } else if (row.fileDiff !== null) {
          variance = row.fileDiff;
        }
      } else {
        if (row.fileDiff !== null) {
          variance = row.fileDiff;
        } else if (row.actualQty !== null && row.availableQty !== null) {
          variance = new Decimal(row.actualQty).minus(row.availableQty).toNumber();
        }
      }

      const status: EvaluatedAuditRow['status'] =
        variance > 0 ? 'surplus' : variance < 0 ? 'shortage' : 'matched';

      let estimatedValueImpact: number | null = null;
      if (row.matchedProduct) {
        const unitCost = parseFloat(row.matchedProduct.costPrice || row.matchedProduct.price || '');
        if (Number.isFinite(unitCost) && unitCost > 0) {
          estimatedValueImpact = new Decimal(variance).times(unitCost).toDecimalPlaces(2).toNumber();
        }
      }

      return {
        ...row,
        variance,
        status,
        estimatedValueImpact,
      };
    });
  }, [parsedRows, calcMode]);

  const uniqueUnits = useMemo(() => {
    const set = new Set<string>();
    evaluatedRows.forEach((r) => {
      if (r.unit && r.unit !== '—') set.add(r.unit);
    });
    return Array.from(set);
  }, [evaluatedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = evaluatedRows.filter((r) => {
      if (unitFilter !== 'all' && r.unit !== unitFilter) return false;
      if (q) {
        const hitCode = r.code.toLowerCase().includes(q);
        const hitName = r.name.toLowerCase().includes(q);
        if (!hitCode && !hitName) return false;
      }
      return true;
    });

    if (sortMode === 'variance_desc') {
      return [...list].sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance));
    }
    if (sortMode === 'name_asc') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    }
    return list;
  }, [evaluatedRows, unitFilter, searchQuery, sortMode]);

  const surplusRows = useMemo(
    () => filteredRows.filter((r) => r.status === 'surplus'),
    [filteredRows]
  );
  const shortageRows = useMemo(
    () => filteredRows.filter((r) => r.status === 'shortage'),
    [filteredRows]
  );
  const matchedRows = useMemo(
    () => filteredRows.filter((r) => r.status === 'matched'),
    [filteredRows]
  );

  const summary = useMemo(() => {
    const allSurplus = evaluatedRows.filter((r) => r.status === 'surplus');
    const allShortage = evaluatedRows.filter((r) => r.status === 'shortage');
    const allMatched = evaluatedRows.filter((r) => r.status === 'matched');

    const totalSurplusQty = allSurplus
      .reduce((acc, r) => acc.plus(r.variance), new Decimal(0))
      .toDecimalPlaces(3)
      .toNumber();

    const totalShortageQty = allShortage
      .reduce((acc, r) => acc.plus(Math.abs(r.variance)), new Decimal(0))
      .toDecimalPlaces(3)
      .toNumber();

    const netQty = new Decimal(totalSurplusQty).minus(totalShortageQty).toDecimalPlaces(3).toNumber();

    const matchRate =
      evaluatedRows.length > 0
        ? Math.round((allMatched.length / evaluatedRows.length) * 100)
        : 0;

    return {
      totalCount: evaluatedRows.length,
      surplusCount: allSurplus.length,
      shortageCount: allShortage.length,
      matchedCount: allMatched.length,
      totalSurplusQty,
      totalShortageQty,
      netQty,
      matchRate,
    };
  }, [evaluatedRows]);

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'رقم الصنف': '1001',
        'اسم الصنف': 'أرز بسمتي 5 كجم',
        الوحدة: 'كيس',
        'الكمية المتوفرة': 20,
        'الجرد الفعلي': 23,
        الفرق: 3,
      },
      {
        'رقم الصنف': '1002',
        'اسم الصنف': 'زيت نباتي 1.5 لتر',
        الوحدة: 'حبة',
        'الكمية المتوفرة': 35,
        'الجرد الفعلي': 31,
        الفرق: -4,
      },
      {
        'رقم الصنف': '1003',
        'اسم الصنف': 'سكر ناعم 2 كجم',
        الوحدة: 'كيس',
        'الكمية المتوفرة': 50,
        'الجرد الفعلي': 50,
        الفرق: 0,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 15 },
      { wch: 30 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'نموذج الجرد');
    XLSX.writeFile(wb, 'نموذج_مراجعة_الجرد.xlsx');
  };

  const toExportSheetRows = (rows: EvaluatedAuditRow[], diffLabel: string) =>
    rows.map((r, idx) => ({
      '#': idx + 1,
      'رقم الصنف': r.code || '—',
      'اسم الصنف': r.name,
      الوحدة: r.unit,
      'الكمية المتوفرة': r.availableQty ?? '',
      'الجرد الفعلي': r.actualQty ?? '',
      [diffLabel]: r.variance,
    }));

  const handleExportSplitWorkbook = () => {
    if (!evaluatedRows.length) return;
    const wb = XLSX.utils.book_new();

    const wsSurplus = XLSX.utils.json_to_sheet(
      toExportSheetRows(surplusRows, 'مقدار الزيادة')
    );
    wsSurplus['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 32 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, wsSurplus, 'الزيادة');

    const wsShortage = XLSX.utils.json_to_sheet(
      toExportSheetRows(shortageRows, 'مقدار النقصان')
    );
    wsShortage['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 32 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 15 },
    ];
    XLSX.utils.book_append_sheet(wb, wsShortage, 'النقصان');

    const wsMatched = XLSX.utils.json_to_sheet(
      toExportSheetRows(matchedRows, 'الفرق')
    );
    wsMatched['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 32 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsMatched, 'المطابق');

    const summarySheetData = [
      { البند: 'إجمالي الأصناف المفحوصة', القيمة: summary.totalCount },
      { البند: 'عدد أصناف الزيادة', القيمة: summary.surplusCount },
      { البند: 'إجمالي وحدات الزيادة', القيمة: summary.totalSurplusQty },
      { البند: 'عدد أصناف النقصان', القيمة: summary.shortageCount },
      { البند: 'إجمالي وحدات النقصان', القيمة: summary.totalShortageQty },
      { البند: 'عدد الأصناف المطابقة', القيمة: summary.matchedCount },
      { البند: 'صافي الفرق', القيمة: summary.netQty },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summarySheetData);
    wsSummary['!cols'] = [{ wch: 28 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص المراجعة');

    const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'مراجعة_الجرد';
    XLSX.writeFile(wb, `${baseName}_مفصول_زيادة_ونقصان.xlsx`);
    notify('تم تصدير ملف الإكسل بأوراق منفصلة للزيادة والنقصان والمطابق', 'success');
  };

  const handleExportSingleCategory = (category: 'surplus' | 'shortage') => {
    const rows = category === 'surplus' ? surplusRows : shortageRows;
    const label = category === 'surplus' ? 'الزيادة' : 'النقصان';
    const diffHeader = category === 'surplus' ? 'مقدار الزيادة' : 'مقدار النقصان';
    if (!rows.length) {
      notify(`لا توجد أصناف في قائمة ${label} للتصدير`, 'warning');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(toExportSheetRows(rows, diffHeader));
    ws['!cols'] = [
      { wch: 6 },
      { wch: 16 },
      { wch: 32 },
      { wch: 12 },
      { wch: 16 },
      { wch: 15 },
      { wch: 15 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, label);
    const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'الجرد';
    XLSX.writeFile(wb, `${baseName}_${label}.xlsx`);
    notify(`تم تصدير كشف ${label} بنجاح`, 'success');
  };

  useEffect(() => {
    const handleAfterPrint = () => setPrintScope(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const triggerPrint = (scope: PrintScope) => {
    setPrintScope(scope);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const resetAll = () => {
    setWorkbook(null);
    setFileName('');
    setSheetNames([]);
    setSelectedSheet('');
    setRawSheetRows([]);
    setHeaders([]);
    setParsedRows([]);
    setSearchQuery('');
    setUnitFilter('all');
    setShowMappingDrawer(false);
  };

  const printPortalNode =
    typeof document !== 'undefined' ? document.getElementById('print-container') : null;

  const renderVarianceTable = (
    rows: EvaluatedAuditRow[],
    variant: 'surplus' | 'shortage' | 'matched' | 'all',
    compact: boolean = false
  ) => {
    if (rows.length === 0) {
      const emptyLabels: Record<typeof variant, string> = {
        surplus: 'لا توجد أي أصناف زيادة في هذا الملف',
        shortage: 'لا توجد أي أصناف نقصان في هذا الملف',
        matched: 'لا توجد أصناف مطابقة تماماً',
        all: 'لا توجد نتائج مطابقة للبحث الحالي',
      };
      return (
        <div className="py-12 px-4 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
          {emptyLabels[variant]}
        </div>
      );
    }

    return (
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-600 dark:text-slate-300">
              <th className="py-2.5 px-3 text-center w-10">#</th>
              <th className="py-2.5 px-3 whitespace-nowrap">رقم الصنف</th>
              <th className="py-2.5 px-3 min-w-[160px]">اسم الصنف</th>
              {!compact && <th className="py-2.5 px-3 text-center whitespace-nowrap">الوحدة</th>}
              <th className="py-2.5 px-3 text-center whitespace-nowrap">الكمية المتوفرة</th>
              <th className="py-2.5 px-3 text-center whitespace-nowrap">الجرد الفعلي</th>
              <th className="py-2.5 px-3 text-center whitespace-nowrap">
                {variant === 'surplus'
                  ? 'الزيادة (+)'
                  : variant === 'shortage'
                  ? 'النقصان (-)'
                  : 'الفرق'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {rows.map((row, idx) => {
              const isSurplus = row.status === 'surplus';
              const isShortage = row.status === 'shortage';

              return (
                <tr
                  key={row.id}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-3 text-center font-mono text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {row.code || '—'}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-slate-100">
                    <div className="leading-snug">{row.name}</div>
                    {compact && row.unit !== '—' && (
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {row.unit}
                      </div>
                    )}
                  </td>
                  {!compact && (
                    <td className="py-2.5 px-3 text-center text-slate-600 dark:text-slate-300 font-semibold whitespace-nowrap">
                      {row.unit}
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatQty(row.availableQty)}
                  </td>
                  <td className="py-2 px-2 text-center whitespace-nowrap">
                    <input
                      type="number"
                      step="any"
                      value={row.actualQty ?? ''}
                      onChange={(e) => handleInlineActualEdit(row.id, e.target.value)}
                      aria-label={`الجرد الفعلي لصنف ${row.name}`}
                      className="w-20 px-2 py-1 text-center font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md tabular-nums outline-none focus:border-slate-900 dark:focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900 transition-colors"
                    />
                  </td>
                  <td
                    className={`py-2.5 px-3 text-center font-mono font-black tabular-nums whitespace-nowrap ${
                      isSurplus
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isShortage
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span dir="ltr" className="inline-block">
                      {formatSignedVariance(row.variance)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderPrintSection = (title: string, rows: EvaluatedAuditRow[], diffHeading: string) => (
    <div className="mb-6 break-inside-avoid">
      <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1.5 mb-2">
        <h3 className="text-sm font-black text-slate-900">{title}</h3>
        <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
          العدد: {rows.length} صنف
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500 py-3">لا توجد أصناف ضمن هذه الفئة.</p>
      ) : (
        <table className="w-full text-right border-collapse text-xs">
          <thead>
            <tr className="bg-slate-800 text-white font-bold">
              <th className="p-1.5 border border-slate-300 w-9 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>#</th>
              <th className="p-1.5 border border-slate-300 w-28" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>رقم الصنف</th>
              <th className="p-1.5 border border-slate-300" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>اسم الصنف</th>
              <th className="p-1.5 border border-slate-300 w-20 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>الوحدة</th>
              <th className="p-1.5 border border-slate-300 w-24 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>الكمية المتوفرة</th>
              <th className="p-1.5 border border-slate-300 w-24 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>الجرد الفعلي</th>
              <th className="p-1.5 border border-slate-300 w-24 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>{diffHeading}</th>
            </tr>
          </thead>
          <tbody className="font-mono">
            {rows.map((row, idx) => (
              <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                <td className="p-1.5 border border-slate-300 text-center tabular-nums">{idx + 1}</td>
                <td className="p-1.5 border border-slate-300 tabular-nums">{row.code || '—'}</td>
                <td className="p-1.5 border border-slate-300 font-sans font-bold">{row.name}</td>
                <td className="p-1.5 border border-slate-300 text-center font-sans">{row.unit}</td>
                <td className="p-1.5 border border-slate-300 text-center tabular-nums">{formatQty(row.availableQty)}</td>
                <td className="p-1.5 border border-slate-300 text-center tabular-nums">{formatQty(row.actualQty)}</td>
                <td className="p-1.5 border border-slate-300 text-center font-black tabular-nums">
                  <span dir="ltr">{formatSignedVariance(row.variance)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden" dir="rtl">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Print Portal */}
      {printScope &&
        printPortalNode &&
        createPortal(
          <ReportLayout
            printOnly={true}
            title={
              printScope === 'surplus'
                ? 'تقرير أصناف الزيادة في الجرد'
                : printScope === 'shortage'
                ? 'تقرير أصناف النقصان في الجرد'
                : printScope === 'all'
                ? 'تقرير مراجعة الجرد الشامل'
                : 'تقرير مراجعة الجرد (فصل الزيادة عن النقصان)'
            }
            subtitle={fileName ? `الملف: ${fileName} · ${selectedSheet}` : 'مراجعة فروقات الجرد'}
          >
            <div className="grid grid-cols-4 gap-3 mb-5 p-3 border border-slate-300 bg-slate-50 text-xs font-bold tabular-nums">
              <div>
                <div className="text-slate-500 text-[10px]">إجمالي المفحوص</div>
                <div className="text-sm font-black font-mono">{summary.totalCount}</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">أصناف الزيادة (+)</div>
                <div className="text-sm font-black font-mono text-emerald-700">
                  {summary.surplusCount} (+{summary.totalSurplusQty})
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">أصناف النقصان (-)</div>
                <div className="text-sm font-black font-mono text-rose-700">
                  {summary.shortageCount} (-{summary.totalShortageQty})
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">الأصناف المطابقة</div>
                <div className="text-sm font-black font-mono">{summary.matchedCount}</div>
              </div>
            </div>

            {printScope === 'split' && (
              <>
                {renderPrintSection('أولاً: كشف الزيادة في الجرد (فائض)', surplusRows, 'الزيادة (+)')}
                {renderPrintSection('ثانياً: كشف النقصان في الجرد (عجز)', shortageRows, 'النقصان (-)')}
              </>
            )}
            {printScope === 'surplus' &&
              renderPrintSection('كشف الزيادة في الجرد (فائض)', surplusRows, 'الزيادة (+)')}
            {printScope === 'shortage' &&
              renderPrintSection('كشف النقصان في الجرد (عجز)', shortageRows, 'النقصان (-)')}
            {printScope === 'all' &&
              renderPrintSection('كافة أصناف ملف الجرد', filteredRows, 'الفرق')}
          </ReportLayout>,
          printPortalNode
        )}

      {/* Top Workspace Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <FileCheck2 size={22} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base font-black text-slate-900 dark:text-white truncate">
              مراجعة الجرد وفصل الزيادة عن النقصان
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums truncate">
              {fileName ? (
                <>
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate max-w-[220px]">
                    {fileName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{summary.totalCount} صنف</span>
                  <span aria-hidden="true">·</span>
                  <span>زيادة {summary.surplusCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>نقصان {summary.shortageCount}</span>
                </>
              ) : (
                <span>ارفع ملف Excel مطابقاً لأعمدة الجرد لاستخراج الزيادة والنقصان تلقائياً</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download size={14} />
            <span>تحميل نموذج Excel</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <UploadCloud size={15} />
            <span>{workbook ? 'رفع ملف آخر' : 'رفع ملف Excel'}</span>
          </button>

          {workbook && (
            <>
              <button
                type="button"
                onClick={handleExportSplitWorkbook}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet size={14} />
                <span>تصدير Excel مفصول</span>
              </button>

              <button
                type="button"
                onClick={() => triggerPrint('split')}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Printer size={14} />
                <span>طباعة المفصول</span>
              </button>

              <button
                type="button"
                onClick={resetAll}
                title="تفريغ والبدء بملف جديد"
                aria-label="إعادة ضبط"
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
              >
                <RotateCcw size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
        {!workbook ? (
          /* Empty Upload Dropzone */
          <div className="max-w-3xl mx-auto mt-8">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const droppedFile = e.dataTransfer.files?.[0];
                if (droppedFile) handleFileProcess(droppedFile);
              }}
              className={`bg-white dark:bg-slate-900 border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
                isDragging
                  ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <div className="w-14 h-14 mx-auto mb-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
                <FileSpreadsheet size={28} />
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                اسحب ملف جرد Excel هنا أو اضغط لاختياره
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto mb-6 leading-relaxed">
                يقرأ النظام ملفك تلقائياً ويفصل أصناف <strong className="text-emerald-700 dark:text-emerald-400">الزيادة (+)</strong> عن أصناف <strong className="text-rose-700 dark:text-rose-400">النقصان (-)</strong> في جداول مستقلة مع إمكانية التعديل المباشر والطباعة والتصدير في أوراق منفصلة.
              </p>

              <div className="flex items-center justify-center gap-3 flex-wrap mb-8">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg text-sm font-black transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <UploadCloud size={17} />
                  <span>اختيار ملف Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-5 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Download size={16} />
                  <span>تنزيل ملف نموذج جاهز</span>
                </button>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-5 text-right">
                <div className="text-xs font-black text-slate-700 dark:text-slate-300 mb-3">
                  الأعمدة التي يتم قراءتها تلقائياً من الملف:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  {[
                    'رقم الصنف',
                    'اسم الصنف',
                    'الوحدة',
                    'الكمية المتوفرة',
                    'الجرد الفعلي',
                    'الفرق',
                  ].map((col) => (
                    <div
                      key={col}
                      className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-center"
                    >
                      {col}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <ReportPrintToolbar
              reportTitle="إعدادات طباعة كشف الزيادة والنقصان"
              onPrint={() => triggerPrint('split')}
            />

            {/* 4-Column KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>إجمالي الأصناف المفحوصة</span>
                  <CheckCircle2 size={15} className="text-slate-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
                  {summary.totalCount}
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  مطابق: {summary.matchedCount} · نسبة المطابقة {summary.matchRate}%
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1.5">
                  <span>أصناف الزيادة (فائض)</span>
                  <ArrowUpCircle size={15} />
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {summary.surplusCount}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">صنف</span>
                </div>
                <div className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                  إجمالي الزيادة: +{summary.totalSurplusQty}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-400 mb-1.5">
                  <span>أصناف النقصان (عجز)</span>
                  <ArrowDownCircle size={15} />
                </div>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-black font-mono text-rose-700 dark:text-rose-400 tabular-nums">
                    {summary.shortageCount}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">صنف</span>
                </div>
                <div className="text-xs font-mono font-bold text-rose-700 dark:text-rose-400 mt-1 tabular-nums">
                  إجمالي النقصان: -{summary.totalShortageQty}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>صافي الفرق الكلي</span>
                  <ArrowUpDown size={15} className="text-slate-400" />
                </div>
                <div
                  dir="ltr"
                  className={`text-2xl font-black font-mono tabular-nums text-right ${
                    summary.netQty > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : summary.netQty < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatSignedVariance(summary.netQty)}
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1">
                  {summary.netQty > 0
                    ? 'صافي زيادة بالكميات'
                    : summary.netQty < 0
                    ? 'صافي عجز بالكميات'
                    : 'متزن بدون صافي فرق'}
                </div>
              </div>
            </div>

            {/* Filter & View Controls Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Segmented View Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
                  {[
                    { id: 'split' as ViewMode, label: 'فصل الزيادة والنقصان' },
                    { id: 'surplus' as ViewMode, label: `الزيادة فقط (${surplusRows.length})` },
                    { id: 'shortage' as ViewMode, label: `النقصان فقط (${shortageRows.length})` },
                    { id: 'matched' as ViewMode, label: `المطابق (${matchedRows.length})` },
                    { id: 'all' as ViewMode, label: `الكل (${filteredRows.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewMode(tab.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        viewMode === tab.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Search + Secondary Controls */}
                <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                  <div className="relative min-w-[200px] flex-1 max-w-xs">
                    <Search
                      size={14}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="بحث برقم الصنف أو اسمه..."
                      className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none focus:border-slate-900 dark:focus:border-slate-400"
                    />
                  </div>

                  {sheetNames.length > 1 && (
                    <select
                      value={selectedSheet}
                      onChange={(e) => workbook && loadSheetIntoView(workbook, e.target.value)}
                      aria-label="اختيار ورقة العمل"
                      className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                    >
                      {sheetNames.map((name) => (
                        <option key={name} value={name}>
                          ورقة: {name}
                        </option>
                      ))}
                    </select>
                  )}

                  {uniqueUnits.length > 0 && (
                    <select
                      value={unitFilter}
                      onChange={(e) => setUnitFilter(e.target.value)}
                      aria-label="تصفية حسب الوحدة"
                      className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                    >
                      <option value="all">كل الوحدات</option>
                      {uniqueUnits.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="ترتيب النتائج"
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                  >
                    <option value="variance_desc">الأكبر فرقاً أولاً</option>
                    <option value="file">ترتيب الملف الأصلي</option>
                    <option value="name_asc">أبجدياً حسب الاسم</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setShowMappingDrawer((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                      showMappingDrawer
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <SlidersHorizontal size={13} />
                    <span>مطابقة الأعمدة</span>
                  </button>
                </div>
              </div>

              {/* Optional Column Mapping & Calculation Mode Drawer */}
              {showMappingDrawer && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200">
                      <Columns3 size={14} />
                      <span>ربط أعمدة الإكسل وحساب الفرق</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">طريقة احتساب الفرق:</span>
                      <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                        <button
                          type="button"
                          onClick={() => setCalcMode('actual_minus_available')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors whitespace-nowrap ${
                            calcMode === 'actual_minus_available'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          تلقائي (الفعلي - المتوفرة)
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalcMode('file_diff')}
                          className={`px-2.5 py-1 rounded text-[11px] font-bold transition-colors whitespace-nowrap ${
                            calcMode === 'file_diff'
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          من عمود الفرق في الملف
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowMappingDrawer(false)}
                        aria-label="إغلاق مطابقة الأعمدة"
                        className="p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                    {(
                      [
                        { key: 'code', label: 'رقم الصنف' },
                        { key: 'name', label: 'اسم الصنف' },
                        { key: 'unit', label: 'الوحدة' },
                        { key: 'availableQty', label: 'الكمية المتوفرة' },
                        { key: 'actualQty', label: 'الجرد الفعلي' },
                        { key: 'diff', label: 'الفرق' },
                      ] as { key: keyof ColumnMapping; label: string }[]
                    ).map((field) => (
                      <div key={field.key}>
                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                          {field.label}
                        </label>
                        <select
                          value={mapping[field.key]}
                          onChange={(e) => handleMappingChange(field.key, Number(e.target.value))}
                          className="w-full px-2 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold outline-none"
                        >
                          <option value={-1}>— غير محدد —</option>
                          {headers.map((h, i) => (
                            <option key={i} value={i}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {mapping.availableQty === -1 && mapping.actualQty === -1 && mapping.diff === -1 && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-center justify-between gap-3 text-xs font-bold text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className="shrink-0" />
                  <span>
                    لم يتم التعرف تلقائياً على أعمدة الكميات أو الفرق. افتح &quot;مطابقة الأعمدة&quot; لربط الأعمدة من ملفك يدوياً.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMappingDrawer(true)}
                  className="px-3 py-1.5 bg-amber-900 text-white rounded-md text-xs font-bold whitespace-nowrap shrink-0"
                >
                  تحديد الأعمدة
                </button>
              </div>
            )}

            {/* Split View: Separate Surplus and Shortage Panels */}
            {viewMode === 'split' && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                {/* Surplus Panel */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/60 dark:bg-emerald-950/20 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <ArrowUpCircle size={18} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-black text-slate-900 dark:text-white">
                          أصناف الزيادة (الفائض)
                        </h2>
                        <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {surplusRows.length} صنف · إجمالي +{surplusRows.reduce((a, r) => a.plus(r.variance), new Decimal(0)).toDecimalPlaces(3).toString()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExportSingleCategory('surplus')}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded-md text-xs font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
                      >
                        <FileSpreadsheet size={13} className="text-emerald-700 dark:text-emerald-400" />
                        <span>Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerPrint('surplus')}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded-md text-xs font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
                      >
                        <Printer size={13} />
                        <span>طباعة</span>
                      </button>
                    </div>
                  </div>
                  {renderVarianceTable(surplusRows, 'surplus', true)}
                </section>

                {/* Shortage Panel */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-rose-50/60 dark:bg-rose-950/20 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <ArrowDownCircle size={18} className="text-rose-700 dark:text-rose-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-black text-slate-900 dark:text-white">
                          أصناف النقصان (العجز)
                        </h2>
                        <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                          {shortageRows.length} صنف · إجمالي -{shortageRows.reduce((a, r) => a.plus(Math.abs(r.variance)), new Decimal(0)).toDecimalPlaces(3).toString()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExportSingleCategory('shortage')}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded-md text-xs font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
                      >
                        <FileSpreadsheet size={13} className="text-rose-700 dark:text-rose-400" />
                        <span>Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerPrint('shortage')}
                        className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded-md text-xs font-bold transition-colors flex items-center gap-1 whitespace-nowrap"
                      >
                        <Printer size={13} />
                        <span>طباعة</span>
                      </button>
                    </div>
                  </div>
                  {renderVarianceTable(shortageRows, 'shortage', true)}
                </section>
              </div>
            )}

            {/* Single-Table Focused Views */}
            {viewMode === 'surplus' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <ArrowUpCircle size={18} className="text-emerald-700 dark:text-emerald-400" />
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      جدول أصناف الزيادة ({surplusRows.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSingleCategory('surplus')}
                      className="px-3 py-1.5 bg-emerald-700 text-white hover:bg-emerald-800 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FileSpreadsheet size={14} />
                      <span>تصدير الزيادة Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerPrint('surplus')}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Printer size={14} />
                      <span>طباعة الزيادة</span>
                    </button>
                  </div>
                </div>
                {renderVarianceTable(surplusRows, 'surplus', false)}
              </section>
            )}

            {viewMode === 'shortage' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <ArrowDownCircle size={18} className="text-rose-700 dark:text-rose-400" />
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      جدول أصناف النقصان ({shortageRows.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSingleCategory('shortage')}
                      className="px-3 py-1.5 bg-rose-700 text-white hover:bg-rose-800 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FileSpreadsheet size={14} />
                      <span>تصدير النقصان Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerPrint('shortage')}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Printer size={14} />
                      <span>طباعة النقصان</span>
                    </button>
                  </div>
                </div>
                {renderVarianceTable(shortageRows, 'shortage', false)}
              </section>
            )}

            {viewMode === 'matched' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    الأصناف المطابقة بدون فرق ({matchedRows.length})
                  </h2>
                </div>
                {renderVarianceTable(matchedRows, 'matched', false)}
              </section>
            )}

            {viewMode === 'all' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    كافة أصناف الجرد ({filteredRows.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => triggerPrint('all')}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer size={14} />
                    <span>طباعة الكل</span>
                  </button>
                </div>
                {renderVarianceTable(filteredRows, 'all', false)}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};
