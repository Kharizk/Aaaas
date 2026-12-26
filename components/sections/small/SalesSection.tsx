// قسم المبيعات: تسجيل المبيعات، تقارير المبيعات والمقارنات
// (شهري/يومي شهر-بشهر + مصفوفة يوم × شهر).
// المنطق منقول من sales.js وmonthly-report.js وmatrix-report.js.
import { useMemo, useState } from 'react';
import { deleteSale, findDuplicateSale, saveManualSale, useSmallData } from './data';
import {
  buildDayMonthMatrix, buildMonthlyRows, formatMoney, generateId,
  getDefaultActiveBranchName, getMonthsInRange, isBranchActiveRecord,
  isValidBusinessDate, moneyAdd, moneyRound, monthLabel, supersededManualSaleIds,
  shiftMonth, todayIso, DEFAULT_POS_LIST, type Sale,
} from './model';
import {
  btnGhost, btnPrimary, cardCls, Empty, inputCls, Kpi, labelCls, Loading,
  Money, Notice, SectionHeader, Tabs, tdCls, thCls,
} from './ui';
import type { WorkspaceSnapshot } from '../../../utils/workspaceContext';

type Tab = 'register' | 'monthly' | 'matrix';

export function SalesSection({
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
  const [tab, setTab] = useState<Tab>('register');
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const defaultBranch =
    workspace?.branchName || getDefaultActiveBranchName(data.branches, data.settings);
  const branchNames = useMemo(() => {
    const names = new Set<string>();
    if (workspace?.branchName) {
      names.add(workspace.branchName);
    }
    data.branches.filter(isBranchActiveRecord).forEach((b) => names.add(b.name));
    if (names.size === 0) names.add(defaultBranch);
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [data.branches, defaultBranch, workspace?.branchName]);

  if (data.loading) return <Loading text="جارٍ تحميل المبيعات…" />;

  const contextLabel = workspace
    ? `${workspace.companyName}${workspace.branchName ? ` — ${workspace.branchName}` : ''}`
    : '';

  return (
    <div dir="rtl">
      <SectionHeader
        title="المبيعات"
        subtitle={
          contextLabel
            ? `تسجيل المبيعات وتقاريرها ومقارناتها · السياق النشط: ${contextLabel}`
            : 'تسجيل المبيعات وتقاريرها ومقارناتها'
        }
      />
      {data.error ? <Notice kind="error">{data.error}</Notice> : null}
      {msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null}
      <Tabs<Tab>
        tabs={[
          { id: 'register', label: 'تسجيل المبيعات' },
          { id: 'monthly', label: 'التقرير الشهري والمقارنة' },
          { id: 'matrix', label: 'مصفوفة يوم × شهر' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'register' && (
        <RegisterTab data={data} branchNames={branchNames} defaultBranch={defaultBranch}
          onMsg={(kind, text) => setMsg({ kind, text })} />
      )}
      {tab === 'monthly' && <MonthlyTab data={data} branchNames={branchNames} defaultBranch={defaultBranch} />}
      {tab === 'matrix' && <MatrixReportTab data={data} branchNames={branchNames} defaultBranch={defaultBranch} />}
    </div>
  );
}

function RegisterTab({ data, branchNames, defaultBranch, onMsg }: {
  data: ReturnType<typeof useSmallData>;
  branchNames: string[];
  defaultBranch: string;
  onMsg: (kind: 'error' | 'success', text: string) => void;
}) {
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState({ date: todayIso(), branch: '', amount: 0, description: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState({ from: '', to: '', branch: '', search: '' });

  const branchValue = form.branch || branchNames[0] || defaultBranch;

  const filtered = useMemo(() => {
    let sales = [...data.sales];
    if (filters.from) sales = sales.filter((s) => s.date >= filters.from);
    if (filters.to) sales = sales.filter((s) => s.date <= filters.to);
    if (filters.branch) sales = sales.filter((s) => s.branch === filters.branch);
    if (filters.search) {
      const q = filters.search.trim().toLowerCase();
      sales = sales.filter((s) =>
        (s.date || '').toLowerCase().includes(q) ||
        (s.branch || '').toLowerCase().includes(q) ||
        String(s.amount || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q));
    }
    sales.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return sales;
  }, [data.sales, filters]);

  // اليدوية التي غطّتها تسويات نقاط نفس الفرع/اليوم تبقى معروضة للتعديل/الحذف
  // لكن لا تدخل المجاميع (وإلا عُدّ اليوم مرتين: إجمالي يدوي + تفصيل نقاط)
  const supersededManual = useMemo(
    () => supersededManualSaleIds(data.sales, data.posList.length ? data.posList : DEFAULT_POS_LIST, defaultBranch),
    [data.sales, data.posList, defaultBranch]);
  const countable = useMemo(
    () => filtered.filter((s) => !supersededManual.has(String(s.id))),
    [filtered, supersededManual]);
  const total = countable.reduce((acc, s) => moneyAdd(acc, s.amount || 0), 0);

  // التجميع الشهري كما sales.js loadSalesTable
  const monthly = useMemo(() => {
    const map: Record<string, { total: number; days: Set<string> }> = {};
    countable.forEach((sale) => {
      if (!sale.date || sale.date.length < 7) return;
      const monthKey = sale.date.substring(0, 7);
      if (!map[monthKey]) map[monthKey] = { total: 0, days: new Set() };
      map[monthKey].total = moneyAdd(map[monthKey].total, sale.amount || 0);
      map[monthKey].days.add(sale.date);
    });
    return Object.entries(map)
      .map(([month, v]) => ({ month, total: v.total, days: v.days.size }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }, [countable]);

  async function submit() {
    const date = String(form.date || '').trim().split('T')[0];
    const branch = String(branchValue || '').replace(/\s+/g, ' ').trim();
    const amount = Number(form.amount);
    if (!date || !branch || !Number.isFinite(amount)) {
      onMsg('error', 'يرجى ملء جميع الحقول المطلوبة');
      return;
    }
    if (!isValidBusinessDate(date)) {
      onMsg('error', 'تاريخ غير صالح — لا يمكن حفظ مبيعات بتاريخ فارغ أو قديم خارج النطاق التشغيلي');
      return;
    }
    const duplicate = findDuplicateSale(data.sales, date, branch, editingId || null);
    if (duplicate) {
      onMsg('error', `تكرار غير مسموح: تم تسجيل مبيعات الفرع "${branch}" لتاريخ ${date} مسبقاً. لا يمكن تسجيل المبيعات لنفس الفرع في نفس اليوم أكثر من مرة.`);
      return;
    }
    setSaving(true);
    try {
      const existing = editingId ? data.sales.find((s) => String(s.id) === String(editingId)) : undefined;
      await saveManualSale({
        uid: data.uid,
        existing,
        sale: {
          id: editingId || generateId(), date, branch, amount: moneyRound(amount),
          description: form.description.trim(), notes: form.notes.trim(),
        },
      });
      onMsg('success', editingId ? 'تم تحديث السجل بنجاح' : 'تم حفظ السجل بنجاح');
      setEditingId('');
      setForm({ date: todayIso(), branch: '', amount: 0, description: '', notes: '' });
    } catch (err) {
      onMsg('error', `حدث خطأ أثناء حفظ السجل: ${err instanceof Error ? err.message : ''}`);
    } finally {
      setSaving(false);
    }
  }

  function edit(sale: Sale) {
    setEditingId(sale.id);
    setForm({
      date: sale.date, branch: sale.branch, amount: sale.amount || 0,
      description: sale.description || '', notes: sale.notes || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function remove(sale: Sale) {
    if (!window.confirm('هل أنت متأكد من حذف هذا السجل؟')) return;
    try {
      await deleteSale(data.uid, sale);
      onMsg('success', 'تم حذف السجل بنجاح');
      if (editingId === sale.id) setEditingId('');
    } catch (err) {
      onMsg('error', `حدث خطأ أثناء حذف السجل: ${err instanceof Error ? err.message : ''}`);
    }
  }

  return (
    <>
      <section className={`${cardCls} p-4 sm:p-5 mb-5`}>
        <h3 className="font-display font-extrabold text-[#17365D] mb-4">
          {editingId ? 'تعديل سجل مبيعات' : 'تسجيل مبيعات'}
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div><label className={labelCls}>التاريخ</label>
            <input type="date" className={inputCls} value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
          <div><label className={labelCls}>الفرع</label>
            <select className={inputCls} value={branchValue}
              onChange={(e) => setForm({ ...form, branch: e.target.value })}>
              {branchNames.map((n) => <option key={n} value={n}>{n}</option>)}
              {form.branch && !branchNames.includes(form.branch)
                ? <option value={form.branch}>{form.branch}</option> : null}
            </select></div>
          <div><label className={labelCls}>المبلغ (ر.س)</label>
            <input type="number" inputMode="decimal" step="0.01" className={inputCls}
              value={form.amount > 0 ? form.amount : ''} placeholder="0.00"
              onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })} /></div>
          <div><label className={labelCls}>الوصف</label>
            <input className={inputCls} value={form.description} maxLength={500}
              onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div><label className={labelCls}>ملاحظات</label>
            <input className={inputCls} value={form.notes} maxLength={1000}
              onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        <div className="flex gap-2 mt-4">
          <button type="button" className={btnPrimary} disabled={saving} onClick={submit}>
            {saving ? 'جارٍ الحفظ…' : editingId ? 'تحديث السجل' : 'حفظ السجل'}
          </button>
          {editingId && (
            <button type="button" className={btnGhost}
              onClick={() => { setEditingId(''); setForm({ date: todayIso(), branch: '', amount: 0, description: '', notes: '' }); }}>
              إلغاء التعديل
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <Kpi label="إجمالي المبيعات المعروضة" value={`${formatMoney(total)} ر.س`} />
        <Kpi label="عدد السجلات" value={`${filtered.length}`} />
        <Kpi label="متوسط السجل" value={countable.length ? formatMoney(moneyRound(total / countable.length)) : '0.00'} accent="gold" />
        <Kpi label="شهور معروضة" value={`${monthly.length}`} />
      </div>

      {monthly.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {monthly.slice(0, 12).map((m) => (
            <span key={m.month} className="px-3 py-1.5 rounded-xl bg-[#F2F5F8] border border-[#C9D3DD] text-xs font-bold text-[#17365D] tabular-nums">
              {monthLabel(m.month)}: {formatMoney(m.total)} ر.س · {m.days} يوم
            </span>
          ))}
        </div>
      )}

      <div className={`${cardCls} p-4 mb-5 grid grid-cols-2 lg:grid-cols-4 gap-3`}>
        <div><label className={labelCls}>من تاريخ</label>
          <input type="date" className={inputCls} value={filters.from}
            onChange={(e) => setFilters({ ...filters, from: e.target.value })} /></div>
        <div><label className={labelCls}>إلى تاريخ</label>
          <input type="date" className={inputCls} value={filters.to}
            onChange={(e) => setFilters({ ...filters, to: e.target.value })} /></div>
        <div><label className={labelCls}>الفرع / النقطة</label>
          <select className={inputCls} value={filters.branch}
            onChange={(e) => setFilters({ ...filters, branch: e.target.value })}>
            <option value="">الكل</option>
            {Array.from(new Set(data.sales.map((s) => s.branch).filter(Boolean)))
              .sort((a, b) => a.localeCompare(b, 'ar'))
              .map((n) => <option key={n} value={n}>{n}</option>)}
          </select></div>
        <div><label className={labelCls}>بحث</label>
          <input className={inputCls} value={filters.search} placeholder="تاريخ / فرع / مبلغ"
            onChange={(e) => setFilters({ ...filters, search: e.target.value })} /></div>
      </div>

      <div className={`${cardCls} overflow-x-auto`}>
        {filtered.length === 0 ? <Empty text="لا توجد سجلات مبيعات مطابقة" /> : (
          <table className="w-full min-w-[820px]">
            <thead><tr className="border-b border-[#E2E8F0] bg-[#F2F5F8]">
              <th className={thCls}>التاريخ</th><th className={thCls}>الفرع / النقطة</th>
              <th className={thCls}>المبلغ</th><th className={thCls}>الوصف</th>
              <th className={thCls}>ملاحظات</th><th className={thCls}>إجراءات</th>
            </tr></thead>
            <tbody>
              {filtered.slice(0, 300).map((s) => (
                <tr key={s.id} className="border-b border-[#E9EDF1] last:border-0 hover:bg-[#F2F5F8]/70">
                  <td className={tdCls}>{s.date}</td>
                  <td className={`${tdCls} font-semibold`}>
                    {s.branch}
                    {s.isPosMatrix ? <span className="mr-2 text-[11px] font-bold text-[#245A8C] bg-[#DCEBF7] border border-[#2E75B6]/40 rounded-md px-1.5 py-0.5">تسوية نقطة</span> : null}
                    {supersededManual.has(String(s.id)) ? <span className="mr-2 text-[11px] font-bold text-[#245A8C] bg-[#F2F5F8] border border-[#C9D3DD] rounded-md px-1.5 py-0.5">يدوية — محسوبة ضمن النقاط</span> : null}
                  </td>
                  <td className={`${tdCls} font-bold text-[#17365D]`}><Money value={s.amount || 0} /></td>
                  <td className={`${tdCls} whitespace-normal min-w-[160px]`}>{s.description || '—'}</td>
                  <td className={`${tdCls} whitespace-normal min-w-[160px]`}>{s.notes || '—'}</td>
                  <td className={tdCls}>
                    <span className="flex gap-1.5">
                      <button type="button" className={btnGhost} onClick={() => edit(s)}>تعديل</button>
                      <button type="button" className={btnGhost} onClick={() => remove(s)}>حذف</button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {filtered.length > 300 && (
          <p className="px-4 py-3 text-xs text-[#4A5B6A]">يُعرض أول 300 سجل — ضيّق الفلاتر لعرض الباقي.</p>
        )}
      </div>
    </>
  );
}

// ---------- التقرير الشهري: تجميع حسب الفرع الأم + مقارنة شهر بشهر ----------
function MonthlyTab({ data, branchNames, defaultBranch }: {
  data: ReturnType<typeof useSmallData>;
  branchNames: string[];
  defaultBranch: string;
}) {
  const currentMonth = todayIso().substring(0, 7);
  const [fromMonth, setFromMonth] = useState(shiftMonth(currentMonth, -5));
  const [toMonth, setToMonth] = useState(currentMonth);
  const [branch, setBranch] = useState('');
  const [detailed, setDetailed] = useState(false);
  const [search, setSearch] = useState('');

  const posList = data.posList.length ? data.posList : DEFAULT_POS_LIST;
  const rows = useMemo(
    () => buildMonthlyRows(data.sales, posList, defaultBranch, fromMonth, toMonth, branch, detailed),
    [data.sales, posList, defaultBranch, fromMonth, toMonth, branch, detailed]);
  const visible = rows.filter((r) =>
    !search || r.branch.toLowerCase().includes(search.trim().toLowerCase()) || r.month.includes(search.trim()));
  const total = visible.reduce((acc, r) => moneyAdd(acc, r.total), 0);
  const count = visible.reduce((acc, r) => acc + r.count, 0);

  // مقارنة آخر شهرين معروضين لكل فرع
  const comparison = useMemo(() => {
    const byBranch = new Map<string, typeof rows>();
    rows.forEach((r) => {
      if (!byBranch.has(r.branch)) byBranch.set(r.branch, []);
      byBranch.get(r.branch)!.push(r);
    });
    return Array.from(byBranch.entries()).map(([branchName, list]) => {
      const sorted = [...list].sort((a, b) => a.month.localeCompare(b.month));
      const last = sorted[sorted.length - 1];
      const prev = sorted.length > 1 ? sorted[sorted.length - 2] : null;
      return { branchName, last, prev };
    }).filter((c) => c.last);
  }, [rows]);

  return (
    <>
      <div className={`${cardCls} p-4 mb-5 grid grid-cols-2 lg:grid-cols-5 gap-3`}>
        <div><label className={labelCls}>من شهر</label>
          <input type="month" className={inputCls} value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} /></div>
        <div><label className={labelCls}>إلى شهر</label>
          <input type="month" className={inputCls} value={toMonth} onChange={(e) => setToMonth(e.target.value)} /></div>
        <div><label className={labelCls}>الفرع</label>
          <select className={inputCls} value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">كل الفروع</option>
            {branchNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select></div>
        <div><label className={labelCls}>العرض</label>
          <select className={inputCls} value={detailed ? 'detailed' : 'summary'}
            onChange={(e) => setDetailed(e.target.value === 'detailed')}>
            <option value="summary">ملخص شهري</option>
            <option value="detailed">تفصيل يومي</option>
          </select></div>
        <div><label className={labelCls}>بحث</label>
          <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="فرع / شهر" /></div>
      </div>

      {fromMonth > toMonth && <Notice kind="error">شهر البداية يجب أن يسبق شهر النهاية</Notice>}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
        <Kpi label="إجمالي الفترة" value={`${formatMoney(total)} ر.س`} />
        <Kpi label="عدد العمليات" value={`${count}`} accent="gold" />
        <Kpi label="متوسط العملية" value={count ? formatMoney(moneyRound(total / count)) : '0.00'} />
      </div>

      {comparison.length > 0 && !detailed && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
          {comparison.map((c) => (
            <div key={c.branchName} className={`${cardCls} p-4`}>
              <div className="font-display font-extrabold text-[#17365D]">{c.branchName}</div>
              <div className="text-xs text-[#4A5B6A] mt-0.5">
                {monthLabel(c.last.month)}
                {c.prev ? ` مقابل ${monthLabel(c.prev.month)}` : ''}
              </div>
              <div className="font-display text-xl font-extrabold text-[#17365D] tabular-nums mt-2">
                {formatMoney(c.last.total)} ر.س
              </div>
              {c.last.momPct !== null ? (
                <div className={`text-sm font-bold tabular-nums mt-1 ${c.last.trendDir === 'down' ? 'text-[#245A8C]' : 'text-[#17365D]'}`}>
                  {c.last.trendDir === 'up' ? '▲' : c.last.trendDir === 'down' ? '▼' : '■'}{' '}
                  {c.last.momPct > 0 ? '+' : ''}{formatMoney(c.last.momPct)}٪ عن الشهر السابق
                </div>
              ) : <div className="text-sm text-[#4A5B6A] mt-1">لا شهر سابق للمقارنة</div>}
            </div>
          ))}
        </div>
      )}

      <div className={`${cardCls} overflow-x-auto`}>
        {visible.length === 0 ? <Empty text="لا توجد مبيعات في الفترة المحددة" /> : (
          <table className="w-full min-w-[720px]">
            <thead><tr className="border-b border-[#E2E8F0] bg-[#F2F5F8]">
              <th className={thCls}>الفرع</th>
              <th className={thCls}>{detailed ? 'اليوم' : 'الشهر'}</th>
              <th className={thCls}>عمليات</th><th className={thCls}>الإجمالي</th>
              <th className={thCls}>المتوسط</th>
              <th className={thCls}>{detailed ? 'مقارنة باليوم السابق' : 'مقارنة بالشهر السابق'}</th>
            </tr></thead>
            <tbody>
              {visible.map((r, i) => (
                <tr key={`${r.branch}_${r.month}_${i}`} className="border-b border-[#E9EDF1] last:border-0 hover:bg-[#F2F5F8]/70">
                  <td className={`${tdCls} font-semibold`}>{r.branch}</td>
                  <td className={tdCls}>{detailed ? r.month : monthLabel(r.month)}</td>
                  <td className={tdCls}>{r.count}</td>
                  <td className={`${tdCls} font-bold text-[#17365D]`}><Money value={r.total} /></td>
                  <td className={tdCls}><Money value={r.avg} /></td>
                  <td className={`${tdCls} font-bold ${r.trendDir === 'down' ? 'text-[#245A8C]' : 'text-[#17365D]'}`}>
                    {r.momPct === null ? '—'
                      : `${r.trendDir === 'up' ? '▲' : r.trendDir === 'down' ? '▼' : '■'} ${r.momPct > 0 ? '+' : ''}${formatMoney(r.momPct)}٪`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

// ---------- مصفوفة يوم × شهر مع إجماليات ومقارنة بالشهر السابق لنفس اليوم ----------
function MatrixReportTab({ data, branchNames, defaultBranch }: {
  data: ReturnType<typeof useSmallData>;
  branchNames: string[];
  defaultBranch: string;
}) {
  const currentMonth = todayIso().substring(0, 7);
  const [fromMonth, setFromMonth] = useState(shiftMonth(currentMonth, -2));
  const [toMonth, setToMonth] = useState(currentMonth);
  const [branch, setBranch] = useState('');

  const months = useMemo(() => getMonthsInRange(fromMonth, toMonth).slice(0, 12), [fromMonth, toMonth]);
  const posList = data.posList.length ? data.posList : DEFAULT_POS_LIST;
  const matrix = useMemo(
    () => buildDayMonthMatrix(data.sales, posList, months, branch, defaultBranch),
    [data.sales, posList, months, branch, defaultBranch]);

  const monthTotals = months.map((m) => {
    let t = 0;
    for (let d = 1; d <= 31; d++) t = moneyAdd(t, matrix[d]?.[m] || 0);
    return t;
  });
  const grandTotal = monthTotals.reduce((acc, t) => moneyAdd(acc, t), 0);
  const maxVal = Math.max(0, ...months.flatMap((m) =>
    Array.from({ length: 31 }, (_, i) => matrix[i + 1]?.[m] || 0)));
  const bestMonthIdx = monthTotals.indexOf(Math.max(0, ...monthTotals));

  return (
    <>
      <div className={`${cardCls} p-4 mb-5 grid grid-cols-2 lg:grid-cols-3 gap-3`}>
        <div><label className={labelCls}>من شهر</label>
          <input type="month" className={inputCls} value={fromMonth} onChange={(e) => setFromMonth(e.target.value)} /></div>
        <div><label className={labelCls}>إلى شهر (12 شهرًا كحد أقصى)</label>
          <input type="month" className={inputCls} value={toMonth} onChange={(e) => setToMonth(e.target.value)} /></div>
        <div><label className={labelCls}>الفرع</label>
          <select className={inputCls} value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">كل الفروع</option>
            {branchNames.map((n) => <option key={n} value={n}>{n}</option>)}
          </select></div>
      </div>

      {fromMonth > toMonth && <Notice kind="error">شهر البداية يجب أن يسبق شهر النهاية</Notice>}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
        <Kpi label="إجمالي المصفوفة" value={`${formatMoney(grandTotal)} ر.س`} />
        <Kpi label="أعلى يوم" value={`${formatMoney(maxVal)} ر.س`} accent="gold" />
        <Kpi label="أفضل شهر" value={months[bestMonthIdx] ? `${monthLabel(months[bestMonthIdx])} · ${formatMoney(monthTotals[bestMonthIdx])}` : '—'} />
      </div>

      <div className={`${cardCls} overflow-x-auto`}>
        {months.length === 0 ? <Empty text="حدّد فترة الشهور" /> : (
          <table className="w-full min-w-[640px]">
            <thead><tr className="border-b border-[#E2E8F0] bg-[#17365D]">
              <th className="px-3 py-2.5 text-right text-xs font-bold text-[#F2F5F8]">اليوم</th>
              {months.map((m) => (
                <th key={m} className="px-3 py-2.5 text-right text-xs font-bold text-[#F2F5F8] whitespace-nowrap">
                  {monthLabel(m)}
                </th>
              ))}
              <th className="px-3 py-2.5 text-right text-xs font-bold text-[#2E75B6] whitespace-nowrap">إجمالي اليوم</th>
            </tr></thead>
            <tbody>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                const dayTotal = months.reduce((acc, m) => moneyAdd(acc, matrix[day]?.[m] || 0), 0);
                return (
                  <tr key={day} className="border-b border-[#E9EDF1] last:border-0">
                    <td className={`${tdCls} font-bold text-[#17365D]`}>{day}</td>
                    {months.map((m, mi) => {
                      const val = matrix[day]?.[m] || 0;
                      const prev = mi > 0 ? (matrix[day]?.[months[mi - 1]] || 0) : 0;
                      const arrow = mi === 0 || val === 0 && prev === 0 ? ''
                        : val > prev ? ' ▲' : val < prev ? ' ▼' : ' ■';
                      const heat = maxVal > 0 && val > 0
                        ? { backgroundColor: `rgba(46,117,182,${(0.08 + 0.3 * (val / maxVal)).toFixed(3)})` }
                        : undefined;
                      return (
                        <td key={m} className={`${tdCls} ${val > 0 ? 'font-semibold' : 'text-[#7A8FA3]'}`} style={heat}>
                          {val > 0 ? `${formatMoney(val)}${arrow}` : '—'}
                        </td>
                      );
                    })}
                    <td className={`${tdCls} font-bold text-[#17365D] bg-[#F2F5F8]`}>
                      {dayTotal > 0 ? formatMoney(dayTotal) : '—'}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-[#F2F5F8] border-t-2 border-[#2E75B6]/50">
                <td className={`${tdCls} font-extrabold text-[#17365D]`}>إجمالي الشهر</td>
                {monthTotals.map((t, i) => (
                  <td key={months[i]} className={`${tdCls} font-extrabold text-[#17365D]`}>{formatMoney(t)}</td>
                ))}
                <td className={`${tdCls} font-extrabold text-[#245A8C]`}>{formatMoney(grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
      <p className="text-xs text-[#4A5B6A] mt-3">▲ أعلى من نفس اليوم في الشهر السابق · ▼ أقل · تدرّج الكحلي حسب قيمة اليوم.</p>
    </>
  );
}
