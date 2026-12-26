// Attendance (الحضور) — Ai-khazena's AttendanceSheet copied as-is. The
// original sheet is a local print/PDF generator (no Firestore reads or
// writes; layout prefs in localStorage), so the only data wired here is the
// current branch name from capitalDb, like the original defaultBranch prop.
import React from 'react';
import { useCapitalBranch } from './useCapitalBranch';
import { CapitalGate, CapitalOverlays } from './shared';
import { AttendanceSheet } from './AttendanceSheet';

import type { WorkspaceSnapshot } from '../../../utils/workspaceContext';

export function AttendanceSection({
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
        <div className="capital-print-area">
          <AttendanceSheet defaultBranch={workspace?.branchName || cap.branch?.name || null} />
        </div>
      </CapitalGate>
      <CapitalOverlays cap={cap} />
    </div>
  );
}
