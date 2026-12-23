import React from 'react';

export function Panel({
  children,
  className = '',
  tone = 'white',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'white' | 'navy' | 'mist' | 'teal';
}) {
  const toneClass =
    tone === 'navy'
      ? 'bg-[#101A2E] text-white shadow-[var(--shadow-floating)]'
      : tone === 'teal'
      ? 'bg-[#0E6E78] text-white shadow-[0_14px_32px_-16px_rgba(14,110,120,0.6)]'
      : tone === 'mist'
      ? 'bg-[#F5F7FA] text-[#101A2E]'
      : 'bg-white text-[#101A2E] shadow-[var(--shadow-panel)]';

  return <div className={`rounded-[20px] ${toneClass} ${className}`}>{children}</div>;
}

export function GroupedList({
  title,
  action,
  children,
  className = '',
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {(title || action) && (
        <div className="px-2 pb-2.5 flex items-center justify-between gap-3">
          {title && (
            <h2 className="font-heading text-[15px] font-semibold text-[#101A2E]/80">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className="rounded-[20px] bg-white shadow-[var(--shadow-panel)] divide-y divide-[#101A2E]/[0.06] overflow-hidden">
        {children}
      </div>
    </section>
  );
}

export function GroupedRow({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`px-5 py-3.5 min-h-[56px] flex items-center gap-3.5 ${className}`}>{children}</div>;
}

const AVATAR_TONES = [
  'bg-[#101A2E] text-white',
  'bg-[#0E6E78] text-white',
  'bg-[#1F3A5F] text-white',
  'bg-[#2C5E66] text-white',
  'bg-[#E6F2F3] text-[#0A565E]',
  'bg-[#E5E9F0] text-[#101A2E]',
];

function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(?:dr|prof|professor|mr|mrs|ms|miss|shri|smt)\.?\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function InitialsAvatar({
  name,
  size = 'md',
  tone,
  className = '',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'navy' | 'teal' | 'auto';
  className?: string;
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-[11px]'
      : size === 'lg'
      ? 'w-12 h-12 text-[15px]'
      : size === 'xl'
      ? 'w-16 h-16 text-[20px]'
      : 'w-10 h-10 text-[13px]';

  const colorClass =
    tone === 'navy'
      ? 'bg-[#101A2E] text-white'
      : tone === 'teal'
      ? 'bg-[#0E6E78] text-white'
      : AVATAR_TONES[hashString(name) % AVATAR_TONES.length];

  return (
    <span
      aria-hidden="true"
      className={`rounded-full font-heading font-bold inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${colorClass} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
