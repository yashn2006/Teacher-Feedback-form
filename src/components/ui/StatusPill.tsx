import React from 'react';

export type StatusTone = 'green' | 'red' | 'purple' | 'teal' | 'navy' | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  green: 'bg-[#E7F6EC] text-[#14532D]',
  red: 'bg-[#FCECEB] text-[#7F1D1D]',
  purple: 'bg-[#EFEAFE] text-[#4C1D95]',
  teal: 'bg-[#E6F2F3] text-[#0A565E]',
  navy: 'bg-[#101A2E] text-white',
  neutral: 'bg-[#E7ECF3] text-[#101A2E]/80',
};

export function StatusPill({
  tone = 'neutral',
  icon,
  children,
  className = '',
}: {
  tone?: StatusTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
