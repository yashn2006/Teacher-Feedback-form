import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, EyeOff, FileSpreadsheet, FileText } from 'lucide-react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { MIN_RESPONSES_TO_SHOW } from '../../../shared/analysisPrivacy';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { RatingBandBadge } from '../../components/RatingBandBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  ReleasedTeacherAiReport,
  TeacherAiReportPanel,
} from '../../components/TeacherAiReportPanel';
import { api, ApiError } from '../../services/api';
import { downloadTeacherReportExcel, downloadTeacherReportPdf } from '../../services/feedbackExports';
import type {
  AdminUser,
  AnalysisComment,
  TeacherAnalysisFilters,
  TeacherReportPayload,
  TeacherReportQuestion,
  TeacherReportRow,
} from '../../types';
import {
  AnimatedNumber,
  Button,
  InitialsAvatar,
  Panel,
  SelectField,
  StatusPill,
} from '../../components/ui';

const scoreLabel = (score: number) => `${score.toFixed(2)} / 5`;

function ReportSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <Panel className="min-w-0 p-5 sm:p-6 space-y-4">
        <div className="space-y-0.5 border-b border-[#101A2E]/[0.06] pb-3.5">
          <h2 id={headingId} className="font-heading text-[18px] font-bold text-[#101A2E]">
            {title}
          </h2>
          <p className="text-[13px] text-[#101A2E]/55">{description}</p>
        </div>
        {children}
      </Panel>
    </section>
  );
}

function ClassResults({ rows }: { rows: TeacherReportRow[] }) {
  return (
    <ReportSection
      title="Class-wise results"
      description="Response rates use the eligible roster for each teaching assignment."
    >
      <div
        role="region"
        aria-label="Class-wise results table"
        tabIndex={0}
        className="max-w-full overflow-x-auto rounded-[14px] border border-[#101A2E]/[0.07]"
      >
        <table className="w-full min-w-[820px] text-left text-[13px] text-[#101A2E]">
          <caption className="sr-only">
            Class, subject, period, and participation by teaching assignment
          </caption>
          <thead className="bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60">
            <tr>
              <th scope="col" className="px-4 py-3">Class</th>
              <th scope="col" className="px-3.5 py-3">Subject</th>
              <th scope="col" className="px-3.5 py-3">Semester</th>
              <th scope="col" className="px-3.5 py-3">Batch</th>
              <th scope="col" className="px-3.5 py-3">Teaching mode</th>
              <th scope="col" className="px-3.5 py-3 text-right">Average (/5)</th>
              <th scope="col" className="px-3.5 py-3 text-right">Responses</th>
              <th scope="col" className="px-3.5 py-3 text-right">Eligible</th>
              <th scope="col" className="px-4 py-3 text-right">Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#101A2E]/[0.06]">
            {rows.map((row) => (
              <tr
                key={
                  row.assignmentId ??
                  JSON.stringify([
                    row.classId,
                    row.subjectCode,
                    row.academicYear,
                    row.semester,
                    row.batch,
                  ])
                }
                className="hover:bg-[#F7F9FC]"
              >
                <th scope="row" className="px-4 py-3 font-semibold">
                  {row.className}
                </th>
                <td className="px-3.5 py-3">
                  <span className="font-medium">{row.subjectName}</span>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#101A2E]/50 tabular-nums">
                      {row.subjectCode}
                    </span>
                    {row.subjectType !== 'Core' && (
                      <StatusPill tone={row.subjectType === 'OE' ? 'teal' : 'purple'}>
                        {row.electiveGroup
                          ? `${row.subjectType} · ${row.electiveGroup}`
                          : row.subjectType}
                      </StatusPill>
                    )}
                  </div>
                </td>
                <td className="px-3.5 py-3">
                  <span>{row.semester}</span>
                  <span className="mt-0.5 block text-[11px] text-[#101A2E]/50 tabular-nums">
                    {row.academicYear}
                  </span>
                </td>
                <td className="px-3.5 py-3">
                  {row.batch ? (
                    <StatusPill tone="purple">{row.batch}</StatusPill>
                  ) : (
                    <span className="text-[#101A2E]/50">All</span>
                  )}
                </td>
                <td className="px-3.5 py-3">
                  <StatusPill tone="teal">{row.teachingMode}</StatusPill>
                </td>
                {row.hidden === true ? (
                  <td
                    colSpan={4}
                    className="bg-[#F4F7FA] px-4 py-3 font-medium text-[#101A2E]/60"
                  >{`Hidden (<${MIN_RESPONSES_TO_SHOW} responses)`}</td>
                ) : (
                  <>
                    <td className="px-3.5 py-3 text-right font-heading font-bold text-[#0E6E78] tabular-nums">
                      {row.average?.toFixed(2) ?? '—'}
                    </td>
                    <td className="px-3.5 py-3 text-right tabular-nums">{row.responseCount}</td>
                    <td className="px-3.5 py-3 text-right tabular-nums">
                      {row.eligibleCount ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">
                      {row.responseRate === null ? '—' : `${row.responseRate}%`}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ReportSection>
  );
}

function ScoreBars({ items }: { items: Array<{ label: string; average: number | null }> }) {
  return (
    <ul className="space-y-3.5">
      {items.map(
        ({ label, average }) =>
          average !== null && (
            <li key={label} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[14px]">
                <span className="font-medium text-[#101A2E]">{label}</span>
                <span className="font-semibold text-[#101A2E] tabular-nums">
                  {scoreLabel(average)}
                </span>
              </div>
              <div aria-hidden="true" className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                <div className="h-full rounded-full bg-[#0E6E78]" style={{ width: `${average * 20}%` }} />
              </div>
            </li>
          )
      )}
    </ul>
  );
}

function BenchmarkComparison({ report, isHod }: { report: TeacherReportPayload; isHod: boolean }) {
  const benchmarks = [
    { label: 'Same class', average: report.benchmarks.class },
    { label: 'Same course', average: report.benchmarks.course },
    { label: 'Whole college', average: report.benchmarks.college },
  ];
  const availableToRole = isHod ? benchmarks.slice(0, 2) : benchmarks;
  const hasMissingBenchmark = availableToRole.some(({ average }) => average === null);
  return (
    <ReportSection
      title="Benchmark comparison"
      description="Compare the teacher’s average with scores from visible groups."
    >
      <ScoreBars items={[{ label: 'Teacher', average: report.overallAverage }, ...availableToRole]} />
      {hasMissingBenchmark && (
        <p className="text-[13px] text-[#101A2E]/55">
          Benchmarks with insufficient responses are hidden.
        </p>
      )}
      {isHod && (
        <p className="text-[13px] text-[#101A2E]/55">
          HOD reports show benchmarks for their assigned course. The college benchmark is available
          to administrators.
        </p>
      )}
    </ReportSection>
  );
}

function QuestionResults({
  title,
  questions,
}: {
  title: string;
  questions: TeacherReportQuestion[];
}) {
  return (
    <ReportSection
      title={title}
      description="Survey results from questions that meet the minimum response threshold."
    >
      {questions.length === 0 ? (
        <p className="text-[14px] text-[#101A2E]/55">
          There are no qualifying questions to show in this section.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {questions.map((question) => (
            <li
              key={JSON.stringify([question.category, question.text])}
              className="space-y-1 rounded-[14px] bg-[#F4F7FA] p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-[14px] font-semibold text-[#101A2E] [overflow-wrap:anywhere]">
                  {question.text}
                </p>
                <span className="whitespace-nowrap font-heading text-[15px] font-bold text-[#0E6E78] tabular-nums">
                  {scoreLabel(question.average)}
                </span>
              </div>
              <p className="text-[12px] text-[#101A2E]/60 [overflow-wrap:anywhere]">
                {question.category}
              </p>
              <p className="text-[12px] text-[#101A2E]/50 [overflow-wrap:anywhere]">
                Source classes: {question.classes.map((cls) => cls.className).join(', ')}
              </p>
            </li>
          ))}
        </ul>
      )}
    </ReportSection>
  );
}

function RatingDistribution({ distribution }: Pick<TeacherReportPayload, 'distribution'>) {
  return (
    <ReportSection
      title="Rating distribution"
      description={`Share of ratings for each score. Groups with fewer than ${MIN_RESPONSES_TO_SHOW} ratings are hidden.`}
    >
      <ul className="space-y-3">
        {distribution.map(({ rating, label, count, percent }) => (
          <li key={rating} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[13px]">
              <span className="font-medium text-[#101A2E] tabular-nums">
                {rating} · {label}
              </span>
              <span className="text-[#101A2E]/65 tabular-nums">
                {count === null || percent === null
                  ? `Hidden (<${MIN_RESPONSES_TO_SHOW})`
                  : `${percent}% (${count} ratings)`}
              </span>
            </div>
            {percent !== null && (
              <div aria-hidden="true" className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden">
                <div className="h-full rounded-full bg-[#0E6E78]" style={{ width: `${percent}%` }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </ReportSection>
  );
}

function RatingTrend({ trend }: Pick<TeacherReportPayload, 'trend'>) {
  return (
    <ReportSection
      title="Rating trend"
      description="Average out of 5 by academic year and semester, across all visible periods."
    >
      {trend.length === 0 ? (
        <p className="text-[14px] text-[#101A2E]/55">
          No periods currently meet the minimum response threshold.
        </p>
      ) : (
        <div
          role="region"
          aria-label="Ratings by academic period"
          tabIndex={0}
          className="max-w-full overflow-x-auto"
        >
          <ul className="flex w-max min-w-full items-start gap-3 px-1 pb-2">
            {trend.map(({ academicYear, semester, average }) => (
              <li
                key={JSON.stringify([academicYear, semester])}
                className="flex w-28 shrink-0 flex-col items-center gap-2 text-center text-[12px]"
              >
                <span className="font-heading font-bold text-[#101A2E] tabular-nums">
                  {scoreLabel(average)}
                </span>
                <div
                  aria-hidden="true"
                  className="flex h-24 w-10 items-end rounded-[10px] bg-[#EDF1F6] overflow-hidden p-0.5"
                >
                  <div
                    className="w-full rounded-[8px] bg-[#0E6E78]"
                    style={{ height: `${average * 20}%` }}
                  />
                </div>
                <p className="text-[#101A2E]/60 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-[#101A2E] tabular-nums">
                    {academicYear}
                  </span>
                  {semester}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ReportSection>
  );
}

function TeacherComments({
  comments,
  canModerate,
  onHidden,
  exporting,
  hidingId,
  onHidingChange,
}: {
  comments: AnalysisComment[];
  canModerate: boolean;
  onHidden: (responseId: string) => void;
  exporting: boolean;
  hidingId: string | null;
  onHidingChange: (responseId: string | null) => void;
}) {
  const listId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const moderationDisabled = exporting || hidingId !== null;

  async function hideComment(id: string, button: HTMLButtonElement) {
    if (!canModerate || moderationDisabled) return;
    onHidingChange(id);
    setNotice(null);
    try {
      await api.setCommentHidden(id, true);
      if (document.activeElement === button) heading.current?.focus();
      onHidden(id);
      setNotice({ message: 'Student comment hidden.', error: false });
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : 'Unable to hide the comment.',
        error: true,
      });
    } finally {
      onHidingChange(null);
    }
  }

  return (
    <section aria-labelledby="teacher-comments-heading" className="print:hidden">
      <Panel className="min-w-0 p-5 sm:p-6 space-y-4">
        <div className="space-y-0.5 border-b border-[#101A2E]/[0.06] pb-3.5">
          <h2
            ref={heading}
            tabIndex={-1}
            id="teacher-comments-heading"
            className="font-heading text-[18px] font-bold text-[#101A2E]"
          >
            Student comments
          </h2>
          <p className="text-[13px] text-[#101A2E]/55">
            Comments are shown without dates or class details to protect anonymity.
          </p>
        </div>
        {notice && (
          <p
            role={notice.error ? 'alert' : 'status'}
            className={`text-[13px] font-medium ${notice.error ? 'text-[#B42318]' : 'text-[#0E6E78]'}`}
          >
            {notice.message}
          </p>
        )}
        {comments.length === 0 ? (
          <p className="text-[14px] text-[#101A2E]/55">
            No student comments to show for this period.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {comments.map((comment, index) => {
              const id = comment.id;
              const textId = `${listId}-${index}`;
              const isHiding = id !== undefined && id === hidingId;
              return (
                <li
                  key={id ?? index}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-[14px] bg-[#F4F7FA] p-4"
                >
                  <p
                    id={textId}
                    className="min-w-0 flex-1 basis-56 text-[14px] text-[#101A2E] leading-relaxed [overflow-wrap:anywhere]"
                  >
                    &ldquo;{comment.text}&rdquo;
                  </p>
                  {canModerate && id && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={isHiding ? 'Hiding student comment' : 'Hide student comment'}
                      aria-describedby={textId}
                      disabled={moderationDisabled}
                      loading={isHiding}
                      loadingLabel="Hiding…"
                      onClick={(event) => hideComment(id, event.currentTarget)}
                    >
                      <EyeOff aria-hidden="true" className="h-4 w-4" />
                      <span>Hide</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </section>
  );
}

type ReportFilterOptions = NonNullable<TeacherReportPayload['filterOptions']>;

function TeacherReport({
  teacherId,
  academicYear,
  semester,
  role,
  onFilterOptions,
}: TeacherAnalysisFilters & {
  teacherId: string;
  role: AdminUser['role'];
  onFilterOptions: (options: ReportFilterOptions) => void;
}) {
  const [report, setReport] = useState<TeacherReportPayload | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [retry, setRetry] = useState(0);
  const [includeComments, setIncludeComments] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'xlsx' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [hidingId, setHidingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getTeacherReport(teacherId, { academicYear, semester })
      .then((data) => {
        if (!active) return;
        setReport(data);
        if (data.filterOptions) onFilterOptions(data.filterOptions);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err : new Error('Unable to load this teacher report.'));
        }
      });
    return () => {
      active = false;
    };
  }, [teacherId, academicYear, semester, retry, onFilterOptions]);

  const isTeacher = role === 'teacher';
  const showTotalMarks =
    !isTeacher &&
    report !== null &&
    Object.prototype.hasOwnProperty.call(report, 'totalMarksOutOf20');
  const backQuery = new URLSearchParams({ tab: 'teachers', academicYear, semester }).toString();
  const hasScore = report !== null && report.overallAverage !== null;
  const canIncludeComments =
    role === 'admin' &&
    report?.scope.course === null &&
    report.comments.some((comment) => comment.id);
  const exporting = exportingFormat !== null;
  const downloadDisabled = exporting || hidingId !== null;
  const unavailable = error instanceof ApiError && (error.status === 403 || error.status === 404);
  const yearLabel = academicYear === 'ALL' ? 'All academic years' : `Academic year ${academicYear}`;
  const semesterLabel = semester === 'ALL' ? 'All semesters' : semester;

  async function handleDownload(format: 'pdf' | 'xlsx') {
    if (!hasScore || downloadDisabled) return;
    const include = canIncludeComments && includeComments;
    if (format === 'pdf') setIncludeComments(false);
    setExportError(null);
    setExportingFormat(format);
    try {
      const filters = { academicYear, semester };
      const latest = await api.getTeacherReport(teacherId, filters);
      const interpretation = isTeacher
        ? await api.getReleasedTeacherAiReport(filters)
        : await api.getTeacherAiReport(teacherId, filters).catch((err) => {
            if (err instanceof ApiError && err.code === 'AI_REPORT_OUT_OF_SCOPE') return null;
            throw err;
          });
      if (format === 'xlsx') {
        downloadTeacherReportExcel(latest, false, interpretation);
      } else {
        downloadTeacherReportPdf(latest, include, interpretation);
      }
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : `Unable to download the teacher ${format === 'xlsx' ? 'Excel' : 'PDF'} report.`
      );
    } finally {
      setExportingFormat(null);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      {(!isTeacher || hasScore) && (
        <div
          className={`flex flex-wrap items-center gap-3 print:hidden ${
            isTeacher ? 'justify-end' : 'justify-between'
          }`}
        >
          {!isTeacher && (
            <Link
              to={`/admin/analysis?${backQuery}`}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white shadow-panel px-4 text-[14px] font-medium text-[#101A2E] hover:bg-[#F4F7FA] transition-colors"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4 text-[#0E6E78]" /> Back to analysis
            </Link>
          )}
          {hasScore && (
            <div
              role="group"
              aria-label="Teacher report download"
              className="flex flex-wrap items-center gap-3"
            >
              {canIncludeComments && (
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-[13px] font-medium text-[#101A2E]">
                  <input
                    type="checkbox"
                    checked={includeComments}
                    onChange={(event) => setIncludeComments(event.target.checked)}
                    disabled={downloadDisabled}
                    className="h-4 w-4 shrink-0 accent-[#0E6E78]"
                  />
                  Include anonymous comments in PDF
                </label>
              )}
              {!isTeacher && (
                <Button
                  variant="secondary"
                  disabled={downloadDisabled}
                  loading={exportingFormat === 'xlsx'}
                  loadingLabel="Preparing Excel…"
                  onClick={() => void handleDownload('xlsx')}
                >
                  <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  <span>Download Excel</span>
                </Button>
              )}
              <Button
                variant="primary"
                disabled={downloadDisabled}
                loading={exportingFormat === 'pdf'}
                loadingLabel="Preparing PDF…"
                onClick={() => void handleDownload('pdf')}
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Download PDF</span>
              </Button>
            </div>
          )}
        </div>
      )}

      {exportError && (
        <p
          role="alert"
          className="rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[14px] text-[#B42318] print:hidden"
        >
          {exportError}
        </p>
      )}

      {/* Hero header */}
      <Panel
        tone="navy"
        className="rounded-[28px] p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6"
      >
        <div className="flex items-center gap-4 min-w-0">
          {report && <InitialsAvatar name={report.name} size="xl" tone="teal" />}
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            {report && (
              <p className="text-[12px] font-medium text-white/60">
                {isTeacher ? 'My report' : 'Teacher report'}
              </p>
            )}
            <h1 className="font-heading text-[26px] sm:text-[32px] font-bold text-white leading-tight">
              {report?.name ?? 'Teacher report'}
            </h1>
            <p className="text-[14px] text-white/65">
              {report ? `${report.department} · ` : ''}
              {yearLabel} · {semesterLabel}
            </p>
          </div>
        </div>

        {report && report.overallAverage !== null && (
          <div className="rounded-[20px] bg-white/[0.08] px-6 py-4 flex flex-col items-start sm:items-end gap-1.5">
            <span className="text-[12px] text-white/60">Overall average</span>
            <div className="flex items-baseline gap-1.5">
              <span className="font-heading text-[40px] font-bold text-white leading-none tabular-nums">
                <AnimatedNumber value={report.overallAverage} decimals={2} />
              </span>
              <span className="text-[16px] text-white/45 tabular-nums">/ 5</span>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              {report.band && <RatingBandBadge band={report.band} />}
              {report.responseCount !== null && (
                <span className="text-[12px] text-white/65 tabular-nums">
                  {report.responseCount} responses
                </span>
              )}
            </div>
            {showTotalMarks && (
              <div className="pt-2 mt-1 border-t border-white/15 w-full flex items-baseline justify-between sm:justify-end gap-2 text-[13px]">
                <span className="text-white/65">Total marks</span>
                <span className="font-heading font-bold text-white tabular-nums">
                  {report.totalMarksOutOf20 !== null && report.totalMarksOutOf20 !== undefined
                    ? `${report.totalMarksOutOf20.toFixed(2)} / 20`
                    : 'Not available'}
                </span>
              </div>
            )}
          </div>
        )}
      </Panel>

      {!report && error === null && <LoadingState label="Loading teacher report…" rows={5} />}
      {error !== null && (
        <ErrorState
          headingLevel={2}
          title={unavailable ? 'Teacher report unavailable' : 'Unable to load teacher report'}
          message={error.message}
          onRetry={
            unavailable
              ? undefined
              : () => {
                  setError(null);
                  setRetry((n) => n + 1);
                }
          }
        />
      )}

      {report && (
        <>
          {isTeacher ? (
            <ReleasedTeacherAiReport academicYear={academicYear} semester={semester} />
          ) : (
            <TeacherAiReportPanel
              teacherId={teacherId}
              academicYear={academicYear}
              semester={semester}
              commentCount={report.comments.length}
              hasVisibleRows={report.rows.some((row) => !row.hidden)}
            />
          )}
          {!hasScore && (
            <EmptyState
              headingLevel={2}
              title={`Not enough responses yet (minimum ${MIN_RESPONSES_TO_SHOW})`}
              description="There are no publishable scores for this teacher in the selected academic period."
            />
          )}
          {report.rows.length > 0 && <ClassResults rows={report.rows} />}
          {hasScore && (
            <>
              <div className={`grid grid-cols-1 gap-6 ${isTeacher ? '' : 'xl:grid-cols-2'}`}>
                <ReportSection
                  title="Category averages"
                  description="Mean scores across visible teaching assignments."
                >
                  <ScoreBars
                    items={report.categories.map(({ category, average }) => ({
                      label: category,
                      average,
                    }))}
                  />
                  {showTotalMarks && (
                    <div className="pt-3.5 border-t border-[#101A2E]/[0.07] flex flex-wrap items-baseline justify-between gap-2 text-[14px]">
                      <span className="font-semibold text-[#101A2E]">Total marks (4 categories)</span>
                      <span className="font-heading text-[18px] font-bold text-[#0E6E78] tabular-nums">
                        {report.totalMarksOutOf20 !== null && report.totalMarksOutOf20 !== undefined
                          ? `${report.totalMarksOutOf20.toFixed(2)} / 20`
                          : 'Not available'}
                      </span>
                    </div>
                  )}
                </ReportSection>
                {!isTeacher && <BenchmarkComparison report={report} isHod={role === 'hod'} />}
              </div>
              {isTeacher ? (
                <QuestionResults title="Question results" questions={report.questions} />
              ) : (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <QuestionResults title="Highest-rated areas" questions={report.strengths} />
                  <QuestionResults
                    title="Lowest-rated areas (areas for improvement)"
                    questions={report.improvements}
                  />
                </div>
              )}
              <RatingDistribution distribution={report.distribution} />
            </>
          )}
          {(hasScore || report.trend.length > 0) && <RatingTrend trend={report.trend} />}
          {report.responseCount !== null && (
            <TeacherComments
              comments={report.comments}
              canModerate={role === 'admin'}
              exporting={exporting}
              hidingId={hidingId}
              onHidingChange={setHidingId}
              onHidden={(id) =>
                setReport(
                  (current) =>
                    current && {
                      ...current,
                      comments: current.comments.filter((comment) => comment.id !== id),
                    }
                )
              }
            />
          )}
        </>
      )}
    </div>
  );
}

export function AdminTeacherReportPage() {
  const params = useParams<'teacherId'>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { adminUser } = useOutletContext<StaffLayoutContext>();
  const [options, setOptions] = useState<ReportFilterOptions>({
    academicYears: [],
    semesters: [],
  });
  const isTeacher = adminUser.role === 'teacher';
  const teacherId = isTeacher ? adminUser.teacherId! : params.teacherId ?? '';
  const academicYear = searchParams.get('academicYear') || 'ALL';
  const semester = searchParams.get('semester') || 'ALL';

  const filters = [
    {
      name: 'academicYear',
      label: 'Academic year',
      value: academicYear,
      all: 'All academic years',
      options: options.academicYears,
    },
    {
      name: 'semester',
      label: 'Semester',
      value: semester,
      all: 'All semesters',
      options: options.semesters,
    },
  ];

  return (
    <div className="min-w-0 space-y-6">
      {isTeacher && (
        <Panel className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5 print:hidden">
          {filters.map(({ name, label, value, all, options: opts }) => {
            const items = [
              { value: 'ALL', label: all },
              ...(value !== 'ALL' && !opts.includes(value) ? [{ value, label: value }] : []),
              ...opts.map((option) => ({ value: option, label: option })),
            ];
            return (
              <SelectField
                key={name}
                id={`teacher-report-${name}`}
                label={label}
                value={value}
                onChange={(nextValue) =>
                  setSearchParams({ academicYear, semester, [name]: nextValue }, { replace: true })
                }
                options={items}
              />
            );
          })}
        </Panel>
      )}
      <TeacherReport
        key={JSON.stringify([
          teacherId,
          academicYear,
          semester,
          adminUser.id,
          adminUser.role,
          adminUser.course,
        ])}
        teacherId={teacherId}
        academicYear={academicYear}
        semester={semester}
        role={adminUser.role}
        onFilterOptions={setOptions}
      />
    </div>
  );
}
