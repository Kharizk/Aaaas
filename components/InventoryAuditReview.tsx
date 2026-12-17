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
  Plus,
  FolderOpen,
  Undo2,
  Trash2,
  Database,
  Loader2,
  Coins,
  ClipboardCheck,
  Save,
  Calendar,
  Archive,
} from 'lucide-react';
import { Product, SavedList } from '../types';
import { db } from '../services/supabase';
import { ReportLayout } from './ReportLayout';
import { ReportPrintToolbar } from './ReportPrintContext';
import { useNotification } from './Notifications';
import {
  AuditRow,
  CalcMode,
  ColumnMapping,
  EvaluatedAuditRow,
  PriceSourceMode,
  SavedInventoryAudit,
  computeReconciliationSummary,
  detectHeaderAndMapping,
  evaluateAuditRows,
  formatMoney,
  formatQty,
  formatSignedMoney,
  formatSignedVariance,
  isSummaryOrEmptyRow,
  normalizeHeaderText,
  parseAuditNumber,
} from '../utils/inventoryReconciliation';

interface InventoryAuditReviewProps {
  products?: Product[];
}

type ViewMode = 'workspace' | 'counted' | 'shortage' | 'surplus' | 'split' | 'matched';
type SortMode = 'file' | 'recent' | 'value_desc' | 'variance_desc' | 'name_asc';
type PrintScope = 'counted' | 'split' | 'shortage' | 'surplus';
type EntryApplyMode = 'set' | 'add';

const STORAGE_KEY = 'storeflow_inventory_reconciliation_v2';
const SAVED_AUDITS_LOCAL_KEY = 'storeflow_saved_inventory_audits_v1';

const getTodayIso = () => new Date().toISOString().split('T')[0];

interface PersistedAuditSession {
  activeAuditId?: string | null;
  auditTitle?: string;
  auditDate?: string;
  fileName: string;
  selectedSheet: string;
  parsedRows: AuditRow[];
  calcMode: CalcMode;
  priceSourceMode: PriceSourceMode;
  nextCountOrder: number;
  savedAt: string;
}

interface LastActionUndo {
  rowId: string;
  wasNewManualRow: boolean;
  previousActualQty: number | null;
  previousManualPrice: number | null;
  previousCountedOrder?: number;
  label: string;
  recordedQty: number;
}

export const InventoryAuditReview: React.FC<InventoryAuditReviewProps> = ({ products = [] }) => {
  const { notify } = useNotification();
  const currencyLabel = 'ر.س';

  const fileInputRef = useRef<HTMLInputElement>(null);
  const entrySearchInputRef = useRef<HTMLInputElement>(null);
  const entryQtyInputRef = useRef<HTMLInputElement>(null);
  const entryPriceInputRef = useRef<HTMLInputElement>(null);
  const entryDropdownRef = useRef<HTMLDivElement>(null);

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [auditDate, setAuditDate] = useState<string>(() => getTodayIso());
  const [auditTitle, setAuditTitle] = useState<string>(() => `جرد يوم ${getTodayIso()}`);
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
    unitPrice: -1,
    diff: -1,
  });

  const [parsedRows, setParsedRows] = useState<AuditRow[]>([]);
  const [nextCountOrder, setNextCountOrder] = useState<number>(1);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('workspace');
  const [calcMode, setCalcMode] = useState<CalcMode>('actual_minus_available');
  const [priceSourceMode, setPriceSourceMode] = useState<PriceSourceMode>('cost_then_price');
  const [sortMode, setSortMode] = useState<SortMode>('file');
  const [searchQuery, setSearchQuery] = useState('');
  const [unitFilter, setUnitFilter] = useState('all');
  const [onlyMissingPrice, setOnlyMissingPrice] = useState(false);
  const [showMappingDrawer, setShowMappingDrawer] = useState(false);
  const [printScope, setPrintScope] = useState<PrintScope | null>(null);

  // Manual Count Entry Bar State
  const [entryQuery, setEntryQuery] = useState('');
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [isAddingExtraItem, setIsAddingExtraItem] = useState(false);
  const [extraItemCode, setExtraItemCode] = useState('');
  const [extraItemName, setExtraItemName] = useState('');
  const [extraItemUnit, setExtraItemUnit] = useState('حبة');
  const [entryQtyStr, setEntryQtyStr] = useState('');
  const [entryPriceStr, setEntryPriceStr] = useState('');
  const [entryApplyMode, setEntryApplyMode] = useState<EntryApplyMode>('set');
  const [showEntryDropdown, setShowEntryDropdown] = useState(false);
  const [highlightedDropIdx, setHighlightedDropIdx] = useState(0);
  const [lastUndo, setLastUndo] = useState<LastActionUndo | null>(null);

  // Saved Inventory List Import Modal (from ProductListBuilder)
  const [showSavedListModal, setShowSavedListModal] = useState(false);
  const [savedLists, setSavedLists] = useState<SavedList[]>([]);
  const [isLoadingSavedLists, setIsLoadingSavedLists] = useState(false);
  const [savedListSearch, setSavedListSearch] = useState('');
  const [savedListImportMode, setSavedListImportMode] = useState<EntryApplyMode>('add');

  // Saved Reconciliation Audits Archive ("جرد يوم كذا")
  const [isSavingAudit, setIsSavingAudit] = useState(false);
  const [showSavedAuditsModal, setShowSavedAuditsModal] = useState(false);
  const [savedAudits, setSavedAudits] = useState<SavedInventoryAudit[]>([]);
  const [isLoadingSavedAudits, setIsLoadingSavedAudits] = useState(false);
  const [savedAuditSearch, setSavedAuditSearch] = useState('');

  // Safe Reset Confirmation Modal
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Local inline draft strings for smooth decimal typing (e.g. "12." before "12.5")
  const [editingCell, setEditingCell] = useState<{
    key: string;
    value: string;
  } | null>(null);

  const hasActiveSession = parsedRows.length > 0 || Boolean(fileName);

  // Restore active draft session on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as PersistedAuditSession;
      if (saved && Array.isArray(saved.parsedRows) && saved.parsedRows.length > 0) {
        const restoredDate = saved.auditDate || getTodayIso();
        setActiveAuditId(saved.activeAuditId ?? null);
        setAuditDate(restoredDate);
        setAuditTitle(saved.auditTitle || `جرد يوم ${restoredDate}`);
        setFileName(saved.fileName || 'جلسة جرد محفوظة');
        setSelectedSheet(saved.selectedSheet || '');
        setParsedRows(saved.parsedRows);
        setCalcMode(saved.calcMode || 'actual_minus_available');
        setPriceSourceMode(saved.priceSourceMode || 'cost_then_price');
        setNextCountOrder(saved.nextCountOrder || saved.parsedRows.length + 1);
      }
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  // Auto-save active draft session to localStorage
  useEffect(() => {
    if (!hasActiveSession) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      return;
    }
    try {
      const payload: PersistedAuditSession = {
        activeAuditId,
        auditTitle,
        auditDate,
        fileName,
        selectedSheet,
        parsedRows,
        calcMode,
        priceSourceMode,
        nextCountOrder,
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors on very large files
    }
  }, [
    hasActiveSession,
    activeAuditId,
    auditTitle,
    auditDate,
    fileName,
    selectedSheet,
    parsedRows,
    calcMode,
    priceSourceMode,
    nextCountOrder,
  ]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (
        entryDropdownRef.current &&
        !entryDropdownRef.current.contains(e.target as Node) &&
        entrySearchInputRef.current &&
        !entrySearchInputRef.current.contains(e.target as Node)
      ) {
        setShowEntryDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const productLookup = useMemo(() => {
    const byCode = new Map<string, Product>();
    const byName = new Map<string, Product>();
    products.forEach((p) => {
      if (p.code) byCode.set(p.code.trim().toLowerCase(), p);
      if (p.name) byName.set(normalizeHeaderText(p.name), p);
    });
    return { byCode, byName };
  }, [products]);

  const evaluatedRows = useMemo<EvaluatedAuditRow[]>(
    () => evaluateAuditRows(parsedRows, productLookup, calcMode, priceSourceMode),
    [parsedRows, productLookup, calcMode, priceSourceMode]
  );

  const summary = useMemo(() => computeReconciliationSummary(evaluatedRows), [evaluatedRows]);

  const rowMap = useMemo(() => {
    const map = new Map<string, EvaluatedAuditRow>();
    evaluatedRows.forEach((r) => map.set(r.id, r));
    return map;
  }, [evaluatedRows]);

  const selectedEntryRow = selectedRowId ? rowMap.get(selectedRowId) || null : null;

  const entrySuggestions = useMemo(() => {
    const q = entryQuery.trim();
    if (!q) {
      return evaluatedRows.slice(0, 10);
    }
    const qLower = q.toLowerCase();
    const qNorm = normalizeHeaderText(q);

    const exactCode: EvaluatedAuditRow[] = [];
    const prefixCode: EvaluatedAuditRow[] = [];
    const contains: EvaluatedAuditRow[] = [];

    for (const r of evaluatedRows) {
      const codeLower = r.code.trim().toLowerCase();
      const nameNorm = normalizeHeaderText(r.name);
      if (codeLower && codeLower === qLower) {
        exactCode.push(r);
      } else if (codeLower && codeLower.startsWith(qLower)) {
        prefixCode.push(r);
      } else if (codeLower.includes(qLower) || nameNorm.includes(qNorm)) {
        contains.push(r);
      }
      if (exactCode.length + prefixCode.length + contains.length >= 25) break;
    }

    return [...exactCode, ...prefixCode, ...contains].slice(0, 12);
  }, [evaluatedRows, entryQuery]);

  const buildRowsFromSheet = (
    rowsMatrix: unknown[][],
    hdrIdx: number,
    colMap: ColumnMapping
  ): AuditRow[] => {
    const dataSlice = rowsMatrix.slice(hdrIdx + 1);
    const result: AuditRow[] = [];

    dataSlice.forEach((row, idx) => {
      const cells = Array.isArray(row) ? row : [];
      const code = colMap.code >= 0 ? String(cells[colMap.code] ?? '').trim() : '';
      let name = colMap.name >= 0 ? String(cells[colMap.name] ?? '').trim() : '';
      const unit = colMap.unit >= 0 ? String(cells[colMap.unit] ?? '').trim() : '';
      const availableQty =
        colMap.availableQty >= 0 ? parseAuditNumber(cells[colMap.availableQty]) : null;
      const actualQty = colMap.actualQty >= 0 ? parseAuditNumber(cells[colMap.actualQty]) : null;
      const fileUnitPrice =
        colMap.unitPrice >= 0 ? parseAuditNumber(cells[colMap.unitPrice]) : null;
      const fileDiff = colMap.diff >= 0 ? parseAuditNumber(cells[colMap.diff]) : null;

      const hasAnyCell = cells.some((c) => String(c ?? '').trim() !== '');
      if (!hasAnyCell) return;

      if (!code && !name) {
        const firstNonEmpty = cells.map((c) => String(c ?? '').trim()).find((v) => v.length > 0);
        if (!firstNonEmpty) return;
        name = firstNonEmpty;
      }

      if (isSummaryOrEmptyRow(code, name)) return;

      result.push({
        id: `audit-${idx}-${code || name}-${Math.random().toString(36).slice(2, 6)}`,
        rowIndex: idx + 1,
        code,
        name: name || code || `صنف #${idx + 1}`,
        unit: unit || '—',
        availableQty,
        actualQty,
        fileUnitPrice,
        manualUnitPrice: null,
        fileDiff,
        countedOrder: actualQty !== null ? idx + 1 : undefined,
      });
    });

    return result;
  };

  const loadSheetIntoView = (wb: XLSX.WorkBook, sheetName: string, uploadedFileName?: string) => {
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
      setShowEntryDropdown(false);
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
    setNextCountOrder(rows.length + 1);
    setUnitFilter('all');
    setSearchQuery('');
    setOnlyMissingPrice(false);
    setSelectedRowId(null);
    setIsAddingExtraItem(false);
    setShowEntryDropdown(false);
    setEntryQuery('');
    setEntryQtyStr('');
    setEntryPriceStr('');
    setLastUndo(null);

    const countedInFile = rows.filter((r) => r.actualQty !== null).length;
    const hasBookCol = detected.mapping.availableQty >= 0;
    const hasDiffCol = detected.mapping.diff >= 0;
    const labelName = uploadedFileName || fileName;

    setActiveAuditId(null);
    setViewMode('workspace');
    setSortMode('file');

    if (!hasBookCol && !hasDiffCol) {
      setShowMappingDrawer(true);
      notify(
        `تم رفع "${labelName}" (${rows.length} صف) — يرجى تحديد عمود رصيد الكمبيوتر من مطابقة الأعمدة`,
        'warning'
      );
    } else if (countedInFile === 0) {
      setShowMappingDrawer(false);
      notify(
        `تم رفع "${labelName}" بنجاح (${rows.length} صنف) — أدخل الجرد اليدوي والسعر مباشرة في نفس الجدول`,
        'success'
      );
    } else {
      setShowMappingDrawer(false);
      notify(
        `تم تحليل "${labelName}": ${rows.length} صنف (${countedInFile} مجرود محتسب و${rows.length - countedInFile} غير مجرود)`,
        'success'
      );
    }
  };

  const handleFileProcess = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['xlsx', 'xls', 'csv', 'xlsm', 'xlsb'].includes(ext)) {
      notify('يرجى اختيار ملف Excel (.xlsx / .xls) أو CSV فقط', 'error');
      return;
    }

    setShowEntryDropdown(false);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result;
        const wb = XLSX.read(buffer, { type: 'array' });
        if (!wb.SheetNames.length) {
          notify('ملف الإكسل لا يحتوي على أي أوراق عمل', 'error');
          return;
        }
        // Pick first sheet that actually has rows
        const firstNonEmptySheet =
          wb.SheetNames.find((name) => {
            const ws = wb.Sheets[name];
            if (!ws) return false;
            const m = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];
            return m.some((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
          }) || wb.SheetNames[0];

        setWorkbook(wb);
        setFileName(file.name);
        setSheetNames(wb.SheetNames);
        loadSheetIntoView(wb, firstNonEmptySheet, file.name);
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
    if (file) {
      handleFileProcess(file);
    }
    e.target.value = '';
  };

  const handleLoadFromDatabaseStock = () => {
    if (!products.length) {
      notify('لا توجد أصناف مسجلة في قاعدة البيانات حالياً', 'warning');
      return;
    }
    const dbRows: AuditRow[] = products.map((p, idx) => ({
      id: `db-${p.id}-${idx}`,
      rowIndex: idx + 1,
      code: p.code || '',
      name: p.name || p.code || `صنف #${idx + 1}`,
      unit: '—',
      availableQty: typeof p.stock === 'number' && Number.isFinite(p.stock) ? p.stock : 0,
      actualQty: null,
      fileUnitPrice: null,
      manualUnitPrice: null,
      fileDiff: null,
    }));
    setWorkbook(null);
    setActiveAuditId(null);
    setSheetNames([]);
    setSelectedSheet('قاعدة البيانات');
    setRawSheetRows([]);
    setHeaders([]);
    setFileName('أرصدة قاعدة بيانات النظام');
    setParsedRows(dbRows);
    setNextCountOrder(1);
    setShowEntryDropdown(false);
    setViewMode('workspace');
    setSortMode('file');
    setLastUndo(null);
    notify(
      `تم تحميل ${dbRows.length} صنف من أرصدة النظام — أدخل الجرد اليدوي والسعر في نفس الجدول`,
      'success'
    );
  };

  const handleMappingChange = (field: keyof ColumnMapping, colIndex: number) => {
    const nextMap = { ...mapping, [field]: colIndex };
    setMapping(nextMap);
    if (rawSheetRows.length > 0) {
      setParsedRows(buildRowsFromSheet(rawSheetRows, headerRowIndex, nextMap));
    }
  };

  // Select an item from autocomplete into the manual entry bar
  const handleSelectSuggestion = (row: EvaluatedAuditRow) => {
    setSelectedRowId(row.id);
    setIsAddingExtraItem(false);
    setEntryQuery(row.code ? `${row.code} — ${row.name}` : row.name);
    setEntryPriceStr(row.effectiveUnitPrice !== null ? String(row.effectiveUnitPrice) : '');
    setEntryApplyMode(row.actualQty !== null ? 'add' : 'set');
    setEntryQtyStr('');
    setShowEntryDropdown(false);
    setTimeout(() => {
      entryQtyInputRef.current?.focus();
      entryQtyInputRef.current?.select();
    }, 20);
  };

  const handleStartExtraItem = () => {
    const q = entryQuery.trim();
    const looksNumeric = /^\d+$/.test(q);
    setSelectedRowId(null);
    setIsAddingExtraItem(true);
    setExtraItemCode(looksNumeric ? q : '');
    setExtraItemName(looksNumeric ? '' : q);
    setExtraItemUnit('حبة');
    const matched = looksNumeric ? productLookup.byCode.get(q.toLowerCase()) : undefined;
    if (matched) {
      setExtraItemName(matched.name);
      const p = parseAuditNumber(matched.costPrice) ?? parseAuditNumber(matched.price);
      setEntryPriceStr(p !== null ? String(p) : '');
    } else {
      setEntryPriceStr('');
    }
    setEntryQtyStr('');
    setShowEntryDropdown(false);
    setTimeout(() => entryQtyInputRef.current?.focus(), 20);
  };

  const clearEntryBar = (refocusSearch = true) => {
    setSelectedRowId(null);
    setIsAddingExtraItem(false);
    setEntryQuery('');
    setExtraItemCode('');
    setExtraItemName('');
    setEntryQtyStr('');
    setEntryPriceStr('');
    setEntryApplyMode('set');
    setShowEntryDropdown(false);
    if (refocusSearch) {
      setTimeout(() => entrySearchInputRef.current?.focus(), 20);
    }
  };

  // Live preview of what will happen when the user submits the manual entry bar
  const entryPreview = useMemo(() => {
    const qtyNum = parseAuditNumber(entryQtyStr);
    const priceNum = entryPriceStr.trim() === '' ? null : parseAuditNumber(entryPriceStr);

    if (selectedEntryRow) {
      const bookQty = selectedEntryRow.availableQty ?? 0;
      const existingActual = selectedEntryRow.actualQty;
      const resultingActual =
        qtyNum === null
          ? null
          : existingActual !== null && entryApplyMode === 'add'
          ? new Decimal(existingActual).plus(qtyNum).toDecimalPlaces(3).toNumber()
          : qtyNum;

      const unitPrice = priceNum !== null ? priceNum : selectedEntryRow.effectiveUnitPrice;
      const variance =
        resultingActual !== null
          ? new Decimal(resultingActual).minus(bookQty).toDecimalPlaces(3).toNumber()
          : null;
      const varianceValue =
        variance !== null && unitPrice !== null
          ? new Decimal(variance).times(unitPrice).toDecimalPlaces(2).toNumber()
          : null;

      return {
        bookQty,
        existingActual,
        resultingActual,
        unitPrice,
        variance,
        varianceValue,
      };
    }

    if (isAddingExtraItem) {
      const variance = qtyNum !== null ? qtyNum : null;
      const varianceValue =
        variance !== null && priceNum !== null
          ? new Decimal(variance).times(priceNum).toDecimalPlaces(2).toNumber()
          : null;
      return {
        bookQty: 0,
        existingActual: null,
        resultingActual: qtyNum,
        unitPrice: priceNum,
        variance,
        varianceValue,
      };
    }

    return null;
  }, [selectedEntryRow, isAddingExtraItem, entryQtyStr, entryPriceStr, entryApplyMode]);

  const handleSubmitManualEntry = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const parsedQty = parseAuditNumber(entryQtyStr);
    if (parsedQty === null || parsedQty < 0) {
      notify('يرجى إدخال الكمية المجرودة بشكل صحيح (صفر أو أكثر)', 'warning');
      entryQtyInputRef.current?.focus();
      return;
    }

    const parsedPrice = entryPriceStr.trim() === '' ? null : parseAuditNumber(entryPriceStr);
    if (entryPriceStr.trim() !== '' && (parsedPrice === null || parsedPrice < 0)) {
      notify('يرجى إدخال سعر صحيح', 'warning');
      entryPriceInputRef.current?.focus();
      return;
    }

    const orderStamp = nextCountOrder;

    if (selectedEntryRow) {
      const nextActual =
        selectedEntryRow.actualQty !== null && entryApplyMode === 'add'
          ? new Decimal(selectedEntryRow.actualQty).plus(parsedQty).toDecimalPlaces(3).toNumber()
          : parsedQty;

      const shouldSetManualPrice =
        parsedPrice !== null && parsedPrice !== selectedEntryRow.effectiveUnitPrice
          ? parsedPrice
          : selectedEntryRow.manualUnitPrice;

      setLastUndo({
        rowId: selectedEntryRow.id,
        wasNewManualRow: false,
        previousActualQty: selectedEntryRow.actualQty,
        previousManualPrice: selectedEntryRow.manualUnitPrice,
        previousCountedOrder: selectedEntryRow.countedOrder,
        label: selectedEntryRow.name,
        recordedQty: nextActual,
      });

      setParsedRows((prev) =>
        prev.map((row) =>
          row.id === selectedEntryRow.id
            ? {
                ...row,
                actualQty: nextActual,
                manualUnitPrice: shouldSetManualPrice,
                countedOrder: orderStamp,
              }
            : row
        )
      );
      setNextCountOrder((n) => n + 1);

      const bookQty = selectedEntryRow.availableQty ?? 0;
      const diff = new Decimal(nextActual).minus(bookQty).toDecimalPlaces(3).toNumber();
      const unitP = parsedPrice ?? selectedEntryRow.effectiveUnitPrice;
      const costStr =
        unitP !== null
          ? ` · الأثر المالي: ${formatSignedMoney(new Decimal(diff).times(unitP).toNumber())} ${currencyLabel}`
          : '';

      if (diff === 0) {
        notify(`تم تسجيل "${selectedEntryRow.name}" (${formatQty(nextActual)}) — مطابق للكمبيوتر`, 'success');
      } else if (diff < 0) {
        notify(
          `تم تسجيل "${selectedEntryRow.name}" — عجز ${formatSignedVariance(diff)}${costStr}`,
          'warning'
        );
      } else {
        notify(
          `تم تسجيل "${selectedEntryRow.name}" — زيادة ${formatSignedVariance(diff)}${costStr}`,
          'success'
        );
      }

      clearEntryBar(true);
      return;
    }

    if (isAddingExtraItem) {
      const cleanName = extraItemName.trim() || extraItemCode.trim();
      if (!cleanName) {
        notify('يرجى كتابة اسم الصنف أو رقمه', 'warning');
        return;
      }
      const newId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newRow: AuditRow = {
        id: newId,
        rowIndex: parsedRows.length + 1,
        code: extraItemCode.trim(),
        name: cleanName,
        unit: extraItemUnit.trim() || 'حبة',
        availableQty: 0,
        actualQty: parsedQty,
        fileUnitPrice: null,
        manualUnitPrice: parsedPrice,
        fileDiff: null,
        isManualItem: true,
        countedOrder: orderStamp,
      };
      setParsedRows((prev) => [...prev, newRow]);
      setNextCountOrder((n) => n + 1);
      setLastUndo({
        rowId: newId,
        wasNewManualRow: true,
        previousActualQty: null,
        previousManualPrice: null,
        label: cleanName,
        recordedQty: parsedQty,
      });
      notify(`تمت إضافة "${cleanName}" كصنف خارج ملف الكمبيوتر (زيادة +${formatQty(parsedQty)})`, 'success');
      clearEntryBar(true);
      return;
    }

    // If user didn't click suggestion yet, try exact code match or single suggestion
    if (entrySuggestions.length === 1) {
      handleSelectSuggestion(entrySuggestions[0]);
    } else {
      notify('اختر صنفاً من القائمة أولاً أو أضفه كصنف خارج ملف الكمبيوتر', 'warning');
      entrySearchInputRef.current?.focus();
    }
  };

  const handleUndoLastEntry = () => {
    if (!lastUndo) return;
    if (lastUndo.wasNewManualRow) {
      setParsedRows((prev) => prev.filter((r) => r.id !== lastUndo.rowId));
    } else {
      setParsedRows((prev) =>
        prev.map((r) =>
          r.id === lastUndo.rowId
            ? {
                ...r,
                actualQty: lastUndo.previousActualQty,
                manualUnitPrice: lastUndo.previousManualPrice,
                countedOrder: lastUndo.previousCountedOrder,
              }
            : r
        )
      );
    }
    notify(`تم التراجع عن آخر تسجيل لصنف "${lastUndo.label}"`, 'info');
    setLastUndo(null);
  };

  const handleInlineActualCommit = (rowId: string, rawStr: string) => {
    const trimmed = rawStr.trim();
    if (trimmed === '') {
      setParsedRows((prev) =>
        prev.map((row) =>
          row.id === rowId ? { ...row, actualQty: null, countedOrder: undefined } : row
        )
      );
      return;
    }
    const parsedVal = parseAuditNumber(trimmed);
    if (parsedVal === null || parsedVal < 0) return;
    const stamp = nextCountOrder;
    setParsedRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              actualQty: parsedVal,
              countedOrder: row.countedOrder ?? stamp,
            }
          : row
      )
    );
    setNextCountOrder((n) => n + 1);
  };

  const handleInlinePriceCommit = (rowId: string, rawStr: string) => {
    const trimmed = rawStr.trim();
    if (trimmed === '') {
      setParsedRows((prev) =>
        prev.map((row) => (row.id === rowId ? { ...row, manualUnitPrice: null } : row))
      );
      return;
    }
    const parsedVal = parseAuditNumber(trimmed);
    if (parsedVal === null || parsedVal < 0) return;
    setParsedRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, manualUnitPrice: parsedVal } : row))
    );
  };

  const handleRemoveFromCounted = (row: EvaluatedAuditRow) => {
    if (row.isManualItem) {
      setParsedRows((prev) => prev.filter((r) => r.id !== row.id));
      notify(`تم حذف الصنف اليدوي "${row.name}"`, 'info');
    } else {
      setParsedRows((prev) =>
        prev.map((r) =>
          r.id === row.id ? { ...r, actualQty: null, countedOrder: undefined } : r
        )
      );
      notify(`تم استبعاد "${row.name}" من المجرود وإعادته إلى قائمة الكمبيوتر`, 'info');
    }
  };

  const handleOpenSavedListModal = async () => {
    setShowSavedListModal(true);
    setIsLoadingSavedLists(true);
    try {
      const lists = await db.lists.getAll();
      setSavedLists(Array.isArray(lists) ? (lists as SavedList[]) : []);
    } catch {
      notify('تعذر تحميل كشوفات الجرد المحفوظة', 'error');
      setSavedLists([]);
    } finally {
      setIsLoadingSavedLists(false);
    }
  };

  const handleApplySavedList = (list: SavedList) => {
    const validItems = (list.rows || []).filter(
      (r) => (r.code?.trim() || r.name?.trim()) && (r.qty !== '' || (r.cartonQty !== '' && r.cartonQty !== undefined))
    );
    if (validItems.length === 0) {
      notify('هذا الكشف لا يحتوي على أصناف بكميات مدخلة', 'warning');
      return;
    }

    // Aggregate quantities by code or normalized name using Decimal
    const aggregated = new Map<
      string,
      { code: string; name: string; qty: Decimal }
    >();

    validItems.forEach((r) => {
      const code = (r.code || '').trim();
      const name = (r.name || '').trim();
      const key = code ? `c:${code.toLowerCase()}` : `n:${normalizeHeaderText(name)}`;
      const qVal = parseAuditNumber(r.qty) ?? parseAuditNumber(r.cartonQty) ?? 0;
      const existing = aggregated.get(key);
      if (existing) {
        existing.qty = existing.qty.plus(qVal);
      } else {
        aggregated.set(key, { code, name: name || code, qty: new Decimal(qVal) });
      }
    });

    let matchedCount = 0;
    let extraAdded = 0;
    let stamp = nextCountOrder;

    setParsedRows((prev) => {
      const next = [...prev];
      const byCodeIdx = new Map<string, number>();
      const byNameIdx = new Map<string, number>();
      next.forEach((row, idx) => {
        if (row.code.trim()) byCodeIdx.set(row.code.trim().toLowerCase(), idx);
        if (row.name.trim()) byNameIdx.set(normalizeHeaderText(row.name), idx);
      });

      aggregated.forEach((item) => {
        const idxByCode = item.code ? byCodeIdx.get(item.code.toLowerCase()) : undefined;
        const idxByName = item.name ? byNameIdx.get(normalizeHeaderText(item.name)) : undefined;
        const targetIdx = idxByCode !== undefined ? idxByCode : idxByName;

        if (targetIdx !== undefined) {
          const target = next[targetIdx];
          const updatedQty =
            savedListImportMode === 'add' && target.actualQty !== null
              ? new Decimal(target.actualQty).plus(item.qty).toDecimalPlaces(3).toNumber()
              : item.qty.toDecimalPlaces(3).toNumber();
          next[targetIdx] = {
            ...target,
            actualQty: updatedQty,
            countedOrder: stamp++,
          };
          matchedCount += 1;
        } else {
          const newRow: AuditRow = {
            id: `list-${Date.now()}-${extraAdded}`,
            rowIndex: next.length + 1,
            code: item.code,
            name: item.name,
            unit: '—',
            availableQty: 0,
            actualQty: item.qty.toDecimalPlaces(3).toNumber(),
            fileUnitPrice: null,
            manualUnitPrice: null,
            fileDiff: null,
            isManualItem: true,
            countedOrder: stamp++,
          };
          next.push(newRow);
          extraAdded += 1;
        }
      });

      return next;
    });

    setNextCountOrder(stamp);
    setShowSavedListModal(false);
    setViewMode('workspace');
    notify(
      `تم سحب كشف "${list.name || 'بدون اسم'}": مطابقة ${matchedCount} صنف مع الكمبيوتر${
        extraAdded > 0 ? ` + إضافة ${extraAdded} صنف خارج الملف` : ''
      }`,
      'success'
    );
  };

  // Excel-like vertical keyboard navigation between rows in tables (NO number increment on arrows!)
  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    tableKey: string,
    colType: 'actual' | 'price',
    rowIdx: number
  ) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      const target = document.querySelector<HTMLInputElement>(
        `input[data-audit-cell="${tableKey}-${colType}-${rowIdx + 1}"]`
      );
      if (target) {
        target.focus();
        target.select();
      } else {
        e.currentTarget.blur();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const target = document.querySelector<HTMLInputElement>(
        `input[data-audit-cell="${tableKey}-${colType}-${rowIdx - 1}"]`
      );
      if (target) {
        target.focus();
        target.select();
      }
    }
  };

  const uniqueUnits = useMemo(() => {
    const set = new Set<string>();
    evaluatedRows.forEach((r) => {
      if (r.unit && r.unit !== '—') set.add(r.unit);
    });
    return Array.from(set);
  }, [evaluatedRows]);

  const applyFilterAndSort = (list: EvaluatedAuditRow[], isWorkspace = false) => {
    const q = searchQuery.trim().toLowerCase();
    const qNorm = normalizeHeaderText(searchQuery);

    const filtered = list.filter((r) => {
      if (unitFilter !== 'all' && r.unit !== unitFilter) return false;
      if (onlyMissingPrice && (!r.isCounted || r.effectiveUnitPrice !== null)) return false;
      if (q) {
        const hitCode = r.code.toLowerCase().includes(q);
        const hitName = normalizeHeaderText(r.name).includes(qNorm);
        if (!hitCode && !hitName) return false;
      }
      return true;
    });

    if (sortMode === 'file') {
      return filtered;
    }
    if (sortMode === 'recent') {
      return [...filtered].sort((a, b) => (b.countedOrder ?? 0) - (a.countedOrder ?? 0));
    }
    if (sortMode === 'value_desc') {
      return [...filtered].sort(
        (a, b) => Math.abs(b.varianceValue ?? 0) - Math.abs(a.varianceValue ?? 0)
      );
    }
    if (sortMode === 'variance_desc') {
      return [...filtered].sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance));
    }
    if (sortMode === 'name_asc') {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    }
    return isWorkspace ? filtered : filtered;
  };

  const workspaceRows = useMemo(
    () => applyFilterAndSort(evaluatedRows, true),
    [evaluatedRows, searchQuery, unitFilter, onlyMissingPrice, sortMode]
  );

  const countedRows = useMemo(
    () => applyFilterAndSort(evaluatedRows.filter((r) => r.isCounted)),
    [evaluatedRows, searchQuery, unitFilter, onlyMissingPrice, sortMode]
  );

  const shortageRows = useMemo(
    () => countedRows.filter((r) => r.status === 'shortage'),
    [countedRows]
  );
  const surplusRows = useMemo(
    () => countedRows.filter((r) => r.status === 'surplus'),
    [countedRows]
  );
  const matchedRows = useMemo(
    () => countedRows.filter((r) => r.status === 'matched'),
    [countedRows]
  );

  // --- Save & Archive Dated Audits ("جرد يوم كذا") ---
  const readLocalSavedAudits = (): SavedInventoryAudit[] => {
    try {
      const raw = localStorage.getItem(SAVED_AUDITS_LOCAL_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  const writeLocalSavedAudits = (list: SavedInventoryAudit[]) => {
    try {
      localStorage.setItem(SAVED_AUDITS_LOCAL_KEY, JSON.stringify(list));
    } catch {
      // ignore quota errors
    }
  };

  const handleAuditDateChange = (nextDate: string) => {
    const oldDefault = `جرد يوم ${auditDate}`;
    setAuditDate(nextDate);
    if (!auditTitle.trim() || auditTitle.trim() === oldDefault) {
      setAuditTitle(`جرد يوم ${nextDate}`);
    }
  };

  const handleSaveAudit = async () => {
    if (!parsedRows.length) {
      notify('ارفع ملف الجرد أولاً قبل الحفظ', 'warning');
      return;
    }
    const cleanTitle = auditTitle.trim() || `جرد يوم ${auditDate || getTodayIso()}`;
    const cleanDate = auditDate || getTodayIso();
    const id = activeAuditId || `audit-doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const auditDoc: SavedInventoryAudit = {
      id,
      title: cleanTitle,
      date: cleanDate,
      fileName: fileName || cleanTitle,
      selectedSheet: selectedSheet || '',
      calcMode,
      priceSourceMode,
      rows: parsedRows,
      summarySnapshot: {
        totalFileCount: summary.totalFileCount,
        countedCount: summary.countedCount,
        shortageCount: summary.shortageCount,
        surplusCount: summary.surplusCount,
        matchedCount: summary.matchedCount,
        totalShortageQty: summary.totalShortageQty,
        totalSurplusQty: summary.totalSurplusQty,
        totalShortageValue: summary.totalShortageValue,
        totalSurplusValue: summary.totalSurplusValue,
        netValue: summary.netValue,
      },
      updatedAt: new Date().toISOString(),
    };

    setIsSavingAudit(true);
    try {
      // Save to local archive mirror immediately for offline safety
      const existingLocal = readLocalSavedAudits().filter((a) => a.id !== id);
      writeLocalSavedAudits([auditDoc, ...existingLocal]);

      // Save to Firestore (note: if row list is very large > 2500 rows, save counted rows to stay under 1MB Firestore limit)
      const firestoreDoc: SavedInventoryAudit =
        parsedRows.length > 2500
          ? { ...auditDoc, rows: parsedRows.filter((r) => r.actualQty !== null) }
          : auditDoc;

      await db.inventoryAudits.upsert(firestoreDoc);
      setActiveAuditId(id);
      setAuditTitle(cleanTitle);
      notify(`تم حفظ "${cleanTitle}" بنجاح (${summary.countedCount} صنف مجرود)`, 'success');
    } catch (err) {
      console.error(err);
      setActiveAuditId(id);
      notify(`تم حفظ "${cleanTitle}" محلياً على الجهاز`, 'info');
    } finally {
      setIsSavingAudit(false);
    }
  };

  const handleOpenSavedAuditsModal = async () => {
    setShowSavedAuditsModal(true);
    setIsLoadingSavedAudits(true);
    try {
      const localList = readLocalSavedAudits();
      const remoteList = (await db.inventoryAudits.getAll()) as SavedInventoryAudit[];
      const mergedMap = new Map<string, SavedInventoryAudit>();
      localList.forEach((a) => mergedMap.set(a.id, a));
      (remoteList || []).forEach((a) => {
        if (a && a.id) mergedMap.set(a.id, a);
      });
      const merged = Array.from(mergedMap.values()).sort((a, b) =>
        (b.date || b.updatedAt || '').localeCompare(a.date || a.updatedAt || '')
      );
      setSavedAudits(merged);
    } catch {
      setSavedAudits(readLocalSavedAudits());
    } finally {
      setIsLoadingSavedAudits(false);
    }
  };

  const handleLoadSavedAudit = (audit: SavedInventoryAudit) => {
    setWorkbook(null);
    setSheetNames([]);
    setRawSheetRows([]);
    setHeaders([]);
    setActiveAuditId(audit.id);
    setAuditTitle(audit.title || `جرد يوم ${audit.date}`);
    setAuditDate(audit.date || getTodayIso());
    setFileName(audit.fileName || audit.title);
    setSelectedSheet(audit.selectedSheet || '');
    setCalcMode(audit.calcMode || 'actual_minus_available');
    setPriceSourceMode(audit.priceSourceMode || 'cost_then_price');
    setParsedRows(Array.isArray(audit.rows) ? audit.rows : []);
    setNextCountOrder((audit.rows?.length || 0) + 1);
    setSearchQuery('');
    setUnitFilter('all');
    setOnlyMissingPrice(false);
    setLastUndo(null);
    setShowSavedAuditsModal(false);
    setViewMode('workspace');
    setSortMode('file');
    notify(`تم فتح "${audit.title}" بنجاح`, 'success');
  };

  const handleDeleteSavedAudit = async (audit: SavedInventoryAudit) => {
    const nextLocal = readLocalSavedAudits().filter((a) => a.id !== audit.id);
    writeLocalSavedAudits(nextLocal);
    setSavedAudits((prev) => prev.filter((a) => a.id !== audit.id));
    if (activeAuditId === audit.id) setActiveAuditId(null);
    try {
      await db.inventoryAudits.delete(audit.id);
    } catch {
      // ignore
    }
    notify(`تم حذف "${audit.title}" من الأرشيف`, 'info');
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'رقم الصنف': '1001',
        'اسم الصنف': 'أرز بسمتي 5 كجم',
        الوحدة: 'كيس',
        'الكمية المتوفرة': 20,
        'سعر التكلفة': 38.5,
      },
      {
        'رقم الصنف': '1002',
        'اسم الصنف': 'زيت نباتي 1.5 لتر',
        الوحدة: 'حبة',
        'الكمية المتوفرة': 35,
        'سعر التكلفة': 14.25,
      },
      {
        'رقم الصنف': '1003',
        'اسم الصنف': 'سكر ناعم 2 كجم',
        الوحدة: 'كيس',
        'الكمية المتوفرة': 50,
        'سعر التكلفة': 9.75,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 16 },
      { wch: 30 },
      { wch: 12 },
      { wch: 18 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ملف الكمبيوتر');
    XLSX.writeFile(wb, 'نموذج_مطابقة_الجرد_بالتكلفة.xlsx');
  };

  const toExportSheetRows = (rows: EvaluatedAuditRow[], diffLabel: string, costLabel: string) => {
    const data = rows.map((r, idx) => ({
      '#': idx + 1,
      'رقم الصنف': r.code || '—',
      'اسم الصنف': r.name,
      الوحدة: r.unit,
      'رصيد الكمبيوتر': r.availableQty ?? 0,
      'الجرد الفعلي': r.actualQty ?? 0,
      [diffLabel]: r.variance,
      'سعر التكلفة': r.effectiveUnitPrice ?? '',
      [costLabel]: r.varianceValue ?? '',
      'القيمة الفعلية': r.actualValue ?? '',
    }));

    if (rows.length > 0) {
      const sumVar = rows
        .reduce((acc, r) => acc.plus(r.variance), new Decimal(0))
        .toDecimalPlaces(3)
        .toNumber();
      const sumVarVal = rows
        .reduce((acc, r) => (r.varianceValue !== null ? acc.plus(r.varianceValue) : acc), new Decimal(0))
        .toDecimalPlaces(2)
        .toNumber();
      const sumActualVal = rows
        .reduce((acc, r) => (r.actualValue !== null ? acc.plus(r.actualValue) : acc), new Decimal(0))
        .toDecimalPlaces(2)
        .toNumber();

      data.push({
        '#': '' as unknown as number,
        'رقم الصنف': '',
        'اسم الصنف': 'الإجمالي',
        الوحدة: `${rows.length} صنف`,
        'رصيد الكمبيوتر': '' as unknown as number,
        'الجرد الفعلي': '' as unknown as number,
        [diffLabel]: sumVar,
        'سعر التكلفة': '',
        [costLabel]: sumVarVal,
        'القيمة الفعلية': sumActualVal,
      });
    }
    return data;
  };

  const exportColWidths = [
    { wch: 6 },
    { wch: 16 },
    { wch: 32 },
    { wch: 12 },
    { wch: 16 },
    { wch: 15 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
  ];

  const handleExportSplitWorkbook = () => {
    if (!summary.countedCount) {
      notify('لا توجد أصناف مجرودة بعد للتصدير — أضف الأصناف المجرودة أولاً', 'warning');
      return;
    }
    const wb = XLSX.utils.book_new();

    const wsShortage = XLSX.utils.json_to_sheet(
      toExportSheetRows(shortageRows, 'كمية العجز', 'تكلفة العجز')
    );
    wsShortage['!cols'] = exportColWidths;
    XLSX.utils.book_append_sheet(wb, wsShortage, 'العجز (النقصان)');

    const wsSurplus = XLSX.utils.json_to_sheet(
      toExportSheetRows(surplusRows, 'كمية الزيادة', 'تكلفة الزيادة')
    );
    wsSurplus['!cols'] = exportColWidths;
    XLSX.utils.book_append_sheet(wb, wsSurplus, 'الزيادة (الفائض)');

    const wsMatched = XLSX.utils.json_to_sheet(
      toExportSheetRows(matchedRows, 'الفرق', 'أثر التكلفة')
    );
    wsMatched['!cols'] = exportColWidths;
    XLSX.utils.book_append_sheet(wb, wsMatched, 'المطابق');

    const wsAllCounted = XLSX.utils.json_to_sheet(
      toExportSheetRows(countedRows, 'الفرق', 'تكلفة الفرق')
    );
    wsAllCounted['!cols'] = exportColWidths;
    XLSX.utils.book_append_sheet(wb, wsAllCounted, 'كل المجرود');

    const summarySheetData = [
      { البند: 'إجمالي أصناف ملف الكمبيوتر', القيمة: summary.totalFileCount },
      { البند: 'الأصناف المجرودة المحتسبة فقط', القيمة: summary.countedCount },
      { البند: 'الأصناف غير المجرودة (مستبعدة)', القيمة: summary.uncountedCount },
      { البند: 'عدد أصناف العجز (النقصان)', القيمة: summary.shortageCount },
      { البند: 'إجمالي كمية العجز', القيمة: -summary.totalShortageQty },
      { البند: `إجمالي تكلفة العجز (${currencyLabel})`, القيمة: -summary.totalShortageValue },
      { البند: 'عدد أصناف الزيادة (الفائض)', القيمة: summary.surplusCount },
      { البند: 'إجمالي كمية الزيادة', القيمة: summary.totalSurplusQty },
      { البند: `إجمالي تكلفة الزيادة (${currencyLabel})`, القيمة: summary.totalSurplusValue },
      { البند: 'عدد الأصناف المطابقة', القيمة: summary.matchedCount },
      { البند: 'صافي فرق الكميات', القيمة: summary.netQty },
      { البند: `صافي الأثر المالي للفروقات (${currencyLabel})`, القيمة: summary.netValue },
      { البند: `التكلفة الدفترية للأصناف المجرودة (${currencyLabel})`, القيمة: summary.totalBookValue },
      { البند: `التكلفة الفعلية للأصناف المجرودة (${currencyLabel})`, القيمة: summary.totalActualValue },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summarySheetData);
    wsSummary['!cols'] = [{ wch: 36 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص المطابقة والتكلفة');

    const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'مطابقة_الجرد';
    XLSX.writeFile(wb, `${baseName}_مطابقة_العجز_والزيادة_والتكلفة.xlsx`);
    notify('تم تصدير تقرير المطابقة والتكلفة للأصناف المجرودة فقط', 'success');
  };

  const handleExportSingleCategory = (category: 'surplus' | 'shortage') => {
    const rows = category === 'surplus' ? surplusRows : shortageRows;
    const label = category === 'surplus' ? 'الزيادة' : 'العجز';
    const diffHeader = category === 'surplus' ? 'كمية الزيادة' : 'كمية العجز';
    const costHeader = category === 'surplus' ? 'تكلفة الزيادة' : 'تكلفة العجز';
    if (!rows.length) {
      notify(`لا توجد أصناف في قائمة ${label} للتصدير`, 'warning');
      return;
    }

    const ws = XLSX.utils.json_to_sheet(toExportSheetRows(rows, diffHeader, costHeader));
    ws['!cols'] = exportColWidths;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, label);
    const baseName = fileName.replace(/\.(xlsx|xls|csv)$/i, '') || 'مطابقة_الجرد';
    XLSX.writeFile(wb, `${baseName}_${label}_بالتكلفة.xlsx`);
    notify(`تم تصدير كشف ${label} بالتكلفة بنجاح`, 'success');
  };

  useEffect(() => {
    const handleAfterPrint = () => setPrintScope(null);
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  const triggerPrint = (scope: PrintScope) => {
    if (!summary.countedCount) {
      notify('أضف أصنافاً مجرودة أولاً قبل الطباعة', 'warning');
      return;
    }
    setPrintScope(scope);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const performResetAll = () => {
    const today = getTodayIso();
    setWorkbook(null);
    setActiveAuditId(null);
    setAuditDate(today);
    setAuditTitle(`جرد يوم ${today}`);
    setFileName('');
    setSheetNames([]);
    setSelectedSheet('');
    setRawSheetRows([]);
    setHeaders([]);
    setParsedRows([]);
    setNextCountOrder(1);
    setSearchQuery('');
    setUnitFilter('all');
    setOnlyMissingPrice(false);
    setShowMappingDrawer(false);
    setSelectedRowId(null);
    setIsAddingExtraItem(false);
    setEntryQuery('');
    setEntryQtyStr('');
    setEntryPriceStr('');
    setLastUndo(null);
    setShowResetConfirm(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    notify('تم تفريغ الجلسة لبدء مطابقة جرد جديدة', 'info');
  };

  const printPortalNode =
    typeof document !== 'undefined' ? document.getElementById('print-container') : null;

  const renderVarianceTable = (
    rows: EvaluatedAuditRow[],
    variant: 'workspace' | 'surplus' | 'shortage' | 'matched' | 'counted',
    compact: boolean = false
  ) => {
    const isWorkspaceView = variant === 'workspace';
    const tableKey = `${variant}-${compact ? 'c' : 'f'}`;

    if (rows.length === 0) {
      const emptyLabels: Record<typeof variant, string> = {
        workspace: 'لا توجد أصناف مطابقة للبحث الحالي في ملف الكمبيوتر',
        surplus:
          summary.countedCount === 0
            ? 'لم يتم إدخال جرد يدوي بعد — أدخل الجرد اليدوي في الجدول الموحد لتظهر الزيادة وتكلفتها'
            : 'لا توجد أي أصناف زيادة ضمن الأصناف المجرودة',
        shortage:
          summary.countedCount === 0
            ? 'لم يتم إدخال جرد يدوي بعد — أدخل الجرد اليدوي في الجدول الموحد ليظهر العجز وتكلفته'
            : 'لا توجد أي أصناف عجز ضمن الأصناف المجرودة',
        matched: 'لا توجد أصناف مطابقة ضمن المجرود حالياً',
        counted: 'لم تقم بتسجيل أي جرد يدوي بعد — اكتب الكمية الفعلية في عمود «الجرد اليدوي» بالجدول الموحد',
      };
      return (
        <div className="py-12 px-4 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
          {emptyLabels[variant]}
        </div>
      );
    }

    // Strictly calculate footer totals over COUNTED rows only
    const countedInThisTable = rows.filter((r) => r.isCounted);

    const totalVarianceQty = countedInThisTable
      .reduce((acc, r) => acc.plus(r.variance), new Decimal(0))
      .toDecimalPlaces(3)
      .toNumber();

    const totalVarianceCost = countedInThisTable
      .reduce((acc, r) => (r.varianceValue !== null ? acc.plus(r.varianceValue) : acc), new Decimal(0))
      .toDecimalPlaces(2)
      .toNumber();

    return (
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-right border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] font-black text-slate-600 dark:text-slate-300">
              <th className="py-2.5 px-2.5 text-center w-9">#</th>
              <th className="py-2.5 px-2.5 whitespace-nowrap">رقم الصنف</th>
              <th className="py-2.5 px-2.5 min-w-[160px]">اسم الصنف</th>
              {!compact && <th className="py-2.5 px-2.5 text-center whitespace-nowrap">الوحدة</th>}
              <th className="py-2.5 px-2.5 text-center whitespace-nowrap">رصيد الكمبيوتر</th>
              <th className="py-2.5 px-2.5 text-center whitespace-nowrap">الجرد اليدوي</th>
              <th className="py-2.5 px-2.5 text-center whitespace-nowrap">
                {variant === 'surplus'
                  ? 'الزيادة (+)'
                  : variant === 'shortage'
                  ? 'العجز (-)'
                  : 'الفرق'}
              </th>
              <th className="py-2.5 px-2.5 text-center whitespace-nowrap">السعر / التكلفة</th>
              <th className="py-2.5 px-2.5 text-center whitespace-nowrap">تكلفة الفرق</th>
              <th className="py-2.5 px-2 text-center w-9"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {rows.map((row, idx) => {
              const isSurplus = row.status === 'surplus';
              const isShortage = row.status === 'shortage';
              const isUncounted = !row.isCounted;
              const actualCellKey = `${tableKey}-actual-${row.id}`;
              const priceCellKey = `${tableKey}-price-${row.id}`;
              const actualDisplay =
                editingCell?.key === actualCellKey
                  ? editingCell.value
                  : row.actualQty !== null
                  ? String(row.actualQty)
                  : '';
              const priceDisplay =
                editingCell?.key === priceCellKey
                  ? editingCell.value
                  : row.effectiveUnitPrice !== null
                  ? String(row.effectiveUnitPrice)
                  : '';
              const isMissingPriceAlert =
                row.isCounted && row.variance !== 0 && row.effectiveUnitPrice === null;

              return (
                <tr
                  key={row.id}
                  className={`transition-colors ${
                    isShortage
                      ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/60 dark:hover:bg-rose-950/25'
                      : isSurplus
                      ? 'bg-emerald-50/35 dark:bg-emerald-950/15 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/25'
                      : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2 px-2.5 text-center font-mono text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="py-2 px-2.5 font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {row.code || '—'}
                  </td>
                  <td className="py-2 px-2.5 font-bold text-slate-900 dark:text-slate-100">
                    <div className="leading-snug">{row.name}</div>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {compact && row.unit !== '—' && <span>{row.unit}</span>}
                      {row.isManualItem && (
                        <>
                          {compact && row.unit !== '—' && <span aria-hidden="true">·</span>}
                          <span className="text-amber-700 dark:text-amber-400 font-semibold">
                            خارج ملف الكمبيوتر
                          </span>
                        </>
                      )}
                    </div>
                  </td>
                  {!compact && (
                    <td className="py-2 px-2.5 text-center text-slate-600 dark:text-slate-300 font-semibold whitespace-nowrap">
                      {row.unit}
                    </td>
                  )}
                  <td className="py-2 px-2.5 text-center font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    {formatQty(row.availableQty ?? 0)}
                  </td>
                  <td className="py-1.5 px-2 text-center whitespace-nowrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      data-audit-cell={`${tableKey}-actual-${idx}`}
                      value={actualDisplay}
                      placeholder={isWorkspaceView ? 'أدخل الجرد' : '0'}
                      onFocus={(e) => {
                        setEditingCell({
                          key: actualCellKey,
                          value: row.actualQty !== null ? String(row.actualQty) : '',
                        });
                        e.currentTarget.select();
                      }}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditingCell({ key: actualCellKey, value: v });
                        handleInlineActualCommit(row.id, v);
                      }}
                      onBlur={() => setEditingCell(null)}
                      onKeyDown={(e) => handleCellKeyDown(e, tableKey, 'actual', idx)}
                      aria-label={`الجرد اليدوي لصنف ${row.name}`}
                      className={`w-24 px-2 py-1 text-center font-mono font-bold rounded-md tabular-nums outline-none transition-colors ${
                        isUncounted
                          ? 'bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-slate-900 dark:focus:border-slate-300 focus:border-solid'
                          : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-300'
                      }`}
                    />
                  </td>
                  <td
                    className={`py-2 px-2.5 text-center font-mono font-black tabular-nums whitespace-nowrap ${
                      isUncounted
                        ? 'text-slate-400 font-sans font-medium text-[11px]'
                        : isSurplus
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : isShortage
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isUncounted ? (
                      <span>غير مجرود</span>
                    ) : (
                      <span dir="ltr" className="inline-block">
                        {formatSignedVariance(row.variance)}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center whitespace-nowrap">
                    <input
                      type="text"
                      inputMode="decimal"
                      data-audit-cell={`${tableKey}-price-${idx}`}
                      value={priceDisplay}
                      placeholder="السعر"
                      onFocus={(e) => {
                        setEditingCell({
                          key: priceCellKey,
                          value:
                            row.effectiveUnitPrice !== null ? String(row.effectiveUnitPrice) : '',
                        });
                        e.currentTarget.select();
                      }}
                      onChange={(e) => {
                        const v = e.target.value;
                        setEditingCell({ key: priceCellKey, value: v });
                        handleInlinePriceCommit(row.id, v);
                      }}
                      onBlur={() => setEditingCell(null)}
                      onKeyDown={(e) => handleCellKeyDown(e, tableKey, 'price', idx)}
                      aria-label={`سعر التكلفة لصنف ${row.name}`}
                      className={`w-20 px-2 py-1 text-center font-mono font-bold rounded-md tabular-nums outline-none transition-colors ${
                        isMissingPriceAlert
                          ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 placeholder:text-amber-600'
                          : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:border-slate-900 dark:focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900'
                      }`}
                    />
                  </td>
                  <td
                    className={`py-2 px-2.5 text-center font-mono font-black tabular-nums whitespace-nowrap ${
                      isUncounted || row.varianceValue === null
                        ? 'text-slate-400'
                        : row.varianceValue > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : row.varianceValue < 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <span dir="ltr" className="inline-block">
                      {!isUncounted && row.varianceValue !== null
                        ? formatSignedMoney(row.varianceValue)
                        : '—'}
                    </span>
                  </td>
                  <td className="py-1.5 px-1.5 text-center">
                    {row.isCounted ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveFromCounted(row)}
                        title={
                          row.isManualItem
                            ? 'حذف الصنف اليدوي'
                            : 'مسح الجرد اليدوي وإعادته لغير مجرود'
                        }
                        aria-label={`مسح الجرد لصنف ${row.name}`}
                        className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors"
                      >
                        <X size={14} />
                      </button>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 dark:bg-slate-800/90 border-t-2 border-slate-200 dark:border-slate-700 text-xs font-black">
              <td colSpan={compact ? 4 : 5} className="py-2.5 px-3 text-slate-700 dark:text-slate-200">
                {isWorkspaceView
                  ? `إجمالي المجرود المحتسب (${countedInThisTable.length} من أصل ${rows.length} صنف)`
                  : `الإجمالي (${rows.length} صنف)`}
              </td>
              <td className="py-2.5 px-2.5 text-center font-mono tabular-nums text-slate-500">
                —
              </td>
              <td
                className={`py-2.5 px-2.5 text-center font-mono tabular-nums whitespace-nowrap ${
                  totalVarianceQty > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : totalVarianceQty < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                <span dir="ltr">{formatSignedVariance(totalVarianceQty)}</span>
              </td>
              <td className="py-2.5 px-2.5 text-center text-slate-400">—</td>
              <td
                className={`py-2.5 px-2.5 text-center font-mono tabular-nums whitespace-nowrap ${
                  totalVarianceCost > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : totalVarianceCost < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
              >
                <span dir="ltr">
                  {formatSignedMoney(totalVarianceCost)} {currencyLabel}
                </span>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  const renderPrintSection = (
    title: string,
    rows: EvaluatedAuditRow[],
    diffHeading: string,
    costHeading: string
  ) => {
    const sumQty = rows
      .reduce((acc, r) => acc.plus(r.variance), new Decimal(0))
      .toDecimalPlaces(3)
      .toNumber();
    const sumCost = rows
      .reduce((acc, r) => (r.varianceValue !== null ? acc.plus(r.varianceValue) : acc), new Decimal(0))
      .toDecimalPlaces(2)
      .toNumber();

    return (
      <div className="mb-6 break-inside-avoid">
        <div className="flex items-center justify-between border-b-2 border-slate-800 pb-1.5 mb-2">
          <h3 className="text-sm font-black text-slate-900">{title}</h3>
          <span className="text-xs font-mono font-bold text-slate-700 tabular-nums">
            العدد: {rows.length} صنف · الأثر المالي: {formatSignedMoney(sumCost)} {currencyLabel}
          </span>
        </div>
        {rows.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">لا توجد أصناف ضمن هذه الفئة.</p>
        ) : (
          <table className="w-full text-right border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-800 text-white font-bold">
                <th className="p-1.5 border border-slate-300 w-8 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>#</th>
                <th className="p-1.5 border border-slate-300 w-24" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>رقم الصنف</th>
                <th className="p-1.5 border border-slate-300" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>اسم الصنف</th>
                <th className="p-1.5 border border-slate-300 w-16 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>الوحدة</th>
                <th className="p-1.5 border border-slate-300 w-20 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>رصيد الكمبيوتر</th>
                <th className="p-1.5 border border-slate-300 w-20 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>الجرد الفعلي</th>
                <th className="p-1.5 border border-slate-300 w-18 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>{diffHeading}</th>
                <th className="p-1.5 border border-slate-300 w-20 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>السعر</th>
                <th className="p-1.5 border border-slate-300 w-24 text-center" style={{ backgroundColor: '#1E293B', color: '#FFFFFF', WebkitPrintColorAdjust: 'exact' }}>{costHeading}</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {rows.map((row, idx) => (
                <tr key={row.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                  <td className="p-1.5 border border-slate-300 text-center tabular-nums">{idx + 1}</td>
                  <td className="p-1.5 border border-slate-300 tabular-nums">{row.code || '—'}</td>
                  <td className="p-1.5 border border-slate-300 font-sans font-bold">{row.name}</td>
                  <td className="p-1.5 border border-slate-300 text-center font-sans">{row.unit}</td>
                  <td className="p-1.5 border border-slate-300 text-center tabular-nums">{formatQty(row.availableQty ?? 0)}</td>
                  <td className="p-1.5 border border-slate-300 text-center tabular-nums">{formatQty(row.actualQty)}</td>
                  <td className="p-1.5 border border-slate-300 text-center font-black tabular-nums">
                    <span dir="ltr">{formatSignedVariance(row.variance)}</span>
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center tabular-nums">
                    {row.effectiveUnitPrice !== null ? formatMoney(row.effectiveUnitPrice) : '—'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center font-black tabular-nums">
                    <span dir="ltr">
                      {row.varianceValue !== null ? formatSignedMoney(row.varianceValue) : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 font-black font-mono">
                <td colSpan={6} className="p-1.5 border border-slate-300 font-sans">
                  الإجمالي ({rows.length} صنف)
                </td>
                <td className="p-1.5 border border-slate-300 text-center tabular-nums">
                  <span dir="ltr">{formatSignedVariance(sumQty)}</span>
                </td>
                <td className="p-1.5 border border-slate-300 text-center">—</td>
                <td className="p-1.5 border border-slate-300 text-center tabular-nums">
                  <span dir="ltr">
                    {formatSignedMoney(sumCost)} {currencyLabel}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    );
  };

  const filteredSavedLists = useMemo(() => {
    const q = normalizeHeaderText(savedListSearch);
    return savedLists.filter((l) => {
      if (!q) return true;
      return (
        normalizeHeaderText(l.name).includes(q) ||
        normalizeHeaderText(l.date).includes(q)
      );
    });
  }, [savedLists, savedListSearch]);

  const filteredSavedAudits = useMemo(() => {
    const q = normalizeHeaderText(savedAuditSearch);
    return savedAudits.filter((a) => {
      if (!q) return true;
      return (
        normalizeHeaderText(a.title).includes(q) ||
        normalizeHeaderText(a.date).includes(q) ||
        normalizeHeaderText(a.fileName).includes(q)
      );
    });
  }, [savedAudits, savedAuditSearch]);

  return (
    <div
      className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden"
      dir="rtl"
    >
      {/* Accessible Native File Input */}
      <input
        id="audit-computer-file-input"
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.xlsm,.xlsb,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
        onClick={(e) => {
          e.currentTarget.value = '';
        }}
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Print Portal */}
      {printScope &&
        printPortalNode &&
        createPortal(
          <ReportLayout
            printOnly={true}
            showSignatures={true}
            title={
              printScope === 'shortage'
                ? `${auditTitle || 'تقرير الجرد'} — كشف العجز (النقصان)`
                : printScope === 'surplus'
                ? `${auditTitle || 'تقرير الجرد'} — كشف الزيادة (الفائض)`
                : printScope === 'counted'
                ? auditTitle || `جرد يوم ${auditDate}`
                : `${auditTitle || 'تقرير الجرد'} — العجز والزيادة مفصولاً`
            }
            subtitle={
              `التاريخ: ${auditDate || getTodayIso()}` +
              (fileName ? ` · الملف: ${fileName}` : '') +
              ` · المحتسب: ${summary.countedCount} صنف مجرود من أصل ${summary.totalFileCount}`
            }
          >
            <div className="grid grid-cols-4 gap-3 mb-5 p-3 border border-slate-300 bg-slate-50 text-xs font-bold tabular-nums">
              <div>
                <div className="text-slate-500 text-[10px]">المجرود المحتسب</div>
                <div className="text-sm font-black font-mono">
                  {summary.countedCount} / {summary.totalFileCount}
                </div>
                <div className="text-[10px] text-slate-500">مطابق: {summary.matchedCount}</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">إجمالي العجز (-)</div>
                <div className="text-sm font-black font-mono text-rose-700" dir="ltr">
                  -{formatMoney(summary.totalShortageValue)} {currencyLabel}
                </div>
                <div className="text-[10px] text-rose-700 font-mono">
                  {summary.shortageCount} صنف (-{formatQty(summary.totalShortageQty)})
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">إجمالي الزيادة (+)</div>
                <div className="text-sm font-black font-mono text-emerald-700" dir="ltr">
                  +{formatMoney(summary.totalSurplusValue)} {currencyLabel}
                </div>
                <div className="text-[10px] text-emerald-700 font-mono">
                  {summary.surplusCount} صنف (+{formatQty(summary.totalSurplusQty)})
                </div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">صافي الأثر المالي</div>
                <div className="text-sm font-black font-mono" dir="ltr">
                  {formatSignedMoney(summary.netValue)} {currencyLabel}
                </div>
                <div className="text-[10px] text-slate-600 font-mono">
                  قيمة المجرود: {formatMoney(summary.totalActualValue)}
                </div>
              </div>
            </div>

            {printScope === 'split' && (
              <>
                {renderPrintSection(
                  'أولاً: كشف العجز في الجرد (النقصان وتكلفته)',
                  shortageRows,
                  'العجز (-)',
                  'تكلفة العجز'
                )}
                {renderPrintSection(
                  'ثانياً: كشف الزيادة في الجرد (الفائض وتكلفته)',
                  surplusRows,
                  'الزيادة (+)',
                  'تكلفة الزيادة'
                )}
              </>
            )}
            {printScope === 'shortage' &&
              renderPrintSection(
                'كشف العجز في الجرد (النقصان وتكلفته)',
                shortageRows,
                'العجز (-)',
                'تكلفة العجز'
              )}
            {printScope === 'surplus' &&
              renderPrintSection(
                'كشف الزيادة في الجرد (الفائض وتكلفته)',
                surplusRows,
                'الزيادة (+)',
                'تكلفة الزيادة'
              )}
            {printScope === 'counted' &&
              renderPrintSection(
                'كافة الأصناف المجرودة المحتسبة',
                countedRows,
                'الفرق',
                'تكلفة الفرق'
              )}
          </ReportLayout>,
          printPortalNode
        )}

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  تأكيد تفريغ جلسة الجرد
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  سيتم مسح ملف الكمبيوتر والأصناف المجرودة حالياً ({summary.countedCount} صنف) للبدء بملف جرد جديد.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={performResetAll}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-black flex items-center gap-1.5"
              >
                <Trash2 size={14} />
                <span>نعم، تفريغ الجلسة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Saved Lists Import Modal */}
      {showSavedListModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  سحب أصناف مجرودة من كشوفات الجرد المحفوظة
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  تُطابق أصناف الكشف المختار مع ملف الكمبيوتر المرفوع وتُحتسب وحدها تلقائياً
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedListModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={savedListSearch}
                  onChange={(e) => setSavedListSearch(e.target.value)}
                  placeholder="بحث باسم الكشف أو التاريخ..."
                  className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none"
                />
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSavedListImportMode('add')}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${
                    savedListImportMode === 'add'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  جمع فوق المجرود (+)
                </button>
                <button
                  type="button"
                  onClick={() => setSavedListImportMode('set')}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${
                    savedListImportMode === 'set'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  تعيين الكمية (=)
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {isLoadingSavedLists ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                  <Loader2 size={16} className="animate-spin" />
                  <span>جارٍ تحميل كشوفات الجرد...</span>
                </div>
              ) : filteredSavedLists.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-500">
                  لا توجد كشوفات جرد محفوظة حالياً
                </div>
              ) : (
                filteredSavedLists.map((list) => {
                  const rowCount = (list.rows || []).filter((r) => r.name?.trim() || r.code?.trim()).length;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => handleApplySavedList(list)}
                      className="w-full text-right p-3.5 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {list.name || 'كشف جرد بدون اسم'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 tabular-nums">
                          <span>{list.date || '—'}</span>
                          <span className="mx-1.5">·</span>
                          <span>{rowCount} صنف</span>
                        </div>
                      </div>
                      <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                        سحب ومطابقة
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Saved Dated Audits Archive Modal */}
      {showSavedAuditsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-2xl w-full max-h-[84vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Archive size={16} className="text-emerald-700 dark:text-emerald-400" />
                  <span>أرشيف الجرد والمطابقات المحفوظة</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  افتح أي جرد محفوظ بتاريخ سابق لاستكمال الإدخال أو المراجعة أو الطباعة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSavedAuditsModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-slate-800">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={savedAuditSearch}
                  onChange={(e) => setSavedAuditSearch(e.target.value)}
                  placeholder="بحث باسم الجرد أو التاريخ أو اسم الملف..."
                  className="w-full pr-8 pl-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {isLoadingSavedAudits ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                  <Loader2 size={16} className="animate-spin" />
                  <span>جارٍ تحميل الجرد المحفوظ...</span>
                </div>
              ) : filteredSavedAudits.length === 0 ? (
                <div className="py-12 text-center text-xs font-bold text-slate-500">
                  لا توجد مطابقات جرد محفوظة بعد — يمكنك حفظ جردك الحالي بزر &quot;حفظ الجرد&quot;
                </div>
              ) : (
                filteredSavedAudits.map((audit) => {
                  const snap = audit.summarySnapshot;
                  const isCurrent = activeAuditId === audit.id;
                  return (
                    <div
                      key={audit.id}
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {audit.title || `جرد يوم ${audit.date}`}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 tabular-nums">
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                            {audit.date}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            المجرود: <strong className="text-slate-800 dark:text-slate-200">{snap?.countedCount ?? 0}</strong> / {snap?.totalFileCount ?? audit.rows?.length ?? 0}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-rose-700 dark:text-rose-400 font-mono">
                            عجز: -{formatMoney(snap?.totalShortageValue ?? 0)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-mono">
                            زيادة: +{formatMoney(snap?.totalSurplusValue ?? 0)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-200" dir="ltr">
                            {formatSignedMoney(snap?.netValue ?? 0)} {currencyLabel}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadSavedAudit(audit)}
                          className="px-3.5 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg text-xs font-black whitespace-nowrap"
                        >
                          فتح
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedAudit(audit)}
                          title="حذف من الأرشيف"
                          aria-label="حذف الجرد المحفوظ"
                          className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top Workspace Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <FileCheck2 size={22} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base font-black text-slate-900 dark:text-white truncate">
              مطابقة الجرد وحساب العجز والزيادة والتكلفة
            </h1>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium tabular-nums truncate">
              {hasActiveSession ? (
                <>
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate max-w-[200px]">
                    {fileName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>ملف الكمبيوتر {summary.totalFileCount} صنف</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-900 dark:text-slate-100 font-bold">
                    المجرود المحتسب {summary.countedCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-700 dark:text-rose-400">
                    عجز {summary.shortageCount}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    زيادة {summary.surplusCount}
                  </span>
                </>
              ) : (
                <span>
                  ارفع ملف الجرد من الكمبيوتر ثم أدخل الأصناف المجرودة يدوياً — تُحتسب الأصناف المكتوبة فقط
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleOpenSavedAuditsModal}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Archive size={14} />
            <span>الجرد المحفوظ</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download size={14} />
            <span>نموذج Excel</span>
          </button>

          {hasActiveSession && (
            <button
              type="button"
              onClick={handleOpenSavedListModal}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FolderOpen size={14} />
              <span>سحب من كشف</span>
            </button>
          )}

          <label
            htmlFor="audit-computer-file-input"
            onClick={() => setShowEntryDropdown(false)}
            className="cursor-pointer px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 select-none"
          >
            <UploadCloud size={15} />
            <span>{hasActiveSession ? 'رفع ملف كمبيوتر آخر' : 'رفع ملف الكمبيوتر (Excel)'}</span>
          </label>

          {hasActiveSession && (
            <>
              <button
                type="button"
                onClick={handleExportSplitWorkbook}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet size={14} />
                <span>تصدير بالتكلفة</span>
              </button>

              <button
                type="button"
                onClick={() => triggerPrint('counted')}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Printer size={14} />
                <span>طباعة</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  summary.countedCount > 0 ? setShowResetConfirm(true) : performResetAll()
                }
                title="تفريغ والبدء بملف جديد"
                aria-label="إعادة ضبط"
                className="p-2 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors shrink-0"
              >
                <RotateCcw size={15} />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
        {!hasActiveSession ? (
          /* Empty Upload Dropzone */
          <div className="max-w-3xl mx-auto mt-6">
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
                ارفع ملف الجرد من الكمبيوتر لبدء المطابقة والتكلفة
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xl mx-auto mb-6 leading-relaxed">
                بعد رفع ملف الكمبيوتر، أدخل الأصناف المجرودة فعلياً يدوياً —{' '}
                <strong className="text-slate-900 dark:text-white">
                  تُحتسب الأصناف المكتوبة فقط
                </strong>{' '}
                في حساب <strong className="text-rose-700 dark:text-rose-400">العجز (-)</strong> و{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">الزيادة (+)</strong>{' '}
                والتكلفة المالية دون التأثر بباقي أصناف الملف غير المجرودة.
              </p>

              <div className="flex items-center justify-center gap-3 flex-wrap mb-8">
                <label
                  htmlFor="audit-computer-file-input"
                  onClick={() => setShowEntryDropdown(false)}
                  className="cursor-pointer px-6 py-2.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 rounded-lg text-sm font-black transition-colors flex items-center gap-2 whitespace-nowrap select-none"
                >
                  <UploadCloud size={17} />
                  <span>رفع ملف Excel من الكمبيوتر</span>
                </label>
                <button
                  type="button"
                  onClick={handleOpenSavedAuditsModal}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Archive size={16} />
                  <span>فتح جرد محفوظ</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadFromDatabaseStock}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Database size={16} />
                  <span>استخدام قاعدة البيانات ({products.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg text-sm font-bold transition-colors flex items-center gap-2 whitespace-nowrap"
                >
                  <Download size={16} />
                  <span>نموذج جاهز</span>
                </button>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-5 text-right grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-black text-slate-900 dark:text-white mb-1">
                    1. رفع قائمة الكمبيوتر (Excel)
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    تظهر أصناف الكمبيوتر مباشرة في جدول العمل الموحد مع الرصيد الدفتري وسعر التكلفة إن وجد (أو يُسحب من قاعدة الأصناف).
                  </p>
                </div>
                <div>
                  <div className="font-black text-slate-900 dark:text-white mb-1">
                    2. إدخال الجرد اليدوي والسعر في نفس الجدول
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    اكتب الجرد الفعلي والسعر مباشرة أمام أي صنف ليظهر الفرق وتكلفته في نفس السطر فوراً. الأصناف التي لا تكتبها تبقى «غير مجرود» ولا تُحتسب.
                  </p>
                </div>
                <div>
                  <div className="font-black text-slate-900 dark:text-white mb-1">
                    3. الحفظ باسم وتاريخ اليوم والطباعة
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    احفظ الجرد باسم «جرد يوم كذا» للرجوع إليه لاحقاً من أرشيف الجرد المحفوظ، واطبعه أو صدّره Excel بضغطة واحدة.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <ReportPrintToolbar
              reportTitle={auditTitle || 'إعدادات طباعة تقرير مطابقة الجرد والتكلفة'}
              onPrint={() => triggerPrint('counted')}
            />

            {/* Dated Audit Save & Print Action Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
                <div className="flex items-center gap-2 flex-1 min-w-[210px] max-w-sm">
                  <label
                    htmlFor="audit-session-title"
                    className="text-xs font-bold text-slate-500 dark:text-slate-400 whitespace-nowrap"
                  >
                    اسم الجرد:
                  </label>
                  <input
                    id="audit-session-title"
                    type="text"
                    value={auditTitle}
                    onChange={(e) => setAuditTitle(e.target.value)}
                    placeholder={`جرد يوم ${auditDate}`}
                    className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-black text-slate-900 dark:text-white outline-none focus:border-slate-900 dark:focus:border-slate-400"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Calendar size={14} className="text-slate-400 shrink-0" />
                  <input
                    type="date"
                    value={auditDate}
                    onChange={(e) => handleAuditDateChange(e.target.value)}
                    aria-label="تاريخ الجرد"
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-slate-900 dark:focus:border-slate-400"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={handleSaveAudit}
                  disabled={isSavingAudit}
                  className="px-4 py-1.5 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-100 disabled:opacity-60 rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  {isSavingAudit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{activeAuditId ? 'تحديث الجرد المحفوظ' : 'حفظ الجرد'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerPrint('counted')}
                  className="px-3.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer size={14} />
                  <span>طباعة الجدول الموحد</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerPrint('split')}
                  className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg text-xs font-bold transition-colors whitespace-nowrap"
                >
                  طباعة مفصول (عجز/زيادة)
                </button>
              </div>
            </div>

            {/* 4-Column Financial & Quantity KPI Strip (Counted Items Only) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Counted Progress */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>الأصناف المجرودة المحتسبة</span>
                  <ClipboardCheck size={15} className="text-slate-400" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white tabular-nums">
                    {summary.countedCount}
                  </span>
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                    من أصل {summary.totalFileCount} بالملف
                  </span>
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  مطابق: {summary.matchedCount} ({summary.matchRate}%) · غير مجرود: {summary.uncountedCount}
                </div>
              </div>

              {/* Shortage Cost & Qty */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-400 mb-1.5">
                  <span>إجمالي العجز (النقصان)</span>
                  <ArrowDownCircle size={15} />
                </div>
                <div
                  dir="ltr"
                  className="text-2xl font-black font-mono text-rose-700 dark:text-rose-400 tabular-nums text-right"
                >
                  -{formatMoney(summary.totalShortageValue)}{' '}
                  <span className="text-xs font-sans font-bold">{currencyLabel}</span>
                </div>
                <div className="text-xs font-mono font-bold text-rose-700/90 dark:text-rose-400/90 mt-1 tabular-nums">
                  {summary.shortageCount} صنف · كمية العجز: -{formatQty(summary.totalShortageQty)}
                </div>
              </div>

              {/* Surplus Cost & Qty */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1.5">
                  <span>إجمالي الزيادة (الفائض)</span>
                  <ArrowUpCircle size={15} />
                </div>
                <div
                  dir="ltr"
                  className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-400 tabular-nums text-right"
                >
                  +{formatMoney(summary.totalSurplusValue)}{' '}
                  <span className="text-xs font-sans font-bold">{currencyLabel}</span>
                </div>
                <div className="text-xs font-mono font-bold text-emerald-700/90 dark:text-emerald-400/90 mt-1 tabular-nums">
                  {summary.surplusCount} صنف · كمية الزيادة: +{formatQty(summary.totalSurplusQty)}
                </div>
              </div>

              {/* Net Financial Impact */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                  <span>صافي التكلفة والفروقات</span>
                  <Coins size={15} className="text-slate-400" />
                </div>
                <div
                  dir="ltr"
                  className={`text-2xl font-black font-mono tabular-nums text-right ${
                    summary.netValue > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : summary.netValue < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatSignedMoney(summary.netValue)}{' '}
                  <span className="text-xs font-sans font-bold">{currencyLabel}</span>
                </div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  صافي الكمية: <span dir="ltr">{formatSignedVariance(summary.netQty)}</span> · قيمة المجرود:{' '}
                  <span className="font-mono">{formatMoney(summary.totalActualValue)}</span>
                </div>
              </div>
            </div>

            {/* Fast Manual Count Entry Bar */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-black text-slate-900 dark:text-white">
                    إدخال الأصناف المجرودة يدوياً
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    الأصناف التي تسجلها هنا فقط هي ما تدخل في العجز والزيادة والتكلفة
                  </span>
                </div>
                {lastUndo && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="truncate max-w-[240px]">
                      آخر تسجيل: <strong>{lastUndo.label}</strong> ({formatQty(lastUndo.recordedQty)})
                    </span>
                    <button
                      type="button"
                      onClick={handleUndoLastEntry}
                      className="text-rose-700 dark:text-rose-400 hover:underline font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Undo2 size={13} />
                      <span>تراجع</span>
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleSubmitManualEntry} className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                {/* Item Search / Barcode Autocomplete */}
                <div className="lg:col-span-5 relative">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    ابحث بالكود / الباركود أو اسم الصنف من ملف الكمبيوتر
                  </label>
                  <div className="relative">
                    <Search
                      size={15}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      ref={entrySearchInputRef}
                      type="text"
                      value={entryQuery}
                      onClick={() => setShowEntryDropdown(true)}
                      onChange={(e) => {
                        setEntryQuery(e.target.value);
                        setSelectedRowId(null);
                        setIsAddingExtraItem(false);
                        setShowEntryDropdown(true);
                        setHighlightedDropIdx(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setShowEntryDropdown(true);
                          setHighlightedDropIdx((prev) =>
                            Math.min(prev + 1, Math.max(0, entrySuggestions.length - 1))
                          );
                        } else if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setHighlightedDropIdx((prev) => Math.max(0, prev - 1));
                        } else if (e.key === 'Escape') {
                          setShowEntryDropdown(false);
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const exact = entrySuggestions.find(
                            (r) =>
                              r.code.trim().toLowerCase() === entryQuery.trim().toLowerCase() &&
                              entryQuery.trim() !== ''
                          );
                          if (exact) {
                            handleSelectSuggestion(exact);
                          } else if (entrySuggestions[highlightedDropIdx]) {
                            handleSelectSuggestion(entrySuggestions[highlightedDropIdx]);
                          } else if (entryQuery.trim()) {
                            handleStartExtraItem();
                          }
                        }
                      }}
                      placeholder="امسح الباركود أو اكتب رقم الصنف أو اسمه..."
                      className="w-full pr-9 pl-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-slate-900 dark:focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900"
                    />
                    {entryQuery && (
                      <button
                        type="button"
                        onClick={() => clearEntryBar(true)}
                        aria-label="مسح البحث"
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>

                  {/* Autocomplete Dropdown */}
                  {showEntryDropdown && !selectedRowId && !isAddingExtraItem && (
                    <div
                      ref={entryDropdownRef}
                      className="absolute z-40 right-0 left-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                    >
                      {entrySuggestions.map((row, idx) => (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => handleSelectSuggestion(row)}
                          className={`w-full text-right px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                            idx === highlightedDropIdx
                              ? 'bg-slate-100 dark:bg-slate-800'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {row.name}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                              <span>{row.code || 'بدون كود'}</span>
                              {row.unit !== '—' && (
                                <>
                                  <span>·</span>
                                  <span className="font-sans">{row.unit}</span>
                                </>
                              )}
                              {row.effectiveUnitPrice !== null && (
                                <>
                                  <span>·</span>
                                  <span>
                                    السعر: {formatMoney(row.effectiveUnitPrice)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          <div className="text-left shrink-0 font-mono tabular-nums">
                            <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                              الكمبيوتر: {formatQty(row.availableQty ?? 0)}
                            </div>
                            {row.actualQty !== null && (
                              <div className="text-[10px] font-black text-emerald-700 dark:text-emerald-400">
                                مجرود سابقاً: {formatQty(row.actualQty)}
                              </div>
                            )}
                          </div>
                        </button>
                      ))}

                      {entryQuery.trim() && (
                        <button
                          type="button"
                          onClick={handleStartExtraItem}
                          className="w-full text-right px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2"
                        >
                          <Plus size={14} />
                          <span>
                            إضافة &quot;{entryQuery.trim()}&quot; كصنف غير موجود بملف الكمبيوتر (رصيد كمبيوتر = 0)
                          </span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Actual Counted Qty */}
                <div className="lg:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      الكمية المجرودة فعلياً
                    </label>
                    {selectedEntryRow && selectedEntryRow.actualQty !== null && (
                      <div className="flex items-center gap-1 text-[10px] font-bold">
                        <button
                          type="button"
                          onClick={() => setEntryApplyMode('add')}
                          className={`px-1.5 py-0.5 rounded transition-colors ${
                            entryApplyMode === 'add'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          جمع (+)
                        </button>
                        <button
                          type="button"
                          onClick={() => setEntryApplyMode('set')}
                          className={`px-1.5 py-0.5 rounded transition-colors ${
                            entryApplyMode === 'set'
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          تعيين (=)
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    ref={entryQtyInputRef}
                    type="text"
                    inputMode="decimal"
                    value={entryQtyStr}
                    onChange={(e) => setEntryQtyStr(e.target.value)}
                    placeholder={
                      selectedEntryRow?.actualQty !== null && entryApplyMode === 'add'
                        ? `كمية إضافية فوق ${formatQty(selectedEntryRow?.actualQty ?? 0)}...`
                        : 'اكتب العدد الفعلي...'
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono font-black text-center text-slate-900 dark:text-white tabular-nums outline-none focus:border-slate-900 dark:focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>

                {/* Unit Price / Cost */}
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                    السعر / التكلفة ({currencyLabel})
                  </label>
                  <input
                    ref={entryPriceInputRef}
                    type="text"
                    inputMode="decimal"
                    value={entryPriceStr}
                    onChange={(e) => setEntryPriceStr(e.target.value)}
                    placeholder="سعر الوحدة..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-mono font-bold text-center text-slate-900 dark:text-white tabular-nums outline-none focus:border-slate-900 dark:focus:border-slate-400 focus:bg-white dark:focus:bg-slate-900"
                  />
                </div>

                {/* Submit Button */}
                <div className="lg:col-span-2 flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 py-2 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-black transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus size={15} />
                    <span>تسجيل الجرد</span>
                  </button>
                </div>
              </form>

              {/* Extra item details when item is not in the computer file */}
              {isAddingExtraItem && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      كود الصنف (خارج الملف)
                    </label>
                    <input
                      type="text"
                      value={extraItemCode}
                      onChange={(e) => setExtraItemCode(e.target.value)}
                      placeholder="اختياري..."
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-mono font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      اسم الصنف الجديد *
                    </label>
                    <input
                      type="text"
                      value={extraItemName}
                      onChange={(e) => setExtraItemName(e.target.value)}
                      placeholder="اكتب اسم الصنف..."
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      الوحدة
                    </label>
                    <input
                      type="text"
                      value={extraItemUnit}
                      onChange={(e) => setExtraItemUnit(e.target.value)}
                      placeholder="حبة / كرتون"
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Live Instant Calculation Preview (Zero pills, clean typographic separators) */}
              {entryPreview && (selectedEntryRow || isAddingExtraItem) && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span className="font-black text-slate-900 dark:text-white">
                    {selectedEntryRow ? selectedEntryRow.name : extraItemName || 'صنف جديد'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    رصيد الكمبيوتر:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {formatQty(entryPreview.bookQty)}
                    </strong>
                  </span>
                  {entryPreview.existingActual !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        المجرود سابقاً:{' '}
                        <strong className="font-mono">{formatQty(entryPreview.existingActual)}</strong>
                      </span>
                    </>
                  )}
                  {entryPreview.resultingActual !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        الفعلي النهائي:{' '}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatQty(entryPreview.resultingActual)}
                        </strong>
                      </span>
                    </>
                  )}
                  {entryPreview.variance !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-black font-mono ${
                          entryPreview.variance > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entryPreview.variance < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {entryPreview.variance > 0
                          ? `زيادة ${formatSignedVariance(entryPreview.variance)}`
                          : entryPreview.variance < 0
                          ? `عجز ${formatSignedVariance(entryPreview.variance)}`
                          : 'مطابق (0)'}
                      </span>
                    </>
                  )}
                  {entryPreview.varianceValue !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-black font-mono ${
                          entryPreview.varianceValue > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : entryPreview.varianceValue < 0
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        التكلفة: {formatSignedMoney(entryPreview.varianceValue)} {currencyLabel}
                      </span>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Missing Price Notice for Variance Items */}
            {summary.missingPriceVarianceCount > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-amber-900 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>
                    يوجد {summary.missingPriceVarianceCount} صنف به عجز أو زيادة بدون سعر تكلفة — يمكنك كتابة السعر مباشرة في الجدول لحساب التكلفة الدقيقة.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOnlyMissingPrice((v) => !v);
                    if (viewMode === 'split') setViewMode('workspace');
                  }}
                  className="px-3 py-1 bg-amber-900 text-white rounded-md text-xs font-bold whitespace-nowrap shrink-0"
                >
                  {onlyMissingPrice ? 'إظهار جميع المجرود' : 'تصفية الأصناف بدون سعر'}
                </button>
              </div>
            )}

            {/* Filter & View Controls Bar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Segmented View Tabs */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
                  {[
                    { id: 'workspace' as ViewMode, label: `جدول العمل الموحد (${workspaceRows.length})` },
                    { id: 'counted' as ViewMode, label: `المجرود فقط (${summary.countedCount})` },
                    { id: 'shortage' as ViewMode, label: `العجز فقط (${shortageRows.length})` },
                    { id: 'surplus' as ViewMode, label: `الزيادة فقط (${surplusRows.length})` },
                    { id: 'split' as ViewMode, label: 'فصل العجز والزيادة' },
                    { id: 'matched' as ViewMode, label: `المطابق (${matchedRows.length})` },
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
                  <div className="relative min-w-[180px] flex-1 max-w-xs">
                    <Search
                      size={14}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="تصفية الجدول بالرقم أو الاسم..."
                      className="w-full pr-8 pl-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold outline-none focus:border-slate-900 dark:focus:border-slate-400"
                    />
                  </div>

                  <select
                    value={priceSourceMode}
                    onChange={(e) => setPriceSourceMode(e.target.value as PriceSourceMode)}
                    aria-label="مصدر السعر الافتراضي"
                    className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold outline-none"
                  >
                    <option value="cost_then_price">السعر: التكلفة أولاً</option>
                    <option value="selling_price">السعر: سعر البيع</option>
                  </select>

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
                    <option value="recent">الأحدث إدخالاً أولاً</option>
                    <option value="value_desc">الأكبر تكلفة فرق</option>
                    <option value="variance_desc">الأكبر فرق كمية</option>
                    <option value="file">ترتيب الملف الأصلي</option>
                    <option value="name_asc">أبجدياً حسب الاسم</option>
                  </select>

                  {rawSheetRows.length > 0 && (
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
                  )}
                </div>
              </div>

              {/* Optional Column Mapping & Calculation Mode Drawer */}
              {showMappingDrawer && rawSheetRows.length > 0 && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200">
                      <Columns3 size={14} />
                      <span>ربط أعمدة ملف الإكسل (الرصيد، الجرد الفعلي، السعر/التكلفة)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500">طريقة الاحتساب:</span>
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
                          المجرود الفعلي - رصيد الكمبيوتر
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

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                    {(
                      [
                        { key: 'code', label: 'رقم الصنف' },
                        { key: 'name', label: 'اسم الصنف' },
                        { key: 'unit', label: 'الوحدة' },
                        { key: 'availableQty', label: 'رصيد الكمبيوتر' },
                        { key: 'actualQty', label: 'الجرد الفعلي (اختياري)' },
                        { key: 'unitPrice', label: 'السعر / التكلفة' },
                        { key: 'diff', label: 'الفرق (اختياري)' },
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

            {rawSheetRows.length > 0 &&
              mapping.availableQty === -1 &&
              mapping.actualQty === -1 &&
              mapping.diff === -1 && (
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-center justify-between gap-3 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} className="shrink-0" />
                    <span>
                      لم يتم التعرف تلقائياً على عمود رصيد الكمبيوتر. افتح &quot;مطابقة الأعمدة&quot; لربط الأعمدة من ملفك يدوياً.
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

            {/* Unified All-In-One Working Table (Default View) */}
            {viewMode === 'workspace' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      جدول الجرد والمطابقة الموحد ({workspaceRows.length} صنف)
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      اكتب الجرد اليدوي والسعر في نفس السطر ليظهر الفرق وتكلفته فوراً — الأصناف التي لم تدخل لها عدداً تبقى «غير مجرود» ولا تدخل في الإجمالي
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => triggerPrint('counted')}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Printer size={14} />
                      <span>طباعة المجرود ({summary.countedCount})</span>
                    </button>
                  </div>
                </div>
                {renderVarianceTable(workspaceRows, 'workspace', false)}
              </section>
            )}

            {/* Split View: Separate Shortage and Surplus Panels (Shortage first for immediate audit attention) */}
            {viewMode === 'split' && (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
                {/* Shortage Panel */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-rose-50/60 dark:bg-rose-950/20 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5">
                      <ArrowDownCircle size={18} className="text-rose-700 dark:text-rose-400 shrink-0" />
                      <div>
                        <h2 className="text-sm font-black text-slate-900 dark:text-white">
                          أصناف العجز (النقصان)
                        </h2>
                        <div className="text-[11px] font-bold text-rose-700 dark:text-rose-400 tabular-nums">
                          {shortageRows.length} صنف · كمية -
                          {shortageRows
                            .reduce((a, r) => a.plus(Math.abs(r.variance)), new Decimal(0))
                            .toDecimalPlaces(3)
                            .toString()}{' '}
                          · التكلفة -
                          {formatMoney(
                            shortageRows
                              .reduce(
                                (a, r) => (r.varianceValue !== null ? a.plus(Math.abs(r.varianceValue)) : a),
                                new Decimal(0)
                              )
                              .toNumber()
                          )}{' '}
                          {currencyLabel}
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
                          {surplusRows.length} صنف · كمية +
                          {surplusRows
                            .reduce((a, r) => a.plus(r.variance), new Decimal(0))
                            .toDecimalPlaces(3)
                            .toString()}{' '}
                          · التكلفة +
                          {formatMoney(
                            surplusRows
                              .reduce(
                                (a, r) => (r.varianceValue !== null ? a.plus(r.varianceValue) : a),
                                new Decimal(0)
                              )
                              .toNumber()
                          )}{' '}
                          {currencyLabel}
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
              </div>
            )}

            {/* Single-Table Focused Views */}
            {viewMode === 'counted' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      كافة الأصناف المجرودة المحتسبة ({countedRows.length})
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                      تشمل أصناف العجز والزيادة والمطابق التي تم إدخالها يدوياً فقط
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerPrint('counted')}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer size={14} />
                    <span>طباعة كل المجرود</span>
                  </button>
                </div>
                {renderVarianceTable(countedRows, 'counted', false)}
              </section>
            )}

            {viewMode === 'shortage' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-rose-50/50 dark:bg-rose-950/20 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <ArrowDownCircle size={18} className="text-rose-700 dark:text-rose-400" />
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      جدول أصناف العجز وتكلفتها ({shortageRows.length})
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportSingleCategory('shortage')}
                      className="px-3 py-1.5 bg-rose-700 text-white hover:bg-rose-800 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FileSpreadsheet size={14} />
                      <span>تصدير العجز Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerPrint('shortage')}
                      className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Printer size={14} />
                      <span>طباعة العجز</span>
                    </button>
                  </div>
                </div>
                {renderVarianceTable(shortageRows, 'shortage', false)}
              </section>
            )}

            {viewMode === 'surplus' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <ArrowUpCircle size={18} className="text-emerald-700 dark:text-emerald-400" />
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      جدول أصناف الزيادة وتكلفتها ({surplusRows.length})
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

            {viewMode === 'matched' && (
              <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={17} className="text-emerald-700 dark:text-emerald-400" />
                    <h2 className="text-sm font-black text-slate-900 dark:text-white">
                      الأصناف المجرودة المطابقة تماماً للكمبيوتر ({matchedRows.length})
                    </h2>
                  </div>
                </div>
                {renderVarianceTable(matchedRows, 'matched', false)}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};
