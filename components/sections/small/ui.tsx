// عناصر واجهة مشتركة لقسم rezora الصغير — هوية الموحد فقط:
// أخضر نخلي #17365D / ذهبي #2E75B6 / عاجي #F2F5F8 (لا ثيمات الصغير).
import type { ReactNode } from 'react';
import { formatMoney } from './model';

export const inputCls =
  'w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FFFFFF] border border-[#C9D3DD] text-sm text-[#16232E] tabular-nums focus:outline-none focus:border-[#17365D]';
export const labelCls = 'block text-xs font-semibold text-[#4A5B6A] mb-1';
export const cardCls = 'bg-[#FFFFFF] border border-[#C9D3DD] rounded-2xl shadow-[0_2px_12px_rgba(23,54,93,0.04)]';
export const btnPrimary =
  'min-h-[44px] px-5 py-2.5 rounded-xl bg-[#17365D] hover:bg-[#24466E] disabled:opacity-50 text-[#FFFFFF] text-sm font-bold transition-colors cursor-pointer';
export const btnGold =
  'min-h-[44px] px-5 py-2.5 rounded-xl bg-[#2E75B6] hover:bg-[#245A8C] disabled:opacity-50 text-[#10263F] text-sm font-bold transition-colors cursor-pointer';
export const btnGhost =
  'min-h-[40px] px-4 py-2 rounded-xl bg-[#F2F5F8] border border-[#C9D3DD] hover:border-[#2E75B6] text-[#17365D] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50';
export const thCls = 'px-3 py-2.5 text-right text-xs font-bold text-[#4A5B6A] whitespace-nowrap';
export const tdCls = 'px-3 py-2.5 text-sm text-[#16232E] tabular-nums whitespace-nowrap';

export function SectionHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#17365D]">{title}</h1>
        {subtitle ? <p className="text-sm text-[#4A5B6A] mt-1">{subtitle}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, active, onChange }: {
  tabs: Array<{ id: T; label: string }>; active: T; onChange: (id: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#E9EDF1] border border-[#C9D3DD] mb-5 w-fit max-w-full">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            active === t.id ? 'bg-[#17365D] text-[#FFFFFF] shadow-sm' : 'text-[#4A5B6A] hover:text-[#17365D]'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Kpi({ label, value, accent }: { label: string; value: string; accent?: 'gold' | 'green' }) {
  return (
    <div className={`${cardCls} px-4 py-3.5`}>
      <div className="text-xs font-semibold text-[#4A5B6A]">{label}</div>
      <div className={`font-display text-xl font-extrabold tabular-nums mt-1 ${accent === 'gold' ? 'text-[#245A8C]' : 'text-[#17365D]'}`}>
        {value}
      </div>
    </div>
  );
}

export function Money({ value }: { value: number }) {
  return <span className="tabular-nums">{formatMoney(value)}</span>;
}

// شارة الفرق: بانتظار العد ليست عجزًا أبدًا
export function DiffBadge({ diff, pending }: { diff: number; pending: boolean }) {
  if (pending) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DCEBF7] text-[#245A8C] border border-[#2E75B6]/40 text-xs font-bold whitespace-nowrap">
        ⏳ بانتظار العد
      </span>
    );
  }
  if (diff > 0.009) {
    return (
      <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#E4EBF2] text-[#17365D] border border-[#17365D]/20 text-xs font-bold whitespace-nowrap tabular-nums">
        زيادة +{formatMoney(diff)}
      </span>
    );
  }
  if (diff < -0.009) {
    return (
      <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#DCEBF7] text-[#245A8C] border border-[#2E75B6]/50 text-xs font-bold whitespace-nowrap tabular-nums">
        عجز -{formatMoney(Math.abs(diff))}
      </span>
    );
  }
  return (
    <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#F2F5F8] text-[#4A5B6A] border border-[#C9D3DD] text-xs font-bold whitespace-nowrap">
      متطابق
    </span>
  );
}

export function Notice({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const cls = kind === 'error'
    ? 'bg-[#EEF4FA] border-[#2E75B6]/60 text-[#17365D]'
    : kind === 'success'
      ? 'bg-[#E4EBF2] border-[#17365D]/25 text-[#17365D]'
      : 'bg-[#F2F5F8] border-[#C9D3DD] text-[#4A5B6A]';
  return <div className={`border rounded-xl px-4 py-3 text-sm font-medium mb-4 ${cls}`}>{children}</div>;
}

export function Loading({ text }: { text: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-[#4A5B6A] text-sm font-semibold">
      <span className="w-5 h-5 rounded-full border-2 border-[#2E75B6] border-t-transparent animate-spin" />
      {text}
    </div>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="py-12 text-center text-sm text-[#4A5B6A] font-medium">{text}</div>;
}
