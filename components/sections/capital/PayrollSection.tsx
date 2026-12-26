// Payroll (الرواتب والسندات) — Ai-khazena's standalone vouchers view:
// same header + branch selector, then VouchersManager. It reads and writes
// branches/{id}/employees and branches/{id}/salary_vouchers on capitalDb.
// Creating vouchers commits the vouchers and their salary expenses in
// treasury/state in one idempotent transaction (see VouchersManager), then
// syncs the local state through setState so useCapitalBranch's auto-save
// rewrites the same expenses instead of dropping or duplicating them.
import React from 'react';
import { useCapitalBranch } from './useCapitalBranch';
import { BranchPicker, CapitalGate, CapitalOverlays } from './shared';
import { VouchersManager } from './VouchersManager';
import { formatNum } from './types';

import type { WorkspaceSnapshot } from '../../../utils/workspaceContext';

export function PayrollSection({
  userEmail,
  isAdmin,
  workspace,
}: {
  userEmail: string;
  isAdmin?: boolean;
  workspace?: WorkspaceSnapshot | null;
}) {
  const cap = useCapitalBranch(userEmail, { isAdmin, workspace });

  return (
    <div dir="rtl">
      <CapitalGate cap={cap}>
        <div className="bg-[#17365D] text-white py-4 px-6 flex flex-wrap justify-between items-center gap-3 shadow-md rounded-t-2xl print:hidden">
          <div>
            <h2 className="text-lg font-black flex items-center gap-2">
              <span>إدارة السندات وصرف الرواتب</span>
              <span className="text-[10px] bg-gold-500 text-palm-950 px-2 py-0.5 rounded font-bold tracking-wide">Rezora الكبير</span>
            </h2>
            <p className="text-[10px] text-palm-100">قسم مستقل تماماً لإصدار ومعاينة وتوقيع سندات صرف مستحقات الموظفين</p>
          </div>
          <BranchPicker cap={cap} />
        </div>

        <div className="bg-ivory-100 p-4 md:p-8 rounded-b-2xl">
          {cap.error && (
            <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 mb-4 print:hidden">{cap.error}</p>
          )}
          <VouchersManager
            currentBranchId={cap.branchId || ''}
            userProfile={cap.profile || { email: userEmail }}
            state={cap.state}
            setState={cap.setState}
            showToast={cap.showToast}
            formatNum={formatNum}
            companyName={cap.companyName}
            showPrintLogo={cap.showPrintLogo}
            printLogoUrl={cap.printLogoUrl}
            branches={cap.branches}
            onBranchChange={(branchId: string) => cap.setBranchId(branchId)}
          />
        </div>
      </CapitalGate>
      <CapitalOverlays cap={cap} />
    </div>
  );
}
