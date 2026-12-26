import React from 'react';

export type SegmentedTone = 'blue' | 'green' | 'red';

interface SegmentedProgressProps {
  /** Completion / ratio value between 0 and 100 */
  percent: number;
  /** Total discrete rounded segments */
  segments?: number;
  /** Semantic color: blue for neutral progress, green for positive/surplus, red for deficit/negative */
  tone?: SegmentedTone;
  /** Optional Arabic label shown alongside the value */
  label?: string;
  /** Optional formatted right-side value/percentage label */
  valueLabel?: string;
  /** Visual height density */
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const ACTIVE_TONE_CLASSES: Record<SegmentedTone, string> = {
  blue: 'bg-[#111111] dark:bg-white',
  green: 'bg-[#16A34A] dark:bg-emerald-500',
  red: 'bg-[#DC2626] dark:bg-red-500',
};

const TEXT_TONE_CLASSES: Record<SegmentedTone, string> = {
  blue: 'text-[#111111] dark:text-slate-200',
  green: 'text-[#16A34A] dark:text-emerald-400',
  red: 'text-[#DC2626] dark:text-red-400',
};

const INACTIVE_TRACK_CLASS = 'bg-[#EBEBEF] dark:bg-white/10';

const SIZE_HEIGHT_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'h-1.5',
  sm: 'h-2',
  md: 'h-2.5',
};

export const SegmentedProgress: React.FC<SegmentedProgressProps> = ({
  percent,
  segments = 12,
  tone = 'blue',
  label,
  valueLabel,
  size = 'sm',
  className = '',
}) => {
  const clamped = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) : 0;
  const filledCount =
    clamped <= 0 ? 0 : Math.max(1, Math.min(segments, Math.round((clamped / 100) * segments)));
  const displayValue = valueLabel ?? `${Math.round(clamped)}%`;

  return (
    <div className={`w-full ${className}`}>
      {(label || valueLabel !== '') && (
        <div className="flex items-center justify-between gap-2 mb-1.5">
          {label ? (
            <span className="text-[11px] font-semibold text-[#777777] dark:text-slate-300 truncate">
              {label}
            </span>
          ) : (
            <span />
          )}
          <span
            className={`text-[11px] font-black tabular-nums shrink-0 ${TEXT_TONE_CLASSES[tone]}`}
            dir="ltr"
          >
            {displayValue}
          </span>
        </div>
      )}
      <div
        className="flex items-center gap-1 w-full"
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'مؤشر التقدم'}
      >
        {Array.from({ length: segments }).map((_, index) => {
          const isFilled = index < filledCount;
          return (
            <span
              key={index}
              className={`flex-1 rounded-full transition-all duration-300 ${SIZE_HEIGHT_CLASSES[size]} ${
                isFilled ? ACTIVE_TONE_CLASSES[tone] : INACTIVE_TRACK_CLASS
              }`}
            />
          );
        })}
      </div>
    </div>
  );
};

export default SegmentedProgress;
