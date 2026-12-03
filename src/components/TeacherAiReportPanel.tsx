import { useEffect, useId, useState, type ReactNode } from 'react';
import { TEACHER_AI_REPORT_DISCLAIMER, TEACHER_AI_REPORT_LIMITS as limits } from '../../shared/teacherAiReport';
import { api, ApiError } from '../services/api';
import type { StaffTeacherAiReport, TeacherAiReport, TeacherAiReportContent, TeacherAnalysisFilters } from '../types';
import { ErrorState } from './StateBlocks';

const primaryButton = 'min-h-[44px] bg-teal px-4 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-50';
const secondaryButton = 'min-h-[44px] border border-slate-400 bg-white px-4 text-sm font-medium text-navy hover:bg-slate-50 disabled:opacity-50';
const subheading = 'font-semibold text-navy';

function InterpretationSection({ children }: { children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0 space-y-4 border border-slate-300 bg-white p-4 sm:p-5">
      <header className="space-y-1 border-b border-slate-200 pb-3">
        <h2 id={id} className="font-heading text-lg font-bold text-navy">AI interpretation</h2>
        <p className="text-sm font-medium text-slate-700">{TEACHER_AI_REPORT_DISCLAIMER}</p>
      </header>
      {children}
    </section>
  );
}

function InterpretationText({ content }: { content: TeacherAiReportContent }) {
  return (
    <div className="space-y-4 whitespace-pre-wrap text-sm text-slate-700 [overflow-wrap:anywhere]">
      <div><h3 className={subheading}>Summary</h3><p>{content.summary}</p></div>
      <div>
        <h3 className={subheading}>Strengths</h3>
        {content.strengths.length === 0 ? <p>No strengths were identified in this interpretation.</p> : (
          <ul className="ml-5 list-disc space-y-2">
            {content.strengths.map(({ point, evidence }, index) => (
              <li key={index}><p>{point}</p><p><strong>Evidence:</strong> {evidence}</p></li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className={subheading}>Areas to improve</h3>
        {content.improvements.length === 0 ? <p>No improvement areas were identified in this interpretation.</p> : (
          <ul className="ml-5 list-disc space-y-2">
            {content.improvements.map(({ point, evidence, suggestedAction }, index) => (
              <li key={index}>
                <p>{point}</p>
                <p><strong>Evidence:</strong> {evidence}</p>
                <p><strong>Suggested action:</strong> {suggestedAction}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div><h3 className={subheading}>Trend</h3><p>{content.trendNote}</p></div>
      <div><h3 className={subheading}>Benchmarks</h3><p>{content.benchmarkNote}</p></div>
      <div><h3 className={subheading}>Caveats</h3><p>{content.caveats}</p></div>
    </div>
  );
}

function InterpretationPeriod({ report }: { report: TeacherAiReport }) {
  const year = report.academicYear === 'ALL' ? 'All academic years' : report.academicYear;
  return (
    <p className="text-sm text-slate-600">
      {year} · {report.semester ?? 'All semesters'} · {report.scopeCourse ?? 'All courses'}
    </p>
  );
}

function EditText({ label, value, maxLength, rows = 2, onChange }: {
  label: string; value: string; maxLength: number; rows?: number; onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-medium text-navy">
      {label}
      <textarea
        value={value}
        maxLength={maxLength}
        rows={rows}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 block w-full resize-y border border-slate-400 bg-white px-3 py-2 text-base"
      />
    </label>
  );
}

function InterpretationEditor({ content, onChange, disabled }: {
  content: TeacherAiReportContent; onChange: (content: TeacherAiReportContent) => void; disabled: boolean;
}) {
  const edit = (fields: Partial<TeacherAiReportContent>) => onChange({ ...content, ...fields });
  function changeStrength(index: number, fields: Partial<TeacherAiReportContent['strengths'][number]>) {
    edit({ strengths: content.strengths.map((item, i) => i === index ? { ...item, ...fields } : item) });
  }
  function changeImprovement(index: number, fields: Partial<TeacherAiReportContent['improvements'][number]>) {
    edit({ improvements: content.improvements.map((item, i) => i === index ? { ...item, ...fields } : item) });
  }

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="sr-only">Edit AI interpretation</legend>
      <EditText label="Summary (3 to 5 sentences)" value={content.summary} maxLength={limits.summary} rows={4} onChange={(summary) => edit({ summary })} />
      <fieldset className="space-y-3">
        <legend className={subheading}>Strengths</legend>
        {content.strengths.map((item, index) => (
          <div key={index} className="space-y-2 border border-slate-200 bg-canvas p-3">
            <EditText label={`Strength ${index + 1}`} value={item.point} maxLength={limits.point} onChange={(point) => changeStrength(index, { point })} />
            <EditText label={`Evidence for strength ${index + 1}`} value={item.evidence} maxLength={limits.evidence} onChange={(evidence) => changeStrength(index, { evidence })} />
            <button type="button" className={secondaryButton} onClick={() => edit({ strengths: content.strengths.filter((_, i) => i !== index) })}>Remove strength {index + 1}</button>
          </div>
        ))}
        <button type="button" className={secondaryButton} disabled={content.strengths.length >= limits.items}
          onClick={() => edit({ strengths: [...content.strengths, { point: '', evidence: '' }] })}>Add a strength</button>
      </fieldset>
      <fieldset className="space-y-3">
        <legend className={subheading}>Areas to improve</legend>
        {content.improvements.map((item, index) => (
          <div key={index} className="space-y-2 border border-slate-200 bg-canvas p-3">
            <EditText label={`Area to improve ${index + 1}`} value={item.point} maxLength={limits.point} onChange={(point) => changeImprovement(index, { point })} />
            <EditText label={`Evidence for area ${index + 1}`} value={item.evidence} maxLength={limits.evidence} onChange={(evidence) => changeImprovement(index, { evidence })} />
            <EditText label={`Suggested action for area ${index + 1}`} value={item.suggestedAction} maxLength={limits.suggestedAction} onChange={(suggestedAction) => changeImprovement(index, { suggestedAction })} />
            <button type="button" className={secondaryButton} onClick={() => edit({ improvements: content.improvements.filter((_, i) => i !== index) })}>Remove area {index + 1}</button>
          </div>
        ))}
        <button type="button" className={secondaryButton} disabled={content.improvements.length >= limits.items}
          onClick={() => edit({ improvements: [...content.improvements, { point: '', evidence: '', suggestedAction: '' }] })}>Add an area to improve</button>
      </fieldset>
      <EditText label="Trend note" value={content.trendNote} maxLength={limits.trendNote} onChange={(trendNote) => edit({ trendNote })} />
      <EditText label="Benchmark note" value={content.benchmarkNote} maxLength={limits.benchmarkNote} onChange={(benchmarkNote) => edit({ benchmarkNote })} />
      <EditText label="Caveats" value={content.caveats} maxLength={limits.caveats} onChange={(caveats) => edit({ caveats })} />
    </fieldset>
  );
}

type Action = 'generate' | 'save' | 'release' | 'unrelease';

export function TeacherAiReportPanel({ teacherId, academicYear, semester, commentCount, hasVisibleRows }: TeacherAnalysisFilters & {
  teacherId: string; commentCount: number; hasVisibleRows: boolean;
}) {
  const noticeId = useId();
  const [saved, setSaved] = useState<StaffTeacherAiReport | null>(null);
  const [edits, setEdits] = useState<{ content: TeacherAiReportContent; updatedAt: string } | null>(null);
  const [includeComments, setIncludeComments] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [reload, setReload] = useState(0);
  const [pending, setPending] = useState<Action | null>(null);
  const [notice, setNotice] = useState<{ message: string; error?: boolean; conflict?: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api.getTeacherAiReport(teacherId, { academicYear, semester })
      .then((data) => {
        if (active) setSaved((current) => current && (!data || current.updatedAt > data.updatedAt) ? current : data);
      })
      .catch((err: Error) => { if (active) setLoadError(err); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [teacherId, academicYear, semester, commentCount, reload]);

  const busy = loading || pending !== null;
  const filters = { academicYear, semester };
  const released = saved?.status === 'released';
  const canSendComments = commentCount > 0;

  async function run(action: Action, update: () => Promise<StaffTeacherAiReport>, message: string) {
    setPending(action);
    setNotice(null);
    try {
      setSaved(await update());
      setEdits(null);
      setNotice({ message });
    } catch (err) {
      setNotice({
        message: err instanceof Error ? err.message : 'Unable to update the AI interpretation.',
        error: true,
        conflict: err instanceof ApiError && err.code === 'AI_REPORT_CONFLICT',
      });
    } finally {
      setPending(null);
    }
  }

  function generate() {
    if (saved && !window.confirm(released
      ? 'Regeneration replaces this interpretation with a draft and withdraws it from the teacher. Continue?'
      : 'Regeneration replaces the current draft, including any edits. Continue?')) return;
    setIncludeComments(false);
    void run('generate', () => api.generateTeacherAiReport(teacherId, filters, canSendComments && includeComments, saved?.updatedAt ?? null), 'Draft generated. Review it before releasing.');
  }

  function loadLatest() {
    if (edits && !window.confirm('Reloading will discard your unsaved edits. Continue?')) return;
    setEdits(null);
    setNotice(null);
    setReload((version) => version + 1);
  }

  return (
    <InterpretationSection>
      <div className="space-y-2 print:hidden">
        <p id={noticeId} className="text-sm text-slate-600">
          The AI provider receives visible survey scores and aggregate response counts, with identifying details removed.
          {' '}If you opt in, it also receives up to {limits.commentCount} visible comment excerpts from this interpretation’s scope,
          stripped of identifiers and limited to {limits.comment} characters each.
        </p>
        {loadError ? (
          <ErrorState title="AI interpretation unavailable" message={loadError.message}
            onRetry={loadError instanceof ApiError && loadError.status === 403 ? undefined : loadLatest} />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <label className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-navy">
              <input type="checkbox" checked={canSendComments && includeComments} disabled={busy || !canSendComments || !hasVisibleRows}
                aria-describedby={noticeId} className="h-4 w-4 shrink-0 accent-teal" onChange={(event) => setIncludeComments(event.target.checked)} />
              Include anonymous comments in the AI analysis
            </label>
            <button type="button" className={primaryButton} disabled={busy || !hasVisibleRows} onClick={generate}>
              {pending === 'generate' ? 'Generating…' : saved ? 'Regenerate draft' : 'Generate'}
            </button>
          </div>
        )}
        {!hasVisibleRows && <p className="text-sm text-slate-600">Not enough responses yet to generate an interpretation.</p>}
        {loading && <p role="status" className="text-sm text-slate-600">Loading AI interpretation…</p>}
        {notice && <p role={notice.error ? 'alert' : 'status'} className={`text-sm ${notice.error ? 'text-red-800' : 'text-teal-dark'}`}>{notice.message}</p>}
        {notice?.conflict && <button type="button" className={secondaryButton} onClick={loadLatest}>Reload interpretation</button>}
      </div>
      {saved && !loadError && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-slate-300 bg-canvas px-2 py-1 text-xs font-semibold text-navy">{released ? 'Released' : 'Draft'}</span>
            <InterpretationPeriod report={saved} />
          </div>
          {saved.includeComments && <p className="text-sm text-slate-600 print:hidden">This interpretation was generated with comment opt-in.</p>}
          {saved.dataChanged && <p role="status" className="border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            The survey data has changed since this interpretation was generated.
          </p>}
          {released ? <InterpretationText content={saved.content} /> : (
            <div className="print:hidden"><InterpretationEditor content={edits?.content ?? saved.content} disabled={busy}
              onChange={(content) => setEdits({ content, updatedAt: edits?.updatedAt ?? saved.updatedAt })} /></div>
          )}
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {released ? (
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => run('unrelease',
                () => api.setTeacherAiReportStatus(teacherId, filters, 'unrelease', saved.updatedAt), 'Interpretation withdrawn from the teacher.')}>
                {pending === 'unrelease' ? 'Withdrawing…' : 'Withdraw'}
              </button>
            ) : (
              <>
                <button type="button" className={secondaryButton} disabled={busy || !edits} onClick={() => {
                  if (edits) void run('save', () => api.editTeacherAiReport(teacherId, filters, edits.content, edits.updatedAt), 'Edits saved.');
                }}>{pending === 'save' ? 'Saving…' : 'Save'}</button>
                <button type="button" className={primaryButton} disabled={busy || edits !== null} onClick={() => run('release',
                  () => api.setTeacherAiReportStatus(teacherId, filters, 'release', saved.updatedAt), 'Interpretation released to the teacher.')}>
                  {pending === 'release' ? 'Releasing…' : 'Release to teacher'}
                </button>
                {edits && <button type="button" className={secondaryButton} disabled={busy} onClick={() => setEdits(null)}>Discard edits</button>}
              </>
            )}
          </div>
        </>
      )}
    </InterpretationSection>
  );
}

export function ReleasedTeacherAiReport({ academicYear, semester }: TeacherAnalysisFilters) {
  const [report, setReport] = useState<TeacherAiReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    api.getReleasedTeacherAiReport({ academicYear, semester })
      .then((data) => { if (active) setReport(data); })
      .catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [academicYear, semester, retry]);

  if (error) return <ErrorState title="Unable to load the released interpretation" message={error}
    onRetry={() => { setError(null); setRetry((version) => version + 1); }} />;
  if (report?.status !== 'released') return null;
  return (
    <InterpretationSection>
      <InterpretationPeriod report={report} />
      <InterpretationText content={report.content} />
    </InterpretationSection>
  );
}
