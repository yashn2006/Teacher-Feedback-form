import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, EyeOff, FileText } from 'lucide-react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { MIN_RESPONSES_TO_SHOW } from '../../../shared/analysisPrivacy';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { RatingBandBadge } from '../../components/RatingBandBadge';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { ReleasedTeacherAiReport, TeacherAiReportPanel } from '../../components/TeacherAiReportPanel';
import { api, ApiError } from '../../services/api';
import { downloadTeacherReportPdf } from '../../services/feedbackExports';
import type {
  AdminUser,
  AnalysisComment,
  TeacherAnalysisFilters,
  TeacherReportPayload,
  TeacherReportQuestion,
  TeacherReportRow,
} from '../../types';

const panelClass = 'min-w-0 space-y-4 border border-slate-300 bg-white p-4 sm:p-5';
const headingClass = 'font-heading text-lg font-bold text-navy';
const scoreLabel = (score: number) => `${score.toFixed(2)} / 5`;

function ReportSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={panelClass}>
      <div className="space-y-1 border-b border-slate-200 pb-3">
        <h2 id={headingId} className={headingClass}>{title}</h2>
        <p className="text-sm text-slate-600">{description}</p>
      </div>
      {children}
    </section>
  );
}

function ClassResults({ rows }: { rows: TeacherReportRow[] }) {
  return (
    <ReportSection title="Class-wise results" description="Response rates use the eligible roster for each teaching assignment.">
      <p className="text-xs text-slate-600 xl:hidden">Scroll sideways to see scores and participation.</p>
      <div role="region" aria-label="Class-wise results table" tabIndex={0} className="max-w-full overflow-x-auto border border-slate-300">
        <table className="w-full min-w-[900px] text-left text-sm text-navy">
          <caption className="sr-only">Class, subject, period, and participation by teaching assignment</caption>
          <thead className="border-b border-slate-300 bg-canvas text-xs font-semibold">
            <tr>
              <th scope="col" className="px-3 py-3">Class</th>
              <th scope="col" className="px-3 py-3">Subject</th>
              <th scope="col" className="px-3 py-3">Semester</th>
              <th scope="col" className="px-3 py-3">Batch</th>
              <th scope="col" className="px-3 py-3">Teaching mode</th>
              <th scope="col" className="px-3 py-3 text-right">Average (/5)</th>
              <th scope="col" className="px-3 py-3 text-right">Responses</th>
              <th scope="col" className="px-3 py-3 text-right">Eligible</th>
              <th scope="col" className="px-3 py-3 text-right">Response rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row) => (
              <tr key={row.assignmentId ?? JSON.stringify([row.classId, row.subjectCode, row.academicYear, row.semester, row.batch])}>
                <th scope="row" className="px-3 py-3 font-semibold">{row.className}</th>
                <td className="px-3 py-3">
                  {row.subjectName}
                  <span className="mt-0.5 block text-xs text-slate-600">{row.subjectCode}</span>
                </td>
                <td className="px-3 py-3">
                  {row.semester}
                  <span className="mt-0.5 block text-xs text-slate-600">{row.academicYear}</span>
                </td>
                <td className="px-3 py-3">{row.batch ?? 'All batches'}</td>
                <td className="px-3 py-3">{row.teachingMode}</td>
                {row.hidden === true ? (
                  <td colSpan={4} className="bg-slate-50 px-3 py-3 font-medium text-slate-700">{`Hidden (<${MIN_RESPONSES_TO_SHOW} responses)`}</td>
                ) : (
                  <>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-teal tabular-nums">{row.average?.toFixed(2) ?? '—'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.responseCount}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.eligibleCount ?? '—'}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{row.responseRate === null ? '—' : `${row.responseRate}%`}</td>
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
    <ul className="space-y-3">
      {items.map(({ label, average }) => average !== null && (
        <li key={label} className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
            <span className="font-medium text-navy">{label}</span>
            <span className="font-mono font-semibold text-navy tabular-nums">{scoreLabel(average)}</span>
          </div>
          <div aria-hidden="true" className="h-3 w-full border border-slate-300 bg-canvas">
            <div className="h-full bg-teal" style={{ width: `${average * 20}%` }} />
          </div>
        </li>
      ))}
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
    <ReportSection title="Benchmark comparison" description="Compare the teacher’s average with scores from visible groups.">
      <ScoreBars items={[{ label: 'Teacher', average: report.overallAverage }, ...availableToRole]} />
      {hasMissingBenchmark && <p className="text-sm text-slate-600">Benchmarks with insufficient responses are hidden.</p>}
      {isHod && <p className="text-sm text-slate-600">HOD reports show benchmarks for their assigned course. The college benchmark is available to administrators.</p>}
    </ReportSection>
  );
}

function QuestionResults({ title, questions }: { title: string; questions: TeacherReportQuestion[] }) {
  return (
    <ReportSection title={title} description="Survey results from questions that meet the minimum response threshold.">
      {questions.length === 0 ? (
        <p className="text-sm text-slate-600">There are no qualifying questions to show in this section.</p>
      ) : (
        <ul className="space-y-2.5">
          {questions.map((question) => (
            <li key={JSON.stringify([question.category, question.text])} className="space-y-1 border border-slate-200 bg-canvas p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium text-navy [overflow-wrap:anywhere]">{question.text}</p>
                <span className="whitespace-nowrap font-mono text-sm font-semibold text-teal tabular-nums">{scoreLabel(question.average)}</span>
              </div>
              <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">{question.category}</p>
              <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">Source classes: {question.classes.map((cls) => cls.className).join(', ')}</p>
            </li>
          ))}
        </ul>
      )}
    </ReportSection>
  );
}

function RatingDistribution({ distribution }: Pick<TeacherReportPayload, 'distribution'>) {
  return (
    <ReportSection title="Rating distribution" description={`Share of ratings for each score. Groups with fewer than ${MIN_RESPONSES_TO_SHOW} ratings are hidden.`}>
      <ul className="space-y-3">
        {distribution.map(({ rating, label, count, percent }) => (
          <li key={rating} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
              <span className="font-medium text-navy">{rating} · {label}</span>
              <span className="text-slate-700 tabular-nums">
                {count === null || percent === null ? `Hidden (<${MIN_RESPONSES_TO_SHOW} ratings)` : `${percent}% (${count} ratings)`}
              </span>
            </div>
            {percent !== null && (
              <div aria-hidden="true" className="h-3 w-full border border-slate-300 bg-canvas">
                <div className="h-full bg-teal" style={{ width: `${percent}%` }} />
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
    <ReportSection title="Rating trend" description="Average out of 5 by academic year and semester, across all visible periods.">
      {trend.length === 0 ? (
        <p className="text-sm text-slate-600">No periods currently meet the minimum response threshold.</p>
      ) : (
        <div role="region" aria-label="Ratings by academic period" tabIndex={0} className="max-w-full overflow-x-auto">
          <ul className="flex w-max min-w-full items-start gap-2 px-1 pb-2">
            {trend.map(({ academicYear, semester, average }) => (
              <li key={JSON.stringify([academicYear, semester])} className="flex w-24 shrink-0 flex-col items-center gap-2 text-center text-xs">
                <span className="font-mono font-semibold text-navy tabular-nums">{scoreLabel(average)}</span>
                <div aria-hidden="true" className="flex h-24 w-10 items-end border border-slate-300 bg-canvas">
                  <div className="w-full bg-teal" style={{ height: `${average * 20}%` }} />
                </div>
                <p className="text-slate-600 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-navy">{academicYear}</span>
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

function TeacherComments({ comments, canModerate, onHidden, exporting, hidingId, onHidingChange }: {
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
      setNotice({ message: err instanceof Error ? err.message : 'Unable to hide the comment.', error: true });
    } finally {
      onHidingChange(null);
    }
  }

  return (
    <section aria-labelledby="teacher-comments-heading" className={`${panelClass} print:hidden`}>
      <div className="space-y-1 border-b border-slate-200 pb-3">
        <h2 ref={heading} tabIndex={-1} id="teacher-comments-heading" className={headingClass}>Student comments</h2>
        <p className="text-sm text-slate-600">Comments are shown without dates or class details to protect anonymity</p>
      </div>
      {notice && (
        <p role={notice.error ? 'alert' : 'status'} className={`text-sm ${notice.error ? 'text-red-800' : 'text-teal-dark'}`}>
          {notice.message}
        </p>
      )}
      {comments.length === 0 ? (
        <p className="text-sm text-slate-600">No student comments to show for this period.</p>
      ) : (
        <ul className="space-y-2.5">
          {comments.map((comment, index) => {
            const id = comment.id;
            const textId = `${listId}-${index}`;
            const isHiding = id !== undefined && id === hidingId;
            return (
              <li key={id ?? index} className="flex flex-wrap items-start justify-between gap-2 border border-slate-200 bg-canvas p-3">
                <p id={textId} className="min-w-0 flex-1 basis-56 text-sm text-navy [overflow-wrap:anywhere]">{comment.text}</p>
                {canModerate && id && (
                  <button
                    type="button"
                    aria-label={isHiding ? 'Hiding student comment' : 'Hide student comment'}
                    aria-describedby={textId}
                    aria-disabled={moderationDisabled}
                    onClick={(event) => hideComment(id, event.currentTarget)}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 border border-slate-400 bg-white px-3 text-sm font-medium text-navy hover:bg-slate-50 aria-disabled:cursor-default aria-disabled:opacity-60"
                  >
                    <EyeOff aria-hidden="true" className="h-4 w-4" />
                    {isHiding ? 'Hiding…' : 'Hide'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

type ReportFilterOptions = NonNullable<TeacherReportPayload['filterOptions']>;

function TeacherReport({ teacherId, academicYear, semester, role, onFilterOptions }: TeacherAnalysisFilters & {
  teacherId: string;
  role: AdminUser['role'];
  onFilterOptions: (options: ReportFilterOptions) => void;
}) {
  const [report, setReport] = useState<TeacherReportPayload | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [retry, setRetry] = useState(0);
  const [includeComments, setIncludeComments] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [hidingId, setHidingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.getTeacherReport(teacherId, { academicYear, semester })
      .then((data) => {
        if (!active) return;
        setReport(data);
        if (data.filterOptions) onFilterOptions(data.filterOptions);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err : new Error('Unable to load this teacher report.'));
      });
    return () => { active = false; };
  }, [teacherId, academicYear, semester, retry, onFilterOptions]);

  const isTeacher = role === 'teacher';
  const backQuery = new URLSearchParams({ tab: 'teachers', academicYear, semester }).toString();
  const hasScore = report !== null && report.overallAverage !== null;
  const canIncludeComments = role === 'admin' && report?.scope.course === null && report.comments.some((comment) => comment.id);
  const downloadDisabled = exporting || hidingId !== null;
  const unavailable = error instanceof ApiError && (error.status === 403 || error.status === 404);
  const yearLabel = academicYear === 'ALL' ? 'All academic years' : `Academic year ${academicYear}`;
  const semesterLabel = semester === 'ALL' ? 'All semesters' : semester;

  async function handleDownloadPdf() {
    if (!hasScore || downloadDisabled) return;
    const include = canIncludeComments && includeComments;
    setIncludeComments(false);
    setExportError(null);
    setExporting(true);
    try {
      // Recheck report access and use the latest moderation state for the download.
      const filters = { academicYear, semester };
      const latest = await api.getTeacherReport(teacherId, filters);
      const interpretation = isTeacher
        ? await api.getReleasedTeacherAiReport(filters)
        : await api.getTeacherAiReport(teacherId, filters).catch((err) => {
            if (err instanceof ApiError && err.code === 'AI_REPORT_OUT_OF_SCOPE') return null;
            throw err;
          });
      downloadTeacherReportPdf(latest, include, interpretation);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to download the teacher PDF.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      {(!isTeacher || hasScore) && <div className={`flex flex-wrap items-start gap-3 print:hidden ${isTeacher ? 'justify-end' : 'justify-between'}`}>
        {!isTeacher && (
          <Link
            to={`/admin/analysis?${backQuery}`}
            className="inline-flex min-h-[44px] items-center gap-2 border border-slate-400 bg-white px-3 text-sm font-medium text-navy hover:bg-slate-50"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 text-teal" /> Back to Analysis
          </Link>
        )}
        {hasScore && (
          <div role="group" aria-label="Teacher report download" className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {canIncludeComments && (
              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-navy">
                <input
                  type="checkbox"
                  checked={includeComments}
                  onChange={(event) => setIncludeComments(event.target.checked)}
                  disabled={downloadDisabled}
                  className="h-4 w-4 shrink-0 accent-teal"
                />
                Include anonymous student comments in this PDF
              </label>
            )}
            <button
              type="button"
              disabled={downloadDisabled}
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[44px] items-center gap-2 bg-teal px-4 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-50"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              {exporting ? 'Preparing PDF…' : 'Download PDF'}
            </button>
          </div>
        )}
      </div>}
      {exportError && (
        <p role="alert" className="border border-red-300 bg-white p-3 text-sm text-red-800 print:hidden">{exportError}</p>
      )}
      <header className="flex flex-wrap items-start justify-between gap-4 border border-slate-300 bg-white p-5 sm:p-6">
        <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
          {report && <p className="text-xs font-semibold uppercase tracking-wide text-teal">{isTeacher ? 'My report' : 'Teacher report'}</p>}
          <h1 className="font-heading text-2xl font-bold text-navy sm:text-3xl">{report?.name ?? 'Teacher report'}</h1>
          {report && <p className="text-sm text-slate-700">{report.department}</p>}
          <p className="text-sm text-slate-600">{yearLabel} · {semesterLabel}</p>
        </div>
        {report && report.overallAverage !== null && (
          <dl className="border-l-4 border-teal bg-teal-tint px-4 py-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-teal-dark">Overall average</dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                <span className="font-heading text-2xl font-bold text-teal-dark tabular-nums">{scoreLabel(report.overallAverage)}</span>
                {report.band && <RatingBandBadge band={report.band} />}
              </dd>
            </div>
            {report.responseCount !== null && (
              <div className="mt-1 flex gap-1 text-sm text-slate-700">
                <dt className="sr-only">Visible responses</dt>
                <dd className="tabular-nums">{report.responseCount} responses</dd>
              </div>
            )}
          </dl>
        )}
      </header>

      {!report && error === null && <LoadingState label="Loading teacher report..." rows={5} />}
      {error !== null && (
        <ErrorState
          headingLevel={2}
          title={unavailable ? 'Teacher report unavailable' : 'Unable to load teacher report'}
          message={error.message}
          onRetry={unavailable ? undefined : () => { setError(null); setRetry((n) => n + 1); }}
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
                <ReportSection title="Category averages" description="Mean scores across visible teaching assignments.">
                  <ScoreBars items={report.categories.map(({ category, average }) => ({ label: category, average }))} />
                </ReportSection>
                {!isTeacher && <BenchmarkComparison report={report} isHod={role === 'hod'} />}
              </div>
              {isTeacher ? (
                <QuestionResults title="Question results" questions={report.questions} />
              ) : (
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                  <QuestionResults title="Highest-rated areas" questions={report.strengths} />
                  <QuestionResults title="Lowest-rated areas (areas for improvement)" questions={report.improvements} />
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
              onHidden={(id) => setReport((current) => current && {
                ...current,
                comments: current.comments.filter((comment) => comment.id !== id),
              })}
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
  const [options, setOptions] = useState<ReportFilterOptions>({ academicYears: [], semesters: [] });
  const isTeacher = adminUser.role === 'teacher';
  const teacherId = isTeacher ? adminUser.teacherId! : params.teacherId ?? '';
  const academicYear = searchParams.get('academicYear') || 'ALL';
  const semester = searchParams.get('semester') || 'ALL';
  const filters = [
    { name: 'academicYear', label: 'Academic year', value: academicYear, all: 'All academic years', options: options.academicYears },
    { name: 'semester', label: 'Semester', value: semester, all: 'All semesters', options: options.semesters },
  ];

  return (
    <div className="min-w-0 space-y-6">
      {isTeacher && (
        <section aria-label="Report period" className="grid gap-4 border border-slate-300 bg-white p-4 sm:grid-cols-2 sm:p-5 print:hidden">
          {filters.map(({ name, label, value, all, options }) => (
            <div key={name} className="min-w-0">
              <label htmlFor={`teacher-report-${name}`} className="block text-sm font-medium text-navy">{label}</label>
              <select
                id={`teacher-report-${name}`}
                value={value}
                onChange={(event) => setSearchParams({ academicYear, semester, [name]: event.target.value }, { replace: true })}
                className="mt-1 block min-h-[44px] w-full border border-slate-400 bg-white px-3 text-base"
              >
                <option value="ALL">{all}</option>
                {value !== 'ALL' && !options.includes(value) && <option value={value}>{value}</option>}
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </div>
          ))}
        </section>
      )}
      <TeacherReport
        key={JSON.stringify([teacherId, academicYear, semester, adminUser.id, adminUser.role, adminUser.course])}
        teacherId={teacherId}
        academicYear={academicYear}
        semester={semester}
        role={adminUser.role}
        onFilterOptions={setOptions}
      />
    </div>
  );
}
