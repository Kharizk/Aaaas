import Decimal from 'decimal.js';
import { Product } from '../types';

export interface ColumnMapping {
  code: number;
  name: number;
  unit: number;
  availableQty: number;
  actualQty: number;
  unitPrice: number;
  diff: number;
}

export type CalcMode = 'actual_minus_available' | 'file_diff';
export type PriceSourceMode = 'cost_then_price' | 'selling_price';

export interface AuditRow {
  id: string;
  rowIndex: number;
  code: string;
  name: string;
  unit: string;
  availableQty: number | null;
  actualQty: number | null;
  fileUnitPrice: number | null;
  manualUnitPrice: number | null;
  fileDiff: number | null;
  isManualItem?: boolean;
  countedOrder?: number;
}

export type PriceOrigin = 'manual' | 'file' | 'product_cost' | 'product_price' | 'none';

export interface EvaluatedAuditRow extends AuditRow {
  matchedProduct?: Product;
  isCounted: boolean;
  effectiveUnitPrice: number | null;
  priceOrigin: PriceOrigin;
  variance: number;
  status: 'surplus' | 'shortage' | 'matched' | 'uncounted';
  varianceValue: number | null;
  bookValue: number | null;
  actualValue: number | null;
}

export interface ReconciliationSummary {
  totalFileCount: number;
  manualExtraCount: number;
  countedCount: number;
  uncountedCount: number;
  surplusCount: number;
  shortageCount: number;
  matchedCount: number;
  totalSurplusQty: number;
  totalShortageQty: number;
  netQty: number;
  totalSurplusValue: number;
  totalShortageValue: number;
  netValue: number;
  totalBookValue: number;
  totalActualValue: number;
  missingPriceVarianceCount: number;
  pricedCountedCount: number;
  matchRate: number;
}

export interface SavedInventoryAudit {
  id: string;
  title: string;
  date: string;
  fileName: string;
  selectedSheet?: string;
  calcMode: CalcMode;
  priceSourceMode: PriceSourceMode;
  rows: AuditRow[];
  summarySnapshot: {
    totalFileCount: number;
    countedCount: number;
    shortageCount: number;
    surplusCount: number;
    matchedCount: number;
    totalShortageQty: number;
    totalSurplusQty: number;
    totalShortageValue: number;
    totalSurplusValue: number;
    netValue: number;
  };
  updatedAt: string;
}

export const HEADER_ALIASES: Record<keyof ColumnMapping, string[]> = {
  code: [
    'رقم الصنف',
    'كود الصنف',
    'رقم المنتج',
    'كود المنتج',
    'رقم المادة',
    'كود المادة',
    'رمز المادة',
    'الباركود',
    'باركود',
    'رمز الصنف',
    'الكود',
    'كود',
    'الرقم',
    'رقم',
    'item code',
    'item no',
    'item id',
    'product code',
    'product id',
    'part no',
    'code',
    'sku',
    'barcode',
  ],
  name: [
    'اسم الصنف',
    'اسم الصنف عربي',
    'اسم المنتج',
    'اسم المادة',
    'بيان الصنف',
    'الصنف عربي',
    'الصنف',
    'الاصناف',
    'المنتج',
    'البيان',
    'الوصف',
    'المادة',
    'الاسم',
    'التفاصيل',
    'item name',
    'product name',
    'description',
    'item',
    'product',
    'name',
  ],
  unit: ['الوحدة', 'وحدة القياس', 'العبوة', 'العبوه', 'وحدة', 'unit', 'uom'],
  availableQty: [
    'الكمية المتوفرة',
    'الكمية المتوفر',
    'الكميه المتوفره',
    'الكميه المتوفر',
    'الكمية الدفترية',
    'الكميه الدفتريه',
    'الكمية الحالية',
    'الكميه الحاليه',
    'الكمية بالمستودع',
    'الكميه بالمستودع',
    'الرصيد الدفتري',
    'الرصيد المتوفر',
    'الرصيد الختامي',
    'رصيد الكمبيوتر',
    'رصيد النظام',
    'رصيد المخزون',
    'كمية المخزون',
    'الكمية بالنظام',
    'كمية النظام',
    'المتوفرة',
    'المتوفر',
    'الرصيد الحالي',
    'المخزون',
    'الرصيد',
    'الكمية',
    'الكميه',
    'كمية',
    'كميه',
    'العدد',
    'available qty',
    'available quantity',
    'available',
    'system qty',
    'book qty',
    'current stock',
    'closing balance',
    'ending balance',
    'in stock',
    'on hand',
    'stock',
    'balance',
    'qty',
    'quantity',
  ],
  actualQty: [
    'الجرد الفعلي',
    'الكمية الفعلية',
    'الكميه الفعليه',
    'الفعلي',
    'الجرد',
    'الكمية المجردة',
    'الكميه المجرده',
    'المجرد',
    'actual count',
    'actual qty',
    'actual',
    'counted',
    'physical',
  ],
  unitPrice: [
    'سعر التكلفة',
    'سعر التكلفه',
    'متوسط التكلفة',
    'متوسط التكلفه',
    'تكلفة الصنف',
    'تكلفة الوحدة',
    'التكلفة',
    'التكلفه',
    'تكلفة',
    'سعر الشراء',
    'سعر الوحدة',
    'سعر الوحده',
    'سعر الصنف',
    'سعر الكرتون',
    'سعر الكارتون',
    'سعر الحبة',
    'سعر الحبه',
    'سعر البيع',
    'سعر الجملة',
    'السعر الافرادي',
    'السعر',
    'سعر',
    'unit cost',
    'cost price',
    'avg cost',
    'average cost',
    'cost',
    'unit price',
    'purchase price',
    'price',
    'rate',
  ],
  diff: [
    'الفرق',
    'الفروقات',
    'الفرق في الكمية',
    'الزيادة / النقصان',
    'الزيادة والنقصان',
    'العجز / الزيادة',
    'difference',
    'variance',
    'diff',
  ],
};

export function normalizeHeaderText(val: unknown): string {
  return String(val ?? '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/أ|إ|آ/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeArabicDigits(str: string): string {
  return str
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function parseAuditNumber(raw: unknown): number | null {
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

  const cleaned = str.replace(/[,٬\s]/g, '').replace(/[^\d.+-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '+' || cleaned === '.') return null;
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return null;
  return parsed < 0 ? parsed : parsed * sign;
}

export function formatQty(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  return new Decimal(val).toDecimalPlaces(3).toString();
}

export function formatSignedVariance(val: number): string {
  if (val === 0) return '0';
  const formatted = new Decimal(Math.abs(val)).toDecimalPlaces(3).toString();
  return val > 0 ? `+${formatted}` : `-${formatted}`;
}

export function formatMoney(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const num = new Decimal(val).toDecimalPlaces(2).toNumber();
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatSignedMoney(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const dec = new Decimal(val).toDecimalPlaces(2);
  if (dec.isZero()) return '0.00';
  const formatted = dec.abs().toNumber().toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return dec.greaterThan(0) ? `+${formatted}` : `-${formatted}`;
}

export function isCartonUnitLabel(unitStr: string): boolean {
  const n = normalizeHeaderText(unitStr);
  return (
    n.includes('كرتون') ||
    n.includes('كارتون') ||
    n.includes('شد') ||
    n.includes('صندوق') ||
    n.includes('carton') ||
    n === 'ctn' ||
    n === 'box'
  );
}

export function detectHeaderAndMapping(rawRows: unknown[][]): {
  headerRowIndex: number;
  headers: string[];
  mapping: ColumnMapping;
} {
  let bestRowIdx = 0;
  let bestScore = -1;

  const scanLimit = Math.min(rawRows.length, 40);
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

  // If no known header matched at all, pick the first row with >= 2 non-empty cells
  if (bestScore <= 0) {
    for (let r = 0; r < scanLimit; r++) {
      const row = rawRows[r] || [];
      const nonEmpty = row.filter((c) => String(c ?? '').trim() !== '').length;
      if (nonEmpty >= 2) {
        bestRowIdx = r;
        break;
      }
    }
  }

  const rawHeaderRow = rawRows[bestRowIdx] || [];
  const maxLen = Math.max(
    rawHeaderRow.length,
    ...rawRows.slice(bestRowIdx, bestRowIdx + 10).map((r) => (r ? r.length : 0))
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
        (h, idx) =>
          !usedCols.has(idx) &&
          h.length > 0 &&
          (h.includes(alias) || (h.length >= 3 && alias.includes(h)))
      );
      if (partialIdx !== -1) {
        usedCols.add(partialIdx);
        return partialIdx;
      }
    }
    return -1;
  };

  // Detect specific columns first so generic aliases like "الكمية" don't steal "الكمية الفعلية"
  const actualQty = findColumn('actualQty');
  const diff = findColumn('diff');
  const unitPrice = findColumn('unitPrice');
  let availableQty = findColumn('availableQty');
  let code = findColumn('code');
  let name = findColumn('name');
  const unit = findColumn('unit');

  // Content-based fallback when custom headers aren't matched by alias
  if ((code === -1 && name === -1) || availableQty === -1) {
    const sampleRows = rawRows.slice(bestRowIdx + 1, bestRowIdx + 12);
    for (let col = 0; col < maxLen; col++) {
      if (usedCols.has(col)) continue;
      const vals = sampleRows
        .map((r) => String((r || [])[col] ?? '').trim())
        .filter((v) => v.length > 0);
      if (vals.length === 0) continue;

      const numericCount = vals.filter((v) => parseAuditNumber(v) !== null).length;
      const isMostlyNumeric = numericCount >= Math.ceil(vals.length * 0.7);
      const hasArabicOrLongText = vals.some(
        (v) => /[\u0600-\u06FFa-zA-Z]{2,}/.test(v)
      );

      if (name === -1 && hasArabicOrLongText && !isMostlyNumeric) {
        name = col;
        usedCols.add(col);
      } else if (code === -1 && !hasArabicOrLongText && vals.every((v) => v.length <= 24)) {
        code = col;
        usedCols.add(col);
      } else if (availableQty === -1 && isMostlyNumeric) {
        availableQty = col;
        usedCols.add(col);
      }
    }
  }

  return {
    headerRowIndex: bestRowIdx,
    headers,
    mapping: {
      code,
      name,
      unit,
      availableQty,
      actualQty,
      unitPrice,
      diff,
    },
  };
}

export function isSummaryOrEmptyRow(code: string, name: string): boolean {
  const cleanCode = code.trim();
  const cleanName = normalizeHeaderText(name);
  if (!cleanCode && !cleanName) return true;
  const totalKeywords = ['الاجمالي', 'المجموع', 'اجمالي', 'مجموع', 'total', 'grand total', 'sum'];
  if (!cleanCode && totalKeywords.some((k) => cleanName === normalizeHeaderText(k))) {
    return true;
  }
  return false;
}

export function resolveUnitPrice(
  row: AuditRow,
  matchedProduct: Product | undefined,
  priceSourceMode: PriceSourceMode
): { price: number | null; origin: PriceOrigin } {
  if (row.manualUnitPrice !== null && Number.isFinite(row.manualUnitPrice) && row.manualUnitPrice >= 0) {
    return { price: row.manualUnitPrice, origin: 'manual' };
  }

  if (row.fileUnitPrice !== null && Number.isFinite(row.fileUnitPrice) && row.fileUnitPrice > 0) {
    return { price: row.fileUnitPrice, origin: 'file' };
  }

  if (matchedProduct) {
    const costNum = parseAuditNumber(matchedProduct.costPrice);
    const cartonNum = parseAuditNumber(matchedProduct.cartonPrice);
    const pieceNum = parseAuditNumber(matchedProduct.price);
    const preferCarton = isCartonUnitLabel(row.unit);
    const sellingNum = preferCarton
      ? cartonNum && cartonNum > 0
        ? cartonNum
        : pieceNum
      : pieceNum && pieceNum > 0
      ? pieceNum
      : cartonNum;

    if (priceSourceMode === 'cost_then_price') {
      if (costNum !== null && costNum > 0) {
        return { price: costNum, origin: 'product_cost' };
      }
      if (sellingNum !== null && sellingNum > 0) {
        return { price: sellingNum, origin: 'product_price' };
      }
    } else {
      if (sellingNum !== null && sellingNum > 0) {
        return { price: sellingNum, origin: 'product_price' };
      }
      if (costNum !== null && costNum > 0) {
        return { price: costNum, origin: 'product_cost' };
      }
    }
  }

  return { price: null, origin: 'none' };
}

export function evaluateAuditRows(
  rows: AuditRow[],
  productLookup: { byCode: Map<string, Product>; byName: Map<string, Product> },
  calcMode: CalcMode,
  priceSourceMode: PriceSourceMode
): EvaluatedAuditRow[] {
  return rows.map((row) => {
    const matchedProduct =
      (row.code ? productLookup.byCode.get(row.code.trim().toLowerCase()) : undefined) ||
      (row.name ? productLookup.byName.get(normalizeHeaderText(row.name)) : undefined);

    // CRITICAL BUSINESS RULE: Only items that actually have a count entered are included!
    const isCounted =
      calcMode === 'actual_minus_available'
        ? row.actualQty !== null
        : row.actualQty !== null || row.fileDiff !== null;

    const { price: effectiveUnitPrice, origin: priceOrigin } = resolveUnitPrice(
      row,
      matchedProduct,
      priceSourceMode
    );

    if (!isCounted) {
      return {
        ...row,
        matchedProduct,
        isCounted: false,
        effectiveUnitPrice,
        priceOrigin,
        variance: 0,
        status: 'uncounted',
        varianceValue: null,
        bookValue:
          effectiveUnitPrice !== null && row.availableQty !== null
            ? new Decimal(row.availableQty).times(effectiveUnitPrice).toDecimalPlaces(2).toNumber()
            : null,
        actualValue: null,
      };
    }

    const bookQty = row.availableQty ?? 0;
    let variance = 0;

    if (calcMode === 'actual_minus_available') {
      if (row.actualQty !== null) {
        variance = new Decimal(row.actualQty).minus(bookQty).toDecimalPlaces(3).toNumber();
      }
    } else {
      if (row.fileDiff !== null && row.actualQty === null) {
        variance = new Decimal(row.fileDiff).toDecimalPlaces(3).toNumber();
      } else if (row.actualQty !== null) {
        variance = new Decimal(row.actualQty).minus(bookQty).toDecimalPlaces(3).toNumber();
      }
    }

    const status: EvaluatedAuditRow['status'] =
      variance > 0 ? 'surplus' : variance < 0 ? 'shortage' : 'matched';

    const varianceValue =
      effectiveUnitPrice !== null
        ? new Decimal(variance).times(effectiveUnitPrice).toDecimalPlaces(2).toNumber()
        : null;

    const bookValue =
      effectiveUnitPrice !== null
        ? new Decimal(bookQty).times(effectiveUnitPrice).toDecimalPlaces(2).toNumber()
        : null;

    const actualValue =
      effectiveUnitPrice !== null && row.actualQty !== null
        ? new Decimal(row.actualQty).times(effectiveUnitPrice).toDecimalPlaces(2).toNumber()
        : null;

    return {
      ...row,
      matchedProduct,
      isCounted: true,
      effectiveUnitPrice,
      priceOrigin,
      variance,
      status,
      varianceValue,
      bookValue,
      actualValue,
    };
  });
}

export function computeReconciliationSummary(
  evaluatedRows: EvaluatedAuditRow[]
): ReconciliationSummary {
  const counted = evaluatedRows.filter((r) => r.isCounted);
  const uncounted = evaluatedRows.filter((r) => !r.isCounted);
  const allSurplus = counted.filter((r) => r.status === 'surplus');
  const allShortage = counted.filter((r) => r.status === 'shortage');
  const allMatched = counted.filter((r) => r.status === 'matched');

  const totalSurplusQty = allSurplus
    .reduce((acc, r) => acc.plus(r.variance), new Decimal(0))
    .toDecimalPlaces(3)
    .toNumber();

  const totalShortageQty = allShortage
    .reduce((acc, r) => acc.plus(Math.abs(r.variance)), new Decimal(0))
    .toDecimalPlaces(3)
    .toNumber();

  const netQty = new Decimal(totalSurplusQty)
    .minus(totalShortageQty)
    .toDecimalPlaces(3)
    .toNumber();

  const totalSurplusValue = allSurplus
    .reduce((acc, r) => (r.varianceValue !== null ? acc.plus(r.varianceValue) : acc), new Decimal(0))
    .toDecimalPlaces(2)
    .toNumber();

  const totalShortageValue = allShortage
    .reduce(
      (acc, r) => (r.varianceValue !== null ? acc.plus(Math.abs(r.varianceValue)) : acc),
      new Decimal(0)
    )
    .toDecimalPlaces(2)
    .toNumber();

  const netValue = new Decimal(totalSurplusValue)
    .minus(totalShortageValue)
    .toDecimalPlaces(2)
    .toNumber();

  const totalBookValue = counted
    .reduce((acc, r) => (r.bookValue !== null ? acc.plus(r.bookValue) : acc), new Decimal(0))
    .toDecimalPlaces(2)
    .toNumber();

  const totalActualValue = counted
    .reduce((acc, r) => (r.actualValue !== null ? acc.plus(r.actualValue) : acc), new Decimal(0))
    .toDecimalPlaces(2)
    .toNumber();

  const missingPriceVarianceCount = counted.filter(
    (r) => r.variance !== 0 && r.effectiveUnitPrice === null
  ).length;

  const pricedCountedCount = counted.filter((r) => r.effectiveUnitPrice !== null).length;

  const matchRate =
    counted.length > 0 ? Math.round((allMatched.length / counted.length) * 100) : 0;

  const manualExtraCount = evaluatedRows.filter((r) => r.isManualItem).length;

  return {
    totalFileCount: evaluatedRows.length - manualExtraCount,
    manualExtraCount,
    countedCount: counted.length,
    uncountedCount: uncounted.length,
    surplusCount: allSurplus.length,
    shortageCount: allShortage.length,
    matchedCount: allMatched.length,
    totalSurplusQty,
    totalShortageQty,
    netQty,
    totalSurplusValue,
    totalShortageValue,
    netValue,
    totalBookValue,
    totalActualValue,
    missingPriceVarianceCount,
    pricedCountedCount,
    matchRate,
  };
}
