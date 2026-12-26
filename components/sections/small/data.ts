// طبقة بيانات rezora الصغير على smallDb مباشرة (نفس مشروع Firebase،
// دخول الموحد الواحد يكفي — لا شاشة ولا زر تسجيل دخول هنا).
// القراءة بنطاق الأصلي (data.js getScopedCollectionQuery): الأدمن يقرأ الكل،
// وغيره مقيد بـ ownerUid == uid. الكتابة في نفس المجموعات وبنفس شكل
// المستندات (mapSaleDoc / mapReconciliationDoc / pos_matrix_sales/{date})
// مع الحفاظ على ownerUid وcreatedAt الأصليين عند التحديث.
import { useEffect, useState } from 'react';
import {
  collection, deleteDoc, deleteField, doc, getDoc, onSnapshot, query,
  serverTimestamp, setDoc, updateDoc, where,
  type DocumentData, type Query,
} from 'firebase/firestore';
import { smallDb, rezoraAuth } from '../../../lib/sourceDbs';
import {
  canonicalizeBranchName, clampStr, formatMoney, getDefaultActiveBranchName,
  isValidBusinessDate, mapReconciliationDoc, mapSaleDoc, moneyRound,
  normalizeSaleDateKey,
  type AppSettings, type Branch, type Cashier, type MatrixEntry,
  type PosTerminal, type Reconciliation, type Sale,
} from './model';

export interface SmallData {
  loading: boolean;
  error: string;
  uid: string;
  isAdmin: boolean;
  branches: Branch[];
  posList: PosTerminal[];
  cashiers: Cashier[];
  sales: Sale[];
  matrix: Record<string, Record<string, Record<string, unknown>>>;
  reconciliations: Reconciliation[];
  settings: AppSettings | null;
}

const BOOTSTRAPPED_ADMIN_EMAIL = 'kk.rizk@gmail.com';

function stripUndefined<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(stripUndefined) as T;
  const proto = Object.getPrototypeOf(obj);
  if (proto !== Object.prototype && proto !== null) return obj;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v !== undefined) out[k] = stripUndefined(v);
  }
  return out as T;
}

export interface SmallDataOptions {
  userId?: string;
  isAdmin?: boolean;
}

export function useSmallData(userEmail: string, options?: SmallDataOptions): SmallData {
  const [state, setState] = useState<SmallData>({
    loading: true, error: '', uid: '', isAdmin: false,
    branches: [], posList: [], cashiers: [], sales: [], matrix: {},
    reconciliations: [], settings: null,
  });

  useEffect(() => {
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const startSubscriptions = async () => {
      const fbUser = rezoraAuth.currentUser;
      const uid = fbUser?.uid || options?.userId || userEmail || 'unified-user';
      const email = String(fbUser?.email || userEmail || '').trim().toLowerCase();
      let isAdmin = Boolean(options?.isAdmin) || email === BOOTSTRAPPED_ADMIN_EMAIL;
      if (!isAdmin && fbUser?.uid) {
        try {
          const adminSnap = await getDoc(doc(smallDb, 'admins', fbUser.uid));
          isAdmin = adminSnap.exists();
        } catch {
          isAdmin = false;
        }
      }
      if (cancelled) return;
      setState((s) => ({ ...s, uid, isAdmin, error: '' }));

      const scoped = (name: string): Query<DocumentData> => {
        const collRef = collection(smallDb, name);
        return isAdmin ? collRef : query(collRef, where('ownerUid', '==', uid));
      };
      const onErr = (label: string) => (err: Error) => {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: `تعذر تحميل ${label}: ${err.message}` }));
      };
      const loadedSet = new Set<string>();
      const markLoaded = (key = '') => {
        if (key) loadedSet.add(key);
        if (loadedSet.size >= 6 && !cancelled) setState((s) => ({ ...s, loading: false }));
      };

      unsubs.push(onSnapshot(scoped('branches'), (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as Branch), id: d.id }));
        const seen = new Set<string>();
        const unique: Branch[] = [];
        rows.forEach((b) => {
          const cleanName = String(b.name || '').replace(/\s+/g, ' ').trim();
          if (!cleanName) return;
          const key = canonicalizeBranchName(cleanName);
          if (!seen.has(key)) { seen.add(key); unique.push({ ...b, name: cleanName }); }
        });
        unique.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
        if (!cancelled) setState((s) => ({ ...s, branches: unique }));
        markLoaded('branches');
      }, onErr('الفروع')));

      unsubs.push(onSnapshot(scoped('pos_terminals'), (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as PosTerminal), id: d.id }));
        if (!cancelled) setState((s) => ({ ...s, posList: rows }));
        markLoaded('pos_terminals');
      }, onErr('نقاط البيع')));

      unsubs.push(onSnapshot(scoped('cashiers'), (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as Cashier), id: d.id }));
        if (!cancelled) setState((s) => ({ ...s, cashiers: rows }));
        markLoaded('cashiers');
      }, onErr('الكاشير')));

      unsubs.push(onSnapshot(scoped('sales'), (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as Sale), id: d.id }));
        if (!cancelled) setState((s) => ({ ...s, sales: rows }));
        markLoaded('sales');
      }, onErr('المبيعات')));

      unsubs.push(onSnapshot(scoped('pos_matrix_sales'), (snap) => {
        const result: Record<string, Record<string, Record<string, unknown>>> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as { date?: string; terminals?: Record<string, Record<string, unknown>> };
          const dateKey = data.date || d.id;
          result[dateKey] = data.terminals && typeof data.terminals === 'object' ? data.terminals : {};
        });
        if (!cancelled) setState((s) => ({ ...s, matrix: result }));
        markLoaded('pos_matrix_sales');
      }, onErr('مصفوفة نقاط البيع')));

      unsubs.push(onSnapshot(scoped('reconciliations'), (snap) => {
        const rows = snap.docs.map((d) => ({ ...(d.data() as Reconciliation), id: d.id }));
        if (!cancelled) setState((s) => ({ ...s, reconciliations: rows }));
        markLoaded('reconciliations');
      }, onErr('التسويات')));

      unsubs.push(onSnapshot(doc(smallDb, 'settings', 'app_settings'), (snap) => {
        if (!cancelled) setState((s) => ({ ...s, settings: snap.exists() ? (snap.data() as AppSettings) : null }));
      }, () => { /* الإعدادات اختيارية للعرض؛ قفل الفترات يُفحص عند الحفظ */ }));
    };

    void startSubscriptions();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail, options?.userId, options?.isAdmin]);

  return state;
}

// ---------- قفل الفترات (data.js assertPeriodUnlocked) ----------
async function assertPeriodUnlocked(dateOrMonth: string, actionLabel: string): Promise<void> {
  const monthKey = String(dateOrMonth || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return;
  try {
    const snap = await getDoc(doc(smallDb, 'settings', 'app_settings'));
    const lockedMonths = snap.exists() ? (snap.data() as AppSettings).lockedMonths : undefined;
    if (lockedMonths && lockedMonths[monthKey]) {
      throw new Error(`الفترة المالية (${monthKey}) مقفلة محاسبياً — لا يمكن ${actionLabel} قبل فتح الشهر من (الإعدادات ← صيانة النظام ← إقفال الفترات).`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('مقفلة محاسبياً')) throw err;
    // تعذر قراءة الإعدادات لا يمنع الحفظ (نفس تساهل الأصلي عند غياب الإعدادات)
  }
}

// الحفاظ على ownerUid/createdAt الأصليين (applyAuditMetadata في data.js)
async function auditFields(collectionName: string, docId: string, uid: string) {
  const snap = await getDoc(doc(smallDb, collectionName, docId));
  if (snap.exists()) {
    const raw = snap.data() as DocumentData;
    return {
      exists: true,
      ownerUid: raw.ownerUid ? String(raw.ownerUid) : uid,
      createdAt: raw.createdAt ?? serverTimestamp(),
    };
  }
  return { exists: false, ownerUid: uid, createdAt: serverTimestamp() };
}

// ---------- حفظ تسوية نقطة (pos-sales-matrix.js saveSinglePosSettlement) ----------
// كتابة مزدوجة كما الأصلي: pos_matrix_sales/{date}.terminals[posId]
// ثم sales/pos_sale_{posId}_{date} بنفس الحقول والملاحظات.
export async function savePosSettlement(args: {
  uid: string;
  date: string;
  pos: PosTerminal;
  entry: MatrixEntry;
  branches: Branch[];
  settings: AppSettings | null;
}): Promise<void> {
  const { uid, date, pos, entry, branches, settings } = args;
  if (!isValidBusinessDate(date)) {
    throw new Error('لا يمكن حفظ مبيعات بتاريخ فارغ أو قديم خارج النطاق التشغيلي.');
  }
  await assertPeriodUnlocked(date, 'تعديل مبيعات نقاط البيع');

  const now = new Date();
  const timeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit', hour12: true });
  const isoTime = now.toISOString();
  const defaultBranch = getDefaultActiveBranchName(branches, settings);
  const resolvedParentBranch = (pos.branch && entry.parentBranch) ? entry.parentBranch : defaultBranch;
  const branchMatch = branches.find((b) => canonicalizeBranchName(b.name) === canonicalizeBranchName(resolvedParentBranch));
  const resolvedBranchId = pos.branchId || entry.branchId || (branchMatch ? branchMatch.id : '');

  const nextEntry: MatrixEntry = {
    ...entry,
    parentBranch: resolvedParentBranch,
    branchId: resolvedBranchId,
    isSettled: true,
    settledTime: timeStr,
    settledAt: isoTime,
    settledDate: date,
  };

  // 1) المصفوفة: تحديث خانة النقطة فقط دون مساس بالأخوات
  const matrixRef = doc(smallDb, 'pos_matrix_sales', date);
  const matrixAudit = await auditFields('pos_matrix_sales', date, uid);
  if (!matrixAudit.exists) {
    await setDoc(matrixRef, stripUndefined({
      date,
      terminals: { [pos.id]: nextEntry },
      ownerUid: matrixAudit.ownerUid,
      createdAt: matrixAudit.createdAt,
      updatedAt: serverTimestamp(),
    }));
  } else {
    await updateDoc(matrixRef, {
      date,
      [`terminals.${pos.id}`]: stripUndefined(nextEntry),
      updatedAt: serverTimestamp(),
    });
  }

  // 2) سجل المبيعات المقابل بنفس صياغة الأصلي
  const isPendingCount = nextEntry.isPendingCount;
  const varianceNoteParts = [
    isPendingCount ? 'الكاش: بانتظار العد' : '',
    nextEntry.deductionAmount > 0 ? `خصم: ${formatMoney(nextEntry.deductionAmount)}` : '',
    nextEntry.surplusAmount > 0 ? `زيادة: ${formatMoney(nextEntry.surplusAmount)}` : '',
    nextEntry.cashierName ? `كاشير: ${nextEntry.cashierName}` : '',
    nextEntry.varianceNote ? `ملاحظة: ${nextEntry.varianceNote}` : '',
  ].filter(Boolean).join(' | ');

  const recordId = `pos_sale_${pos.id}_${date}`;
  const saleRecord = {
    id: recordId,
    date,
    branch: pos.name,
    parentBranch: resolvedParentBranch,
    branchId: resolvedBranchId,
    posId: pos.id,
    posName: pos.name,
    amount: nextEntry.netSales,
    grossSales: nextEntry.grossSales,
    returns: nextEntry.returns,
    netSales: nextEntry.netSales,
    networkSales: nextEntry.networks,
    networkItems: Array.isArray(nextEntry.networkItems) ? nextEntry.networkItems : [],
    expectedCash: nextEntry.expectedCash,
    actualCash: nextEntry.actualCash,
    cashCounted: nextEntry.cashCounted,
    diff: nextEntry.diff,
    deductionAmount: nextEntry.deductionAmount,
    surplusAmount: nextEntry.surplusAmount,
    cashierName: nextEntry.cashierName,
    varianceNote: nextEntry.varianceNote,
    description: `تسوية نقطة بيع (${pos.name} — ${resolvedParentBranch}) - الساعة ${timeStr}`,
    notes: `تسوية معتمدة في تمام ${timeStr} | الفرع: ${resolvedParentBranch} | إجمالي: ${formatMoney(nextEntry.grossSales)} | مرتجع: ${formatMoney(nextEntry.returns)} | شبكات: ${formatMoney(nextEntry.networks)} | كاش متوقع: ${formatMoney(nextEntry.expectedCash)} | كاش فعلي: ${isPendingCount ? 'بانتظار العد' : formatMoney(nextEntry.actualCash)} | فرق: ${isPendingCount ? 'بانتظار العد' : formatMoney(nextEntry.diff)}${varianceNoteParts ? ' | ' + varianceNoteParts : ''}`,
    isPosMatrix: true,
    isSettled: true,
    settledTime: timeStr,
    settledAt: isoTime,
  };
  const saleAudit = await auditFields('sales', recordId, uid);
  await setDoc(doc(smallDb, 'sales', recordId), stripUndefined({
    ...mapSaleDoc(saleRecord, recordId),
    ownerUid: saleAudit.ownerUid,
    createdAt: saleAudit.createdAt,
    updatedAt: serverTimestamp(),
  }));
}

// ---------- المبيعات اليدوية (sales.js handleSalesSubmit / deleteSale) ----------
export function findDuplicateSale(sales: Sale[], date: string, branch: string, excludeId: string | null): Sale | null {
  const canonBranch = canonicalizeBranchName(String(branch || '').replace(/\s+/g, ' ').trim());
  const normDate = normalizeSaleDateKey(date);
  if (!normDate || !canonBranch) return null;
  return sales.find((s) =>
    String(s.id) !== String(excludeId || '') &&
    normalizeSaleDateKey(s.date) === normDate &&
    canonicalizeBranchName(s.branch) === canonBranch &&
    !s.posId) || null;
}

export async function saveManualSale(args: {
  uid: string;
  sale: { id: string; date: string; branch: string; amount: number; description: string; notes: string };
  existing?: Sale;
}): Promise<void> {
  const { uid, sale, existing } = args;
  await assertPeriodUnlocked(sale.date, 'تسجيل أو تعديل المبيعات');
  if (existing && existing.date && existing.date !== sale.date) {
    await assertPeriodUnlocked(existing.date, 'تعديل تاريخ عملية بيع من فترة مقفلة');
  }
  const merged: Record<string, unknown> = existing
    ? { ...(existing as unknown as Record<string, unknown>), ...sale, amount: moneyRound(sale.amount) }
    : { ...sale, amount: moneyRound(sale.amount) };
  const audit = await auditFields('sales', sale.id, uid);
  await setDoc(doc(smallDb, 'sales', sale.id), stripUndefined({
    ...mapSaleDoc(merged, sale.id),
    ownerUid: audit.ownerUid,
    createdAt: audit.createdAt,
    updatedAt: serverTimestamp(),
  }));
}

export async function deleteSale(uid: string, sale: Sale): Promise<void> {
  void uid;
  if (sale.date) await assertPeriodUnlocked(sale.date, 'حذف عملية بيع');
  await deleteDoc(doc(smallDb, 'sales', sale.id));
  // data.js deleteSaleById: مسح خانة المصفوفة المقابلة أيضًا
  let posIdToClear = sale.posId || '';
  let dateToClear = sale.date ? normalizeSaleDateKey(sale.date) : '';
  const idMatch = sale.id.match(/^pos_sale_(.+)_(\d{4}-\d{2}-\d{2})$/);
  if (idMatch) {
    posIdToClear = posIdToClear || idMatch[1];
    dateToClear = dateToClear || idMatch[2];
  }
  if (posIdToClear && dateToClear) {
    const matrixRef = doc(smallDb, 'pos_matrix_sales', dateToClear);
    const snap = await getDoc(matrixRef);
    if (snap.exists()) {
      await updateDoc(matrixRef, {
        [`terminals.${posIdToClear}`]: deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
  }
}

// ---------- التسويات اليدوية (pos-reconciliation.js handleRecSubmit / deleteRec) ----------
export async function saveReconciliation(args: {
  uid: string;
  rec: Partial<Reconciliation> & { id: string };
  defaultBranch: string;
}): Promise<void> {
  const { uid, rec, defaultBranch } = args;
  await assertPeriodUnlocked(String(rec.date || ''), 'حفظ التسوية');
  const audit = await auditFields('reconciliations', rec.id, uid);
  await setDoc(doc(smallDb, 'reconciliations', rec.id), stripUndefined({
    ...mapReconciliationDoc(rec, rec.id, defaultBranch),
    ownerUid: audit.ownerUid,
    createdAt: audit.createdAt,
    updatedAt: serverTimestamp(),
  }));
}

export async function deleteReconciliation(rec: Reconciliation): Promise<void> {
  await assertPeriodUnlocked(rec.date, 'حذف التسوية');
  await deleteDoc(doc(smallDb, 'reconciliations', rec.id));
}

export function clampNotes(v: string): string {
  return clampStr(v, 1000);
}
