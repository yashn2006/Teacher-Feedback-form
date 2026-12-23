import React, { useId } from 'react';
import { motion } from 'motion/react';
import { SPRING_GLIDE } from './motion';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'md',
  tone = 'mist',
  className = '',
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  tone?: 'mist' | 'white' | 'navy';
  className?: string;
}) {
  const groupId = useId();

  const trackClass =
    tone === 'navy'
      ? 'bg-white/10 text-white/75'
      : tone === 'white'
      ? 'bg-white text-[#101A2E]/65 shadow-[0_1px_2px_rgba(16,26,46,0.06)]'
      : 'bg-[#E3E9F1] text-[#101A2E]/65';

  const thumbClass =
    tone === 'navy'
      ? 'bg-white text-[#101A2E] shadow-sm'
      : tone === 'white'
      ? 'bg-[#0E6E78] text-white shadow-sm'
      : 'bg-white text-[#101A2E] shadow-[0_2px_8px_-2px_rgba(16,26,46,0.16)]';

  const activeTextClass = tone === 'white' ? 'text-white' : 'text-[#101A2E]';
  const inactiveTextClass =
    tone === 'navy'
      ? 'text-white/75 hover:text-white'
      : 'text-[#101A2E]/65 hover:text-[#101A2E]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-full p-1 gap-0.5 ${trackClass} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-full font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1.5 ${
              fullWidth ? 'flex-1' : ''
            } ${
              size === 'sm'
                ? 'min-h-[38px] px-3.5 text-[13px]'
                : 'min-h-[44px] px-4 text-[14px]'
            } ${selected ? activeTextClass : inactiveTextClass}`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-thumb-${groupId}`}
                transition={SPRING_GLIDE}
                className={`absolute inset-0 rounded-full ${thumbClass}`}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon}
              <span>{opt.label}</span>
              {opt.badge !== undefined && (
                <span className="tabular-nums text-[12px] opacity-75">{opt.badge}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
