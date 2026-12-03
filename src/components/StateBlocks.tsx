import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Inbox, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import type { FeedbackState, FormAvailability } from '../types';

export function LoadingState({
  label = 'Loading data...',
  rows = 4,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white border border-slate-300 p-6 space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="h-5 w-5 border-2 border-[#0B6E79] border-t-transparent animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-[#0F1B2D]">{label}</p>
      </div>
      <div className="space-y-3" aria-hidden="true">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="h-11 bg-[#EDF1F5] border border-slate-200 animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load records',
  message,
  onRetry,
  headingLevel = 3,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div
      role="alert"
      className="bg-white border border-red-300 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <Heading className="font-heading text-base font-semibold text-[#0F1B2D]">{title}</Heading>
          <p className="text-sm text-slate-700 mt-1">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] px-4 py-2 bg-[#0F1B2D] text-white text-sm font-medium hover:bg-[#1A2B45] transition-colors inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  headingLevel = 3,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="bg-white border border-slate-300 p-8 text-center flex flex-col items-center justify-center">
      <div className="h-12 w-12 bg-[#EDF1F5] border border-slate-300 flex items-center justify-center mb-4">
        <Inbox className="w-6 h-6 text-slate-600" aria-hidden="true" />
      </div>
      <Heading className="font-heading text-lg font-semibold text-[#0F1B2D]">{title}</Heading>
      <p className="text-sm text-slate-600 mt-1.5 max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 min-h-[44px] px-5 py-2.5 bg-[#0B6E79] text-white text-sm font-medium hover:bg-[#08545D] transition-colors whitespace-nowrap cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function FeedbackStateBadge({
  state,
}: {
  state: FeedbackState | FormAvailability;
}) {
  switch (state) {
    case 'open':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-emerald-700 bg-emerald-50 text-emerald-900 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Open
        </span>
      );
    case 'not_eligible':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-red-700 bg-red-50 text-red-900 whitespace-nowrap">
          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
          Not eligible
        </span>
      );
    case 'submitted':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-[#0B6E79] bg-[#E6F2F3] text-[#08545D] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Submitted
        </span>
      );
    case 'closed':
    case 'expired':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-500 bg-slate-100 text-slate-800 whitespace-nowrap">
          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
          {state === 'expired' ? 'Expired' : 'Closed'}
        </span>
      );
    case 'draft':
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-amber-700 bg-amber-50 text-amber-900 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Draft
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-400 bg-slate-50 text-slate-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Scheduled
        </span>
      );
  }
}
