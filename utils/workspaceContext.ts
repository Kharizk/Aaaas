import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { Branch, User } from '../types';

export const SUPER_OWNER_EMAIL = 'kk.rizk@gmail.com';
export const SESSION_STORAGE_KEY = 'sf_user_session';
export const COMPANY_STORAGE_KEY = 'sf_company';
export const BRANCH_STORAGE_KEY = 'sf_branch';
export const WORKSPACE_SNAPSHOT_KEY = 'sf_workspace_context_v1';
export const WORKSPACE_EVENT = 'sf-company-changed';

export interface UnifiedCompany {
  id: string;
  name: string;
  maxBranches: number;
  createdBy?: string;
}

export interface UnifiedBranch {
  id: string;
  companyId: string;
  name: string;
}

export interface UnifiedAccess {
  id: string;
  companyId: string;
  branchId?: string | null;
  email: string;
  role: string;
}

export interface WorkspaceSnapshot {
  companyId: string;
  companyName: string;
  branchId: string;
  branchName: string;
  companies: UnifiedCompany[];
  branches: UnifiedBranch[];
  companyBranches: UnifiedBranch[];
  access: UnifiedAccess[];
  isSuperOwner: boolean;
  isCompanyAdmin: boolean;
  canSwitchCompanyBranch: boolean;
  role: 'admin' | 'editor' | 'viewer';
  userId: string;
  userName: string;
  userEmail: string;
  userFullName: string;
  updatedAt: number;
}

export function normalizeArabicName(value?: string | null): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s\-_/]+/g, ' ')
    .trim();
}

export function isValidPersistedSession(raw: unknown): raw is User {
  if (!raw || typeof raw !== 'object') return false;
  const u = raw as Partial<User>;
  if (typeof u.id !== 'string' || !u.id.trim()) return false;
  // Reject legacy demo sessions so only real authenticated users remain signed in.
  if (u.id.startsWith('demo-')) return false;
  if (typeof u.username !== 'string' || !u.username.trim()) return false;
  if (typeof u.fullName !== 'string' || !u.fullName.trim()) return false;
  if (u.role !== 'admin' && u.role !== 'user') return false;
  if (!Array.isArray(u.permissions)) return false;
  return true;
}

export function getUserIdentityEmail(user: User | null): string {
  if (!user) return '';
  return String(user.email || user.username || '').trim().toLowerCase();
}

export function isSuperOwnerUser(user: User | null): boolean {
  if (!user) return false;
  const idEmail = getUserIdentityEmail(user);
  const uname = String(user.username || '').trim().toLowerCase();
  return idEmail === SUPER_OWNER_EMAIL || uname === SUPER_OWNER_EMAIL;
}

export function persistWorkspaceSnapshot(snapshot: WorkspaceSnapshot): void {
  try {
    localStorage.setItem(COMPANY_STORAGE_KEY, snapshot.companyId);
    localStorage.setItem(BRANCH_STORAGE_KEY, snapshot.branchId);
    localStorage.setItem(WORKSPACE_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota issues
  }
}

export function readCachedWorkspaceSnapshot(): WorkspaceSnapshot | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WorkspaceSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearUnifiedSessionStorage(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    localStorage.removeItem('sf_saved_password');
    localStorage.removeItem('treasury_sb_session_v1');
    localStorage.removeItem('khazina-branch');
    localStorage.removeItem(WORKSPACE_SNAPSHOT_KEY);
  } catch {
    // ignore storage errors
  }
}

export function buildWorkspaceSnapshot(
  user: User,
  allCompanies: UnifiedCompany[],
  allBranches: UnifiedBranch[],
  allAccess: UnifiedAccess[],
  requestedCompanyId?: string | null,
  requestedBranchId?: string | null,
  fallbackStoreBranches?: Branch[]
): WorkspaceSnapshot {
  const userEmail = getUserIdentityEmail(user);
  const userName = String(user.username || '').trim();
  const isSuper = isSuperOwnerUser(user);
  const isSystemAdmin = isSuper || user.role === 'admin';

  // Use unified_companies/unified_branches as primary source; fall back gracefully
  // to existing StoreFlow branches if unified collections have not been seeded yet.
  let sourceCompanies = [...allCompanies];
  let sourceBranches = [...allBranches];

  if (sourceCompanies.length === 0) {
    const defaultCompanyId = 'default-company';
    sourceCompanies = [{ id: defaultCompanyId, name: 'الشركة الرئيسية', maxBranches: 5 }];
    if (sourceBranches.length === 0 && fallbackStoreBranches && fallbackStoreBranches.length > 0) {
      sourceBranches = fallbackStoreBranches.map((b) => ({
        id: b.id,
        companyId: defaultCompanyId,
        name: b.name,
      }));
    } else if (sourceBranches.length === 0) {
      sourceBranches = [{ id: 'main-branch', companyId: defaultCompanyId, name: 'الفرع الرئيسي' }];
    }
  }

  const matchingAccess = allAccess.filter((a) => {
    const ae = String(a.email || '').trim().toLowerCase();
    return ae && (ae === userEmail || ae === userName.toLowerCase());
  });

  let permittedCompanies = sourceCompanies;
  let permittedBranches = sourceBranches;

  if (!isSystemAdmin) {
    if (matchingAccess.length > 0) {
      const allowedCompanyIds = new Set(matchingAccess.map((a) => a.companyId));
      permittedCompanies = sourceCompanies.filter((c) => allowedCompanyIds.has(c.id));
      permittedBranches = sourceBranches.filter((b) => {
        const companyRules = matchingAccess.filter((a) => a.companyId === b.companyId);
        if (companyRules.length === 0) return false;
        if (companyRules.some((a) => !a.branchId)) return true;
        return companyRules.some((a) => a.branchId === b.id);
      });
    } else if (user.branchId) {
      const pinnedBranch =
        sourceBranches.find((b) => b.id === user.branchId) ||
        (fallbackStoreBranches
          ? (() => {
              const fb = fallbackStoreBranches.find((b) => b.id === user.branchId);
              if (!fb) return undefined;
              const norm = normalizeArabicName(fb.name);
              return sourceBranches.find((b) => normalizeArabicName(b.name) === norm);
            })()
          : undefined);
      if (pinnedBranch) {
        permittedBranches = [pinnedBranch];
        permittedCompanies = sourceCompanies.filter((c) => c.id === pinnedBranch.companyId);
      }
    }
  }

  if (permittedCompanies.length === 0) {
    permittedCompanies = sourceCompanies.slice(0, 1);
  }

  const storedCompanyId =
    requestedCompanyId !== undefined
      ? requestedCompanyId || ''
      : (() => {
          try {
            return localStorage.getItem(COMPANY_STORAGE_KEY) || '';
          } catch {
            return '';
          }
        })();

  const storedBranchId =
    requestedBranchId !== undefined
      ? requestedBranchId || ''
      : (() => {
          try {
            return localStorage.getItem(BRANCH_STORAGE_KEY) || '';
          } catch {
            return '';
          }
        })();

  const selectedCompany =
    permittedCompanies.find((c) => c.id === storedCompanyId) || permittedCompanies[0];
  const companyId = selectedCompany?.id || '';
  const companyName = selectedCompany?.name || 'الشركة الرئيسية';

  const companyBranches = permittedBranches.filter((b) => b.companyId === companyId);

  // Always resolve a concrete branch whenever branches exist so treasury, small,
  // and capital sections stay bound to the exact same selected company & branch.
  const selectedBranch =
    companyBranches.find((b) => b.id === storedBranchId) ||
    companyBranches[0] ||
    permittedBranches[0] ||
    null;

  const branchId = selectedBranch?.id || '';
  const branchName = selectedBranch?.name || '';

  const activeAccess = matchingAccess.filter(
    (a) => a.companyId === companyId && (!a.branchId || a.branchId === branchId)
  );
  const roleOrder: Record<string, number> = { admin: 0, editor: 1, viewer: 2 };
  activeAccess.sort((a, b) => (roleOrder[a.role] ?? 9) - (roleOrder[b.role] ?? 9));

  const resolvedRole: 'admin' | 'editor' | 'viewer' = isSystemAdmin
    ? 'admin'
    : activeAccess[0]?.role === 'admin'
    ? 'admin'
    : activeAccess[0]?.role === 'viewer'
    ? 'viewer'
    : 'editor';

  const isCompanyAdmin = isSystemAdmin || resolvedRole === 'admin';
  const canSwitchCompanyBranch =
    isSystemAdmin || permittedCompanies.length > 1 || permittedBranches.length > 1;

  return {
    companyId,
    companyName,
    branchId,
    branchName,
    companies: permittedCompanies,
    branches: permittedBranches,
    companyBranches,
    access: allAccess,
    isSuperOwner: isSuper,
    isCompanyAdmin,
    canSwitchCompanyBranch,
    role: resolvedRole,
    userId: user.id,
    userName,
    userEmail,
    userFullName: user.fullName,
    updatedAt: Date.now(),
  };
}

export async function loadUnifiedWorkspace(
  user: User,
  fallbackStoreBranches?: Branch[],
  requestedCompanyId?: string | null,
  requestedBranchId?: string | null
): Promise<WorkspaceSnapshot> {
  const fs = getFirestore();
  let companies: UnifiedCompany[] = [];
  let branches: UnifiedBranch[] = [];
  let access: UnifiedAccess[] = [];

  try {
    const [cSnap, bSnap, aSnap] = await Promise.all([
      getDocs(collection(fs, 'unified_companies')),
      getDocs(collection(fs, 'unified_branches')),
      getDocs(collection(fs, 'unified_access')),
    ]);
    companies = cSnap.docs.map((d) => ({
      id: d.id,
      name: String(d.data().name || ''),
      maxBranches: Number(d.data().maxBranches || 5),
      createdBy: d.data().createdBy ? String(d.data().createdBy) : undefined,
    }));
    branches = bSnap.docs.map((d) => ({
      id: d.id,
      companyId: String(d.data().companyId || ''),
      name: String(d.data().name || ''),
    }));
    access = aSnap.docs.map((d) => ({
      id: d.id,
      companyId: String(d.data().companyId || ''),
      branchId: d.data().branchId ? String(d.data().branchId) : null,
      email: String(d.data().email || ''),
      role: String(d.data().role || 'editor'),
    }));
  } catch (err) {
    console.warn('Unified workspace load fallback:', err);
  }

  const snapshot = buildWorkspaceSnapshot(
    user,
    companies,
    branches,
    access,
    requestedCompanyId,
    requestedBranchId,
    fallbackStoreBranches
  );
  persistWorkspaceSnapshot(snapshot);
  return snapshot;
}

export function dispatchWorkspaceChanged(snapshot: WorkspaceSnapshot): void {
  persistWorkspaceSnapshot(snapshot);
  window.dispatchEvent(
    new CustomEvent(WORKSPACE_EVENT, {
      detail: {
        companyId: snapshot.companyId,
        companyName: snapshot.companyName,
        branchId: snapshot.branchId,
        branchName: snapshot.branchName,
        snapshot,
      },
    })
  );
}

// --- Unified Treasury Days Storage on the same StoreFlow Firestore (`sales-495ee`) ---
// Scoped strictly by companyId + branchId + day; does not alter any existing collections.
function treasuryDocId(companyId: string, branchId: string, day: string): string {
  const safeComp = String(companyId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeBr = String(branchId || 'main').replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeDay = String(day || '').replace(/[^0-9-]/g, '');
  return `${safeComp}__${safeBr}__${safeDay}`;
}

export async function loadTreasuryDaysForBranch(
  companyId: string,
  branchId: string
): Promise<Array<{ day: string; data: Record<string, unknown> }>> {
  if (!companyId || !branchId) return [];
  const fs = getFirestore();
  const q = query(
    collection(fs, 'treasury_days'),
    where('companyId', '==', companyId),
    where('branchId', '==', branchId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => {
      const raw = d.data();
      return {
        day: String(raw.day || ''),
        data: (raw.data && typeof raw.data === 'object' ? raw.data : {}) as Record<string, unknown>,
      };
    })
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.day))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export async function upsertTreasuryDayForBranch(
  companyId: string,
  branchId: string,
  branchName: string,
  day: string,
  data: Record<string, unknown>,
  updatedBy: string
): Promise<void> {
  if (!companyId || !branchId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const fs = getFirestore();
  const id = treasuryDocId(companyId, branchId, day);
  await setDoc(
    doc(fs, 'treasury_days', id),
    {
      companyId,
      branchId,
      branchName,
      day,
      data: JSON.parse(JSON.stringify(data)),
      updatedBy,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function deleteTreasuryDayForBranch(
  companyId: string,
  branchId: string,
  day: string
): Promise<void> {
  if (!companyId || !branchId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const fs = getFirestore();
  const id = treasuryDocId(companyId, branchId, day);
  await deleteDoc(doc(fs, 'treasury_days', id));
}
