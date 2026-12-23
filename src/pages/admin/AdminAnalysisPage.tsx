import { useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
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
  CLASS_LEVELS,
  type AdminUser,
  type AnalysisFilters,
  type AnalysisReportPayload,
  type ClassLevel,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  AnimatedNumber,
  Button,
  EASE_SETTLE,
  LargePageHeader,
  Panel,
  SegmentedControl,
  SelectField,
  SPRING_GLIDE,
  StatusPill,
} from '../../components/ui';
import { TeacherAnalysisList } from './TeacherAnalysisList';

const analysisTabs = [
  { id: 'overall', label: 'Overall' },
  { id: 'class', label: 'By class' },
  { id: 'teachers', label: 'Teachers' },
] as const;

type AnalysisTabId = (typeof analysisTabs)[number]['id'];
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
    semesters: [
      'Semester I',
      'Semester II',
      'Semester III',
      'Semester IV',
      'Semester V',
      'Semester VI',
    ],
    levels: ['FY', 'SY', 'TY', 'PG-I', 'PG-II'],
  });

  const isHod = adminUser.role === 'hod';
  const activeTab: AnalysisTabId =
    analysisTabs.find((tab) => tab.id === searchParams.get('tab'))?.id ?? 'overall';
  const isTeacherTab = activeTab === 'teachers';
  const [selectedLevel, setSelectedLevel] = useState<ClassLevel>('SY');
  const preferredYear = filterOptions.academicYears.includes(defaultAcademicYear)
    ? defaultAcademicYear
    : filterOptions.academicYears[0] ?? defaultAcademicYear;
  const academicYear = searchParams.get('academicYear') || preferredYear;
  const semester = searchParams.get('semester') || 'ALL';
  const academicYears =
    academicYear === 'ALL' || filterOptions.academicYears.includes(academicYear)
      ? filterOptions.academicYears
      : [academicYear, ...filterOptions.academicYears];
  const semesters =
    semester === 'ALL' || filterOptions.semesters.includes(semester)
      ? filterOptions.semesters
      : [semester, ...filterOptions.semesters];
  const [course, setCourse] = useState<string>(
    isHod && adminUser.course ? adminUser.course : 'ALL'
  );

  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    report: AnalysisReportPayload | null;
    error: string | null;
  } | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);
  const [exportError, setExportError] = useState<{ key: string; message: string } | null>(null);
  const level = activeTab === 'class' ? selectedLevel : 'ALL';
  const effectiveCourse = isHod && adminUser.course ? adminUser.course : course;
  const reportKey = JSON.stringify([
    academicYear,
    semester,
    level,
    effectiveCourse,
    adminUser.id,
    adminUser.role,
    retry,
  ]);
  const current = result?.key === reportKey ? result : null;
  const report = current?.report ?? null;
  const error = current?.error ?? null;
  const loading = current === null;
  const canExport = Boolean(report?.teacherRankings.length);
  const filters = useMemo<AnalysisFilters>(
    () => ({ academicYear, semester, level, course: effectiveCourse }),
    [academicYear, semester, level, effectiveCourse]
  );

  useEffect(() => {
    if (isTeacherTab) return;
    let active = true;
    api
      .getAnalysisReport(filters, adminUser)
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
    return () => {
      active = false;
    };
  }, [filters, adminUser, isTeacherTab, reportKey]);

  useEffect(() => {
    let active = true;
    api
      .getFilterOptions()
      .then((options) => {
        if (active) setFilterOptions(options);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  function updateView(params: Record<string, string>) {
    const next = new URLSearchParams(searchParams);
    Object.entries(params).forEach(([key, value]) => next.set(key, value));
    setSearchParams(next, { replace: true });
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
      setExportError({
        key: reportKey,
        message: err instanceof Error ? err.message : 'Unable to export the analysis.',
      });
    } finally {
      setExporting(null);
    }
  }

  const selectedTeacher = useMemo(() => {
    if (!report || !selectedTeacherId) return null;
    return report.teacherRankings.find((t) => t.teacherId === selectedTeacherId) ?? null;
  }, [report, selectedTeacherId]);
  const selectedTeacherComments = selectedTeacherId
    ? report?.teacherComments[selectedTeacherId] ?? []
    : [];

  const maxDistCount = useMemo(() => {
    if (!report) return 1;
    return Math.max(1, ...report.ratingDistribution.map((d) => d.count ?? 0));
  }, [report]);

  const panelProps = {
    id: 'analysis-results',
    role: 'tabpanel',
    'aria-labelledby': `analysis-tab-${activeTab}`,
  };

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Analysis"
        subtitle={
          isHod
            ? `Department-scoped faculty analytics for ${report?.scope.course ?? adminUser.course}.`
            : 'Institution-wide teacher performance, category breakdowns, and participation metrics.'
        }
        actions={
          !isTeacherTab ? (
            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <Button
                variant="secondary"
                disabled={!canExport || exporting !== null}
                loading={exporting === 'xlsx'}
                loadingLabel="Preparing Excel…"
                onClick={() => handleExport('xlsx')}
              >
                <FileSpreadsheet className="w-4 h-4 text-[#0E6E78]" aria-hidden="true" />
                <span>Export Excel</span>
              </Button>
              <Button
                variant="primary"
                disabled={!canExport || exporting !== null}
                loading={exporting === 'pdf'}
                loadingLabel="Preparing PDF…"
                onClick={() => handleExport('pdf')}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Export PDF</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      {!isTeacherTab && exportError?.key === reportKey && (
        <p
          role="alert"
          className="rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[14px] text-[#B42318] print:hidden"
        >
          {exportError.message}
        </p>
      )}

      {/* Tabs & Filters */}
      <Panel className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#101A2E]/[0.06]">
          <SegmentedControl<AnalysisTabId>
            ariaLabel="Analysis view"
            value={activeTab}
            onChange={(id) => updateView({ tab: id })}
            options={analysisTabs.map((t) => ({ value: t.id, label: t.label }))}
          />

          {activeTab === 'class' && (
            <div role="group" aria-label="Select class level" className="flex flex-wrap gap-1.5">
              {CLASS_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSelectedLevel(lvl)}
                  aria-pressed={selectedLevel === lvl}
                  className={`min-h-[38px] min-w-[50px] px-3 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                    selectedLevel === lvl
                      ? 'bg-[#0E6E78] text-white'
                      : 'bg-[#F4F7FA] text-[#101A2E] hover:bg-[#E4F1F2] hover:text-[#0A565E]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 gap-3.5 ${isTeacherTab ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          <SelectField
            id="ana-year"
            label="Academic year"
            value={academicYear}
            onChange={(val) => updateView({ academicYear: val })}
            options={[
              ...(isTeacherTab || academicYear === 'ALL'
                ? [{ value: 'ALL', label: 'All academic years' }]
                : []),
              ...academicYears.map((y) => ({ value: y, label: y })),
            ]}
          />

          <SelectField
            id="ana-sem"
            label="Semester"
            value={semester}
            onChange={(val) => updateView({ semester: val })}
            options={[
              { value: 'ALL', label: 'All semesters' },
              ...semesters.map((s) => ({ value: s, label: s })),
            ]}
          />

          {!isTeacherTab && (
            <SelectField
              id="ana-course"
              label={isHod ? 'Course (locked to HOD scope)' : 'Course'}
              disabled={isHod}
              value={effectiveCourse}
              onChange={setCourse}
              options={[
                ...(!isHod ? [{ value: 'ALL', label: 'All courses' }] : []),
                ...filterOptions.courses.map((c) => ({ value: c, label: c })),
              ]}
            />
          )}
        </div>
      </Panel>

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
        <div {...panelProps}>
          <LoadingState label="Computing faculty analytics…" rows={5} />
        </div>
      )}

      {!isTeacherTab && error !== null && (
        <div {...panelProps}>
          <ErrorState headingLevel={2} message={error} onRetry={() => setRetry((n) => n + 1)} />
        </div>
      )}

      {!isTeacherTab && report && (
        <div {...panelProps} className="space-y-6">
          {/* Privacy Threshold Notice */}
          {report.summary.hiddenTeachersCount > 0 && (
            <div
              role="note"
              className="rounded-[18px] bg-[#E4F1F2] px-5 py-4 flex items-start gap-3 text-[14px] text-[#0A565E]"
            >
              <EyeOff className="w-5 h-5 shrink-0 mt-0.5 text-[#0E6E78]" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#101A2E]">
                  Anonymity rule active: {report.summary.hiddenTeachersCount} teacher evaluation
                  {report.summary.hiddenTeachersCount === 1 ? '' : 's'} with fewer than{' '}
                  {MIN_RESPONSES_TO_SHOW} responses hidden
                </p>
                <p className="text-[13px] text-[#0A565E]/85 mt-0.5">
                  Faculty with fewer than {MIN_RESPONSES_TO_SHOW} submitted evaluations are
                  excluded from rankings, averages, and exports.
                </p>
              </div>
            </div>
          )}

          {report.teacherRankings.length === 0 ? (
            <EmptyState
              headingLevel={2}
              title="No publishable evaluation data"
              description={`No teachers in the selected filters currently meet the minimum threshold of ${MIN_RESPONSES_TO_SHOW} responses.`}
              actionLabel="Reset filters"
              onAction={() => {
                updateView({ tab: 'overall', semester: 'ALL' });
                if (!isHod) setCourse('ALL');
              }}
            />
          ) : (
            <div className="space-y-6">
              {/* Striking Ink-Navy Hero Panel */}
              <Panel
                tone="navy"
                className="rounded-[28px] p-7 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-6 space-y-2">
                  <p className="text-[13px] font-medium text-white/65">Overall mean score</p>
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-heading text-[56px] sm:text-[68px] font-bold leading-none text-white tabular-nums">
                      {report.summary.overallAverage !== null ? (
                        <AnimatedNumber value={report.summary.overallAverage} decimals={2} />
                      ) : (
                        '—'
                      )}
                    </span>
                    <span className="text-[20px] font-medium text-white/45 tabular-nums">
                      / 5.00
                    </span>
                  </div>
                  <p className="text-[13px] text-white/60 pt-1">
                    {report.summary.responseRate === null
                      ? 'Not enough responses to show a response rate'
                      : `${report.summary.totalResponses} of ${report.summary.totalEligible} eligible students responded`}
                  </p>
                </div>

                <div className="lg:col-span-6 grid grid-cols-3 gap-3 sm:gap-4">
                  <div className="rounded-[18px] bg-white/[0.08] p-4">
                    <p className="text-[12px] text-white/60">Response rate</p>
                    <p className="font-heading text-[24px] sm:text-[28px] font-bold text-white tabular-nums mt-1 leading-none">
                      {report.summary.responseRate === null ? (
                        '—'
                      ) : (
                        <AnimatedNumber value={report.summary.responseRate} suffix="%" />
                      )}
                    </p>
                  </div>
                  <div className="rounded-[18px] bg-white/[0.08] p-4">
                    <p className="text-[12px] text-white/60">Published</p>
                    <p className="font-heading text-[24px] sm:text-[28px] font-bold text-white tabular-nums mt-1 leading-none">
                      <AnimatedNumber value={report.summary.visibleTeachersCount} />
                    </p>
                  </div>
                  <div className="rounded-[18px] bg-white/[0.08] p-4">
                    <p className="text-[12px] text-white/60">{`Hidden (<${MIN_RESPONSES_TO_SHOW})`}</p>
                    <p className="font-heading text-[24px] sm:text-[28px] font-bold text-white/80 tabular-nums mt-1 leading-none">
                      <AnimatedNumber value={report.summary.hiddenTeachersCount} />
                    </p>
                  </div>
                </div>
              </Panel>

              {/* Rankings + Category Averages + Distribution */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section
                  aria-labelledby="chart-ranking-heading"
                  className="xl:col-span-7 print:hidden"
                >
                  <Panel className="p-5 sm:p-6">
                    <div className="pb-4 border-b border-[#101A2E]/[0.06]">
                      <h2
                        id="chart-ranking-heading"
                        className="font-heading text-[19px] font-bold text-[#101A2E]"
                      >
                        Teacher rankings
                      </h2>
                      <p className="text-[13px] text-[#101A2E]/55 mt-0.5">
                        Mean score out of 5.00 (teachers with ≥ {MIN_RESPONSES_TO_SHOW} responses)
                      </p>
                    </div>

                    <div className="mt-4 space-y-2" role="list" aria-label="Teacher ranking scores">
                      {report.teacherRankings.map((item, idx) => {
                        const barWidth = Math.max(4, (item.averageScore / 5) * 100);
                        const isSelected = selectedTeacherId === item.teacherId;
                        return (
                          <motion.button
                            layout
                            transition={SPRING_GLIDE}
                            key={item.assignmentId}
                            type="button"
                            onClick={() => setSelectedTeacherId(item.teacherId)}
                            className={`w-full text-left p-3.5 rounded-[16px] transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#E4F1F2] ring-1 ring-[#0E6E78]/30'
                                : 'hover:bg-[#F4F7FA]'
                            }`}
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2 text-[14px] mb-2">
                              <span className="font-semibold text-[#101A2E]">
                                <span className="text-[12px] text-[#101A2E]/45 tabular-nums mr-2">
                                  #{idx + 1}
                                </span>
                                {item.teacherName}
                              </span>
                              <span className="font-heading text-[16px] font-bold text-[#0E6E78] tabular-nums">
                                {item.averageScore.toFixed(2)}
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${barWidth}%` }}
                                transition={{ duration: 0.45, ease: EASE_SETTLE }}
                                className="h-full rounded-full bg-[#0E6E78]"
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#101A2E]/55 mt-2">
                              <span className="inline-flex flex-wrap items-center gap-1.5">
                                <span>
                                  {item.subjectCode} · {item.subjectName} ({item.className})
                                </span>
                                {item.subjectType !== 'Core' && (
                                  <StatusPill tone={item.subjectType === 'OE' ? 'teal' : 'purple'}>
                                    {item.electiveGroup
                                      ? `${item.subjectType} · ${item.electiveGroup}`
                                      : item.subjectType}
                                  </StatusPill>
                                )}
                                <StatusPill tone="teal">{item.teachingMode}</StatusPill>
                              </span>
                              <span className="tabular-nums font-medium">
                                n = {item.responseCount}
                              </span>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </Panel>
                </section>

                <div className="xl:col-span-5 space-y-6">
                  <Panel className="p-5 sm:p-6">
                    <h2
                      id="chart-cat-heading"
                      className="font-heading text-[18px] font-bold text-[#101A2E]"
                    >
                      Category averages
                    </h2>
                    <p className="text-[12px] text-[#101A2E]/55 mt-0.5 pb-4 border-b border-[#101A2E]/[0.06]">
                      Aggregated mean across evaluation dimensions
                    </p>
                    <div className="mt-4 space-y-4">
                      {report.categoryAverages.map((cat) => {
                        const pct = (cat.average / 5) * 100;
                        return (
                          <div key={cat.category}>
                            <div className="flex justify-between gap-2 text-[13px] mb-1.5">
                              <span className="font-medium text-[#101A2E]">{cat.category}</span>
                              <span className="font-semibold text-[#101A2E] tabular-nums shrink-0">
                                {cat.average.toFixed(2)}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${pct}%` }}
                                transition={{ duration: 0.45, ease: EASE_SETTLE }}
                                className="h-full rounded-full bg-[#101A2E]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </Panel>

                  <Panel className="p-5 sm:p-6">
                    <h2
                      id="chart-dist-heading"
                      className="font-heading text-[18px] font-bold text-[#101A2E]"
                    >
                      1–5 rating distribution
                    </h2>
                    <p className="text-[12px] text-[#101A2E]/55 mt-0.5 pb-4 border-b border-[#101A2E]/[0.06]">
                      Share of all submitted item ratings
                    </p>
                    <div className="mt-4 space-y-3">
                      {report.ratingDistribution
                        .slice()
                        .reverse()
                        .map((d) => {
                          const w = Math.round(((d.count ?? 0) / maxDistCount) * 100);
                          return (
                            <div key={d.rating} className="grid grid-cols-12 items-center gap-2 text-[12px]">
                              <span className="col-span-4 font-medium text-[#101A2E] truncate tabular-nums">
                                {d.rating} · {d.label}
                              </span>
                              <div className="col-span-5 h-2 rounded-full bg-[#EDF1F6] overflow-hidden">
                                <motion.div
                                  initial={{ width: 0 }}
                                  animate={{ width: `${w}%` }}
                                  transition={{ duration: 0.45, ease: EASE_SETTLE }}
                                  className="h-full rounded-full bg-[#0E6E78]"
                                />
                              </div>
                              <span className="col-span-3 text-right tabular-nums text-[#101A2E]/65">
                                {d.count === null
                                  ? `Hidden`
                                  : `${d.percent}% (${d.count})`}
                              </span>
                            </div>
                          );
                        })}
                    </div>
                  </Panel>
                </div>
              </div>

              {/* Class Response Rates + Anonymized Remarks */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <section aria-labelledby="chart-response-heading" className="xl:col-span-7">
                  <Panel className="p-5 sm:p-6">
                    <h2
                      id="chart-response-heading"
                      className="font-heading text-[18px] font-bold text-[#101A2E]"
                    >
                      Class response rates
                    </h2>
                    <p className="text-[12px] text-[#101A2E]/55 mt-0.5 pb-4 border-b border-[#101A2E]/[0.06]">
                      Submissions versus eligible students per active class form
                    </p>
                    {report.classResponseRates.length === 0 && (
                      <p className="text-[14px] text-[#101A2E]/55 pt-4">
                        No classes have enough submissions to show a response rate.
                      </p>
                    )}
                    <div className="mt-4 space-y-4">
                      {report.classResponseRates.map((cr) => (
                        <div key={`${cr.classId}-${cr.academicYear}-${cr.semester}`}>
                          <div className="flex flex-wrap justify-between gap-2 text-[13px] mb-1.5">
                            <span className="font-medium text-[#101A2E]">
                              {cr.className} · {cr.semester}
                            </span>
                            <span className="tabular-nums text-[#101A2E]/65 font-medium">
                              {cr.rate === null
                                ? 'Rate hidden'
                                : `${cr.submitted}/${cr.eligible} (${cr.rate}%)`}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${cr.rate ?? 0}%` }}
                              transition={{ duration: 0.45, ease: EASE_SETTLE }}
                              className="h-full rounded-full bg-[#0E6E78]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </Panel>
                </section>

                <section aria-labelledby="comments-heading" className="xl:col-span-5 print:hidden">
                  <Panel className="p-5 sm:p-6">
                    <div className="pb-4 border-b border-[#101A2E]/[0.06]">
                      <h2
                        id="comments-heading"
                        className="font-heading text-[18px] font-bold text-[#101A2E] flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4 text-[#0E6E78]" aria-hidden="true" />
                        <span>Student remarks</span>
                      </h2>
                      <p className="text-[13px] text-[#101A2E]/65 mt-0.5 font-medium">
                        {selectedTeacher?.teacherName ?? 'Select a teacher in rankings'}
                      </p>
                      <p className="text-[12px] text-[#101A2E]/50 mt-0.5">
                        Shown without dates or class details to protect anonymity.
                      </p>
                    </div>

                    {selectedTeacherComments.length === 0 ? (
                      <p className="text-[14px] text-[#101A2E]/55 py-6">
                        No written student comments recorded for this faculty selection.
                      </p>
                    ) : (
                      <ul className="mt-4 space-y-2.5">
                        {selectedTeacherComments.map((c, idx) => (
                          <li
                            key={c.id ?? idx}
                            className="p-3.5 rounded-[14px] bg-[#F4F7FA] text-[14px] text-[#101A2E] leading-relaxed"
                          >
                            &ldquo;{c.text}&rdquo;
                          </li>
                        ))}
                      </ul>
                    )}
                  </Panel>
                </section>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
