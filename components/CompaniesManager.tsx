import React, { useEffect, useState } from 'react';
import { getFirestore, collection, getDocs, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import {
  SUPER_OWNER_EMAIL,
  WORKSPACE_EVENT,
  WorkspaceSnapshot,
} from '../utils/workspaceContext';

// نظام الشركات والفروع الموحد:
// مالك عام (kk.rizk@gmail.com) يضيف شركات ويحدد حد الفروع وحده،
// مدير شركة يضيف فروعًا (ضمن الحد) وأعضاء، واختيار الشركة والفرع ينعكس
// لحظيًا على جميع أقسام النظام (بما فيها الخزينة وأقسام النقاط والأموال والرواتب).
type Company = { id: string; name: string; maxBranches: number };
type Branch = { id: string; companyId: string; name: string };
type Access = { id: string; companyId: string; branchId?: string | null; email: string; role: string };

interface CompaniesManagerProps {
  userEmail: string;
  isAdmin: boolean;
  workspace?: WorkspaceSnapshot | null;
  onSelectCompanyBranch?: (companyId: string, branchId: string) => void;
  onWorkspaceMutated?: () => Promise<void> | void;
}

export const CompaniesManager: React.FC<CompaniesManagerProps> = ({
  userEmail,
  isAdmin,
  workspace,
  onSelectCompanyBranch,
  onWorkspaceMutated,
}) => {
  const fs = getFirestore();
  const normalizedEmail = userEmail.trim().toLowerCase();
  const isSuper = normalizedEmail === SUPER_OWNER_EMAIL;
  const [companies, setCompanies] = useState<Company[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [access, setAccess] = useState<Access[]>([]);
  const [companyId, setCompanyId] = useState(workspace?.companyId || localStorage.getItem('sf_company') || '');
  const [branchId, setBranchId] = useState(workspace?.branchId || localStorage.getItem('sf_branch') || '');
  const [name, setName] = useState('');
  const [maxB, setMaxB] = useState(5);
  const [branchName, setBranchName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('editor');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (workspace) {
      setCompanyId(workspace.companyId);
      setBranchId(workspace.branchId);
    }
  }, [workspace?.companyId, workspace?.branchId]);

  const load = async () => {
    const [c, b, a] = await Promise.all([
      getDocs(collection(fs, 'unified_companies')),
      getDocs(collection(fs, 'unified_branches')),
      getDocs(collection(fs, 'unified_access')),
    ]);
    const nextCompanies = c.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Company[];
    const nextBranches = b.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Branch[];
    const nextAccess = a.docs.map(d => ({ id: d.id, ...(d.data() as any) })) as Access[];
    setCompanies(nextCompanies);
    setBranches(nextBranches);
    setAccess(nextAccess);
    return { nextCompanies, nextBranches, nextAccess };
  };

  useEffect(() => {
    load().catch(e => setMsg('خطأ تحميل: ' + e.message));
  }, []);

  const visibleCompanies =
    isSuper || isAdmin
      ? companies
      : companies.filter(c =>
          access.some(a => a.companyId === c.id && String(a.email || '').toLowerCase() === normalizedEmail)
        );

  const company = visibleCompanies.find(c => c.id === companyId) || companies.find(c => c.id === companyId);
  const companyBranches = branches.filter(b => b.companyId === companyId);
  const permittedBranches =
    isSuper || isAdmin
      ? companyBranches
      : companyBranches.filter(b => {
          const rules = access.filter(
            a => a.companyId === companyId && String(a.email || '').toLowerCase() === normalizedEmail
          );
          if (rules.some(r => !r.branchId)) return true;
          return rules.some(r => r.branchId === b.id);
        });

  const myAccess = access.filter(
    a => a.companyId === companyId && String(a.email || '').toLowerCase() === normalizedEmail
  );
  const isCompanyAdmin = isSuper || isAdmin || myAccess.some(a => a.role === 'admin');
  const canSwitch = workspace ? workspace.canSwitchCompanyBranch : isSuper || isAdmin || visibleCompanies.length > 1 || permittedBranches.length > 1;

  const select = (cid: string, bid: string) => {
    const matchingBranches = branches.filter(b => b.companyId === cid);
    const resolvedBranchId = bid && matchingBranches.some(b => b.id === bid)
      ? bid
      : matchingBranches[0]?.id || '';
    setCompanyId(cid);
    setBranchId(resolvedBranchId);
    if (onSelectCompanyBranch) {
      onSelectCompanyBranch(cid, resolvedBranchId);
    } else {
      localStorage.setItem('sf_company', cid);
      localStorage.setItem('sf_branch', resolvedBranchId);
      window.dispatchEvent(
        new CustomEvent(WORKSPACE_EVENT, { detail: { companyId: cid, branchId: resolvedBranchId } })
      );
    }
  };

  const syncAfterMutation = async (nextCid?: string, nextBid?: string) => {
    await load();
    if (onWorkspaceMutated) await onWorkspaceMutated();
    if (nextCid !== undefined) {
      select(nextCid, nextBid || '');
    }
  };

  const addCompany = async () => {
    if (!isSuper) return setMsg('إضافة الشركات للمالك العام فقط');
    if (!name.trim()) return;
    setMsg('');
    const ref = await addDoc(collection(fs, 'unified_companies'), {
      name: name.trim(),
      maxBranches: Math.max(1, maxB),
      createdBy: userEmail,
    });
    const firstBranch = await addDoc(collection(fs, 'unified_branches'), {
      companyId: ref.id,
      name: 'الفرع الرئيسي',
    });
    setName('');
    await syncAfterMutation(ref.id, firstBranch.id);
  };

  const setLimit = async (c: Company, v: number) => {
    if (!isSuper) return setMsg('حد الفروع يحدده المالك العام فقط');
    setMsg('');
    await updateDoc(doc(fs, 'unified_companies', c.id), { maxBranches: Math.max(1, v) });
    await syncAfterMutation();
  };

  const addBranch = async () => {
    if (!company || !branchName.trim()) return;
    if (!isCompanyAdmin) return setMsg('إضافة الفروع لمدير الشركة فقط');
    if (companyBranches.length >= company.maxBranches) {
      return setMsg(`وصلت حد الفروع (${company.maxBranches}) — المالك العام وحده يرفعه`);
    }
    setMsg('');
    const ref = await addDoc(collection(fs, 'unified_branches'), {
      companyId,
      name: branchName.trim(),
    });
    setBranchName('');
    await syncAfterMutation(companyId, ref.id);
  };

  const addMember = async () => {
    if (!companyId || !memberEmail.trim()) return;
    if (!isCompanyAdmin) return setMsg('إضافة الأعضاء لمدير الشركة فقط');
    setMsg('');
    await addDoc(collection(fs, 'unified_access'), {
      companyId,
      branchId: branchId || null,
      email: memberEmail.trim().toLowerCase(),
      role: memberRole,
    });
    setMemberEmail('');
    await syncAfterMutation();
  };

  const seed = async () => {
    setMsg('');
    const ref = await addDoc(collection(fs, 'unified_companies'), {
      name: 'ركن العمارية',
      maxBranches: 5,
      createdBy: userEmail,
    });
    const b = await addDoc(collection(fs, 'unified_branches'), {
      companyId: ref.id,
      name: 'المدينة المنورة',
    });
    await syncAfterMutation(ref.id, b.id);
  };

  const inp = 'border rounded px-2 py-1.5 text-sm bg-white';
  const btn = 'px-3 py-1.5 rounded bg-sap-primary text-white text-sm font-bold disabled:opacity-50';

  return (
    <div className="h-full overflow-auto p-4 space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black">
          الشركات والفروع{' '}
          {isSuper && <span className="text-xs bg-amber-100 px-2 py-0.5 rounded">مالك عام</span>}
        </h2>
        {workspace && (
          <span className="text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 px-3 py-1 rounded-lg">
            السياق النشط لكل الأقسام: {workspace.companyName}
            {workspace.branchName ? ` — ${workspace.branchName}` : ''}
          </span>
        )}
      </div>

      {msg && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded p-2 text-sm">{msg}</div>
      )}

      {companies.length === 0 && (isSuper || isAdmin) && (
        <button className={btn} onClick={seed}>
          تهيئة: ركن العمارية (حد 5 فروع) + فرع المدينة المنورة
        </button>
      )}

      <div className="flex flex-wrap gap-2 items-center bg-slate-50 border rounded-xl p-3">
        <select
          className={inp}
          value={companyId}
          disabled={!canSwitch}
          onChange={e => select(e.target.value, '')}
        >
          {visibleCompanies.length === 0 && <option value="">لا توجد شركات</option>}
          {visibleCompanies.map(c => (
            <option key={c.id} value={c.id}>
              {c.name} (حد {c.maxBranches})
            </option>
          ))}
        </select>

        <select
          className={inp}
          value={branchId}
          disabled={!canSwitch || permittedBranches.length <= 1}
          onChange={e => select(companyId, e.target.value)}
        >
          {permittedBranches.length === 0 && <option value="">لا توجد فروع</option>}
          {permittedBranches.map(b => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>

        <span className="text-xs text-gray-600 font-semibold">
          الاختيار الحالي يُطبّق تلقائيًا وبنفس السياق على الخزينة والنقاط والأموال والرواتب وجميع الأقسام.
        </span>
      </div>

      {isSuper && (
        <div className="border rounded p-3 space-y-2 bg-white">
          <div className="font-bold text-sm">إضافة شركة (مالك عام فقط)</div>
          <div className="flex gap-2 flex-wrap">
            <input
              className={inp}
              placeholder="اسم الشركة"
              value={name}
              onChange={e => setName(e.target.value)}
            />
            <input
              className={inp + ' w-24'}
              type="number"
              min={1}
              value={maxB}
              onChange={e => setMaxB(+e.target.value)}
            />
            <button className={btn} onClick={addCompany}>
              إضافة
            </button>
          </div>
          {companies.map(c => (
            <div key={c.id} className="flex gap-2 items-center text-sm">
              <span className="font-bold">{c.name}</span>
              <span>حد الفروع:</span>
              <input
                className={inp + ' w-20'}
                type="number"
                min={1}
                defaultValue={c.maxBranches}
                onBlur={e => setLimit(c, +e.target.value)}
              />
              <span className="text-gray-500">
                {branches.filter(b => b.companyId === c.id).length}/{c.maxBranches} فرع
              </span>
            </div>
          ))}
        </div>
      )}

      {company && (
        <div className="border rounded p-3 space-y-2 bg-white">
          <div className="font-bold text-sm">
            فروع {company.name} ({companyBranches.length}/{company.maxBranches})
          </div>
          {companyBranches.map(b => (
            <div key={b.id} className="text-sm flex items-center gap-2">
              <span>• {b.name}</span>
              {b.id === branchId && (
                <span className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold">
                  الفرع النشط
                </span>
              )}
            </div>
          ))}
          {isCompanyAdmin && (
            <div className="flex gap-2 flex-wrap pt-1">
              <input
                className={inp}
                placeholder="اسم الفرع الجديد"
                value={branchName}
                onChange={e => setBranchName(e.target.value)}
              />
              <button className={btn} onClick={addBranch}>
                إضافة فرع
              </button>
            </div>
          )}

          <div className="font-bold text-sm pt-3">الأعضاء</div>
          {access
            .filter(a => a.companyId === companyId)
            .map(a => {
              const scopedBranch = a.branchId
                ? branches.find(b => b.id === a.branchId)?.name || 'فرع محدد'
                : 'كل الفروع';
              return (
                <div key={a.id} className="text-sm flex gap-2 items-center">
                  <span dir="ltr">{a.email}</span>
                  <span className="text-gray-500">
                    {scopedBranch} — {a.role === 'admin' ? 'مدير شركة' : a.role === 'editor' ? 'محرر' : 'مشاهد'}
                  </span>
                  {isCompanyAdmin && (
                    <button
                      className="text-red-600 text-xs"
                      onClick={async () => {
                        await deleteDoc(doc(fs, 'unified_access', a.id));
                        await syncAfterMutation();
                      }}
                    >
                      حذف
                    </button>
                  )}
                </div>
              );
            })}
          {isCompanyAdmin && (
            <div className="flex gap-2 flex-wrap pt-1">
              <input
                className={inp}
                placeholder="بريد أو معرف العضو"
                value={memberEmail}
                onChange={e => setMemberEmail(e.target.value)}
              />
              <select
                className={inp}
                value={memberRole}
                onChange={e => setMemberRole(e.target.value)}
              >
                <option value="admin">مدير شركة</option>
                <option value="editor">محرر</option>
                <option value="viewer">مشاهد</option>
              </select>
              <button className={btn} onClick={addMember}>
                إضافة عضو
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
