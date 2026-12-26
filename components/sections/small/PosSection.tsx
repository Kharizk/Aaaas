// قسم نقاط البيع: مصفوفة/تسوية النقاط (500/501/502 وكل النقاط النشطة)،
// العجز والزيادة (منفصلان دائمًا)، وسجل التسويات الموحد + التسوية اليدوية.
// المنطق منقول من pos-sales-matrix.js وpos-reconciliation.js وdata.js.
import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteReconciliation, savePosSettlement, saveReconciliation, useSmallData } from './data';
import {
  buildUnifiedRecords, buildVarianceRecords, canonicalizeBranchName,
  computeSafeVarianceState, deriveVarianceFields, formatMoney,
  getDefaultActiveBranchName, getSafePosVarianceState, isLegacyMainBranchName,
  isPosTerminalActive, moneyAdd, moneyRound, moneySub, normalizeCashierKey,
  posCode, todayIso, DEFAULT_POS_LIST, NETWORK_TYPES,
  type MatrixEntry, type NetworkItem, type PosTerminal, type Reconciliation,
} from './model';
import {
  btnGhost, btnGold, btnPrimary, cardCls, DiffBadge, Empty, inputCls, Kpi,
  labelCls, Loading, Money, Notice, SectionHeader, Tabs, tdCls, thCls,
} from './ui';
import type { WorkspaceSnapshot } from '../../../utils/workspaceContext';

type Tab = 'matrix' | 'variance' | 'recs';

interface Draft extends MatrixEntry { zeroConfirmed: boolean }

function emptyDraft(pos: PosTerminal, defaultBranch: string): Draft {
  return {
    grossSales: 0, returns: 0, netSales: 0, networks: 0, networkItems: [],
    expectedCash: 0, actualCash: 0, cashCounted: false, isPendingCount: false,
    diff: 0, deductionAmount: 0, surplusAmount: 0,
    manualDeduction: false, manualSurplus: false,
    cashierName: pos.cashier || '', cashierExplicitlyCleared: false, varianceNote: '',
    parentBranch: pos.branch && !isLegacyMainBranchName(pos.branch) ? pos.branch : defaultBranch,
    branchId: pos.branchId || '', isSettled: false, settledTime: '', settledAt: '', settledDate: '',
    zeroConfirmed: false,
  };
}

// handleMatrixInput حرفيًا: صافي = max(0, إجمالي-مرتجع)، متوقع = max(0, صافي-شبكات)،
// بانتظار العد عند متوقع>0 وفعلي=0 دون تأكيد صفر، وخصم/زيادة تلقائيان ما لم يُعدَّلا يدويًا.
function recompute(d: Draft): Draft {
  const gross = moneyRound(d.grossSales || 0);
  const returns = moneyRound(d.returns || 0);
  const networks = moneyRound(d.networks || 0);
  const actualCash = moneyRound(d.actualCash || 0);
  const netSales = Math.max(0, moneySub(gross, returns));
  const expectedCash = Math.max(0, moneySub(netSales, networks));
  const explicitZeroConfirmed = d.zeroConfirmed;
  const cashCounted = actualCash > 0.009 || expectedCash <= 0.009 || explicitZeroConfirmed;
  const isPendingCount = expectedCash > 0.009 && actualCash <= 0.009 && !explicitZeroConfirmed;
  const diff = isPendingCount ? 0 : moneySub(actualCash, expectedCash);
  return {
    ...d, grossSales: gross, returns, networks, actualCash, netSales, expectedCash,
    cashCounted, isPendingCount, diff,
    deductionAmount: d.manualDeduction ? d.deductionAmount
      : (!isPendingCount && diff < -0.009 ? moneyRound(Math.abs(diff)) : 0),
    surplusAmount: d.manualSurplus ? d.surplusAmount
      : (!isPendingCount && diff > 0.009 ? moneyRound(diff) : 0),
  };
}

function draftFromSaved(pos: PosTerminal, saved: Record<string, unknown> | undefined, defaultBranch: string): Draft {
  const base = emptyDraft(pos, defaultBranch);
  if (!saved) return base;
  const safe = getSafePosVarianceState(saved);
  const varFields = deriveVarianceFields({ ...saved, ...safe }, pos.cashier || '');
  return recompute({
    ...base,
    ...(saved as Partial<MatrixEntry>),
    grossSales: safe.grossSales, returns: safe.returns, netSales: safe.netSales,
    networks: safe.networks, expectedCash: safe.expectedCash, actualCash: safe.actualCash,
    networkItems: Array.isArray(saved.networkItems) ? (saved.networkItems as NetworkItem[]) : [],
    deductionAmount: varFields.deductionAmount, surplusAmount: varFields.surplusAmount,
    manualDeduction: varFields.manualDeduction, manualSurplus: varFields.manualSurplus,
    cashierName: varFields.cashierName, varianceNote: varFields.varianceNote,
    cashierExplicitlyCleared: Boolean(saved.cashierExplicitlyCleared),
    parentBranch: String(saved.parentBranch || base.parentBranch),
    branchId: String(saved.branchId || base.branchId),
    isSettled: Boolean(saved.isSettled),
    settledTime: String(saved.settledTime || ''),
    settledAt: String(saved.settledAt || ''),
    settledDate: String(saved.settledDate || ''),
    zeroConfirmed: safe.cashCounted && safe.actualCash <= 0.009 && saved.cashCounted === true,
  });
}

export function PosSection({
  userEmail,
  userId,
  isAdmin,
  workspace,
}: {
  userEmail: string;
  userId?: string;
  isAdmin?: boolean;
  workspace?: WorkspaceSnapshot | null;
}) {
  const data = useSmallData(userEmail, { userId, isAdmin });
  const [tab, setTab] = useState<Tab>('matrix');
  const [date, setDate] = useState(todayIso());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [savingId, setSavingId] = useState('');
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [openNetworkId, setOpenNetworkId] = useState('');
  const initializedFor = useRef('');

  const defaultBranch =
    workspace?.branchName || getDefaultActiveBranchName(data.branches, data.settings);
  const activePos = useMemo(() => {
    const list = data.posList.length > 0 ? data.posList : DEFAULT_POS_LIST;
    return list
      .filter((p) => isPosTerminalActive(p, list, data.branches))
      .sort((a, b) => (parseInt(posCode(a), 10) || 9999) - (parseInt(posCode(b), 10) || 9999) || a.name.localeCompare(b.name, 'ar'));
  }, [data.posList, data.branches]);

  const initKey = `${date}__${workspace?.companyId || ''}__${workspace?.branchId || ''}`;

  // تهيئة مسودات اليوم من المصفوفة، وإلا من سجل مبيعات النقطة، وإلا فارغة
  useEffect(() => {
    if (data.loading || initializedFor.current === initKey) return;
    initializedFor.current = initKey;
    const next: Record<string, Draft> = {};
    activePos.forEach((pos) => {
      const saved = data.matrix[date]?.[pos.id];
      if (saved) {
        next[pos.id] = draftFromSaved(pos, saved, defaultBranch);
        return;
      }
      const sale = data.sales.find((s) => s.date === date &&
        ((s.posId && String(s.posId) === String(pos.id)) ||
          canonicalizeBranchName(s.branch) === canonicalizeBranchName(pos.name)));
      if (sale) {
        next[pos.id] = draftFromSaved(pos, {
          grossSales: sale.grossSales ?? sale.amount, returns: sale.returns || 0,
          netSales: sale.netSales ?? sale.amount, networks: sale.networkSales ?? sale.networks ?? 0,
          networkItems: sale.networkItems || [], expectedCash: sale.expectedCash,
          actualCash: sale.actualCash ?? 0, cashCounted: sale.cashCounted,
          diff: sale.diff, deductionAmount: sale.deductionAmount, surplusAmount: sale.surplusAmount,
          cashierName: sale.cashierName || '', varianceNote: sale.varianceNote || '',
          parentBranch: sale.parentBranch || '', branchId: sale.branchId || '',
          isSettled: sale.isSettled, settledTime: sale.settledTime || '', settledAt: sale.settledAt || '',
        }, defaultBranch);
      } else {
        next[pos.id] = emptyDraft(pos, defaultBranch);
      }
    });
    setDrafts(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.loading, date, activePos.length]);

  const patchDraft = (posId: string, patch: Partial<Draft>) => {
    setDrafts((prev) => {
      const cur = prev[posId];
      if (!cur) return prev;
      return { ...prev, [posId]: recompute({ ...cur, ...patch }) };
    });
  };

  const totals = useMemo(() => {
    let gross = 0, net = 0, networks = 0, expected = 0, cash = 0, ded = 0, sur = 0, pending = 0;
    activePos.forEach((pos) => {
      const d = drafts[pos.id];
      if (!d) return;
      gross = moneyAdd(gross, d.grossSales); net = moneyAdd(net, d.netSales);
      networks = moneyAdd(networks, d.networks); expected = moneyAdd(expected, d.expectedCash);
      cash = moneyAdd(cash, d.actualCash);
      // العجز والزيادة منفصلان — لا مقاصة أبدًا
      ded = moneyAdd(ded, d.deductionAmount); sur = moneyAdd(sur, d.surplusAmount);
      if (d.isPendingCount) pending++;
    });
    return { gross, net, networks, expected, cash, ded, sur, pending };
  }, [drafts, activePos]);

  async function saveOne(pos: PosTerminal) {
    const d = drafts[pos.id];
    if (!d || savingId) return;
    if (!d.isSettled && d.grossSales <= 0 && d.returns <= 0 && d.networks <= 0 &&
        d.actualCash <= 0 && d.deductionAmount <= 0 && d.surplusAmount <= 0) {
      const proceed = window.confirm(
        `نقطة البيع "${pos.name}" لا تحتوي على مبالغ مدخلة (0.00 ر.س). هل تريد حفظ تسوية صفرية أم التراجع لإدخال المبالغ؟`);
      if (!proceed) return;
    }
    setSavingId(pos.id);
    setMsg(null);
    try {
      const { zeroConfirmed: _z, ...entry } = d;
      await savePosSettlement({ uid: data.uid, date, pos, entry, branches: data.branches, settings: data.settings });
      initializedFor.current = '';
      setDrafts((prev) => ({ ...prev, [pos.id]: { ...d, isSettled: true } }));
      setMsg({
        kind: 'success',
        text: d.isPendingCount
          ? `تم حفظ تسوية (${pos.name}) بحالة بانتظار عدّ الكاش دون احتساب عجز وهمي`
          : `تم حفظ تسوية (${pos.name}) واعتماد المبيعات والخصم والزيادة بنجاح`,
      });
    } catch (err) {
      setMsg({ kind: 'error', text: `تعذر حفظ تسوية نقطة البيع: ${err instanceof Error ? err.message : ''}` });
    } finally {
      setSavingId('');
    }
  }

  if (data.loading) return <Loading text="جارٍ تحميل نقاط البيع والتسويات…" />;

  return (
    <div dir="rtl">
      <SectionHeader
        title="نقاط البيع والتسوية"
        subtitle={`${workspace?.companyName ? `${workspace.companyName} — ` : ''}${defaultBranch} · مصفوفة المبيعات اليومية والعجز والزيادة`}
      >
        <div className="flex items-center gap-2">
          <input type="date" className={`${inputCls} w-auto`} value={date}
            onChange={(e) => { initializedFor.current = ''; setDate(e.target.value); }} />
          <button type="button" className={btnGhost} onClick={() => { initializedFor.current = ''; setDate(todayIso()); }}>اليوم</button>
        </div>
      </SectionHeader>

      {data.error ? <Notice kind="error">{data.error}</Notice> : null}
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}

      <Tabs<Tab>
        tabs={[
          { id: 'matrix', label: 'مصفوفة وتسوية النقاط' },
          { id: 'variance', label: 'العجز والزيادة' },
          { id: 'recs', label: 'سجل التسويات' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'matrix' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <Kpi label="إجمالي مبيعات اليوم" value={`${formatMoney(totals.gross)} ر.س`} />
            <Kpi label="الصافي بعد المرتجع" value={`${formatMoney(totals.net)} ر.س`} />
            <Kpi label="الشبكات" value={`${formatMoney(totals.networks)} ر.س`} accent="gold" />
            <Kpi label="الكاش المتوقع / الفعلي" value={`${formatMoney(totals.expected)} / ${formatMoney(totals.cash)}`} />
            <Kpi label="إجمالي العجز (منفصل)" value={`${formatMoney(totals.ded)} ر.س`} accent="gold" />
            <Kpi label="إجمالي الزيادة (منفصلة)" value={`${formatMoney(totals.sur)} ر.س`} />
            <Kpi label="بانتظار العد" value={`${totals.pending} نقطة`} accent="gold" />
            <Kpi label="نقاط نشطة" value={`${activePos.length}`} />
          </div>

          {activePos.length === 0 ? <Empty text="لا توجد نقاط بيع نشطة" /> : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {activePos.map((pos) => {
                const d = drafts[pos.id] || emptyDraft(pos, defaultBranch);
                const cashierNames = Array.from(new Set([
                  ...(pos.cashier ? [pos.cashier] : []),
                  ...data.cashiers.filter((c) => !c.archived).map((c) => c.name),
                  ...(d.cashierName ? [d.cashierName] : []),
                ]));
                return (
                  <section key={pos.id} className={`${cardCls} p-4 sm:p-5`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div>
                        <h2 className="font-display text-lg font-extrabold text-[#17365D]">
                          {pos.name} {posCode(pos) ? <span className="text-[#2E75B6]">· {posCode(pos)}</span> : null}
                        </h2>
                        <p className="text-xs text-[#4A5B6A]">{d.parentBranch || defaultBranch}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <DiffBadge diff={d.diff} pending={d.isPendingCount} />
                        {d.isSettled
                          ? <span className="text-xs font-bold text-[#17365D] bg-[#E4EBF2] border border-[#17365D]/20 rounded-lg px-2.5 py-1">✓ محفوظ {d.settledTime}</span>
                          : <span className="text-xs font-bold text-[#245A8C] bg-[#DCEBF7] border border-[#2E75B6]/40 rounded-lg px-2.5 py-1">غير محفوظ</span>}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="col-span-2 sm:col-span-3">
                        <label className={labelCls}>الكاشير</label>
                        <div className="flex gap-2">
                          <select className={inputCls} value={cashierNames.includes(d.cashierName) ? d.cashierName : '__CUSTOM__'}
                            onChange={(e) => {
                              if (e.target.value === '__CUSTOM__') return;
                              patchDraft(pos.id, {
                                cashierName: e.target.value,
                                cashierExplicitlyCleared: e.target.value === '',
                              });
                            }}>
                            <option value="">غير محدد</option>
                            {cashierNames.map((n) => <option key={n} value={n}>{n}</option>)}
                            <option value="__CUSTOM__">كاشير آخر (اكتب الاسم)…</option>
                          </select>
                          <input className={inputCls} placeholder="اسم كاشير بديل اليوم"
                            value={cashierNames.includes(d.cashierName) ? '' : d.cashierName}
                            onChange={(e) => patchDraft(pos.id, {
                              cashierName: e.target.value.slice(0, 150),
                              cashierExplicitlyCleared: e.target.value.trim() === '',
                            })} />
                        </div>
                      </div>
                      <NumField label="إجمالي المبيعات" value={d.grossSales}
                        onChange={(v) => patchDraft(pos.id, { grossSales: v })} />
                      <NumField label="المرتجع" value={d.returns}
                        onChange={(v) => patchDraft(pos.id, { returns: v })} />
                      <div>
                        <label className={labelCls}>الصافي</label>
                        <div className="min-h-[42px] px-3 py-2 rounded-xl bg-[#F2F5F8] border border-[#C9D3DD] text-sm font-bold text-[#17365D] tabular-nums">
                          {formatMoney(d.netSales)}
                        </div>
                      </div>
                      <NumField label="الشبكات" value={d.networks}
                        onChange={(v) => patchDraft(pos.id, { networks: v })} />
                      <div>
                        <label className={labelCls}>الكاش المتوقع</label>
                        <div className="min-h-[42px] px-3 py-2 rounded-xl bg-[#F2F5F8] border border-[#C9D3DD] text-sm font-bold text-[#17365D] tabular-nums">
                          {formatMoney(d.expectedCash)}
                        </div>
                      </div>
                      <NumField label="الكاش الفعلي المسلم" value={d.actualCash}
                        onChange={(v) => patchDraft(pos.id, { actualCash: v })} />
                      {d.expectedCash > 0.009 && d.actualCash <= 0.009 ? (
                        <label className="col-span-2 sm:col-span-3 flex items-center gap-2 text-xs font-semibold text-[#245A8C] cursor-pointer">
                          <input type="checkbox" className="w-4 h-4 accent-[#17365D]" checked={d.zeroConfirmed}
                            onChange={(e) => patchDraft(pos.id, { zeroConfirmed: e.target.checked })} />
                          تأكيد أن الكاش الفعلي صفر فعلًا (تم العد) — بدون التأكيد تبقى «بانتظار العد» وليست عجزًا
                        </label>
                      ) : null}
                      <NumField label="العجز / الخصم" value={d.deductionAmount}
                        onChange={(v) => patchDraft(pos.id, { deductionAmount: Math.max(0, v), manualDeduction: true })} />
                      <NumField label="الزيادة" value={d.surplusAmount}
                        onChange={(v) => patchDraft(pos.id, { surplusAmount: Math.max(0, v), manualSurplus: true })} />
                      <div>
                        <label className={labelCls}>ملاحظة الفرق</label>
                        <input className={inputCls} value={d.varianceNote} maxLength={500}
                          onChange={(e) => patchDraft(pos.id, { varianceNote: e.target.value.slice(0, 500) })} />
                      </div>
                    </div>

                    <div className="mt-3">
                      <button type="button" className={btnGhost}
                        onClick={() => setOpenNetworkId(openNetworkId === pos.id ? '' : pos.id)}>
                        تفصيل الشبكات ({d.networkItems.length})
                      </button>
                      {openNetworkId === pos.id && (
                        <NetworkEditor
                          items={d.networkItems}
                          onChange={(items) => {
                            const sum = items.reduce((acc, it) => moneyAdd(acc, it.amount || 0), 0);
                            patchDraft(pos.id, { networkItems: items, networks: sum });
                          }}
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-3 mt-4 pt-4 border-t border-[#E9EDF1]">
                      <span className="text-xs text-[#4A5B6A] font-medium">
                        {d.isPendingCount ? 'الكاش بانتظار العد — لا عجز محتسب' : `الفرق: ${formatMoney(d.diff)} ر.س`}
                      </span>
                      <button type="button" className={d.isSettled ? btnGold : btnPrimary}
                        disabled={savingId === pos.id} onClick={() => saveOne(pos)}>
                        {savingId === pos.id ? 'جارٍ الحفظ…' : d.isSettled ? '✓ إعادة حفظ التسوية' : 'حفظ تسوية النقطة'}
                      </button>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'variance' && <VarianceTab data={data} activePos={activePos} />}
      {tab === 'recs' && (
        <RecsTab data={data} activePos={activePos} defaultBranch={defaultBranch}
          onMsg={(kind, text) => setMsg({ kind, text })} />
      )}
    </div>
  );
}

function NumField({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls}
        value={value > 0 ? value : ''} placeholder="0.00"
        onChange={(e) => onChange(parseFloat(e.target.value) || 0)} />
    </div>
  );
}

function NetworkEditor({ items, onChange }: { items: NetworkItem[]; onChange: (items: NetworkItem[]) => void }) {
  const rows = items.length > 0 ? items : [{ type: 'شبكة مدى', amount: 0 }];
  return (
    <div className="mt-3 space-y-2 rounded-xl bg-[#F2F5F8] border border-[#C9D3DD] p-3">
      {rows.map((it, i) => (
        <div key={i} className="flex gap-2">
          <select className={inputCls} value={it.type}
            onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, type: e.target.value } : r)))}>
            {NETWORK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            {!NETWORK_TYPES.includes(it.type as typeof NETWORK_TYPES[number]) && it.type
              ? <option value={it.type}>{it.type}</option> : null}
          </select>
          <input type="number" inputMode="decimal" step="0.01" min="0" className={inputCls}
            value={it.amount > 0 ? it.amount : ''} placeholder="0.00"
            onChange={(e) => onChange(rows.map((r, j) => (j === i ? { ...r, amount: moneyRound(parseFloat(e.target.value) || 0) } : r)))} />
          <button type="button" className={btnGhost}
            onClick={() => onChange(rows.filter((_, j) => j !== i))}>حذف</button>
        </div>
      ))}
      <button type="button" className={btnGhost}
        onClick={() => onChange([...rows, { type: 'شبكة مدى', amount: 0 }])}>
        + إضافة مبلغ شبكة
      </button>
      <p className="text-xs text-[#4A5B6A]">مجموع التفصيل يصبح إجمالي الشبكات تلقائيًا.</p>
    </div>
  );
}

// ---------- العجز والزيادة: تراكمي لكل كاشير، العجز والزيادة منفصلان دائمًا ----------
function VarianceTab({ data, activePos }: { data: ReturnType<typeof useSmallData>; activePos: PosTerminal[] }) {
  const [posFilter, setPosFilter] = useState('all');
  const [cashierFilter, setCashierFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');

  const all = useMemo(
    () => buildVarianceRecords(data.matrix, data.sales, data.posList.length ? data.posList : DEFAULT_POS_LIST, data.branches, data.settings),
    [data.matrix, data.sales, data.posList, data.branches, data.settings]);

  const cashierNames = useMemo(() => {
    const map = new Map<string, string>();
    all.forEach((r) => {
      const clean = String(r.cashierName || '').trim();
      if (clean && !map.has(normalizeCashierKey(clean))) map.set(normalizeCashierKey(clean), clean);
    });
    data.cashiers.forEach((c) => {
      if (c.name && !map.has(normalizeCashierKey(c.name))) map.set(normalizeCashierKey(c.name), c.name);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [all, data.cashiers]);

  const records = useMemo(() => all.filter((r) => {
    if (posFilter !== 'all' && r.posId !== posFilter && r.posName !== posFilter) return false;
    if (cashierFilter !== 'all' && normalizeCashierKey(r.cashierName) !== normalizeCashierKey(cashierFilter)) return false;
    if (from && r.date < from) return false;
    if (to && r.date > to) return false;
    if (typeFilter === 'deduction' && r.deductionAmount <= 0.009) return false;
    if (typeFilter === 'surplus' && r.surplusAmount <= 0.009) return false;
    if (typeFilter === 'pending' && !r.isPendingCount) return false;
    if (typeFilter === 'balanced' && (r.deductionAmount > 0.009 || r.surplusAmount > 0.009 || Math.abs(r.diff) > 0.009 || r.isPendingCount)) return false;
    if (search) {
      const hay = `${r.cashierName} ${r.varianceNote} ${r.posName} ${r.branch}`.toLowerCase();
      if (!hay.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  }), [all, posFilter, cashierFilter, from, to, typeFilter, search]);

  const summary = useMemo(() => {
    let totalDeduction = 0, totalSurplus = 0, pending = 0;
    const map = new Map<string, {
      cashierName: string; posName: string; recordsCount: number;
      totalDeduction: number; totalSurplus: number;
      latestCumDeduction: number; latestCumSurplus: number;
    }>();
    records.forEach((r) => {
      totalDeduction = moneyAdd(totalDeduction, r.deductionAmount);
      totalSurplus = moneyAdd(totalSurplus, r.surplusAmount);
      if (r.isPendingCount) pending++;
      if (!map.has(r.ownerKey)) {
        map.set(r.ownerKey, {
          cashierName: r.cashierName || '', posName: r.cashierName ? r.cashierName : r.posName,
          recordsCount: 0, totalDeduction: 0, totalSurplus: 0,
          latestCumDeduction: moneyRound(r.cumulativeDeduction || 0),
          latestCumSurplus: moneyRound(r.cumulativeSurplus || 0),
        });
      }
      const s = map.get(r.ownerKey)!;
      s.recordsCount++;
      s.totalDeduction = moneyAdd(s.totalDeduction, r.deductionAmount);
      s.totalSurplus = moneyAdd(s.totalSurplus, r.surplusAmount);
    });
    const rows = Array.from(map.values()).sort((a, b) =>
      b.totalDeduction - a.totalDeduction || b.totalSurplus - a.totalSurplus);
    return { totalDeduction, totalSurplus, pending, rows };
  }, [records]);

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Kpi label="إجمالي العجز (لا يُقاصّ)" value={`${formatMoney(summary.totalDeduction)} ر.س`} accent="gold" />
        <Kpi label="إجمالي الزيادة (لا تُقاصّ)" value={`${formatMoney(summary.totalSurplus)} ر.س`} />
        <Kpi label="سجلات بانتظار العد" value={`${summary.pending}`} accent="gold" />
        <Kpi label="عدد السجلات" value={`${records.length}`} />
      </div>

      <div className={`${cardCls} p-4 mb-5 grid grid-cols-2 lg:grid-cols-6 gap-3`}>
        <div>
          <label className={labelCls}>النقطة</label>
          <select className={inputCls} value={posFilter} onChange={(e) => setPosFilter(e.target.value)}>
            <option value="all">كل النقاط</option>
            {activePos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>الكاشير</label>
          <select className={inputCls} value={cashierFilter} onChange={(e) => setCashierFilter(e.target.value)}>
            <option value="all">كل الكاشير</option>
            {cashierNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>النوع</label>
          <select className={inputCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">الكل</option>
            <option value="deduction">عجز فقط</option>
            <option value="surplus">زيادة فقط</option>
            <option value="pending">بانتظار العد</option>
            <option value="balanced">متطابق</option>
          </select>
        </div>
        <div><label className={labelCls}>من تاريخ</label>
          <input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div><label className={labelCls}>إلى تاريخ</label>
          <input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div><label className={labelCls}>بحث</label>
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="كاشير / ملاحظة" /></div>
      </div>

      {summary.rows.length > 0 && (
        <div className={`${cardCls} mb-5 overflow-x-auto`}>
          <h3 className="font-display font-extrabold text-[#17365D] px-4 pt-4">ملخص كل كاشير — العجز والزيادة منفصلان</h3>
          <table className="w-full min-w-[720px]">
            <thead><tr className="border-b border-[#E2E8F0]">
              <th className={thCls}>الكاشير / النقطة</th><th className={thCls}>سجلات</th>
              <th className={thCls}>عجز الفترة</th><th className={thCls}>زيادة الفترة</th>
              <th className={thCls}>العجز التراكمي</th><th className={thCls}>الزيادة التراكمية</th>
            </tr></thead>
            <tbody>
              {summary.rows.map((s, i) => (
                <tr key={i} className="border-b border-[#E9EDF1] last:border-0">
                  <td className={`${tdCls} font-bold text-[#17365D]`}>{s.posName}</td>
                  <td className={tdCls}>{s.recordsCount}</td>
                  <td className={`${tdCls} font-bold text-[#245A8C]`}><Money value={s.totalDeduction} /></td>
                  <td className={`${tdCls} font-bold text-[#17365D]`}><Money value={s.totalSurplus} /></td>
                  <td className={`${tdCls} font-bold text-[#245A8C]`}><Money value={s.latestCumDeduction} /></td>
                  <td className={`${tdCls} font-bold text-[#17365D]`}><Money value={s.latestCumSurplus} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className={`${cardCls} overflow-x-auto`}>
        {records.length === 0 ? <Empty text="لا توجد سجلات عجز/زيادة مطابقة" /> : (
          <table className="w-full min-w-[980px]">
            <thead><tr className="border-b border-[#E2E8F0] bg-[#F2F5F8]">
              <th className={thCls}>التاريخ</th><th className={thCls}>النقطة</th><th className={thCls}>الكاشير</th>
              <th className={thCls}>إجمالي</th><th className={thCls}>شبكات</th><th className={thCls}>متوقع</th>
              <th className={thCls}>فعلي</th><th className={thCls}>الفرق</th>
              <th className={thCls}>عجز اليوم</th><th className={thCls}>زيادة اليوم</th>
              <th className={thCls}>عجز تراكمي</th><th className={thCls}>زيادة تراكمية</th><th className={thCls}>ملاحظة</th>
            </tr></thead>
            <tbody>
              {records.map((r, i) => (
                <tr key={`${r.date}_${r.posId}_${i}`} className="border-b border-[#E9EDF1] last:border-0 hover:bg-[#F2F5F8]/70">
                  <td className={tdCls}>{r.date}</td>
                  <td className={`${tdCls} font-semibold`}>{r.posName}</td>
                  <td className={tdCls}>{r.cashierName || '—'}</td>
                  <td className={tdCls}><Money value={r.grossSales} /></td>
                  <td className={tdCls}><Money value={r.networks} /></td>
                  <td className={tdCls}><Money value={r.expectedCash} /></td>
                  <td className={tdCls}>{r.isPendingCount ? 'بانتظار العد' : <Money value={r.actualCash} />}</td>
                  <td className={tdCls}><DiffBadge diff={r.diff} pending={r.isPendingCount} /></td>
                  <td className={`${tdCls} font-bold text-[#245A8C]`}><Money value={r.deductionAmount} /></td>
                  <td className={`${tdCls} font-bold text-[#17365D]`}><Money value={r.surplusAmount} /></td>
                  <td className={tdCls}><Money value={r.cumulativeDeduction} /></td>
                  <td className={tdCls}><Money value={r.cumulativeSurplus} /></td>
                  <td className={`${tdCls} whitespace-normal min-w-[120px]`}>{r.varianceNote || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

// ---------- سجل التسويات الموحد + تسوية يدوية (pos-reconciliation.js) ----------
function RecsTab({ data, activePos, defaultBranch, onMsg }: {
  data: ReturnType<typeof useSmallData>;
  activePos: PosTerminal[];
  defaultBranch: string;
  onMsg: (kind: 'error' | 'success', text: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState({
    date: todayIso(), posId: '', cashierId: '', sales: 0, returns: 0,
    mada: 0, visa: 0, cashHanded: 0, zeroConfirmed: false, notes: '',
  });
  const [saving, setSaving] = useState(false);

  const unified = useMemo(
    () => buildUnifiedRecords(data.sales, data.matrix, data.reconciliations,
      data.posList.length ? data.posList : DEFAULT_POS_LIST, data.branches, data.settings),
    [data.sales, data.matrix, data.reconciliations, data.posList, data.branches, data.settings]);

  const filtered = unified.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${r.date} ${r.branch} ${r.posName} ${r.cashier} ${r.notes}`.toLowerCase().includes(q);
  });
  const totalSalesSum = filtered.reduce((acc, r) => moneyAdd(acc, r.totalSales), 0);
  const pendingCount = filtered.filter((r) => r.pendingCount).length;

  // calculateRec حرفيًا: إجمالي = مبيعات-مرتجع، شبكات = مدى+فيزا، صافي كاش = إجمالي-شبكات
  const totalSales = moneySub(moneyRound(form.sales), moneyRound(form.returns));
  const totalNetwork = moneyAdd(moneyRound(form.mada), moneyRound(form.visa));
  const netSales = moneySub(totalSales, totalNetwork);
  const cashCounted = form.cashHanded > 0 || (netSales > 0.009 && form.cashHanded === 0 && form.zeroConfirmed);
  const variance = computeSafeVarianceState({
    expectedCash: netSales, actualCash: moneyRound(form.cashHanded), cashCounted,
  });

  function openForm(rec?: Reconciliation) {
    if (rec) {
      setEditingId(rec.id);
      setForm({
        date: rec.date, posId: rec.posId, cashierId: rec.cashierId || '',
        sales: rec.sales || 0, returns: rec.returns || 0,
        mada: rec.madaSales || 0, visa: rec.visaSales || 0,
        cashHanded: rec.cashHandedOver || 0,
        zeroConfirmed: rec.cashCounted === true && (rec.cashHandedOver || 0) === 0,
        notes: rec.notes || '',
      });
    } else {
      setEditingId('');
      setForm({
        date: todayIso(), posId: activePos[0]?.id || '', cashierId: '',
        sales: 0, returns: 0, mada: 0, visa: 0, cashHanded: 0, zeroConfirmed: false, notes: '',
      });
    }
    setShowForm(true);
  }

  async function submit() {
    const pos = activePos.find((p) => String(p.id) === String(form.posId));
    if (!pos) { onMsg('error', 'يرجى اختيار نقطة بيع نشطة'); return; }
    const id = editingId || `rec_${Date.now()}`;
    const duplicate = unified.find((r) =>
      String(r.id) !== String(id) && String(r.manualRecId || '') !== String(id) && String(r.date) === form.date &&
      (String(r.posId) === String(form.posId) ||
        (posCode(pos) && (r.posCode || (r.posName.match(/\d+/) || [''])[0]) === posCode(pos))));
    if (duplicate && !window.confirm(
      `يوجد سجل سابق لنقطة "${pos.name}" بتاريخ ${form.date} بإجمالي ${formatMoney(duplicate.totalSales || 0)} ر.س. هل تريد المتابعة وحفظ تسوية إضافية؟`)) {
      return;
    }
    const cashier = data.cashiers.find((c) => String(c.id) === String(form.cashierId));
    const branchName = pos.branch && !isLegacyMainBranchName(pos.branch) ? pos.branch : defaultBranch;
    const branchMatch = data.branches.find((b) => canonicalizeBranchName(b.name) === canonicalizeBranchName(branchName));
    setSaving(true);
    try {
      await saveReconciliation({
        uid: data.uid, defaultBranch,
        rec: {
          id, date: form.date, branch: branchName,
          branchId: pos.branchId || (branchMatch ? branchMatch.id : ''),
          posId: form.posId, posName: pos.name,
          cashierId: form.cashierId,
          cashier: cashier ? cashier.name : (pos.cashier || 'غير محدد'),
          sales: moneyRound(form.sales), returns: moneyRound(form.returns),
          madaSales: moneyRound(form.mada), visaSales: moneyRound(form.visa),
          networkSales: totalNetwork, cashHandedOver: moneyRound(form.cashHanded),
          cashCounted, totalSales, netSales,
          difference: variance.diff, type: variance.type, notes: form.notes.trim(),
        },
      });
      onMsg('success', variance.pendingCount
        ? 'تم حفظ التسوية بحالة (بانتظار عدّ الكاش) دون احتساب عجز وهمي'
        : 'تم حفظ التسوية بنجاح');
      setShowForm(false);
    } catch (err) {
      onMsg('error', `فشل حفظ التسوية: ${err instanceof Error ? err.message : ''}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove(rec: Reconciliation) {
    if (!window.confirm('هل أنت متأكد من حذف هذه التسوية اليدوية؟')) return;
    try {
      await deleteReconciliation(rec);
      onMsg('success', 'تم حذف التسوية اليدوية');
    } catch (err) {
      onMsg('error', `فشل حذف التسوية: ${err instanceof Error ? err.message : ''}`);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm font-semibold text-[#17365D]">
          {filtered.length} سجل · إجمالي {formatMoney(totalSalesSum)} ر.س
          {pendingCount > 0 ? ` · ⏳ ${pendingCount} بانتظار العد` : ''}
        </p>
        <div className="flex gap-2">
          <input className={`${inputCls} w-56`} placeholder="بحث…" value={search}
            onChange={(e) => setSearch(e.target.value)} />
          <button type="button" className={btnPrimary} onClick={() => openForm()}>+ تسوية يدوية</button>
        </div>
      </div>

      {showForm && (
        <section className={`${cardCls} p-4 sm:p-5 mb-5`}>
          <h3 className="font-display font-extrabold text-[#17365D] mb-4">
            {editingId ? 'تعديل تسوية يدوية' : 'تسوية يدوية جديدة'}
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div><label className={labelCls}>التاريخ</label>
              <input type="date" className={inputCls} value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
            <div><label className={labelCls}>نقطة البيع</label>
              <select className={inputCls} value={form.posId}
                onChange={(e) => setForm({ ...form, posId: e.target.value })}>
                {activePos.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.branch || defaultBranch}</option>)}
              </select></div>
            <div><label className={labelCls}>الكاشير</label>
              <select className={inputCls} value={form.cashierId}
                onChange={(e) => setForm({ ...form, cashierId: e.target.value })}>
                <option value="">غير محدد</option>
                {data.cashiers.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select></div>
            <NumField label="المبيعات" value={form.sales} onChange={(v) => setForm({ ...form, sales: v })} />
            <NumField label="المرتجع" value={form.returns} onChange={(v) => setForm({ ...form, returns: v })} />
            <NumField label="مدى" value={form.mada} onChange={(v) => setForm({ ...form, mada: v })} />
            <NumField label="فيزا" value={form.visa} onChange={(v) => setForm({ ...form, visa: v })} />
            <NumField label="الكاش المسلم" value={form.cashHanded} onChange={(v) => setForm({ ...form, cashHanded: v })} />
            <div className="col-span-2">
              <label className={labelCls}>ملاحظات</label>
              <input className={inputCls} value={form.notes} maxLength={1000}
                onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
          </div>
          {netSales > 0.009 && form.cashHanded === 0 && (
            <label className="flex items-center gap-2 mt-3 text-xs font-semibold text-[#245A8C] cursor-pointer">
              <input type="checkbox" className="w-4 h-4 accent-[#17365D]" checked={form.zeroConfirmed}
                onChange={(e) => setForm({ ...form, zeroConfirmed: e.target.checked })} />
              تأكيد أن الكاش صفر فعلًا بعد العد — بدونه تبقى «بانتظار العد»
            </label>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
            <Kpi label="إجمالي المبيعات" value={formatMoney(totalSales)} />
            <Kpi label="إجمالي الشبكات" value={formatMoney(totalNetwork)} accent="gold" />
            <Kpi label="الكاش المتوقع" value={formatMoney(netSales)} />
            <div className={`${cardCls} px-4 py-3.5`}>
              <div className="text-xs font-semibold text-[#4A5B6A]">الفرق</div>
              <div className="mt-1.5"><DiffBadge diff={variance.diff} pending={variance.pendingCount} /></div>
            </div>
          </div>
          <div className="flex gap-2 mt-4">
            <button type="button" className={btnPrimary} disabled={saving} onClick={submit}>
              {saving ? 'جارٍ الحفظ…' : 'حفظ التسوية'}
            </button>
            <button type="button" className={btnGhost} onClick={() => setShowForm(false)}>إلغاء</button>
          </div>
        </section>
      )}

      <div className={`${cardCls} overflow-x-auto`}>
        {filtered.length === 0 ? <Empty text="لا توجد تسويات" /> : (
          <table className="w-full min-w-[900px]">
            <thead><tr className="border-b border-[#E2E8F0] bg-[#F2F5F8]">
              <th className={thCls}>التاريخ</th><th className={thCls}>الفرع</th><th className={thCls}>النقطة</th>
              <th className={thCls}>الكاشير</th><th className={thCls}>إجمالي</th><th className={thCls}>شبكات</th>
              <th className={thCls}>متوقع</th><th className={thCls}>مسلم</th><th className={thCls}>الحالة</th>
              <th className={thCls}>المصدر</th><th className={thCls}>إجراءات</th>
            </tr></thead>
            <tbody>
              {filtered.map((r) => {
                const manual = r.manualRecId
                  ? data.reconciliations.find((x) => String(x.id) === String(r.manualRecId))
                  : undefined;
                return (
                  <tr key={`${r.id}_${r.date}`} className="border-b border-[#E9EDF1] last:border-0 hover:bg-[#F2F5F8]/70">
                    <td className={tdCls}>{r.date}</td>
                    <td className={tdCls}>{r.branch || defaultBranch}</td>
                    <td className={`${tdCls} font-semibold`}>{r.posName}</td>
                    <td className={tdCls}>{r.cashier || '—'}</td>
                    <td className={tdCls}><Money value={r.totalSales} /></td>
                    <td className={tdCls}><Money value={r.networkSales} /></td>
                    <td className={tdCls}><Money value={r.expectedCash} /></td>
                    <td className={tdCls}>{r.pendingCount ? 'بانتظار العد' : <Money value={r.cashHandedOver} />}</td>
                    <td className={tdCls}><DiffBadge diff={r.difference} pending={r.pendingCount} /></td>
                    <td className={tdCls}>{r.source === 'pos_matrix' ? 'مصفوفة' : r.source === 'sales' ? 'مبيعات' : 'يدوية'}</td>
                    <td className={tdCls}>
                      {manual ? (
                        <span className="flex gap-1.5">
                          <button type="button" className={btnGhost} onClick={() => openForm(manual)}>تعديل</button>
                          <button type="button" className={btnGhost} onClick={() => remove(manual)}>حذف</button>
                        </span>
                      ) : <span className="text-xs text-[#4A5B6A]">من المصفوفة</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
