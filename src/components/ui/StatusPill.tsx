import React from 'react';

export type StatusTone = 'green' | 'red' | 'purple' | 'teal' | 'navy' | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  green: 'bg-[#E8F5ED] text-[#17643A]',
  red: 'bg-[#FEF3F2] text-[#B42318]',
  purple: 'bg-[#F3EEFA] text-[#5B358D]',
  teal: 'bg-[#E4F1F2] text-[#0A565E]',
  navy: 'bg-[#101A2E] text-white',
  neutral: 'bg-[#EDF1F6] text-[#101A2E]/80',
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
