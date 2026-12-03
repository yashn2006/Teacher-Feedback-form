import React, { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
  EyeOff,
  FileSpreadsheet,
  FileText,
  MessageSquare,
} from 'lucide-react';
import { MIN_RESPONSES_TO_SHOW } from '../../../shared/analysisPrivacy';
import { api } from '../../services/api';
import { downloadAnalysisExcel, downloadAnalysisPdf } from '../../services/feedbackExports';
import {
  AdminUser,
  AnalysisFilters,
  AnalysisReportPayload,
  CLASS_LEVELS,
  ClassLevel,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { TeacherAnalysisList } from './TeacherAnalysisList';

const analysisTabs = [
  { id: 'overall', label: 'Overall Tab' },
  { id: 'class', label: 'Class Tab (FY–PG-II)' },
  { id: 'teachers', label: 'Teachers' },
] as const;
const defaultAcademicYear = '2026-27';

export function AdminAnalysisPage() {
  const { adminUser } = useOutletContext<{ adminUser: Omit<AdminUser, 'password'> }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filterOptions, setFilterOptions] = useState<{
    academicYears: string[];
    courses: string[];
    semesters: string[];
    levels: ClassLevel[];
  }>({
    academicYears: [],
    courses: [],
    semesters: ['Semester I', 'Semester II', 'Semester III', 'Semester IV', 'Semester V', 'Semester VI'],
    levels: ['FY', 'SY', 'TY', 'PG-I', 'PG-II'],
  });

  const isHod = adminUser.role === 'hod';
  const activeTab = analysisTabs.find((tab) => tab.id === searchParams.get('tab'))?.id ?? 'overall';
  const isTeacherTab = activeTab === 'teachers';
  const [selectedLevel, setSelectedLevel] = useState<ClassLevel>('SY');
  const preferredYear = filterOptions.academicYears.includes(defaultAcademicYear)
    ? defaultAcademicYear
    : filterOptions.academicYears[0] ?? defaultAcademicYear;
  const academicYear = searchParams.get('academicYear') || preferredYear;
  const semester = searchParams.get('semester') || 'ALL';
  const academicYears = academicYear === 'ALL' || filterOptions.academicYears.includes(academicYear)
    ? filterOptions.academicYears
    : [academicYear, ...filterOptions.academicYears];
  const semesters = semester === 'ALL' || filterOptions.semesters.includes(semester)
    ? filterOptions.semesters
    : [semester, ...filterOptions.semesters];
  const [course, setCourse] = useState<string>(
    isHod && adminUser.course ? adminUser.course : 'ALL'
  );

  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; report: AnalysisReportPayload | null; error: string | null } | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [exportError, setExportError] = useState<{ key: string; message: string } | null>(null);
  const level = activeTab === 'class' ? selectedLevel : 'ALL';
  const effectiveCourse = isHod && adminUser.course ? adminUser.course : course;
  const reportKey = JSON.stringify([academicYear, semester, level, effectiveCourse, adminUser.id, adminUser.role, retry]);
  const current = result?.key === reportKey ? result : null;
  const report = current?.report ?? null;
  const error = current?.error ?? null;
  const loading = current === null;
  const canExport = Boolean(report?.teacherRankings.length);
  const filters = useMemo<AnalysisFilters>(() => ({ academicYear, semester, level, course: effectiveCourse }),
    [academicYear, semester, level, effectiveCourse]);

  useEffect(() => {
    if (isTeacherTab) return;
    let active = true;
    api.getAnalysisReport(filters, adminUser)
      .then((data) => {
        if (!active) return;
        setResult({ key: reportKey, report: data, error: null });
        setSelectedTeacherId(data.teacherRankings[0]?.teacherId ?? null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setResult({
          key: reportKey,
          report: null,
          error: err instanceof Error ? err.message : 'Unable to generate analysis report.',
        });
      });
    return () => { active = false; };
  }, [filters, adminUser, isTeacherTab, reportKey]);

  // Drop-down values come from the server (an HOD only receives their own course).
  useEffect(() => {
    let active = true;
    api.getFilterOptions()
      .then((options) => {
        if (active) setFilterOptions(options);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  function updateView(params: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    Object.entries(params).forEach(([key, value]) => next.set(key, value));
    setSearchParams(next, { replace: true });
  }

  function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const tabCount = analysisTabs.length;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = (index + tabCount - 1) % tabCount; break;
      case 'ArrowRight': next = (index + 1) % tabCount; break;
      case 'Home': next = 0; break;
      case 'End': next = tabCount - 1; break;
      default: return;
    }
    event.preventDefault();
    const tab = analysisTabs[next].id;
    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`#analysis-tab-${tab}`)?.focus();
    updateView({ tab });
  }

  async function handleExport(format: 'pdf' | 'xlsx') {
    if (!canExport || exporting !== null) return;
    setExporting(format);
    setExportError(null);
    try {
      const latest = await api.getAnalysisReport(filters, adminUser);
      if (format === 'pdf') downloadAnalysisPdf(latest);
      else downloadAnalysisExcel(latest);
    } catch (err) {
      setExportError({ key: reportKey, message: err instanceof Error ? err.message : 'Unable to export the analysis.' });
    } finally {
      setExporting(null);
    }
  }

  const selectedTeacher = useMemo(() => {
    if (!report || !selectedTeacherId) return null;
    return report.teacherRankings.find((t) => t.teacherId === selectedTeacherId) ?? null;
  }, [report, selectedTeacherId]);
  const selectedTeacherComments = selectedTeacherId ? report?.teacherComments[selectedTeacherId] ?? [] : [];

  const maxDistCount = useMemo(() => {
    if (!report) return 1;
    return Math.max(1, ...report.ratingDistribution.map((d) => d.count ?? 0));
  }, [report]);
  const panelProps = { id: 'analysis-results', role: 'tabpanel', 'aria-labelledby': `analysis-tab-${activeTab}` };

  return (
    <div className="space-y-6">
      {/* Header + Export Controls */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D]">
            Evaluation Analysis
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {isHod
              ? `Department-scoped faculty performance analytics for ${report?.scope.course ?? adminUser.course}.`
              : 'Institution-wide teacher performance, category breakdowns, and participation metrics.'}
          </p>
        </div>

        {!isTeacherTab && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
            <button
              type="button"
              disabled={!canExport || exporting !== null}
              onClick={() => handleExport('xlsx')}
              className="min-h-[44px] px-4 py-2 border border-slate-400 bg-white hover:bg-slate-50 disabled:opacity-50 text-sm font-medium text-[#0F1B2D] inline-flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#0B6E79]" aria-hidden="true" />
              <span>{exporting === 'xlsx' ? 'Preparing Excel…' : 'Export Excel'}</span>
            </button>

            <button
              type="button"
              disabled={!canExport || exporting !== null}
              onClick={() => handleExport('pdf')}
              className="min-h-[44px] px-4 py-2 bg-[#0B6E79] hover:bg-[#08545D] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4" aria-hidden="true" />
              <span>{exporting === 'pdf' ? 'Preparing PDF…' : 'Export PDF'}</span>
            </button>
          </div>
        )}
      </div>
      {!isTeacherTab && exportError?.key === reportKey && (
        <p role="alert" className="border border-red-300 bg-white p-3 text-sm text-red-800 print:hidden">
          {exportError.message}
        </p>
      )}

      {/* Analysis tabs and filters */}
      <section aria-label="Analysis scope and filters" className="bg-white border border-slate-300 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div role="tablist" aria-label="Analysis view" className="flex flex-wrap items-center border border-slate-300 bg-[#EDF1F5] p-1">
            {analysisTabs.map(({ id, label }, index) => (
              <button
                key={id}
                id={`analysis-tab-${id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                aria-controls="analysis-results"
                tabIndex={activeTab === id ? 0 : -1}
                onClick={() => updateView({ tab: id })}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`min-h-[44px] px-3 sm:px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  activeTab === id ? 'bg-[#0F1B2D] text-white' : 'text-[#0F1B2D] hover:bg-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'class' && (
            <div role="group" aria-label="Select class level" className="flex flex-wrap gap-1.5">
              {CLASS_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  aria-pressed={selectedLevel === lvl}
                  className={`min-h-[44px] min-w-[52px] px-3 text-sm font-semibold border transition-colors cursor-pointer ${
                    selectedLevel === lvl
                      ? 'bg-[#0B6E79] border-[#0B6E79] text-white'
                      : 'bg-white border-slate-300 text-[#0F1B2D] hover:bg-slate-50'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 gap-4 ${isTeacherTab ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          <div>
            <label htmlFor="ana-year" className="block text-xs font-medium text-slate-700 mb-1">
              Academic Year
            </label>
            <select
              id="ana-year"
              value={academicYear}
              onChange={(e) => updateView({ academicYear: e.target.value })}
              className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
            >
              {(isTeacherTab || academicYear === 'ALL') && <option value="ALL">All Academic Years</option>}
              {academicYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ana-sem" className="block text-xs font-medium text-slate-700 mb-1">
              Semester
            </label>
            <select
              id="ana-sem"
              value={semester}
              onChange={(e) => updateView({ semester: e.target.value })}
              className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
            >
              <option value="ALL">All Semesters</option>
              {semesters.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {!isTeacherTab && (
            <div>
              <label htmlFor="ana-course" className="block text-xs font-medium text-slate-700 mb-1">
                Course {isHod ? '(Locked to HOD Scope)' : ''}
              </label>
              <select
                id="ana-course"
                disabled={isHod}
                value={effectiveCourse}
                onChange={(e) => setCourse(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D] disabled:bg-[#EDF1F5] disabled:text-slate-700"
              >
                {!isHod && <option value="ALL">All Courses</option>}
                {filterOptions.courses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {isTeacherTab && (
        <div {...panelProps}>
          <TeacherAnalysisList
            key={JSON.stringify([adminUser.id, adminUser.role, adminUser.course])}
            academicYear={academicYear}
            semester={semester}
          />
        </div>
      )}
      {!isTeacherTab && loading && (
        <div {...panelProps}><LoadingState label="Computing faculty analytics..." rows={5} /></div>
      )}
      {!isTeacherTab && error !== null && (
        <div {...panelProps}><ErrorState headingLevel={2} message={error} onRetry={() => setRetry((n) => n + 1)} /></div>
      )}

      {!isTeacherTab && report && (
        <div {...panelProps} className="space-y-6">
          {/* Privacy Threshold Notice (< 5 responses hidden) */}
          {report.summary.hiddenTeachersCount > 0 && (
            <div
              role="note"
              className="bg-white border border-slate-400 p-4 flex items-start gap-3 text-sm text-[#0F1B2D]"
            >
              <EyeOff className="w-5 h-5 text-[#0B6E79] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Anonymity Rule Active: {report.summary.hiddenTeachersCount} teacher evaluation
                  {report.summary.hiddenTeachersCount === 1 ? '' : 's'} with fewer than {MIN_RESPONSES_TO_SHOW} responses hidden
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  To protect student confidentiality, faculty with fewer than {MIN_RESPONSES_TO_SHOW} submitted evaluations are
                  excluded from rankings, averages, and exports.
                </p>
              </div>
            </div>
          )}

          {report.teacherRankings.length === 0 ? (
            <EmptyState
              headingLevel={2}
              title="No Publishable Evaluation Data"
              description={`No teachers in the selected filters currently meet the minimum threshold of ${MIN_RESPONSES_TO_SHOW} responses.`}
              actionLabel="Reset Filters"
              onAction={() => {
                updateView({ tab: 'overall', semester: 'ALL' });
                if (!isHod) setCourse('ALL');
              }}
            />
          ) : (
            <div className="space-y-6">
              {/* KPI Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-300 p-5">
                  <p className="text-xs text-slate-600 uppercase font-medium">Overall Mean Score</p>
                  <p className="font-heading text-3xl font-bold text-[#0B6E79] tabular-nums mt-1.5">
                     {report.summary.overallAverage?.toFixed(2) ?? '—'}{' '}
                    <span className="text-base font-normal text-slate-500">/ 5.00</span>
                  </p>
                </div>

                <div className="bg-white border border-slate-300 p-5">
                  <p className="text-xs text-slate-600 uppercase font-medium">Response Rate</p>
                  <p className="font-heading text-3xl font-bold text-[#0F1B2D] tabular-nums mt-1.5">
                     {report.summary.responseRate === null ? '—' : `${report.summary.responseRate}%`}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                     {report.summary.responseRate === null
                       ? 'Not enough responses to show a rate'
                       : `${report.summary.totalResponses} of ${report.summary.totalEligible} eligible students`}
                  </p>
                </div>

                <div className="bg-white border border-slate-300 p-5">
                  <p className="text-xs text-slate-600 uppercase font-medium">Published Teachers</p>
                  <p className="font-heading text-3xl font-bold text-[#0F1B2D] tabular-nums mt-1.5">
                    {report.summary.visibleTeachersCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Meeting ≥ {MIN_RESPONSES_TO_SHOW} response threshold</p>
                </div>

                <div className="bg-white border border-slate-300 p-5">
                  <p className="text-xs text-slate-600 uppercase font-medium">{`Hidden (< ${MIN_RESPONSES_TO_SHOW} Resp.)`}</p>
                  <p className="font-heading text-3xl font-bold text-slate-700 tabular-nums mt-1.5">
                    {report.summary.hiddenTeachersCount}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">Protected for anonymity</p>
                </div>
              </div>

              {/* Charts Grid: 1. Teacher Ranking Bar Chart & 2. Category Averages */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* Chart 1: Teacher Ranking Bar Chart */}
                <section
                  aria-labelledby="chart-ranking-heading"
                  className="xl:col-span-7 bg-white border border-slate-300 p-5 sm:p-6 print:hidden"
                >
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
                    <div>
                      <h2 id="chart-ranking-heading" className="font-heading text-lg font-bold text-[#0F1B2D]">
                        Teacher Ranking Bar Chart
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                         Mean score out of 5.00 (teachers with ≥ {MIN_RESPONSES_TO_SHOW} responses only)
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3.5" role="list" aria-label="Teacher ranking scores">
                    {report.teacherRankings.map((item, idx) => {
                      const barWidth = Math.max(4, (item.averageScore / 5) * 100);
                      const isSelected = selectedTeacherId === item.teacherId;
                      return (
                        <button
                          key={item.assignmentId}
                          type="button"
                          onClick={() => setSelectedTeacherId(item.teacherId)}
                          className={`w-full text-left p-2.5 border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#0B6E79] bg-[#E6F2F3]/60'
                              : 'border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm mb-1.5">
                            <span className="font-semibold text-[#0F1B2D]">
                              <span className="font-mono text-xs text-slate-500 mr-2">#{idx + 1}</span>
                              {item.teacherName}
                            </span>
                            <span className="font-mono text-sm font-bold text-[#0B6E79] tabular-nums">
                              {item.averageScore.toFixed(2)} / 5.00
                            </span>
                          </div>
                          <div className="h-5 w-full bg-[#EDF1F5] border border-slate-300">
                            <div
                              className="h-full bg-[#0B6E79]"
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-600 mt-1">
                            <span className="inline-flex flex-wrap items-center gap-1.5">
                              <span>
                                {item.subjectCode} · {item.subjectName} ({item.className})
                              </span>
                              <span className="border border-[#0B6E79] bg-[#E6F2F3] px-1.5 py-0.5 text-[11px] font-semibold text-[#08545D]">
                                {item.teachingMode}
                              </span>
                            </span>
                            <span className="tabular-nums font-medium">n = {item.responseCount} responses</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Chart 2: Category Averages + Chart 3: 1-5 Distribution */}
                <div className="xl:col-span-5 space-y-6">
                  {/* Category Averages */}
                  <section
                    aria-labelledby="chart-cat-heading"
                    className="bg-white border border-slate-300 p-5 sm:p-6"
                  >
                    <h2 id="chart-cat-heading" className="font-heading text-lg font-bold text-[#0F1B2D]">
                      Category Averages
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 pb-4 border-b border-slate-200">
                      Aggregated mean across evaluation dimensions
                    </p>
                    <div className="mt-4 space-y-4">
                      {report.categoryAverages.map((cat) => {
                        const pct = (cat.average / 5) * 100;
                        return (
                          <div key={cat.category}>
                            <div className="flex justify-between gap-2 text-xs sm:text-sm mb-1">
                              <span className="font-medium text-[#0F1B2D]">{cat.category}</span>
                              <span className="font-mono font-bold text-[#0F1B2D] tabular-nums shrink-0">
                                {cat.average.toFixed(2)}
                              </span>
                            </div>
                            <div className="h-3.5 w-full bg-[#EDF1F5] border border-slate-300">
                              <div className="h-full bg-[#0F1B2D]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* 1-5 Rating Distribution */}
                  <section
                    aria-labelledby="chart-dist-heading"
                    className="bg-white border border-slate-300 p-5 sm:p-6"
                  >
                    <h2 id="chart-dist-heading" className="font-heading text-lg font-bold text-[#0F1B2D]">
                      1–5 Rating Distribution
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5 pb-4 border-b border-slate-200">
                      Share of all submitted item ratings
                    </p>
                    <div className="mt-4 space-y-3">
                      {report.ratingDistribution
                        .slice()
                        .reverse()
                        .map((d) => {
                          const w = Math.round(((d.count ?? 0) / maxDistCount) * 100);
                          return (
                            <div key={d.rating} className="grid grid-cols-12 items-center gap-2 text-xs">
                              <span className="col-span-4 font-medium text-[#0F1B2D] truncate">
                                {d.rating} · {d.label}
                              </span>
                              <div className="col-span-5 h-4 bg-[#EDF1F5] border border-slate-300">
                                <div className="h-full bg-[#0B6E79]" style={{ width: `${w}%` }} />
                              </div>
                              <span className="col-span-3 text-right font-mono tabular-nums text-slate-700">
                                 {d.count === null ? `Hidden (<${MIN_RESPONSES_TO_SHOW})` : `${d.percent}% (${d.count})`}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </section>
                </div>
              </div>

              {/* Chart 4: Response Rate Breakdown + Teacher Comments Panel */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section
                  aria-labelledby="chart-response-heading"
                  className="xl:col-span-7 bg-white border border-slate-300 p-5 sm:p-6"
                >
                  <h2 id="chart-response-heading" className="font-heading text-lg font-bold text-[#0F1B2D]">
                    Class Response Rate Breakdown
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 pb-4 border-b border-slate-200">
                    Submissions vs eligible students per active class form
                  </p>
                  {report.classResponseRates.length === 0 && (
                    <p className="text-sm text-slate-600 pt-4">No classes have enough submissions to show a response rate.</p>
                  )}
                  <div className="mt-4 space-y-4">
                    {report.classResponseRates.map((cr) => (
                      <div key={`${cr.classId}-${cr.academicYear}-${cr.semester}`}>
                        <div className="flex flex-wrap justify-between gap-2 text-xs sm:text-sm mb-1.5">
                          <span className="font-medium text-[#0F1B2D]">
                            {cr.className} · {cr.semester}
                          </span>
                          <span className="font-mono tabular-nums text-slate-700">
                            {cr.rate === null ? 'Rate hidden' : `${cr.submitted}/${cr.eligible} (${cr.rate}%)`}
                          </span>
                        </div>
                        <div className="h-3.5 w-full bg-[#EDF1F5] border border-slate-300">
                          <div className="h-full bg-[#0B6E79]" style={{ width: `${cr.rate ?? 0}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Qualitative Comments for Selected Teacher */}
                <section
                  aria-labelledby="comments-heading"
                  className="xl:col-span-5 bg-white border border-slate-300 p-5 sm:p-6 print:hidden"
                >
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-slate-200">
                    <div>
                      <h2 id="comments-heading" className="font-heading text-lg font-bold text-[#0F1B2D] flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-[#0B6E79]" aria-hidden="true" />
                        <span>Student Remarks</span>
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {selectedTeacher?.teacherName ?? 'Select a teacher in the ranking chart'}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Comments are shown without dates or class details to protect anonymity.
                      </p>
                    </div>
                  </div>

                  {selectedTeacherComments.length === 0 ? (
                    <p className="text-sm text-slate-600 py-6">
                      No written student comments recorded for this faculty selection.
                    </p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {selectedTeacherComments.map((c, idx) => (
                        <li
                          key={c.id ?? idx}
                          className="p-3.5 bg-[#EDF1F5] border border-slate-200 text-sm text-[#0F1B2D]"
                        >
                          <p>&ldquo;{c.text}&rdquo;</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
