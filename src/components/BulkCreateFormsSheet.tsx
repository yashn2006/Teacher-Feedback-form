import React, { useEffect, useState } from 'react';
import { AlertCircle, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { DEFAULT_QUESTIONS } from '../data/mockDb';
import {
  QUESTION_CATEGORIES,
  type BulkFormCommitPayload,
  type BulkFormPreviewPayload,
  type EvaluationQuestion,
  type FormStatus,
} from '../types';
import { currentAcademicYear } from '../../shared/teacherImport';
import { Button, SelectField, Sheet, StatusPill } from './ui';

interface BulkCreateFormsSheetProps {
  open: boolean;
  onClose: () => void;
  onCreated: (result: BulkFormCommitPayload) => void;
}

export function BulkCreateFormsSheet({ open, onClose, onCreated }: BulkCreateFormsSheetProps) {
  const [titlePrefix, setTitlePrefix] = useState('Faculty Evaluation');
  const [academicYear, setAcademicYear] = useState(currentAcademicYear());
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [status, setStatus] = useState<FormStatus>('draft');
  const [questions, setQuestions] = useState<EvaluationQuestion[]>(() =>
    DEFAULT_QUESTIONS.map((q) => ({ ...q }))
  );

  const [preview, setPreview] = useState<BulkFormPreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPreview(null);
    setTitlePrefix('Faculty Evaluation');
    setAcademicYear(currentAcademicYear());
    setOpenDate('');
    setCloseDate('');
    setStatus('draft');
    setQuestions(DEFAULT_QUESTIONS.map((q) => ({ ...q })));
  }, [open]);

  function updateQuestion(id: string, patch: Partial<EvaluationQuestion>) {
    setPreview(null);
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function addQuestion() {
    setPreview(null);
    setQuestions((prev) => [
      ...prev,
      {
        id: `bulk-q-${Date.now()}-${prev.length}`,
        category: QUESTION_CATEGORIES[0],
        text: '',
        order: prev.length + 1,
      },
    ]);
  }

  function removeQuestion(id: string) {
    setPreview(null);
    setQuestions((prev) => prev.filter((q) => q.id !== id).map((q, i) => ({ ...q, order: i + 1 })));
  }

  function validateInputs(): string | null {
    if (!/^\d{4}-\d{2}$/.test(academicYear.trim())) {
      return 'Academic year must look like 2026-27.';
    }
    if (!openDate || !closeDate) {
      return 'Open date and close date are required.';
    }
    if (closeDate < openDate) {
      return 'Close date must be on or after the open date.';
    }
    if (questions.length === 0) {
      return 'Add at least one evaluation question.';
    }
    if (questions.some((q) => q.text.trim().length < 5)) {
      return 'Each question needs at least 5 characters.';
    }
    return null;
  }

  async function handlePreview() {
    setError(null);
    const issue = validateInputs();
    if (issue) {
      setError(issue);
      return;
    }
    setLoadingPreview(true);
    try {
      const result = await api.previewBulkForms({
        titlePrefix: titlePrefix.trim(),
        academicYear: academicYear.trim(),
        openDate,
        closeDate,
        status,
        questions: questions.map((q, i) => ({ ...q, text: q.text.trim(), order: i + 1 })),
      });
      setPreview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to preview forms.');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommit() {
    if (!preview || preview.summary.createCount === 0) return;
    setError(null);
    setCommitting(true);
    try {
      const result = await api.createBulkForms({
        titlePrefix: titlePrefix.trim(),
        academicYear: academicYear.trim(),
        openDate,
        closeDate,
        status,
        questions: questions.map((q, i) => ({ ...q, text: q.text.trim(), order: i + 1 })),
      });
      onCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create forms.');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Create forms for all classes"
      description="Enter dates and questions once. Each active class and semester gets its own form keeping its attendance minimum; existing forms are skipped."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loadingPreview || committing}>
            Cancel
          </Button>
          {preview ? (
            <>
              <Button
                variant="secondary"
                onClick={() => setPreview(null)}
                disabled={committing}
              >
                Back to edit
              </Button>
              <Button
                variant="primary"
                onClick={() => void handleCommit()}
                disabled={preview.summary.createCount === 0 || committing}
                loading={committing}
                loadingLabel="Creating forms…"
              >
                Create {preview.summary.createCount} form
                {preview.summary.createCount === 1 ? '' : 's'}
              </Button>
            </>
          ) : (
            <Button
              variant="navy"
              onClick={() => void handlePreview()}
              loading={loadingPreview}
              loadingLabel="Checking classes…"
            >
              Preview forms
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {!preview ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="bulk-form-prefix"
                  className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
                >
                  Title prefix (each form adds class and semester)
                </label>
                <input
                  id="bulk-form-prefix"
                  type="text"
                  value={titlePrefix}
                  onChange={(e) => setTitlePrefix(e.target.value)}
                  placeholder="Faculty Evaluation"
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bulk-form-year"
                  className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
                >
                  Academic year
                </label>
                <input
                  id="bulk-form-year"
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2026-27"
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bulk-form-open"
                  className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
                >
                  Open date
                </label>
                <input
                  id="bulk-form-open"
                  type="date"
                  value={openDate}
                  onChange={(e) => setOpenDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="bulk-form-close"
                  className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
                >
                  Close date
                </label>
                <input
                  id="bulk-form-close"
                  type="date"
                  value={closeDate}
                  onChange={(e) => setCloseDate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                />
              </div>

              <SelectField
                id="bulk-form-status"
                label="Initial status"
                value={status}
                onChange={(v) => setStatus(v as FormStatus)}
                options={[
                  { value: 'draft', label: 'Draft (recommended)' },
                  { value: 'open', label: 'Open immediately' },
                  { value: 'closed', label: 'Closed' },
                ]}
              />
            </div>

            <div className="border-t border-[#101A2E]/[0.07] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[#101A2E]">
                  Shared questions ({questions.length})
                </p>
                <Button variant="secondary" size="sm" onClick={addQuestion}>
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add question</span>
                </Button>
              </div>

              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-[12px] bg-[#F4F7FA] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2"
                  >
                    <span className="text-[12px] font-semibold text-[#101A2E]/45 tabular-nums w-6 shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      aria-label={`Bulk question ${idx + 1} text`}
                      value={q.text}
                      onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                      placeholder="Enter evaluation question…"
                      className="flex-1 min-h-[38px] px-3 rounded-[10px] bg-white border border-[#101A2E]/[0.08] text-[13px] text-[#101A2E] outline-none focus:border-[#0E6E78]"
                    />
                    <div className="w-full sm:w-44 shrink-0">
                      <SelectField
                        size="sm"
                        ariaLabel={`Category for bulk question ${idx + 1}`}
                        value={q.category}
                        onChange={(val) => updateQuestion(q.id, { category: val })}
                        options={QUESTION_CATEGORIES.map((c) => ({ value: c, label: c }))}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      aria-label={`Remove question ${idx + 1}`}
                      className="w-9 h-9 rounded-[10px] bg-white text-[#101A2E]/50 hover:text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[14px] bg-[#F4F7FA] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <p className="text-[#101A2E]/80">
                <strong className="text-[#101A2E]">{preview.academicYear}</strong> ·{' '}
                <span className="tabular-nums">
                  {preview.openDate} to {preview.closeDate}
                </span>{' '}
                · {preview.status.charAt(0).toUpperCase() + preview.status.slice(1)} ·{' '}
                <span className="tabular-nums">{questions.length} questions</span>
              </p>
              <div className="flex items-center gap-2 tabular-nums">
                <StatusPill tone="green">{preview.summary.createCount} create</StatusPill>
                <StatusPill tone="neutral">{preview.summary.skipCount} skip</StatusPill>
              </div>
            </div>

            <div className="rounded-[14px] border border-[#101A2E]/[0.08] overflow-x-auto max-h-[380px]">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60 z-10">
                  <tr>
                    <th className="py-2.5 px-3.5">Class</th>
                    <th className="py-2.5 px-3.5">Semester</th>
                    <th className="py-2.5 px-3.5 text-right">Min attendance</th>
                    <th className="py-2.5 px-3.5">Action</th>
                    <th className="py-2.5 px-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#101A2E]/[0.06]">
                  {preview.rows.map((row) => (
                    <tr
                      key={`${row.classId}-${row.semester}`}
                      className={row.action === 'create' ? 'bg-white' : 'bg-[#F7F9FC]'}
                    >
                      <td className="py-2.5 px-3.5 font-medium text-[#101A2E]">{row.className}</td>
                      <td className="py-2.5 px-3.5 text-[#101A2E]/75">{row.semester}</td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums font-semibold text-[#101A2E]">
                        {row.minAttendance}%
                      </td>
                      <td className="py-2.5 px-3.5">
                        <StatusPill tone={row.action === 'create' ? 'green' : 'neutral'}>
                          {row.action === 'create' ? 'Create' : 'Skip'}
                        </StatusPill>
                      </td>
                      <td className="py-2.5 px-3.5 text-[12px] text-[#101A2E]/60">
                        {row.reason ?? 'Ready to create'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
