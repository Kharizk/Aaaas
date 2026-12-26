// Shared data hook for the capital sections. Replaces the auth/branch/state
// plumbing that lived inside Ai-khazena's App.tsx: the unified app already
// signed the user in with Google (same Firebase project), so this hook only
// reads/writes capitalDb — no sign-in of its own, no iframe.
//
// Original behaviour kept: profile from users (matched here by the email the
// unified shell passes, since the section receives no uid), admin sees all
// branches, other roles are pinned to profile.branchId, treasury state is
// branches/{id}/treasury/state merged over getInitialState(), history is
// branches/{id}/treasury_history ordered by timestamp desc, and edits
// auto-save the whole sanitized state after a 2s debounce.
// One deliberate guard the original lacked: auto-save only fires after a
// successful load of that branch and only once the user actually edited, so
// opening a section can never overwrite the stored state with defaults.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection, doc, getDoc, getDocs, orderBy, query, setDoc, where,
} from 'firebase/firestore';
import { capitalDb } from '../../../lib/sourceDbs';
import { normalizeArabicName, type WorkspaceSnapshot } from '../../../utils/workspaceContext';
import {
  AppState, Branch, DailySnapshot, UserProfile, getInitialState,
} from './types';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface CapitalBranchOptions {
  isAdmin?: boolean;
  workspace?: WorkspaceSnapshot | null;
}

const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
  Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);

function resolveMatchingCapitalBranch(
  loadedBranches: Branch[],
  workspace?: WorkspaceSnapshot | null,
  pinnedBranchId?: string | null
): string | null {
  if (loadedBranches.length === 0) return null;
  if (pinnedBranchId && loadedBranches.some(b => b.id === pinnedBranchId)) {
    return pinnedBranchId;
  }
  if (workspace?.branchId) {
    const exactId = loadedBranches.find(b => b.id === workspace.branchId);
    if (exactId) return exactId.id;
  }
  if (workspace?.branchName) {
    const targetNorm = normalizeArabicName(workspace.branchName);
    const byName = loadedBranches.find(
      b =>
        normalizeArabicName(b.name) === targetNorm ||
        normalizeArabicName(b.name).includes(targetNorm) ||
        targetNorm.includes(normalizeArabicName(b.name))
    );
    if (byName) return byName.id;
  }
  return loadedBranches[0]?.id || null;
}

export function useCapitalBranch(userEmail: string, options?: CapitalBranchOptions) {
  const isUnifiedAdmin = Boolean(options?.isAdmin);
  const workspace = options?.workspace || null;

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchIdState] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [state, setStateInternal] = useState<AppState>(getInitialState());
  const [history, setHistory] = useState<DailySnapshot[]>([]);
  const [companyName, setCompanyName] = useState(workspace?.companyName || 'اسم شركتك هنا');
  const [printLogoUrl, setPrintLogoUrl] = useState('');
  const [showPrintLogo, setShowPrintLogo] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);

  const dirtyRef = useRef(false);
  const loadedBranchRef = useRef<string | null>(null);
  const loadTokenRef = useRef(0);
  const stateRef = useRef(state); stateRef.current = state;
  const branchRef = useRef<string | null>(null); branchRef.current = branchId;
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, type: ToastType = 'success') => {
    setToast({ message, type });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  const setState: React.Dispatch<React.SetStateAction<AppState>> = useCallback((action) => {
    dirtyRef.current = true;
    setStateInternal(action);
  }, []);

  const flushSave = useCallback(async () => {
    const id = branchRef.current;
    if (!dirtyRef.current || !id || loadedBranchRef.current !== id) return;
    try {
      await setDoc(doc(capitalDb, `branches/${id}/treasury/state`), JSON.parse(JSON.stringify(stateRef.current)));
      dirtyRef.current = false;
    } catch (e) { console.error('flush save failed', e); }
  }, []);
  useEffect(() => () => { void flushSave(); }, [flushSave]);

  const loadBranchData = useCallback(async (id: string, overrideCompanyName?: string) => {
    const token = ++loadTokenRef.current;
    dirtyRef.current = false;
    loadedBranchRef.current = null;
    try {
      const branchSnap = await withTimeout(getDoc(doc(capitalDb, 'branches', id)), 5000);
      if (token !== loadTokenRef.current) return;
      if (branchSnap.exists()) {
        const b = branchSnap.data() as Branch;
        setCompanyName(overrideCompanyName || b.companyName || 'اسم شركتك هنا');
        setPrintLogoUrl(b.printLogoUrl || b.appLogoUrl || '');
        setShowPrintLogo(b.showPrintLogo !== undefined ? b.showPrintLogo : true);
      } else if (overrideCompanyName) {
        setCompanyName(overrideCompanyName);
      }
    } catch (e) {
      console.warn('Notice: branch branding load skipped or timed out:', e);
    }
    try {
      const docSnap = await withTimeout(getDoc(doc(capitalDb, `branches/${id}/treasury/state`)), 5000);
      if (token !== loadTokenRef.current) return;
      if (docSnap.exists()) {
        const loadedData = docSnap.data() as AppState;
        const defaultState = getInitialState();
        const data: AppState = {
          ...defaultState,
          ...loadedData,
          savedNames: { ...defaultState.savedNames, ...(loadedData.savedNames || {}) },
        };
        if (data.posData) {
          data.posData = data.posData.map(p => ({
            ...p,
            networks: Array.isArray(p.networks) ? p.networks : [(p as any).network || 0],
          }));
        }
        setStateInternal(data);
      } else {
        setStateInternal(getInitialState());
      }
      loadedBranchRef.current = id;
      try {
        const historySnap = await withTimeout(
          getDocs(query(collection(capitalDb, `branches/${id}/treasury_history`), orderBy('timestamp', 'desc'))),
          5000,
        );
        if (token === loadTokenRef.current)
          setHistory(historySnap.docs.map(d => ({ id: d.id, ...d.data() } as DailySnapshot)));
      } catch (e) { console.warn('history load skipped', e); if (token === loadTokenRef.current) setHistory([]); }
      setError(null);
    } catch (e) {
      console.warn('Notice: private data access skipped or timed out:', e);
      if (token === loadTokenRef.current) {
        setError('خطأ أو تأخر في تحميل بيانات المعاملات المالية للفرع');
      }
    }
  }, []);

  const setBranchId = useCallback((id: string | null) => {
    void flushSave().then(() => {
      setBranchIdState(id);
      if (id) {
        setLoading(true);
        loadBranchData(id, workspace?.companyName).finally(() => setLoading(false));
      } else {
        loadedBranchRef.current = null;
        setStateInternal(getInitialState());
        setHistory([]);
      }
    });
  }, [loadBranchData, flushSave, workspace?.companyName]);

  // Initial load: uses the single unified session + selected company/branch context.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      let loadedProfile: UserProfile | null = null;
      if (userEmail) {
        try {
          const usersSnap = await withTimeout(
            getDocs(query(collection(capitalDb, 'users'), where('email', '==', userEmail))),
            5000,
          );
          if (!usersSnap.empty) loadedProfile = usersSnap.docs[0].data() as UserProfile;
        } catch (e) {
          console.warn('Notice: user profile load skipped or timed out:', e);
        }
      }
      if (cancelled) return;

      const isOwner = userEmail.toLowerCase() === 'kk.rizk@gmail.com' || isUnifiedAdmin;
      const effectiveProfile: UserProfile | null =
        loadedProfile ||
        (userEmail
          ? {
              uid: workspace?.userId || userEmail,
              email: userEmail,
              role: isOwner ? 'admin' : 'manager',
              status: 'active',
              branchId: workspace?.branchId || null,
              createdAt: Date.now(),
            }
          : null);
      setProfile(effectiveProfile);

      if (loadedProfile && loadedProfile.status !== 'active' && !isOwner) {
        setError('حسابك بانتظار التفعيل أو موقوف — راجع الإدارة لتفعيل الصلاحية.');
        setLoading(false);
        return;
      }

      try {
        const branchesSnap = await withTimeout(getDocs(collection(capitalDb, 'branches')), 5000);
        if (cancelled) return;
        const loadedBranches = branchesSnap.docs
          .map(d => ({ id: d.id, ...d.data() } as Branch))
          .filter(b => !b.deleted);
        setBranches(loadedBranches);
        const pinned =
          loadedProfile && loadedProfile.role !== 'admin' && !isOwner ? loadedProfile.branchId : null;
        const initial = resolveMatchingCapitalBranch(loadedBranches, workspace, pinned);
        setBranchIdState(initial);
        if (initial) await loadBranchData(initial, workspace?.companyName);
        else setError('لا توجد فروع مسجلة في قاعدة البيانات لهذا القسم بعد.');
      } catch (e) {
        console.warn('Notice: loading branch list:', e);
        if (!cancelled) setError('تعذّر تحميل قائمة الفروع من قاعدة البيانات.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail, isUnifiedAdmin]);

  // Keep section synced whenever the unified Company/Branch context changes in the shell.
  useEffect(() => {
    if (!workspace) return;
    if (workspace.companyName) setCompanyName(workspace.companyName);
    if (branches.length === 0) return;
    const matched = resolveMatchingCapitalBranch(branches, workspace, null);
    if (matched && matched !== branchRef.current) {
      setBranchId(matched);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.companyId, workspace?.branchId, workspace?.branchName, workspace?.companyName, branches.length]);

  // Auto-save (original: 2s debounce, whole sanitized state to treasury/state).
  useEffect(() => {
    if (!dirtyRef.current || !branchId || loadedBranchRef.current !== branchId) return;
    const timer = setTimeout(async () => {
      setSaving(true);
      try {
        const sanitizedState = JSON.parse(JSON.stringify(state));
        await setDoc(doc(capitalDb, `branches/${branchId}/treasury/state`), sanitizedState);
        dirtyRef.current = false;
      } catch (e) {
        console.error('Error saving to Firebase:', e);
        showToast('حدث خطأ أثناء الحفظ', 'error');
      } finally {
        setSaving(false);
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [state, branchId, showToast]);

  const branch = branches.find(b => b.id === branchId) || null;
  // When unified workspace context is active, branch selection is controlled strictly
  // from the single unified Companies/Branches context so sections never diverge.
  const canSwitchBranch = workspace
    ? false
    : userEmail.toLowerCase() === 'kk.rizk@gmail.com' || isUnifiedAdmin || profile?.role === 'admin';

  return {
    branches,
    branch,
    branchId,
    setBranchId,
    canSwitchBranch,
    unifiedCompanyName: workspace?.companyName || companyName,
    unifiedBranchName: workspace?.branchName || branch?.name || '',
    profile,
    state,
    setState,
    history,
    companyName: workspace?.companyName || companyName,
    printLogoUrl,
    showPrintLogo,
    loading,
    saving,
    error,
    toast,
    showToast,
    confirmDialog,
    setConfirmDialog,
  };
}

export type CapitalBranch = ReturnType<typeof useCapitalBranch>;
