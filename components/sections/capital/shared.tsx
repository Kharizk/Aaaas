// Shared chrome for the capital sections: branch picker, loading/error
// states, and the toast + confirm overlays copied from Ai-khazena's App.tsx
// (identity colors adapted to palm/gold/ivory).
import React from 'react';
import { AlertCircle, Building2, CheckCircle2 } from 'lucide-react';
import type { CapitalBranch } from './useCapitalBranch';

export function BranchPicker({ cap }: { cap: CapitalBranch }) {
  if (!cap.canSwitchBranch || cap.branches.length === 0) {
    const label = [cap.unifiedCompanyName, cap.unifiedBranchName || cap.branch?.name]
      .filter(Boolean)
      .join(' — ');
    return (
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-white/15 text-white px-3 py-1.5 rounded-lg border border-white/25">
          <Building2 size={14} className="text-gold-400" />
          <span>{label || 'غير محدد'}</span>
        </span>
        {cap.saving && <span className="text-[11px] text-gold-300 font-bold">جارٍ الحفظ…</span>}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Building2 size={14} className="text-gold-500" />
      <select
        value={cap.branchId || ''}
        onChange={(e) => cap.setBranchId(e.target.value || null)}
        className="bg-white text-palm-900 border border-ivory-300 text-xs rounded-lg px-2.5 py-1.5 outline-none font-bold cursor-pointer shadow-sm min-w-[140px]"
      >
        {cap.branches.map(b => (
          <option key={b.id} value={b.id}>
            {b.companyName ? `${b.companyName} - ${b.name}` : b.name}
          </option>
        ))}
      </select>
      {cap.saving && <span className="text-[11px] text-gold-600 font-bold">جارٍ الحفظ…</span>}
    </div>
  );
}

export function CapitalGate({ cap, children }: { cap: CapitalBranch; children: React.ReactNode }) {
  if (cap.loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[320px] gap-3 text-palm-900" dir="rtl">
        <div className="w-10 h-10 rounded-full border-4 border-palm-100 border-t-palm-800 animate-spin" />
        <p className="text-sm font-bold">جارٍ تحميل بيانات Rezora الكبير…</p>
      </div>
    );
  }
  if (cap.error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[320px] p-8 bg-white rounded-2xl border border-ivory-300 shadow-sm max-w-lg mx-auto my-12" dir="rtl">
        <div className="w-16 h-16 bg-gold-50 rounded-2xl flex items-center justify-center text-gold-600 mb-6">
          <AlertCircle size={32} />
        </div>
        <h3 className="font-black text-palm-900 text-lg mb-2">تعذّر فتح القسم</h3>
        <p className="text-sm text-slate-500 text-center leading-relaxed">{cap.error}</p>
      </div>
    );
  }
  return <>{children}</>;
}

export function CapitalOverlays({ cap }: { cap: CapitalBranch }) {
  const { toast, confirmDialog, setConfirmDialog } = cap;
  return (
    <>
      {/* The unified index.css hides everything in print except shelf labels;
          re-show this section's own print areas (pending report, attendance
          sheet, salary vouchers overlay) without touching global CSS. */}
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .capital-print-area, .capital-print-area *,
        #vouchers-bulk-print-overlay, #vouchers-bulk-print-overlay * { visibility: visible !important; }
        .capital-print-area > div { height: auto !important; overflow: visible !important; }
      }`}</style>
      {toast && (
        <div className={`fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 rounded-full shadow-lg font-bold text-white flex items-center gap-2 max-w-[92vw] text-center print:hidden ${toast.type === 'error' ? 'bg-rose-600' : toast.type === 'warning' ? 'bg-gold-600' : 'bg-palm-800'}`}>
          {toast.type === 'error' || toast.type === 'warning' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          {toast.message}
        </div>
      )}
      {confirmDialog && (
        <div className="fixed inset-0 z-[200] bg-palm-950/40 backdrop-blur-sm flex items-center justify-center p-4 print:hidden" dir="rtl">
          <div className="bg-white border border-ivory-300 shadow-sm w-full max-w-sm overflow-hidden rounded-2xl">
            <div className="p-6 text-center">
              <AlertCircle className="w-12 h-12 text-gold-500 mx-auto mb-4" />
              <p className="text-lg font-bold text-slate-800 mb-2">تأكيد الإجراء</p>
              <p className="text-slate-600 mb-6">{confirmDialog.message}</p>
              <div className="flex gap-3">
                <button
                  onClick={() => { confirmDialog.onConfirm(); setConfirmDialog(null); }}
                  className="flex-1 bg-palm-900 hover:bg-palm-800 text-white font-bold py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  تأكيد
                </button>
                <button
                  onClick={() => setConfirmDialog(null)}
                  className="flex-1 bg-ivory-100 hover:bg-ivory-200 text-palm-900 font-bold py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
