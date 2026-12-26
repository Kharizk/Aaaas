// Pending funds (الأموال المعلقة) — the pending tab of Ai-khazena's App.tsx
// extracted as a section: same DynamicTable rows, same FundManagerModal,
// same handlers/history bookkeeping, same PendingPrintView. State comes from
// useCapitalBranch (branches/{id}/treasury/state) and auto-saves back there.
import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertCircle, Printer } from 'lucide-react';
import { useCapitalBranch } from './useCapitalBranch';
import { BranchPicker, CapitalGate, CapitalOverlays } from './shared';
import { DynamicTable } from './DynamicTable';
import { FundManagerModal } from './FundManagerModal';
import { PendingPrintView } from './PendingPrintView';
import {
  AppState, ArchivedFund, PendingField, Transaction,
  formatNum, generateId, generateLedgerEntries, sumTransactions,
} from './types';

import type { WorkspaceSnapshot } from '../../../utils/workspaceContext';

export function PendingSection({
  userEmail,
  isAdmin,
  workspace,
}: {
  userEmail: string;
  isAdmin?: boolean;
  workspace?: WorkspaceSnapshot | null;
}) {
  const cap = useCapitalBranch(userEmail, { isAdmin, workspace });
  const { state, setState, showToast } = cap;
  const [managingFund, setManagingFund] = useState<{ item: Transaction; field: PendingField } | null>(null);

  const addTransaction = (field: PendingField) => {
    const newId = generateId();
    setState(prev => ({ ...prev, [field]: [...(prev[field] || []), { id: newId, name: '', amount: 0 }] }));
  };

  const updateTransaction = (field: PendingField, id: string, key: 'name' | 'amount', value: string | number) => {
    setState(prev => {
      const list = prev[field] || [];
      return {
        ...prev,
        [field]: list.map(t => {
          if (t.id === id) {
            if (key === 'amount') {
              const oldVal = Number(t.amount || 0);
              const newVal = Number(value || 0);
              if (oldVal !== newVal) {
                const diff = newVal - oldVal;
                const newHistory = [...(t.history || [])];
                const latestEntry = newHistory[newHistory.length - 1];

                if (latestEntry && latestEntry.note === 'تعديل مباشر من جدول الواجهة الخارجية') {
                  const transitionEffect = latestEntry.type === 'add' ? latestEntry.amount : -latestEntry.amount;
                  const originalBase = oldVal - transitionEffect;
                  const finalDiff = newVal - originalBase;

                  if (finalDiff === 0) {
                    newHistory.pop();
                  } else {
                    latestEntry.amount = Math.abs(finalDiff);
                    latestEntry.type = finalDiff > 0 ? 'add' : 'sub';
                    latestEntry.date = new Date().toLocaleString('ar-EG');
                  }
                } else {
                  newHistory.push({
                    id: generateId(),
                    date: new Date().toLocaleString('ar-EG'),
                    amount: Math.abs(diff),
                    type: diff > 0 ? 'add' : 'sub',
                    note: 'تعديل مباشر من جدول الواجهة الخارجية',
                  });
                }

                return { ...t, amount: newVal, history: newHistory };
              }
            }
            return { ...t, [key]: value };
          }
          return t;
        }),
      };
    });
  };

  const handleReorderTransaction = (field: PendingField, id: string, direction: 'up' | 'down') => {
    setState(prev => {
      const list = [...prev[field]];
      const index = list.findIndex(item => item.id === id);
      if (index < 0) return prev;
      if (direction === 'up' && index > 0) {
        [list[index - 1], list[index]] = [list[index], list[index - 1]];
      } else if (direction === 'down' && index < list.length - 1) {
        [list[index + 1], list[index]] = [list[index], list[index + 1]];
      } else {
        return prev;
      }
      return { ...prev, [field]: list };
    });
  };

  const adjustFundAmount = (field: PendingField, id: string, amountChange: number, actionType: 'add' | 'sub', note?: string, customDate?: string) => {
    setState(prev => ({
      ...prev,
      [field]: prev[field].map(t => {
        if (t.id === id) {
          const newHistory = [...(t.history || [])];
          newHistory.push({
            id: generateId(),
            date: customDate || new Date().toLocaleString('ar-EG'),
            amount: amountChange,
            type: actionType,
            note: note || '',
          });
          return {
            ...t,
            amount: actionType === 'add' ? Number(t.amount) + amountChange : Number(t.amount) - amountChange,
            history: newHistory,
          };
        }
        return t;
      }),
    }));
  };

  const resetFundAmount = (field: PendingField, id: string) => {
    setState(prev => ({
      ...prev,
      [field]: prev[field].map(t => (t.id === id ? { ...t, amount: 0, history: [], isReset: true } : t)),
    }));
  };

  const editFundHistoryEntry = (field: PendingField, fundId: string, entryId: string, newAmount: number, newType: 'add' | 'sub', note?: string, customDate?: string) => {
    setState(prev => ({
      ...prev,
      [field]: prev[field].map(t => {
        if (t.id === fundId && t.history) {
          const entryIndex = t.history.findIndex(h => h.id === entryId);
          if (entryIndex > -1) {
            const oldEntry = t.history[entryIndex];
            const newHistory = [...t.history];
            newHistory[entryIndex] = {
              ...oldEntry,
              amount: newAmount,
              type: newType,
              note: note !== undefined ? note : oldEntry.note,
              date: customDate || oldEntry.date,
            };
            let currentAmount = Number(t.amount);
            if (oldEntry.type === 'add') currentAmount -= oldEntry.amount;
            else if (oldEntry.type === 'sub') currentAmount += oldEntry.amount;
            if (newType === 'add') currentAmount += newAmount;
            else if (newType === 'sub') currentAmount -= newAmount;
            return { ...t, amount: currentAmount, history: newHistory };
          }
        }
        return t;
      }),
    }));
  };

  const deleteFundHistoryEntry = (field: PendingField, fundId: string, entryId: string) => {
    setState(prev => ({
      ...prev,
      [field]: prev[field].map(t => {
        if (t.id === fundId && t.history) {
          const entryIndex = t.history.findIndex(h => h.id === entryId);
          if (entryIndex > -1) {
            const oldEntry = t.history[entryIndex];
            const newHistory = t.history.filter(h => h.id !== entryId);
            let currentAmount = Number(t.amount);
            if (oldEntry.type === 'add') currentAmount -= oldEntry.amount;
            else if (oldEntry.type === 'sub') currentAmount += oldEntry.amount;
            return { ...t, amount: currentAmount, history: newHistory };
          }
        }
        return t;
      }),
    }));
  };

  const removeTransaction = (field: PendingField, id: string) => {
    setState(prev => ({ ...prev, [field]: (prev[field] || []).filter(t => t.id !== id) }));
  };

  const toggleSummary = (field: PendingField, id: string) => {
    setState(prev => ({ ...prev, [field]: (prev[field] || []).map(t => (t.id === id ? { ...t, showInSummary: !t.showInSummary } : t)) }));
  };

  const archivePendingFund = (field: PendingField, id: string) => {
    cap.setConfirmDialog({
      message: 'هل أنت متأكد من تسوية هذا المبلغ ونقله للأرشيف؟',
      onConfirm: () => {
        setState(prev => {
          const item = prev[field].find(t => t.id === id);
          if (!item) return prev;
          const archivedItem: ArchivedFund = {
            ...item,
            type: field === 'pendingFundsOwedToUs' ? 'toUs' : 'byUs',
            dateSettled: prev.date,
          };
          return {
            ...prev,
            [field]: prev[field].filter(t => t.id !== id),
            archivedPendingFunds: [...(prev.archivedPendingFunds || []), archivedItem],
          };
        });
        setManagingFund(null);
        showToast('تم نقل المبلغ للأرشيف بنجاح', 'success');
      },
    });
  };

  const addSavedName = (field: keyof AppState['savedNames'], name: string) => {
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    setState(prev => {
      const list = prev.savedNames[field] || [];
      if (list.includes(trimmed)) return prev;
      return { ...prev, savedNames: { ...prev.savedNames, [field]: [...list, trimmed] } };
    });
  };

  const handlePrintPending = () => {
    setTimeout(() => window.print(), 300);
  };

  const renderTable = (title: string, field: PendingField, colorClass: string) => (
    <DynamicTable
      title={title}
      field={field}
      data={state[field]}
      icon={AlertCircle}
      colorClass={colorClass}
      onAdd={() => addTransaction(field)}
      onUpdate={(id: string, key: string, val: any) => updateTransaction(field, id, key as any, val)}
      onRemove={(id: string) => removeTransaction(field, id)}
      onReorder={(id: string, direction: 'up' | 'down') => handleReorderTransaction(field, id, direction)}
      onToggleSummary={(id: string) => toggleSummary(field, id)}
      onArchive={(id: string) => archivePendingFund(field, id)}
      onManage={(item: Transaction) => setManagingFund({ item, field })}
      sumTransactions={sumTransactions}
      formatNum={formatNum}
      savedNames={state.savedNames?.[field] || []}
      onSaveName={addSavedName}
    />
  );

  return (
    <div dir="rtl">
      <CapitalGate cap={cap}>
        <div className="space-y-6 print:hidden">
          <div className="flex flex-wrap justify-between items-center gap-3 bg-white border border-ivory-300 p-4 rounded-xl shadow-sm">
            <div className="flex items-center gap-2">
              <AlertCircle className="text-gold-500 w-5 h-5 animate-pulse" />
              <div>
                <h3 className="font-bold text-palm-900 text-sm">إدارة الأموال المعلقة</h3>
                <p className="text-xs text-slate-500">تابع المبالغ المستحقة لنا والالتزامات المعلقة للغير بدقة</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <BranchPicker cap={cap} />
              <button
                onClick={handlePrintPending}
                className="flex items-center gap-2 bg-palm-900 hover:bg-palm-800 text-white px-4 py-2 text-xs font-bold rounded-lg shadow-sm transition-all active:scale-95 cursor-pointer"
              >
                <Printer size={14} />
                <span>طباعة كشف الأموال المعلقة</span>
              </button>
            </div>
          </div>
          {cap.error && (
            <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">{cap.error}</p>
          )}
          {renderTable('أموال معلقة لنا (عهدة / فروع / مبيعات متأخرة)', 'pendingFundsOwedToUs', 'gold')}
          {renderTable('أموال معلقة علينا للغير', 'pendingFundsOwedByUs', 'rose')}
        </div>

        <div className="capital-print-area">
        <PendingPrintView
          companyName={cap.companyName}
          pendingOwedToUs={state.pendingFundsOwedToUs}
          pendingOwedByUs={state.pendingFundsOwedByUs}
          formatNum={formatNum}
          printLogoUrl={cap.printLogoUrl}
          showPrintLogo={cap.showPrintLogo}
        />
        </div>

        <AnimatePresence>
          {managingFund && state[managingFund.field].find(f => f.id === managingFund.item.id) && (
            <FundManagerModal
              fund={state[managingFund.field].find(f => f.id === managingFund.item.id)}
              field={managingFund.field}
              ledgerEntries={generateLedgerEntries(state, cap.history)}
              onUpdate={updateTransaction}
              onAdjustFund={adjustFundAmount}
              onResetFund={resetFundAmount}
              onEditHistory={editFundHistoryEntry}
              onDeleteHistory={deleteFundHistoryEntry}
              onArchive={archivePendingFund}
              onClose={() => setManagingFund(null)}
              formatNum={formatNum}
              showToast={showToast}
              companyName={cap.companyName}
            />
          )}
        </AnimatePresence>
      </CapitalGate>
      <CapitalOverlays cap={cap} />
    </div>
  );
}
