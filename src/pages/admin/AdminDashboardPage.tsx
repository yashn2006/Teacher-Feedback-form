import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, BarChart3, FileSpreadsheet, Link2 } from 'lucide-react';
import { api } from '../../services/api';
import type { EvaluationForm } from '../../types';
import { ErrorState, FeedbackStateBadge, LoadingState } from '../../components/StateBlocks';
import {
  AnimatedNumber,
  EASE_SETTLE,
  LargePageHeader,
  Panel,
} from '../../components/ui';

export function AdminDashboardPage() {
  const [overview, setOverview] = useState<{
    totalClasses: number;
    totalTeachers: number;
    totalStudents: number;
    openFormsCount: number;
    overallResponseRate: number;
    recentForms: EvaluationForm[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAdminOverview();
      setOverview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Dashboard"
        subtitle="Monitor active evaluation cycles, participation rates, and departmental setup."
        actions={
          <Link
            to="/admin/forms"
            className="min-h-[44px] px-4 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] active:scale-[0.97] text-white text-[14px] font-semibold inline-flex items-center gap-2 transition-all whitespace-nowrap shadow-[0_6px_16px_-6px_rgba(14,110,120,0.6)]"
          >
            <span>Manage forms</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        }
      />

      {loading && <LoadingState label="Loading evaluation overview…" rows={4} />}

      {!loading && error && (
        <ErrorState title="Dashboard unavailable" message={error} onRetry={loadOverview} />
      )}

      {!loading && !error && overview && (
        <>
          {/* Focal Response Rate Hero + Supporting Figures */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE_SETTLE }}
              className="lg:col-span-7"
            >
              <Panel tone="navy" className="h-full rounded-[28px] p-7 sm:p-8 flex flex-col justify-between gap-8">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[13px] font-medium text-white/65">Overall response rate</p>
                    <p className="font-heading text-[52px] sm:text-[62px] font-bold text-white leading-none mt-2 tabular-nums">
                      <AnimatedNumber value={overview.overallResponseRate} suffix="%" />
                    </p>
                  </div>
                  <span className="rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold text-white/90 tabular-nums whitespace-nowrap">
                    {overview.openFormsCount} open
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="h-2.5 w-full rounded-full bg-white/12 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{
                        width: `${Math.min(100, Math.max(0, overview.overallResponseRate))}%`,
                      }}
                      transition={{ duration: 0.65, ease: EASE_SETTLE }}
                      className="h-full rounded-full bg-[#0E6E78]"
                    />
                  </div>
                  <p className="text-[13px] text-white/60">
                    Percentage of eligible students who have completed their active evaluation form.
                  </p>
                </div>
              </Panel>
            </motion.section>

            <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
              <Panel className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[13px] font-medium text-[#101A2E]/55">Open forms</p>
                  <p className="text-[12px] text-[#101A2E]/45 mt-0.5">Active across classes</p>
                </div>
                <p className="font-heading text-[32px] font-bold text-[#0E6E78] leading-none tabular-nums">
                  <AnimatedNumber value={overview.openFormsCount} />
                </p>
              </Panel>

              <Panel className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[13px] font-medium text-[#101A2E]/55">Active faculty</p>
                  <p className="text-[12px] text-[#101A2E]/45 mt-0.5 tabular-nums">
                    Across {overview.totalClasses} classes
                  </p>
                </div>
                <p className="font-heading text-[32px] font-bold text-[#101A2E] leading-none tabular-nums">
                  <AnimatedNumber value={overview.totalTeachers} />
                </p>
              </Panel>

              <Panel className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-[13px] font-medium text-[#101A2E]/55">Enrolled students</p>
                  <p className="text-[12px] text-[#101A2E]/45 mt-0.5">Imported roster</p>
                </div>
                <p className="font-heading text-[32px] font-bold text-[#101A2E] leading-none tabular-nums">
                  <AnimatedNumber value={overview.totalStudents} />
                </p>
              </Panel>
            </div>
          </div>

          {/* Forms Timeline List */}
          <section aria-labelledby="recent-forms-heading">
            <div className="px-1 pb-3 flex items-center justify-between gap-3">
              <h2
                id="recent-forms-heading"
                className="font-heading text-[19px] font-bold text-[#101A2E]"
              >
                Evaluation forms
              </h2>
              <Link
                to="/admin/forms"
                className="text-[13px] font-semibold text-[#0E6E78] hover:text-[#0A565E] transition-colors whitespace-nowrap"
              >
                View all
              </Link>
            </div>

            <Panel className="divide-y divide-[#101A2E]/[0.06] overflow-hidden">
              {overview.recentForms.length === 0 ? (
                <p className="p-8 text-center text-[14px] text-[#101A2E]/55">
                  No evaluation forms created yet.
                </p>
              ) : (
                overview.recentForms.map((form) => {
                  const pct =
                    form.eligibleCount > 0
                      ? Math.min(100, Math.round((form.submittedCount / form.eligibleCount) * 1000) / 10)
                      : 0;
                  return (
                    <div
                      key={form.id}
                      className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-[#F7F9FC] transition-colors"
                    >
                      <div className="min-w-0 flex items-start gap-3.5">
                        <span
                          aria-hidden="true"
                          className={`w-2.5 h-2.5 rounded-full mt-2 shrink-0 ${
                            form.availability === 'open'
                              ? 'bg-[#17643A]'
                              : form.availability === 'draft'
                              ? 'bg-[#5B358D]'
                              : 'bg-[#101A2E]/25'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                              {form.title}
                            </h3>
                            <FeedbackStateBadge state={form.availability} />
                          </div>
                          <p className="text-[13px] text-[#101A2E]/60 mt-1">
                            {form.className} · {form.semester} · Min{' '}
                            <span className="tabular-nums">{form.minAttendance}%</span> ·{' '}
                            <span className="tabular-nums">{form.openDate}</span> to{' '}
                            <span className="tabular-nums">{form.closeDate}</span>
                          </p>
                        </div>
                      </div>

                      <div className="w-full lg:w-72 shrink-0 pl-6 lg:pl-0">
                        <div className="flex justify-between text-[12px] font-medium text-[#101A2E]/75 tabular-nums mb-1.5">
                          <span>Response rate</span>
                          <span className="font-semibold text-[#101A2E]">
                            {form.submittedCount}/{form.eligibleCount} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.5, ease: EASE_SETTLE }}
                            className="h-full rounded-full bg-[#0E6E78]"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </Panel>
          </section>

          {/* Quick Workflows */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/admin/students"
              className="group rounded-[20px] bg-white shadow-panel hover:bg-[#F7F9FC] p-5 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-[12px] bg-[#E4F1F2] text-[#0E6E78] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                    Import attendance
                  </h3>
                  <p className="text-[13px] text-[#101A2E]/55 mt-0.5 leading-snug">
                    Upload student rosters with row preview and validation.
                  </p>
                </div>
              </div>
              <ArrowRight
                className="w-4 h-4 text-[#101A2E]/35 group-hover:text-[#0E6E78] group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </Link>

            <Link
              to="/admin/assignments"
              className="group rounded-[20px] bg-white shadow-panel hover:bg-[#F7F9FC] p-5 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-[12px] bg-[#E4F1F2] text-[#0E6E78] flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                    Subject mapping
                  </h3>
                  <p className="text-[13px] text-[#101A2E]/55 mt-0.5 leading-snug">
                    Assign faculty members to class subjects per semester.
                  </p>
                </div>
              </div>
              <ArrowRight
                className="w-4 h-4 text-[#101A2E]/35 group-hover:text-[#0E6E78] group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </Link>

            <Link
              to="/admin/analysis"
              className="group rounded-[20px] bg-white shadow-panel hover:bg-[#F7F9FC] p-5 flex items-center justify-between gap-4 transition-colors"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-[12px] bg-[#E4F1F2] text-[#0E6E78] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                    Evaluation analysis
                  </h3>
                  <p className="text-[13px] text-[#101A2E]/55 mt-0.5 leading-snug">
                    Rankings, score distributions, and Excel/PDF reports.
                  </p>
                </div>
              </div>
              <ArrowRight
                className="w-4 h-4 text-[#101A2E]/35 group-hover:text-[#0E6E78] group-hover:translate-x-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
