// نموذج بيانات وحسابات rezora الصغير — منقول حرفيًا من المصدر:
// data.js (mapSaleDoc / mapReconciliationDoc / computeSafeVarianceState /
// isCashPendingCountRecord / getUnifiedPosSalesRecords / canonicalizeBranchName)،
// pos-sales-matrix.js (getSafePosVarianceState / deriveVarianceFields /
// generatePosVarianceReport)، utils.js (moneyRound/moneyAdd/moneySub/moneySum)،
// monthly-report.js (buildMonthlyDatasets)، matrix-report.js (generateMatrixReport).
// القاعدة الثابتة: العجز والزيادة يُجمعان منفصلين ولا يُقاصّان أبدًا،
// و«بانتظار العد» ليست عجزًا (diff=0 ولا خصم ولا زيادة).
import Decimal from 'decimal.js';

export const PRIMARY_ACTIVE_BRANCH_NAME = 'المدينة المنورة';
const LEGACY_ARCHIVED_BRANCH_CANON = ['المركز الرئيسي', 'الفرع الرئيسي', 'المركز الرييسي', 'الفرع الرييسي'];

export const NETWORK_TYPES = ['شبكة مدى', 'فيزا / ماستركارد', 'أبل باي'] as const;

export interface NetworkItem { type: string; amount: number }
export interface Branch { id: string; name: string; description?: string; archived?: boolean; status?: string; isDefault?: boolean; ownerUid?: string }
export interface PosTerminal { id: string; name: string; code?: string; branch?: string; branchId?: string; cashier?: string; notes?: string; archived?: boolean; status?: string; mergedIntoPosId?: string; ownerUid?: string }
export interface Cashier { id: string; name: string; branch?: string; branchId?: string; phone?: string; notes?: string; archived?: boolean; ownerUid?: string }

export interface MatrixEntry {
  grossSales: number; returns: number; netSales: number; networks: number;
  networkItems: NetworkItem[]; expectedCash: number; actualCash: number;
  cashCounted: boolean; isPendingCount: boolean; diff: number;
  deductionAmount: number; surplusAmount: number;
  manualDeduction: boolean; manualSurplus: boolean;
  cashierName: string; cashierExplicitlyCleared: boolean; varianceNote: string;
  parentBranch: string; branchId: string;
  isSettled: boolean; settledTime: string; settledAt: string; settledDate: string;
  [key: string]: unknown;
}

export interface Sale {
  id: string; date: string; branch: string; amount: number;
  description?: string; notes?: string; branchId?: string; parentBranch?: string;
  posId?: string; posName?: string; grossSales?: number; returns?: number;
  netSales?: number; networkSales?: number; networks?: number;
  madaSales?: number; visaSales?: number;
  networkItems?: NetworkItem[]; expectedCash?: number; actualCash?: number;
  cashCounted?: boolean; diff?: number; deductionAmount?: number; surplusAmount?: number;
  cashierName?: string; varianceNote?: string; isPosMatrix?: boolean;
  isSettled?: boolean; settledTime?: string; settledAt?: string; archived?: boolean;
  ownerUid?: string;
}

export type RecType = 'balanced' | 'surplus' | 'deficit' | 'pending_count';
export interface Reconciliation {
  id: string; date: string; posId: string; posName: string; branch: string;
  branchId?: string; cashierId: string; cashier: string;
  sales: number; returns: number; madaSales: number; visaSales: number;
  networkSales: number; cashHandedOver: number; cashCounted?: boolean;
  totalSales: number; netSales: number; difference: number; type: RecType;
  notes: string; ownerUid?: string;
}

export interface AppSettings {
  posCompanyName?: string; defaultBranchName?: string; defaultBranchId?: string;
  posVarianceResets?: Record<string, Record<string, unknown>>;
  lockedMonths?: Record<string, unknown>;
  ownerUid?: string;
}

// ---------- utils.js: المال بـ Decimal ROUND_HALF_UP ----------
function toDecimal(value: unknown): Decimal {
  const num = Number(value || 0);
  return new Decimal(Number.isFinite(num) ? num : 0);
}
export function moneyRound(value: unknown, decimals = 2): number {
  return Number(toDecimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals));
}
export function moneyAdd(...values: unknown[]): number {
  const sum = values.reduce<Decimal>((acc, v) => acc.plus(toDecimal(v)), new Decimal(0));
  return Number(sum.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}
export function moneySub(a: unknown, b: unknown): number {
  return Number(toDecimal(a).minus(toDecimal(b)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}
export function moneySum<T>(items: T[], selector: (item: T) => unknown): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const total = items.reduce<Decimal>((acc, item) => acc.plus(toDecimal(selector(item))), new Decimal(0));
  return Number(total.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2));
}
export function formatMoney(val: unknown): string {
  return (parseFloat(String(val)) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function clampStr(val: unknown, maxLen: number): string {
  const s = String(val == null ? '' : val).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}
export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
export function isValidBusinessDate(dateStr: string): boolean {
  if (!dateStr) return false;
  const d = String(dateStr).trim().split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return d >= '2020-01-01' && d <= '2099-12-31';
}
export function normalizeSaleDateKey(rawDate: unknown, allowLegacyDate = false): string {
  if (!rawDate) return '';
  const d = String(rawDate).trim().split('T')[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return '';
  if (!allowLegacyDate && !isValidBusinessDate(d)) return '';
  return d;
}
export function generateId(): string {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}

// ---------- data.js: تطبيع أسماء الفروع والفروع/النقاط النشطة ----------
export function canonicalizeBranchName(name: unknown): string {
  if (!name) return '';
  return String(name)
    .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\u00AD\u00A0]/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\u0640/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
export function isLegacyMainBranchName(name: unknown): boolean {
  const canon = canonicalizeBranchName(name);
  if (!canon) return false;
  return LEGACY_ARCHIVED_BRANCH_CANON.some((c) => canonicalizeBranchName(c) === canon);
}
export function isBranchActiveRecord(b: Branch | null | undefined): boolean {
  if (!b) return false;
  if (b.archived === true || b.status === 'archived') return false;
  return true;
}
export function getDefaultActiveBranchName(branchesList: Branch[] = [], settings: AppSettings | null = null): string {
  const activeBranches = (branchesList || []).filter(isBranchActiveRecord);
  const madinah = activeBranches.find((b) => canonicalizeBranchName(b.name).includes(canonicalizeBranchName('المدينة')));
  if (madinah) return madinah.name;
  if (settings && settings.defaultBranchName && !isLegacyMainBranchName(settings.defaultBranchName)) {
    const match = activeBranches.find((b) => canonicalizeBranchName(b.name) === canonicalizeBranchName(settings.defaultBranchName));
    if (match) return match.name;
    return settings.defaultBranchName;
  }
  const nonLegacy = activeBranches.find((b) => !isLegacyMainBranchName(b.name));
  if (nonLegacy) return nonLegacy.name;
  return PRIMARY_ACTIVE_BRANCH_NAME;
}
export function isPosTerminalActive(posObj: PosTerminal, allTerminalsList: PosTerminal[] = [], branchesList: Branch[] = []): boolean {
  if (!posObj || typeof posObj !== 'object') return false;
  if (posObj.archived === true || posObj.status === 'archived' || posObj.mergedIntoPosId) return false;
  const posBranchCanon = canonicalizeBranchName(posObj.branch || '');
  if (posBranchCanon && branchesList.length > 0) {
    const matchedBranch = branchesList.find((b) => canonicalizeBranchName(b.name) === posBranchCanon);
    if (matchedBranch && !isBranchActiveRecord(matchedBranch)) return false;
  }
  if (isLegacyMainBranchName(posObj.branch || '')) {
    const codeKey = String(posObj.code || (String(posObj.name || '').match(/\d+/) || [''])[0] || '').trim();
    const hasNonLegacyPeer = (allTerminalsList || []).some((other) =>
      other && other.id !== posObj.id && other.archived !== true && other.status !== 'archived' &&
      !other.mergedIntoPosId && !isLegacyMainBranchName(other.branch || '') &&
      (!codeKey || String(other.code || (String(other.name || '').match(/\d+/) || [''])[0] || '').trim() === codeKey));
    const hasMadinahBranch = (branchesList || []).some((b) => isBranchActiveRecord(b) && !isLegacyMainBranchName(b.name));
    if (hasNonLegacyPeer || hasMadinahBranch) return false;
  }
  return true;
}
export const DEFAULT_POS_LIST: PosTerminal[] = [
  { id: 'pos_501', name: 'نقطة بيع 501', code: '501', branch: 'المدينة المنورة', archived: false, status: 'active' },
  { id: 'pos_502', name: 'نقطة بيع 502', code: '502', branch: 'المدينة المنورة', archived: false, status: 'active' },
  { id: 'pos_500', name: 'نقطة بيع 500', code: '500', branch: 'المدينة المنورة', archived: false, status: 'active' },
];
export function posCode(pos: PosTerminal): string {
  const explicit = String(pos.code || '').trim();
  if (explicit) return explicit;
  const m = String(pos.name || '').match(/\d+/);
  return m ? m[0] : '';
}

// ---------- data.js: حماية الكاش غير المعدود + حالة الفرق الآمنة ----------
export interface VarianceInput {
  grossSales?: number; sales?: number; amount?: number; returns?: number;
  netSales?: number; networks?: number; networkSales?: number;
  madaSales?: number; visaSales?: number; expectedCash?: number;
  actualCash?: number; cashHandedOver?: number; cashCounted?: boolean;
  type?: string; manualDeduction?: boolean; deductionAmount?: number;
}
export function isCashPendingCountRecord(rec: VarianceInput | null | undefined): boolean {
  if (!rec || typeof rec !== 'object') return false;
  const expected = moneyRound(rec.expectedCash !== undefined ? rec.expectedCash
    : (rec.netSales !== undefined && rec.networkSales !== undefined ? Number(rec.netSales) - Number(rec.networkSales) : 0));
  const actual = moneyRound(rec.actualCash !== undefined ? rec.actualCash
    : (rec.cashHandedOver !== undefined ? rec.cashHandedOver : 0));
  if (rec.cashCounted === true) return false;
  if (rec.cashCounted === false) return expected > 0.009;
  if (rec.type === 'pending_count') return true;
  if (actual <= 0.009 && expected > 0.009) {
    const hasExplicitManualDeduction = Boolean(rec.manualDeduction) && moneyRound(rec.deductionAmount || 0) > 0.009;
    return !hasExplicitManualDeduction;
  }
  return false;
}
export interface SafeVariance {
  pendingCount: boolean; expectedCash: number; actualCash: number;
  diff: number; deductionAmount: number; surplusAmount: number; type: RecType;
}
export function computeSafeVarianceState(rec: VarianceInput | null | undefined): SafeVariance {
  const src: VarianceInput = rec && typeof rec === 'object' ? rec : {};
  const gross = moneyRound(src.grossSales !== undefined ? src.grossSales : (src.sales !== undefined ? src.sales : src.amount || 0));
  const returns = moneyRound(src.returns || 0);
  const net = src.netSales !== undefined ? moneyRound(src.netSales) : Math.max(0, moneyRound(gross - returns));
  const network = moneyRound(src.networks !== undefined ? src.networks
    : (src.networkSales !== undefined ? src.networkSales : ((Number(src.madaSales) || 0) + (Number(src.visaSales) || 0))));
  const expected = src.expectedCash !== undefined ? moneyRound(src.expectedCash) : Math.max(0, moneyRound(net - network));
  const actual = moneyRound(src.actualCash !== undefined ? src.actualCash
    : (src.cashHandedOver !== undefined ? src.cashHandedOver : 0));
  const pendingCount = isCashPendingCountRecord({ ...src, expectedCash: expected, actualCash: actual });
  if (pendingCount) {
    return { pendingCount: true, expectedCash: expected, actualCash: actual, diff: 0, deductionAmount: 0, surplusAmount: 0, type: 'pending_count' };
  }
  const diff = moneyRound(actual - expected);
  const autoDeduction = diff < -0.009 ? moneyRound(Math.abs(diff)) : 0;
  const autoSurplus = diff > 0.009 ? moneyRound(diff) : 0;
  const type: RecType = diff > 0.009 ? 'surplus' : (diff < -0.009 ? 'deficit' : 'balanced');
  return { pendingCount: false, expectedCash: expected, actualCash: actual, diff, deductionAmount: autoDeduction, surplusAmount: autoSurplus, type };
}

// ---------- pos-sales-matrix.js: حالة المصفوفة + اشتقاق الخصم/الزيادة ----------
export interface MatrixSafeState {
  grossSales: number; returns: number; netSales: number; networks: number;
  expectedCash: number; actualCash: number; cashCounted: boolean;
  isPendingCount: boolean; diff: number;
}
export function getSafePosVarianceState(raw: Record<string, unknown> | null | undefined): MatrixSafeState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, number | boolean | undefined>;
  const gross = moneyRound(parseFloat(String(src.grossSales ?? src.amount)) || 0);
  const returns = moneyRound(parseFloat(String(src.returns)) || 0);
  const net = moneyRound(src.netSales !== undefined && src.netSales !== null
    ? (parseFloat(String(src.netSales)) || 0)
    : Math.max(0, moneySub(gross, returns)));
  const networks = moneyRound(parseFloat(String(src.networks ?? src.networkSales)) || 0);
  const expectedCash = src.expectedCash !== undefined && src.expectedCash !== null
    ? moneyRound(parseFloat(String(src.expectedCash)) || 0)
    : Math.max(0, moneySub(net, networks));
  const actualCash = moneyRound(parseFloat(String(src.actualCash)) || 0);
  const isPendingCount = isCashPendingCountRecord({ expectedCash, actualCash, cashCounted: src.cashCounted === true });
  const cashCounted = !isPendingCount;
  const diff = isPendingCount ? 0 : moneySub(actualCash, expectedCash);
  return { grossSales: gross, returns, netSales: net, networks, expectedCash, actualCash, cashCounted, isPendingCount, diff };
}

export interface VarianceFields {
  deductionAmount: number; surplusAmount: number;
  manualDeduction: boolean; manualSurplus: boolean;
  cashierName: string; varianceNote: string;
  isPendingCount: boolean; cashCounted: boolean;
}
export function deriveVarianceFields(raw: Record<string, unknown> | null | undefined, defaultCashier = ''): VarianceFields {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const safeState = getSafePosVarianceState(src);
  const isPendingCount = safeState.isPendingCount;
  const diff = isPendingCount ? 0 : safeState.diff;
  const autoDeduction = (!isPendingCount && diff < -0.009) ? moneyRound(Math.abs(diff)) : 0;
  const autoSurplus = (!isPendingCount && diff > 0.009) ? moneyRound(diff) : 0;
  const hasSavedDeduction = src.deductionAmount !== undefined && src.deductionAmount !== null && src.deductionAmount !== '';
  const hasSavedSurplus = src.surplusAmount !== undefined && src.surplusAmount !== null && src.surplusAmount !== '';
  const parsedSavedDed = hasSavedDeduction ? Math.max(0, moneyRound(parseFloat(String(src.deductionAmount)) || 0)) : 0;
  const ignoreStaleAutoDed = isPendingCount && src.manualDeduction !== true &&
    (parsedSavedDed === 0 || Math.abs(parsedSavedDed - safeState.expectedCash) < 0.05);
  const deductionAmount = isPendingCount ? 0 : ((hasSavedDeduction && !ignoreStaleAutoDed) ? parsedSavedDed : autoDeduction);
  const surplusAmount = isPendingCount ? 0 : (hasSavedSurplus ? Math.max(0, moneyRound(parseFloat(String(src.surplusAmount)) || 0)) : autoSurplus);
  const manualDeduction = typeof src.manualDeduction === 'boolean'
    ? (ignoreStaleAutoDed ? false : src.manualDeduction)
    : (hasSavedDeduction && !ignoreStaleAutoDed && Math.abs(deductionAmount - autoDeduction) >= 0.009);
  const manualSurplus = typeof src.manualSurplus === 'boolean'
    ? src.manualSurplus
    : (hasSavedSurplus && Math.abs(surplusAmount - autoSurplus) >= 0.009);
  const rawCashier = src.cashierName !== undefined && src.cashierName !== null ? String(src.cashierName).trim() : '';
  const fallbackDefault = src.cashierExplicitlyCleared ? '' : String(defaultCashier || '').trim();
  const cashierName = (rawCashier || fallbackDefault).slice(0, 150);
  const varianceNote = String(src.varianceNote !== undefined && src.varianceNote !== null ? src.varianceNote : '').trim().slice(0, 500);
  return { deductionAmount, surplusAmount, manualDeduction, manualSurplus, cashierName, varianceNote, isPendingCount, cashCounted: safeState.cashCounted };
}

// ---------- data.js: خرائط المستندات (نفس الشكل الأصلي تمامًا) ----------
export function mapSaleDoc(sale: Partial<Sale> & Record<string, unknown>, docId: string): Record<string, unknown> {
  const normDate = normalizeSaleDateKey(sale.date) || new Date().toISOString().split('T')[0];
  const payload: Record<string, unknown> = {
    id: docId,
    date: normDate,
    branch: clampStr(sale.branch || PRIMARY_ACTIVE_BRANCH_NAME, 150) || PRIMARY_ACTIVE_BRANCH_NAME,
    amount: moneyRound(sale.amount),
    description: clampStr(sale.description || '', 500),
    notes: clampStr(sale.notes || '', 1000),
  };
  if (sale.branchId !== undefined) payload.branchId = clampStr(sale.branchId || '', 128);
  if (sale.isPosMatrix !== undefined) payload.isPosMatrix = Boolean(sale.isPosMatrix);
  if (sale.isSettled !== undefined) payload.isSettled = Boolean(sale.isSettled);
  if (sale.settledTime !== undefined) payload.settledTime = clampStr(sale.settledTime, 50);
  if (sale.settledAt !== undefined) payload.settledAt = clampStr(sale.settledAt, 64);
  if (sale.parentBranch !== undefined) payload.parentBranch = clampStr(sale.parentBranch || '', 150);
  if (sale.posId !== undefined) payload.posId = clampStr(sale.posId || '', 128);
  if (sale.posName !== undefined) payload.posName = clampStr(sale.posName || '', 150);
  if (sale.grossSales !== undefined) payload.grossSales = moneyRound(sale.grossSales);
  if (sale.returns !== undefined) payload.returns = moneyRound(sale.returns);
  if (sale.netSales !== undefined) payload.netSales = moneyRound(sale.netSales);
  if (sale.networkSales !== undefined) payload.networkSales = moneyRound(sale.networkSales);
  if (sale.networkItems !== undefined) payload.networkItems = Array.isArray(sale.networkItems) ? sale.networkItems.slice(0, 100) : [];
  if (sale.expectedCash !== undefined) payload.expectedCash = moneyRound(sale.expectedCash);
  if (sale.actualCash !== undefined) payload.actualCash = moneyRound(sale.actualCash);
  if (sale.cashCounted !== undefined) payload.cashCounted = Boolean(sale.cashCounted);
  if (sale.diff !== undefined) payload.diff = moneyRound(sale.diff);
  if (sale.deductionAmount !== undefined) payload.deductionAmount = Math.max(0, moneyRound(sale.deductionAmount));
  if (sale.surplusAmount !== undefined) payload.surplusAmount = Math.max(0, moneyRound(sale.surplusAmount));
  if (sale.cashierName !== undefined) payload.cashierName = clampStr(sale.cashierName || '', 150);
  if (sale.varianceNote !== undefined) payload.varianceNote = clampStr(sale.varianceNote || '', 500);
  if (sale.archived !== undefined) payload.archived = Boolean(sale.archived);
  return payload;
}

export function mapReconciliationDoc(r: Partial<Reconciliation>, docId: string, defaultBranch: string): Record<string, unknown> {
  const allowedTypes: RecType[] = ['balanced', 'surplus', 'deficit', 'pending_count'];
  const recType = r.type && allowedTypes.includes(r.type) ? r.type : 'balanced';
  const out: Record<string, unknown> = {
    id: docId,
    date: normalizeSaleDateKey(r.date) || new Date().toISOString().split('T')[0],
    posId: clampStr(r.posId || '', 128),
    posName: clampStr(r.posName || 'نقطة بيع', 150) || 'نقطة بيع',
    branch: clampStr(r.branch || defaultBranch, 150),
    cashierId: clampStr(r.cashierId || '', 128),
    cashier: clampStr(r.cashier || '', 150),
    sales: moneyRound(r.sales),
    returns: moneyRound(r.returns),
    madaSales: moneyRound(r.madaSales),
    visaSales: moneyRound(r.visaSales),
    networkSales: moneyRound(r.networkSales),
    cashHandedOver: moneyRound(r.cashHandedOver),
    totalSales: moneyRound(r.totalSales),
    netSales: moneyRound(r.netSales),
    difference: moneyRound(r.difference),
    type: recType,
    notes: clampStr(r.notes || '', 1000),
  };
  if (r.branchId) out.branchId = clampStr(r.branchId, 128);
  if (r.cashCounted !== undefined) out.cashCounted = Boolean(r.cashCounted);
  return out;
}

// ---------- data.js: المصدر الموحد (مصفوفة ← مبيعات ← تسويات يدوية) ----------
export interface UnifiedRecord {
  id: string; source: 'pos_matrix' | 'sales' | 'reconciliation'; manualRecId?: string;
  date: string; branch: string; posId: string; posName: string; posCode: string;
  cashier: string; sales: number; grossSales: number; returns: number;
  totalSales: number; netSales: number; amount: number;
  madaSales: number; visaSales: number; networkSales: number; networkItems: NetworkItem[];
  expectedCash: number; cashHandedOver: number; actualCash: number;
  cashCounted: boolean; pendingCount: boolean; difference: number; diff: number;
  deductionAmount: number; surplusAmount: number; type: RecType; notes: string; isSettled: boolean;
}

function extractNetworkSplits(items: NetworkItem[] | undefined, fallbackTotal: number | undefined, fallbackMada: number | undefined, fallbackVisa: number | undefined) {
  let mada = moneyRound(fallbackMada || 0);
  let visa = moneyRound(fallbackVisa || 0);
  const total = moneyRound(fallbackTotal || (mada + visa));
  if (Array.isArray(items) && items.length > 0) {
    let m = 0; let v = 0;
    items.forEach((it) => {
      const amt = moneyRound(it && it.amount ? it.amount : 0);
      const t = String((it && it.type) || '').toLowerCase();
      if (t.includes('فيزا') || t.includes('visa') || t.includes('ماستر') || t.includes('master') || t.includes('ائتمان')) {
        v = moneyRound(v + amt);
      } else {
        m = moneyRound(m + amt);
      }
    });
    mada = m; visa = v;
  } else if (mada === 0 && visa === 0 && total > 0) {
    mada = total;
  }
  return { madaSales: mada, visaSales: visa, networkSales: moneyRound(total || (mada + visa)) };
}

function resolveTerminalAndBranch(
  rec: { posId?: string; posName?: string; parentBranch?: string; branch?: string; posCode?: string },
  posList: PosTerminal[], branchesList: Branch[], settings: AppSettings | null,
) {
  const defaultBranch = getDefaultActiveBranchName(branchesList, settings);
  const byId = new Map<string, PosTerminal>();
  const byCanonName = new Map<string, PosTerminal>();
  const byCode = new Map<string, PosTerminal>();
  (posList || []).forEach((p) => {
    if (!p) return;
    if (p.id) byId.set(String(p.id), p);
    const cn = canonicalizeBranchName(p.name || '');
    if (cn && (!byCanonName.has(cn) || isPosTerminalActive(p, posList, branchesList))) byCanonName.set(cn, p);
    const code = String(p.code || (String(p.name || '').match(/\d+/) || [''])[0] || '').trim();
    if (code && (!byCode.has(code) || isPosTerminalActive(p, posList, branchesList))) byCode.set(code, p);
  });
  let pos: PosTerminal | null = null;
  if (rec.posId && byId.has(String(rec.posId))) pos = byId.get(String(rec.posId)) || null;
  if (!pos && rec.posName) pos = byCanonName.get(canonicalizeBranchName(rec.posName)) || null;
  if (!pos && rec.branch) pos = byCanonName.get(canonicalizeBranchName(rec.branch)) || null;
  if (!pos) {
    const codeHint = String(rec.posCode || ((String(rec.posName || rec.branch || '').match(/\d+/) || [''])[0])).trim();
    if (codeHint && byCode.has(codeHint)) pos = byCode.get(codeHint) || null;
  }
  if (pos && pos.mergedIntoPosId && byId.has(String(pos.mergedIntoPosId))) pos = byId.get(String(pos.mergedIntoPosId)) || pos;
  let parentBranch = rec.parentBranch || (pos && pos.branch) || '';
  if (!parentBranch || isLegacyMainBranchName(parentBranch)) {
    const rawBranch = rec.branch || '';
    if (rawBranch && !byCanonName.has(canonicalizeBranchName(rawBranch)) && !isLegacyMainBranchName(rawBranch) && !/^نقطة/.test(rawBranch.trim())) {
      parentBranch = rawBranch;
    } else {
      parentBranch = defaultBranch;
    }
  }
  return {
    posId: pos ? pos.id : (rec.posId || ''),
    posName: pos ? pos.name : (rec.posName || rec.branch || 'نقطة بيع'),
    posCode: pos ? (pos.code || '') : (rec.posCode || ''),
    branch: parentBranch,
    defaultCashier: pos ? (pos.cashier || '') : '',
  };
}

export function isAnomalousZeroDateRecord(rec: Sale): boolean {
  if (!rec || typeof rec !== 'object') return false;
  const rawDate = String(rec.date || '').trim().split('T')[0];
  if (isValidBusinessDate(rawDate)) return false;
  const totalVal = Math.abs(moneyRound(rec.amount || 0)) + Math.abs(moneyRound(rec.grossSales || 0)) +
    Math.abs(moneyRound(rec.netSales || 0)) + Math.abs(moneyRound(rec.networks ?? rec.networkSales ?? 0)) +
    Math.abs(moneyRound(rec.actualCash || 0));
  return totalVal < 0.009;
}

// المبيعة اليدوية إجماليُّ فرعٍ ليومٍ واحد (findDuplicateSale تمنع ثانية لنفس
// الفرع/اليوم)، وتسويات النقاط تفصيلُ اليوم نفسه — جمعهما ازدواج عدّ.
// فاليدوية تُستبعد من العدّ متى وُجدت تسوية نقطة غير صفرية لنفس الفرع/اليوم،
// وتُحتسب وحدها في الأيام بلا نقاط (الأيام التاريخية).
export function isPosSaleRecord(s: Sale): boolean {
  return Boolean(s.isPosMatrix || s.posId || s.posName || /^pos_sale_/.test(String(s.id || '')));
}
export function supersededManualSaleIds(
  sales: Sale[], posList: PosTerminal[], defaultBranch: string,
): Set<string> {
  const posCovered = new Set<string>();
  (sales || []).forEach((s) => {
    if (!s || s.archived === true || !isPosSaleRecord(s)) return;
    const d = normalizeSaleDateKey(s.date);
    const total = Math.abs(moneyRound(s.amount || 0)) + Math.abs(moneyRound(s.grossSales || 0)) +
      Math.abs(moneyRound(s.netSales || 0));
    if (d && total > 0.009) {
      posCovered.add(`${d}__${canonicalizeBranchName(resolveSaleParentBranch(s, posList, defaultBranch))}`);
    }
  });
  const out = new Set<string>();
  (sales || []).forEach((s) => {
    if (!s || s.archived === true || isPosSaleRecord(s)) return;
    const d = normalizeSaleDateKey(s.date);
    if (d && posCovered.has(`${d}__${canonicalizeBranchName(resolveSaleParentBranch(s, posList, defaultBranch))}`)) {
      out.add(String(s.id));
    }
  });
  return out;
}

export function buildUnifiedRecords(
  allSales: Sale[],
  allMatrix: Record<string, Record<string, Record<string, unknown>>>,
  allManualRecs: Reconciliation[],
  posList: PosTerminal[],
  branchesList: Branch[],
  settings: AppSettings | null,
): UnifiedRecord[] {
  const recordMap = new Map<string, UnifiedRecord>();
  const makeKey = (d: string, posKey: string) => `${d}__${canonicalizeBranchName(posKey)}`;
  const defaultBranch = getDefaultActiveBranchName(branchesList, settings);
  const supersededManual = supersededManualSaleIds(allSales, posList, defaultBranch);
  const matrixCoveredDays = new Set<string>();

  Object.entries(allMatrix || {}).forEach(([rawDate, terminalsObj]) => {
    const normDate = normalizeSaleDateKey(rawDate);
    if (!normDate || !terminalsObj || typeof terminalsObj !== 'object') return;
    Object.entries(terminalsObj).forEach(([posId, entry]) => {
      if (!entry || typeof entry !== 'object') return;
      const e = entry as Record<string, unknown>;
      const meta = resolveTerminalAndBranch(
        { posId, posName: e.posName as string, parentBranch: e.parentBranch as string, branch: e.branch as string },
        posList, branchesList, settings);
      const gross = moneyRound((e.grossSales as number) || 0);
      const returns = moneyRound((e.returns as number) || 0);
      const netSales = moneyRound(e.netSales !== undefined ? (e.netSales as number) : Math.max(0, gross - returns));
      const splits = extractNetworkSplits(e.networkItems as NetworkItem[], e.networks as number, e.madaSales as number, e.visaSales as number);
      const expectedCash = e.expectedCash !== undefined ? moneyRound(e.expectedCash as number) : Math.max(0, moneyRound(netSales - splits.networkSales));
      const actualCash = moneyRound((e.actualCash as number) || 0);
      if (gross === 0 && netSales === 0 && splits.networkSales === 0 && actualCash === 0) return;
      matrixCoveredDays.add(`${normDate}__${canonicalizeBranchName(meta.branch)}`);
      const variance = computeSafeVarianceState({
        ...(e as VarianceInput), grossSales: gross, returns, netSales,
        networkSales: splits.networkSales, expectedCash, actualCash,
      });
      const key = makeKey(normDate, meta.posName || meta.posId);
      recordMap.set(key, {
        id: `mtx_${normDate}_${meta.posId || posId}`, source: 'pos_matrix', date: normDate,
        branch: meta.branch, posId: meta.posId || posId, posName: meta.posName, posCode: meta.posCode,
        cashier: String(e.cashierName || meta.defaultCashier || '').trim(),
        sales: gross, grossSales: gross, returns, totalSales: netSales, netSales: expectedCash, amount: netSales,
        madaSales: splits.madaSales, visaSales: splits.visaSales, networkSales: splits.networkSales,
        networkItems: Array.isArray(e.networkItems) ? (e.networkItems as NetworkItem[]) : [],
        expectedCash, cashHandedOver: actualCash, actualCash,
        cashCounted: !variance.pendingCount, pendingCount: variance.pendingCount,
        difference: variance.diff, diff: variance.diff,
        deductionAmount: variance.deductionAmount, surplusAmount: variance.surplusAmount,
        type: variance.type, notes: String(e.notes || e.varianceNote || '').trim(),
        isSettled: Boolean(e.isSettled),
      });
    });
  });

  (allSales || []).forEach((s) => {
    if (!s || s.archived === true) return;
    if (isAnomalousZeroDateRecord(s)) return;
    const normDate = normalizeSaleDateKey(s.date);
    if (!normDate) return;
    // يدوية غطّتها تسويات نقاط نفس الفرع/اليوم (مصفوفة أو سجلات نقاط): لا تُعدّ مرتين
    if (!isPosSaleRecord(s) && (supersededManual.has(String(s.id)) ||
        matrixCoveredDays.has(`${normDate}__${canonicalizeBranchName(resolveSaleParentBranch(s, posList, defaultBranch))}`))) return;
    const meta = resolveTerminalAndBranch(s, posList, branchesList, settings);
    const key = makeKey(normDate, meta.posName || s.branch || s.id);
    if (recordMap.has(key)) return;
    const gross = moneyRound(s.grossSales !== undefined ? s.grossSales : s.amount || 0);
    const returns = moneyRound(s.returns || 0);
    const netSales = moneyRound(s.netSales !== undefined ? s.netSales : (s.amount !== undefined ? s.amount : Math.max(0, gross - returns)));
    const splits = extractNetworkSplits(s.networkItems, s.networkSales !== undefined ? s.networkSales : s.networks, s.madaSales, s.visaSales);
    const expectedCash = s.expectedCash !== undefined ? moneyRound(s.expectedCash) : Math.max(0, moneyRound(netSales - splits.networkSales));
    const actualCash = s.actualCash !== undefined ? moneyRound(s.actualCash) : 0;
    const variance = computeSafeVarianceState({ ...s, grossSales: gross, returns, netSales, networkSales: splits.networkSales, expectedCash, actualCash });
    recordMap.set(key, {
      id: s.id, source: 'sales', date: normDate, branch: meta.branch, posId: meta.posId,
      posName: meta.posName, posCode: meta.posCode,
      cashier: String(s.cashierName || meta.defaultCashier || '').trim(),
      sales: gross, grossSales: gross, returns, totalSales: netSales, netSales: expectedCash, amount: netSales,
      madaSales: splits.madaSales, visaSales: splits.visaSales, networkSales: splits.networkSales,
      networkItems: Array.isArray(s.networkItems) ? s.networkItems : [],
      expectedCash, cashHandedOver: actualCash, actualCash,
      cashCounted: !variance.pendingCount, pendingCount: variance.pendingCount,
      difference: variance.diff, diff: variance.diff,
      deductionAmount: variance.deductionAmount, surplusAmount: variance.surplusAmount,
      type: variance.type, notes: String(s.notes || s.description || s.varianceNote || '').trim(),
      isSettled: Boolean(s.isSettled),
    });
  });

  (allManualRecs || []).forEach((r) => {
    if (!r) return;
    const normDate = normalizeSaleDateKey(r.date);
    if (!normDate) return;
    const meta = resolveTerminalAndBranch(r, posList, branchesList, settings);
    const key = makeKey(normDate, meta.posName || r.posName || r.id);
    const splits = extractNetworkSplits(undefined, r.networkSales, r.madaSales, r.visaSales);
    const expectedCash = moneyRound(r.netSales || 0);
    const actualCash = moneyRound(r.cashHandedOver || 0);
    const variance = computeSafeVarianceState({ ...r, expectedCash, actualCash });
    const recRecord: UnifiedRecord = {
      id: r.id, source: 'reconciliation', manualRecId: r.id, date: normDate,
      branch: meta.branch, posId: meta.posId || r.posId || '',
      posName: meta.posName || r.posName || 'نقطة بيع', posCode: meta.posCode,
      cashier: String(r.cashier || meta.defaultCashier || '').trim(),
      sales: moneyRound(r.sales || 0), grossSales: moneyRound(r.sales || 0),
      returns: moneyRound(r.returns || 0), totalSales: moneyRound(r.totalSales || 0),
      netSales: expectedCash, amount: moneyRound(r.totalSales || 0),
      madaSales: splits.madaSales, visaSales: splits.visaSales, networkSales: splits.networkSales,
      networkItems: [], expectedCash, cashHandedOver: actualCash, actualCash,
      cashCounted: !variance.pendingCount, pendingCount: variance.pendingCount,
      difference: variance.diff, diff: variance.diff,
      deductionAmount: variance.deductionAmount, surplusAmount: variance.surplusAmount,
      type: variance.type, notes: String(r.notes || '').trim(), isSettled: true,
    };
    const existing = recordMap.get(key);
    if (!existing) {
      recordMap.set(key, recRecord);
    } else if (!existing.manualRecId) {
      // أول يدوية على صف مصفوفة/مبيعات: تُربط به للتعديل/الحذف دون عدّ مكرر
      existing.manualRecId = r.id;
    } else {
      // تسوية يدوية إضافية أكّدها المستخدم بعد تحذير التكرار: صف مستقل
      // بمفتاح فريد، لا تُبتلع ولا تطمس ربط الأولى
      recordMap.set(`${key}__rec_${r.id}`, recRecord);
    }
  });

  return [...recordMap.values()].sort((a, b) =>
    String(b.date).localeCompare(String(a.date)) || String(a.posName).localeCompare(String(b.posName), 'ar'));
}

// ---------- pos-sales-matrix.js: تقرير العجز والزيادة (تراكمي لكل كاشير، منفصل) ----------
export interface VarianceRecord {
  date: string; posId: string; posName: string; posCode: string; branch: string;
  grossSales: number; returns: number; netSales: number; networks: number;
  expectedCash: number; actualCash: number; cashCounted: boolean; isPendingCount: boolean;
  diff: number; deductionAmount: number; surplusAmount: number;
  cashierName: string; varianceNote: string; settledTime: string;
  cumulativeSurplus: number; cumulativeDeduction: number;
  previousSurplus: number; previousDeduction: number;
  surplusZeroed: boolean; deductionZeroed: boolean; ownerKey: string;
}

export function normalizeCashierKey(name: unknown): string {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}
function getVarianceOwnerKey(item: { cashierName?: string; posId?: string; posName?: string }): string {
  const cKey = normalizeCashierKey(item && item.cashierName);
  if (cKey) return `cashier:${cKey}`;
  return `pos:${String((item && item.posId) || canonicalizeBranchName(item && item.posName) || '').trim().toLowerCase()}`;
}
const POS_RESET_GLOBAL_KEY = 'GLOBAL_ALL';
function getEffectivePosResetDates(resetsMap: Record<string, Record<string, unknown>>, posId: string) {
  const map = resetsMap && typeof resetsMap === 'object' ? resetsMap : {};
  const allEntry = (map[POS_RESET_GLOBAL_KEY] && typeof map[POS_RESET_GLOBAL_KEY] === 'object')
    ? map[POS_RESET_GLOBAL_KEY]
    : ((map['__ALL__'] && typeof map['__ALL__'] === 'object') ? map['__ALL__'] : {});
  const isGlobal = posId === POS_RESET_GLOBAL_KEY || posId === '__ALL__' || posId === 'all';
  const posEntry = (posId && !isGlobal && map[posId] && typeof map[posId] === 'object') ? map[posId] : {};
  const sObj = posEntry.surplusResetDate ? posEntry : allEntry;
  const dObj = posEntry.deductionResetDate ? posEntry : allEntry;
  return {
    surplusResetDate: String(sObj.surplusResetDate || ''),
    deductionResetDate: String(dObj.deductionResetDate || ''),
  };
}
function getEffectiveCashierResetDates(
  resetsMap: Record<string, Record<string, unknown>>, posId: string, cashierName: string,
  posList: PosTerminal[], branchesList: Branch[],
) {
  const cKey = normalizeCashierKey(cashierName);
  if (!cKey) return getEffectivePosResetDates(resetsMap, posId);
  const posObj = posList.find((p) => String(p.id) === String(posId));
  if (posObj && normalizeCashierKey(posObj.cashier) === cKey) return getEffectivePosResetDates(resetsMap, posId);
  const ownPos = posList.find((p) => isPosTerminalActive(p, posList, branchesList) && normalizeCashierKey(p.cashier) === cKey)
    || posList.find((p) => normalizeCashierKey(p.cashier) === cKey);
  if (ownPos) return getEffectivePosResetDates(resetsMap, ownPos.id);
  return getEffectivePosResetDates(resetsMap, POS_RESET_GLOBAL_KEY);
}

export function buildVarianceRecords(
  allMatrix: Record<string, Record<string, Record<string, unknown>>>,
  allSales: Sale[],
  posList: PosTerminal[],
  branchesList: Branch[],
  settings: AppSettings | null,
): VarianceRecord[] {
  const defaultBranch = getDefaultActiveBranchName(branchesList, settings);
  const dateMap = new Map<string, VarianceRecord>();
  const blank = (): VarianceRecord => ({
    date: '', posId: '', posName: '', posCode: '', branch: '', grossSales: 0, returns: 0,
    netSales: 0, networks: 0, expectedCash: 0, actualCash: 0, cashCounted: false,
    isPendingCount: false, diff: 0, deductionAmount: 0, surplusAmount: 0, cashierName: '',
    varianceNote: '', settledTime: '', cumulativeSurplus: 0, cumulativeDeduction: 0,
    previousSurplus: 0, previousDeduction: 0, surplusZeroed: false, deductionZeroed: false, ownerKey: '',
  });

  Object.entries(allMatrix || {}).forEach(([date, matrixObj]) => {
    if (!matrixObj || typeof matrixObj !== 'object') return;
    const normDate = String(date || '').split('T')[0];
    if (!normDate || !isValidBusinessDate(normDate)) return;
    Object.entries(matrixObj).forEach(([posId, d]) => {
      if (!d || typeof d !== 'object') return;
      const matchedPos = posList.find((p) => p.id === posId)
        || { id: posId, name: posId, code: '', branch: defaultBranch, cashier: '' } as PosTerminal;
      const safeState = getSafePosVarianceState(d);
      const varFields = deriveVarianceFields({ ...d, ...safeState }, matchedPos.cashier || '');
      const resolvedBranch = (matchedPos.branch && !isLegacyMainBranchName(matchedPos.branch)) ? matchedPos.branch : defaultBranch;
      if (safeState.grossSales > 0 || safeState.netSales > 0 || safeState.networks > 0 || safeState.actualCash > 0 ||
          varFields.deductionAmount > 0 || varFields.surplusAmount > 0) {
        const key = `${normDate}_${canonicalizeBranchName(matchedPos.name)}`;
        dateMap.set(key, {
          ...blank(), date: normDate, posId: matchedPos.id, posName: matchedPos.name,
          posCode: matchedPos.code || '', branch: resolvedBranch,
          grossSales: safeState.grossSales, returns: safeState.returns, netSales: safeState.netSales,
          networks: safeState.networks, expectedCash: safeState.expectedCash, actualCash: safeState.actualCash,
          cashCounted: safeState.cashCounted, isPendingCount: safeState.isPendingCount, diff: safeState.diff,
          deductionAmount: varFields.deductionAmount, surplusAmount: varFields.surplusAmount,
          cashierName: varFields.cashierName, varianceNote: varFields.varianceNote,
          settledTime: String(d.settledTime || ''),
        });
      }
    });
  });

  (allSales || []).forEach((s) => {
    const date = String(s.date || '').split('T')[0];
    if (!date || !isValidBusinessDate(date) || isAnomalousZeroDateRecord(s)) return;
    const sCanon = canonicalizeBranchName(s.branch);
    const matchedPos = posList.find((p) =>
      (s.posId && String(s.posId) === String(p.id)) || canonicalizeBranchName(p.name) === sCanon || p.id === s.branch);
    if (!matchedPos) return;
    const key = `${date}_${canonicalizeBranchName(matchedPos.name)}`;
    if (dateMap.has(key)) return;
    const safeState = getSafePosVarianceState({
      ...s, grossSales: s.grossSales ?? s.amount, netSales: s.netSales ?? s.amount,
      networks: s.networkSales ?? s.networks, actualCash: s.actualCash !== undefined ? s.actualCash : 0,
    } as unknown as Record<string, unknown>);
    const varFields = deriveVarianceFields({ ...s, ...safeState } as unknown as Record<string, unknown>, matchedPos.cashier || '');
    const resolvedBranch = (s.parentBranch && !isLegacyMainBranchName(s.parentBranch)) ? s.parentBranch
      : ((matchedPos.branch && !isLegacyMainBranchName(matchedPos.branch)) ? matchedPos.branch : defaultBranch);
    dateMap.set(key, {
      ...blank(), date, posId: matchedPos.id, posName: matchedPos.name, posCode: matchedPos.code || '',
      branch: resolvedBranch, grossSales: safeState.grossSales, returns: safeState.returns,
      netSales: safeState.netSales, networks: safeState.networks, expectedCash: safeState.expectedCash,
      actualCash: safeState.actualCash, cashCounted: safeState.cashCounted,
      isPendingCount: safeState.isPendingCount, diff: safeState.diff,
      deductionAmount: varFields.deductionAmount, surplusAmount: varFields.surplusAmount,
      cashierName: varFields.cashierName, varianceNote: varFields.varianceNote,
      settledTime: s.settledTime || '',
    });
  });

  const resetsMap = (settings && settings.posVarianceResets) || {};
  const allChronological = Array.from(dateMap.values()).sort((a, b) => {
    const cmp = a.date.localeCompare(b.date);
    return cmp !== 0 ? cmp : a.posName.localeCompare(b.posName, 'ar');
  });
  const runningSurplusByOwner = new Map<string, number>();
  const runningDeductionByOwner = new Map<string, number>();
  allChronological.forEach((item) => {
    const ownerKey = getVarianceOwnerKey(item);
    item.ownerKey = ownerKey;
    const eff = getEffectiveCashierResetDates(resetsMap, item.posId, item.cashierName, posList, branchesList);
    // الزيادة التراكمية لكل كاشير — منفصلة تمامًا عن العجز
    let prevSur = runningSurplusByOwner.get(ownerKey) || 0;
    let nextCumSur = 0;
    if (eff.surplusResetDate && item.date <= eff.surplusResetDate) {
      prevSur = 0; nextCumSur = 0; item.surplusZeroed = true;
    } else {
      nextCumSur = moneyAdd(prevSur, item.surplusAmount || 0);
      runningSurplusByOwner.set(ownerKey, nextCumSur);
    }
    item.previousSurplus = prevSur;
    item.cumulativeSurplus = nextCumSur;
    // العجز التراكمي لكل كاشير — منفصل تمامًا عن الزيادة
    let prevDed = runningDeductionByOwner.get(ownerKey) || 0;
    let nextCumDed = 0;
    if (eff.deductionResetDate && item.date <= eff.deductionResetDate) {
      prevDed = 0; nextCumDed = 0; item.deductionZeroed = true;
    } else {
      nextCumDed = moneyAdd(prevDed, item.deductionAmount || 0);
      runningDeductionByOwner.set(ownerKey, nextCumDed);
    }
    item.previousDeduction = prevDed;
    item.cumulativeDeduction = nextCumDed;
  });

  return allChronological.sort((a, b) => {
    const cmp = b.date.localeCompare(a.date);
    return cmp !== 0 ? cmp : a.posName.localeCompare(b.posName, 'ar');
  });
}

// ---------- monthly-report.js: تجميع شهري/يومي + مقارنة شهر بشهر ----------
export interface MonthlyRow {
  branch: string; month: string; count: number; total: number; avg: number;
  momPct: number | null; trendDir: 'up' | 'down' | 'flat' | 'none';
}
export function resolveSaleParentBranch(sale: Sale, posList: PosTerminal[], defaultBranch: string): string {
  if (sale.parentBranch && !isLegacyMainBranchName(sale.parentBranch)) return sale.parentBranch;
  const matched = posList.find((p) =>
    (sale.posId && String(sale.posId) === String(p.id)) ||
    canonicalizeBranchName(p.name) === canonicalizeBranchName(sale.posName || sale.branch || ''));
  if (matched && matched.branch && !isLegacyMainBranchName(matched.branch)) return matched.branch;
  if (sale.branch && !/^نقطة/.test(sale.branch.trim()) && !isLegacyMainBranchName(sale.branch)) return sale.branch;
  return defaultBranch;
}
export function buildMonthlyRows(
  sales: Sale[], posList: PosTerminal[], defaultBranch: string,
  fromMonth: string, toMonth: string, branchFilter: string, detailed: boolean,
): MonthlyRow[] {
  const canonFilter = canonicalizeBranchName(branchFilter);
  const supersededManual = supersededManualSaleIds(sales, posList, defaultBranch);
  const filtered = (sales || [])
    .filter((s) => s && s.date && !supersededManual.has(String(s.id)) &&
      !isAnomalousZeroDateRecord(s) && isValidBusinessDate(s.date))
    .map((s) => ({ ...s, resolvedBranch: resolveSaleParentBranch(s, posList, defaultBranch) }))
    .filter((s) => {
      const saleMonth = String(s.date).substring(0, 7);
      const inRange = saleMonth >= fromMonth && saleMonth <= toMonth;
      const inBranch = !branchFilter || canonicalizeBranchName(s.resolvedBranch) === canonFilter;
      return inRange && inBranch;
    });

  const map: Record<string, { branch: string; month: string; count: number; amounts: number[] }> = {};
  filtered.forEach((sale) => {
    const date = String(sale.date || '');
    const period = detailed ? date : date.substring(0, 7);
    const branch = String(sale.resolvedBranch || sale.branch || 'غير محدد').replace(/\s+/g, ' ').trim();
    const key = `${canonicalizeBranchName(branch)}|${period}`;
    if (!map[key]) map[key] = { branch, month: period, count: 0, amounts: [] };
    map[key].count++;
    map[key].amounts.push(Number(sale.amount || 0));
  });

  const rows: MonthlyRow[] = Object.values(map).map((entry) => {
    const total = moneySum(entry.amounts, (v) => v);
    const avg = entry.count > 0 ? moneyRound(total / entry.count, 2) : 0;
    return { branch: entry.branch, month: entry.month, count: entry.count, total, avg, momPct: null, trendDir: 'none' as const };
  }).sort((a, b) => (a.month !== b.month ? a.month.localeCompare(b.month) : a.branch.localeCompare(b.branch, 'ar')));

  const lastByBranch: Record<string, MonthlyRow> = {};
  rows.forEach((row) => {
    const key = canonicalizeBranchName(row.branch);
    const prev = lastByBranch[key];
    if (prev && prev.total > 0) {
      const diff = row.total - prev.total;
      row.momPct = moneyRound((diff / prev.total) * 100, 1);
      row.trendDir = diff > 0 ? 'up' : (diff < 0 ? 'down' : 'flat');
    } else if (prev) {
      row.momPct = row.total > 0 ? 100 : 0;
      row.trendDir = row.total > 0 ? 'up' : 'flat';
    }
    lastByBranch[key] = row;
  });
  if (detailed) {
    rows.sort((a, b) => (a.month !== b.month ? b.month.localeCompare(a.month) : a.branch.localeCompare(b.branch, 'ar')));
  }
  return rows;
}

// ---------- matrix-report.js: مصفوفة يوم × شهر ----------
export function getMonthsInRange(startMonth: string, endMonth: string): string[] {
  const months: string[] = [];
  if (!/^\d{4}-\d{2}$/.test(startMonth) || !/^\d{4}-\d{2}$/.test(endMonth)) return months;
  let [y, m] = startMonth.split('-').map(Number);
  const [ey, em] = endMonth.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m++; if (m > 12) { m = 1; y++; }
    if (months.length > 24) break;
  }
  return months;
}
export function buildDayMonthMatrix(
  sales: Sale[], posList: PosTerminal[], months: string[], branchFilter: string,
  defaultBranch: string = PRIMARY_ACTIVE_BRANCH_NAME,
): Record<number, Record<string, number>> {
  const canonFilter = canonicalizeBranchName(branchFilter);
  const supersededManual = supersededManualSaleIds(sales, posList, defaultBranch);
  const posById = new Map<string, PosTerminal>();
  const posByCanonName = new Map<string, PosTerminal>();
  posList.forEach((p) => {
    if (!p) return;
    if (p.id) posById.set(String(p.id), p);
    const nk = canonicalizeBranchName(p.name || '');
    if (nk && !posByCanonName.has(nk)) posByCanonName.set(nk, p);
  });
  const matchesBranchFilter = (s: Sale): boolean => {
    if (!canonFilter) return true;
    if (canonicalizeBranchName(s.branch) === canonFilter) return true;
    if (s.parentBranch && canonicalizeBranchName(s.parentBranch) === canonFilter) return true;
    const matchedPos = (s.posId && posById.get(String(s.posId))) || posByCanonName.get(canonicalizeBranchName(s.posName || s.branch || ''));
    return Boolean(matchedPos && matchedPos.branch && canonicalizeBranchName(matchedPos.branch) === canonFilter);
  };
  const buckets: Record<number, Record<string, number[]>> = {};
  for (let d = 1; d <= 31; d++) {
    buckets[d] = {};
    months.forEach((m) => { buckets[d][m] = []; });
  }
  (sales || []).forEach((s) => {
    if (isAnomalousZeroDateRecord(s) || supersededManual.has(String(s.id))) return;
    const parts = String(s.date || '').split('-');
    if (parts.length !== 3) return;
    const sMonth = `${parts[0]}-${parts[1]}`;
    const sDay = parseInt(parts[2], 10);
    if (isNaN(sDay) || sDay < 1 || sDay > 31) return;
    if (!months.includes(sMonth)) return;
    if (!matchesBranchFilter(s)) return;
    buckets[sDay][sMonth].push(Number(s.amount || 0));
  });
  const matrixData: Record<number, Record<string, number>> = {};
  for (let d = 1; d <= 31; d++) {
    matrixData[d] = {};
    months.forEach((m) => { matrixData[d][m] = moneySum(buckets[d][m], (v) => v); });
  }
  return matrixData;
}

const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export function monthLabel(ym: string): string {
  const [y, m] = String(ym || '').split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return ym;
  return `${MONTH_NAMES[m - 1]} ${y}`;
}
export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
