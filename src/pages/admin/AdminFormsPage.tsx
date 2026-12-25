import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  GripVertical,
  Layers,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { DEFAULT_QUESTIONS } from '../../data/mockDb';
import { BulkCreateFormsSheet } from '../../components/BulkCreateFormsSheet';
import {
  AI_QUESTION_LIMITS,
  QUESTION_CATEGORIES,
  type AcademicClass,
  type BulkFormCommitPayload,
  type EvaluationForm,
  type EvaluationQuestion,
  type FormStatus,
} from '../../types';
import {
  EmptyState,
  ErrorState,
  FeedbackStateBadge,
  LoadingState,
} from '../../components/StateBlocks';
import {
  Button,
  ConfirmSheet,
  EASE_SETTLE,
  LargePageHeader,
  Panel,
  SegmentedControl,
  SelectField,
  SPRING_SNAPPY,
  StatusPill,
} from '../../components/ui';

const SEMESTERS = [
  'Semester I',
  'Semester II',
  'Semester III',
  'Semester IV',
  'Semester V',
  'Semester VI',
];

const AI_PRESETS: Array<{ label: string; instructions: string; count?: number }> = [
  {
    label: 'Practical/lab focus',
    instructions:
      'Include two statements about practical or lab guidance, worded to apply to any teacher.',
  },
  { label: 'Simple language', instructions: 'Use short sentences and everyday words.' },
  {
    label: 'Shorter form (6 questions)',
    instructions: 'Generate six concise statements covering a range of teaching practices.',
    count: 6,
  },
  {
    label: 'Include punctuality',
    instructions: 'Include a statement about punctuality, such as starting class on time.',
  },
];

const REGENERATION_WARNING = 'Regenerating replaces the unsaved questions below.';

type BuilderStep = 'details' | 'questions' | 'review';

export function AdminFormsPage() {
  const [forms, setForms] = useState<EvaluationForm[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showBuilder, setShowBuilder] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [builderStep, setBuilderStep] = useState<BuilderStep>('details');
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [semester, setSemester] = useState('Semester III');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [minAttendance, setMinAttendance] = useState(75);
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [status, setStatus] = useState<FormStatus>('draft');
  const [questions, setQuestions] = useState<EvaluationQuestion[]>(DEFAULT_QUESTIONS);

  // Expanded accordion state per category
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // AI generation & drag state
  const [aiInstructions, setAiInstructions] = useState('');
  const [aiCount, setAiCount] = useState('');
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const aiRequestId = useRef(0);

  const [builderError, setBuilderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState('');

  const editingForm = forms.find((form) => form.id === editingFormId);
  const questionsLocked =
    editingForm?.questionsLocked ??
    (!!editingForm && (editingForm.status !== 'draft' || editingForm.submittedCount > 0));
  const builderQuestions = questionsLocked && editingForm ? editingForm.questions : questions;
  const questionEditsDisabled = questionsLocked || generatingAI || saving;

  const loadForms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getForms();
      setForms(res.forms);
      setClasses(res.classes);
      setClassId((prev) => prev || res.classes[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load evaluation forms.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  function resetAI() {
    aiRequestId.current += 1;
    setAiInstructions('');
    setAiCount('');
    setGeneratingAI(false);
    setAiMessage(null);
    setAiError(null);
    setConfirmRegenerateOpen(false);
  }

  function closeBuilder() {
    resetAI();
    setShowBuilder(false);
  }

  function initExpandedCategories(qs: EvaluationQuestion[]) {
    const next: Record<string, boolean> = {};
    for (const cat of QUESTION_CATEGORIES) next[cat] = true;
    for (const q of qs) next[q.category] = true;
    setExpandedCategories(next);
  }

  function openNewBuilder() {
    const initialQuestions = DEFAULT_QUESTIONS.map((q) => ({ ...q }));
    setEditingFormId(null);
    setTitle('');
    setClassId(classes[0]?.id ?? '');
    setSemester('Semester III');
    setAcademicYear('2026-27');
    setMinAttendance(75);
    setOpenDate('');
    setCloseDate('');
    setStatus('draft');
    setQuestions(initialQuestions);
    initExpandedCategories(initialQuestions);
    setBuilderStep('details');
    resetAI();
    setBuilderError(null);
    setShowBuilder(true);
  }

  function openEditBuilder(form: EvaluationForm) {
    const initialQuestions = form.questions.map((q) => ({ ...q }));
    setEditingFormId(form.id);
    setTitle(form.title);
    setClassId(form.classId);
    setSemester(form.semester);
    setAcademicYear(form.academicYear);
    setMinAttendance(form.minAttendance);
    setOpenDate(form.openDate);
    setCloseDate(form.closeDate);
    setStatus(form.status);
    setQuestions(initialQuestions);
    initExpandedCategories(initialQuestions);
    setBuilderStep('details');
    resetAI();
    setBuilderError(null);
    setShowBuilder(true);
  }

  async function runAiGeneration() {
    const selectedClass = classes.find((c) => c.id === classId);
    const requestId = ++aiRequestId.current;
    setGeneratingAI(true);
    setAiError(null);
    setAiMessage(null);
    try {
      const result = await api.generateQuestionsWithAI({
        className: selectedClass?.name ?? 'College Class',
        course: selectedClass?.course ?? 'Undergraduate Course',
        semester,
        academicYear,
        instructions: aiInstructions.trim() || undefined,
        count: aiCount === '' ? undefined : Number(aiCount),
        previousQuestions: questions
          .map(({ text }) => text.trim())
          .filter(
            (text) => text.length > 0 && text.length <= AI_QUESTION_LIMITS.maxPreviousQuestionLength
          )
          .slice(0, AI_QUESTION_LIMITS.maxPreviousQuestions),
      });
      if (requestId !== aiRequestId.current) return;
      setQuestions(result.questions);
      initExpandedCategories(result.questions);
      setAiMessage(
        result.source !== 'mock'
          ? `Generated ${result.questions.length} tailored questions with AI.`
          : `AI didn't return a new set. Loaded ${result.questions.length} questions from the built-in question bank. Custom instructions were not applied.`
      );
    } catch (err) {
      if (requestId === aiRequestId.current) {
        setAiError(err instanceof Error ? err.message : 'AI question generation failed.');
      }
    } finally {
      if (requestId === aiRequestId.current) setGeneratingAI(false);
    }
  }

  function handleGenerateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (questionEditsDisabled) return;

    const original = editingForm?.questions ?? DEFAULT_QUESTIONS;
    const hasUnsavedQuestions =
      questions.length !== original.length ||
      questions.some((question, index) => {
        const saved = original[index];
        return (
          question.id !== saved.id ||
          question.text !== saved.text ||
          question.category !== saved.category
        );
      });
    if (questions.length > 0 && hasUnsavedQuestions) {
      setConfirmRegenerateOpen(true);
      return;
    }
    void runAiGeneration();
  }

  function updateQuestion(id: string, patch: Partial<EvaluationQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function addManualQuestion(category: string) {
    const newQ: EvaluationQuestion = {
      id: `q-custom-${Date.now()}`,
      category,
      text: 'New evaluation criterion…',
      order: questions.length + 1,
    };
    setQuestions((prev) => [...prev, newQ]);
    setExpandedCategories((prev) => ({ ...prev, [category]: true }));
  }

  function removeQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  function reorderByIds(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    setQuestions((prev) => {
      const srcIdx = prev.findIndex((q) => q.id === sourceId);
      const tgtIdx = prev.findIndex((q) => q.id === targetId);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(srcIdx, 1);
      const targetCategory = prev[tgtIdx].category;
      copy.splice(tgtIdx, 0, { ...moved, category: targetCategory });
      return copy.map((q, idx) => ({ ...q, order: idx + 1 }));
    });
    setSrAnnouncement('Question order updated.');
  }

  function moveQuestionStep(id: string, direction: -1 | 1) {
    setQuestions((prev) => {
      const idx = prev.findIndex((q) => q.id === id);
      const nextIdx = idx + direction;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy.map((q, i) => ({ ...q, order: i + 1 }));
    });
    setSrAnnouncement(`Moved question ${direction === -1 ? 'up' : 'down'}.`);
  }

  async function handleSaveForm() {
    if (generatingAI || saving) return;
    setBuilderError(null);
    if (!classId) {
      setBuilderError('Select a class.');
      setBuilderStep('details');
      return;
    }
    if (!openDate || !closeDate) {
      setBuilderError('Open date and close date are required.');
      setBuilderStep('details');
      return;
    }
    if (openDate > closeDate) {
      setBuilderError('Close date must be on or after the open date.');
      setBuilderStep('details');
      return;
    }
    if (builderQuestions.length === 0) {
      setBuilderError('Add at least one evaluation question.');
      setBuilderStep('questions');
      return;
    }

    setSaving(true);
    try {
      await api.createOrUpdateForm({
        id: editingFormId ?? undefined,
        title,
        classId,
        semester,
        academicYear,
        minAttendance: Number(minAttendance),
        openDate,
        closeDate,
        status,
        questions: builderQuestions,
      });
      closeBuilder();
      await loadForms();
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : 'Unable to save form.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(formId: string, nextStatus: FormStatus) {
    try {
      await api.updateFormStatus(formId, nextStatus);
      await loadForms();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update form status.');
    }
  }

  const categoriesInUse = Array.from(
    new Set([...QUESTION_CATEGORIES, ...builderQuestions.map((q) => q.category)])
  );
  const selectedClassName = classes.find((c) => c.id === classId)?.name ?? 'No class selected';

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {srAnnouncement}
      </div>

      <LargePageHeader
        title="Forms"
        subtitle="Create semester evaluation forms, configure attendance thresholds, and track live response rates."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setBulkOpen(true)}
              disabled={saving || classes.length === 0}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>Create for all classes</span>
            </Button>
            <Button variant="primary" onClick={openNewBuilder} disabled={saving}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Create evaluation form</span>
            </Button>
          </div>
        }
      />

      {bulkNotice && (
        <div
          role="status"
          className="rounded-[16px] bg-[#E8F5ED] px-4 py-3.5 text-[#17643A] text-[14px] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{bulkNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss bulk form notice"
            onClick={() => setBulkNotice(null)}
            className="text-[#17643A]/70 hover:text-[#17643A] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Stepped Form Builder */}
      <AnimatePresence initial={false}>
        {showBuilder && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_SNAPPY}
            aria-labelledby="form-builder-heading"
          >
            <Panel className="p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#101A2E]/[0.07]">
                <div>
                  <h2
                    id="form-builder-heading"
                    className="font-heading text-[22px] font-bold text-[#101A2E]"
                  >
                    {editingFormId ? 'Edit evaluation form' : 'New evaluation form'}
                  </h2>
                  <p className="text-[13px] text-[#101A2E]/55 mt-0.5">
                    {questionsLocked
                      ? 'Questions are locked because this form has been opened or already has feedback.'
                      : 'Configure schedule, customize criteria, then review before saving.'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={closeBuilder} disabled={saving}>
                  Close
                </Button>
              </div>

              <div className="flex justify-start">
                <SegmentedControl<BuilderStep>
                  ariaLabel="Form builder steps"
                  value={builderStep}
                  onChange={setBuilderStep}
                  options={[
                    { value: 'details', label: 'Details' },
                    { value: 'questions', label: `Questions (${builderQuestions.length})` },
                    { value: 'review', label: 'Review' },
                  ]}
                />
              </div>

              {builderError && (
                <div
                  role="alert"
                  className="rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[#B42318] text-[14px] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{builderError}</span>
                </div>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {builderStep === 'details' && (
                  <motion.div
                    key="step-details"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={SPRING_SNAPPY}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                  >
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label
                        htmlFor="form-title"
                        className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                      >
                        Form title (leave blank to auto-generate)
                      </label>
                      <input
                        id="form-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="End-semester faculty feedback · SY B.Sc. CS (Sem III)"
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                      />
                    </div>

                    <SelectField
                      id="form-class"
                      label="Class"
                      value={classId}
                      onChange={setClassId}
                      options={classes.map((c) => ({ value: c.id, label: c.name }))}
                    />

                    <SelectField
                      id="form-sem"
                      label="Semester"
                      value={semester}
                      onChange={setSemester}
                      options={SEMESTERS.map((s) => ({ value: s, label: s }))}
                    />

                    <div>
                      <label
                        htmlFor="form-min-att"
                        className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                      >
                        Minimum attendance (%)
                      </label>
                      <input
                        id="form-min-att"
                        type="number"
                        min={0}
                        max={100}
                        value={minAttendance}
                        onChange={(e) => setMinAttendance(Number(e.target.value))}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="form-open-date"
                        className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                      >
                        Open date
                      </label>
                      <input
                        id="form-open-date"
                        type="date"
                        required
                        value={openDate}
                        onChange={(e) => setOpenDate(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="form-close-date"
                        className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                      >
                        Close date
                      </label>
                      <input
                        id="form-close-date"
                        type="date"
                        required
                        value={closeDate}
                        onChange={(e) => setCloseDate(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                      />
                    </div>

                    <SelectField
                      id="form-status"
                      label="Status"
                      value={status}
                      onChange={(val) => setStatus(val as FormStatus)}
                      options={[
                        { value: 'draft', label: 'Draft' },
                        { value: 'open', label: 'Open' },
                        { value: 'closed', label: 'Closed' },
                      ]}
                    />
                  </motion.div>
                )}

                {builderStep === 'questions' && (
                  <motion.div
                    key="step-questions"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={SPRING_SNAPPY}
                    className="space-y-5"
                  >
                    {questionsLocked && (
                      <div className="rounded-[14px] bg-[#F4F7FA] px-4 py-3 text-[13px] text-[#101A2E]/75 flex items-center gap-2.5">
                        <Lock className="w-4 h-4 text-[#0E6E78] shrink-0" aria-hidden="true" />
                        <span>
                          Questions are locked once the form has been opened or has feedback.
                        </span>
                      </div>
                    )}

                    {/* AI Question Generator */}
                    {!questionsLocked && (
                      <form
                        onSubmit={handleGenerateSubmit}
                        className="rounded-[20px] bg-[#F4F7FA] p-5 space-y-4"
                      >
                        <fieldset disabled={generatingAI || saving} className="min-w-0 space-y-3.5">
                          <legend className="sr-only">AI question settings</legend>
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#0E6E78]" aria-hidden="true" />
                            <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                              Generate questions with AI
                            </h3>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                            <div>
                              <label
                                htmlFor="ai-instructions"
                                className="block text-[12px] font-medium text-[#101A2E]/65 mb-1"
                              >
                                Instructions (optional)
                              </label>
                              <textarea
                                id="ai-instructions"
                                rows={2}
                                maxLength={AI_QUESTION_LIMITS.maxInstructionsLength}
                                value={aiInstructions}
                                onChange={(e) => setAiInstructions(e.target.value)}
                                aria-describedby="ai-instructions-counter"
                                placeholder="Example: 10 questions, simple language, include 2 about lab guidance…"
                                className="w-full px-3.5 py-2.5 rounded-[12px] bg-white border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] resize-y outline-none focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14"
                              />
                              <p
                                id="ai-instructions-counter"
                                className="text-right text-[11px] tabular-nums text-[#101A2E]/50 mt-1"
                              >
                                {aiInstructions.length} / {AI_QUESTION_LIMITS.maxInstructionsLength}
                              </p>
                            </div>
                            <div>
                              <label
                                htmlFor="ai-count"
                                className="block text-[12px] font-medium text-[#101A2E]/65 mb-1"
                              >
                                Question count
                              </label>
                              <input
                                id="ai-count"
                                type="number"
                                min={AI_QUESTION_LIMITS.minCount}
                                max={AI_QUESTION_LIMITS.maxCount}
                                step={1}
                                placeholder={String(AI_QUESTION_LIMITS.defaultCount)}
                                value={aiCount}
                                onChange={(e) => setAiCount(e.target.value)}
                                className="w-full min-h-[44px] px-3 rounded-[12px] bg-white border border-[#101A2E]/[0.1] text-[14px] tabular-nums text-[#101A2E] outline-none focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14"
                              />
                              <p className="mt-1 text-[11px] text-[#101A2E]/50">
                                {AI_QUESTION_LIMITS.minCount}–{AI_QUESTION_LIMITS.maxCount} (default{' '}
                                {AI_QUESTION_LIMITS.defaultCount})
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {AI_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setAiInstructions(preset.instructions);
                                  if (preset.count !== undefined) setAiCount(String(preset.count));
                                }}
                                className="min-h-[36px] px-3 rounded-full bg-white hover:bg-[#E4F1F2] hover:text-[#0A565E] text-[12px] font-medium text-[#101A2E] transition-colors cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-[12px] text-[#101A2E]/55">{REGENERATION_WARNING}</p>
                            <Button
                              type="submit"
                              variant="navy"
                              loading={generatingAI}
                              loadingLabel="Generating…"
                            >
                              <Sparkles className="w-4 h-4 text-[#CCE4E7]" aria-hidden="true" />
                              <span>Generate with AI</span>
                            </Button>
                          </div>
                        </fieldset>

                        {aiError && (
                          <div
                            role="alert"
                            className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]"
                          >
                            {aiError}
                          </div>
                        )}
                        {aiMessage && (
                          <div
                            role="status"
                            className="rounded-[12px] bg-[#E4F1F2] px-3.5 py-2.5 text-[13px] text-[#0A565E] font-medium"
                          >
                            {aiMessage}
                          </div>
                        )}
                      </form>
                    )}

                    {/* Collapsible Category Accordions */}
                    <fieldset disabled={questionEditsDisabled} className="min-w-0 space-y-3">
                      <legend className="sr-only">Evaluation question list</legend>
                      {categoriesInUse.map((cat) => {
                        const catQuestions = builderQuestions.filter((q) => q.category === cat);
                        const isExpanded = expandedCategories[cat] ?? true;
                        return (
                          <div
                            key={cat}
                            className={`rounded-[18px] border transition-colors overflow-hidden ${
                              isExpanded
                                ? 'border-[#0E6E78]/25 bg-white'
                                : 'border-[#101A2E]/[0.08] bg-[#F7F9FC]'
                            }`}
                          >
                            <div
                              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                                isExpanded ? 'bg-[#E4F1F2]/55' : 'hover:bg-[#E4F1F2]/35'
                              }`}
                            >
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedCategories((prev) => ({
                                    ...prev,
                                    [cat]: !isExpanded,
                                  }))
                                }
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <span
                                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                                    isExpanded
                                      ? 'bg-[#0E6E78] text-white'
                                      : 'bg-white text-[#101A2E]/60'
                                  }`}
                                >
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      isExpanded ? 'rotate-180' : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                </span>
                                <h4 className="font-heading text-[15px] font-bold text-[#101A2E] truncate">
                                  {cat}
                                </h4>
                                <StatusPill tone={isExpanded ? 'teal' : 'neutral'}>
                                  <span className="tabular-nums">{catQuestions.length}</span>
                                </StatusPill>
                              </button>

                              {!questionsLocked && (
                                <button
                                  type="button"
                                  onClick={() => addManualQuestion(cat)}
                                  className="min-h-[36px] px-3 rounded-full bg-white hover:bg-[#E4F1F2] text-[12px] font-semibold text-[#0E6E78] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>

                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={SPRING_SNAPPY}
                                  className="overflow-hidden"
                                >
                                  {catQuestions.length === 0 ? (
                                    <p className="px-5 py-4 text-[13px] text-[#101A2E]/50">
                                      No questions in this category yet. Drag a question here or
                                      click Add.
                                    </p>
                                  ) : (
                                    <ul className="divide-y divide-[#101A2E]/[0.06]">
                                      {catQuestions.map((q) => {
                                        const globalIdx = builderQuestions.findIndex(
                                          (item) => item.id === q.id
                                        );
                                        const isDragTarget =
                                          dragOverId === q.id && draggedId !== q.id;
                                        return (
                                          <li
                                            key={q.id}
                                            draggable={!questionEditsDisabled}
                                            onDragStart={() => setDraggedId(q.id)}
                                            onDragOver={(e) => {
                                              if (questionEditsDisabled || !draggedId) return;
                                              e.preventDefault();
                                              setDragOverId(q.id);
                                            }}
                                            onDragLeave={() => setDragOverId(null)}
                                            onDrop={(e) => {
                                              if (questionEditsDisabled) return;
                                              e.preventDefault();
                                              if (draggedId) reorderByIds(draggedId, q.id);
                                              setDraggedId(null);
                                              setDragOverId(null);
                                            }}
                                            onDragEnd={() => {
                                              setDraggedId(null);
                                              setDragOverId(null);
                                            }}
                                            className={`p-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5 transition-colors ${
                                              isDragTarget ? 'bg-[#E4F1F2]' : 'bg-white'
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                              <span
                                                aria-hidden="true"
                                                title="Drag to reorder"
                                                className="w-8 h-10 flex items-center justify-center text-[#101A2E]/35 cursor-grab active:cursor-grabbing shrink-0"
                                              >
                                                <GripVertical className="w-4 h-4" />
                                              </span>
                                              <input
                                                type="text"
                                                aria-label={`Question ${globalIdx + 1} text`}
                                                value={q.text}
                                                onChange={(e) =>
                                                  updateQuestion(q.id, { text: e.target.value })
                                                }
                                                className="flex-1 min-h-[42px] px-3 rounded-[10px] bg-[#F4F7FA] border border-[#101A2E]/[0.08] text-[14px] text-[#101A2E] focus:bg-white focus:border-[#0E6E78] outline-none"
                                              />
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0 justify-end">
                                              <div className="w-44 sm:w-48">
                                                <SelectField
                                                  size="sm"
                                                  align="right"
                                                  ariaLabel={`Category for question ${globalIdx + 1}`}
                                                  value={q.category}
                                                  disabled={questionEditsDisabled}
                                                  onChange={(val) =>
                                                    updateQuestion(q.id, { category: val })
                                                  }
                                                  options={QUESTION_CATEGORIES.map((cOpt) => ({
                                                    value: cOpt,
                                                    label: cOpt,
                                                  }))}
                                                />
                                              </div>
                                              <button
                                                type="button"
                                                disabled={globalIdx === 0 || questionEditsDisabled}
                                                onClick={() => moveQuestionStep(q.id, -1)}
                                                aria-label="Move question up"
                                                className="w-9 h-9 rounded-[10px] bg-[#F4F7FA] hover:bg-[#EDF1F6] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <ArrowUp className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={
                                                  globalIdx === builderQuestions.length - 1 ||
                                                  questionEditsDisabled
                                                }
                                                onClick={() => moveQuestionStep(q.id, 1)}
                                                aria-label="Move question down"
                                                className="w-9 h-9 rounded-[10px] bg-[#F4F7FA] hover:bg-[#EDF1F6] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <ArrowDown className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={questionEditsDisabled}
                                                onClick={() => removeQuestion(q.id)}
                                                aria-label="Delete question"
                                                className="w-9 h-9 rounded-[10px] bg-[#F4F7FA] text-[#101A2E]/55 hover:text-[#B42318] hover:bg-[#FEF3F2] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            </div>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </fieldset>
                  </motion.div>
                )}

                {builderStep === 'review' && (
                  <motion.div
                    key="step-review"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={SPRING_SNAPPY}
                    className="space-y-4"
                  >
                    <div className="rounded-[18px] bg-[#F4F7FA] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[14px]">
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Title</span>
                        <span className="font-semibold text-[#101A2E]">
                          {title.trim() || 'Auto-generated on save'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Class &amp; semester</span>
                        <span className="font-semibold text-[#101A2E]">
                          {selectedClassName} · {semester}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Status</span>
                        <StatusPill tone={status === 'open' ? 'green' : status === 'draft' ? 'purple' : 'neutral'}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </StatusPill>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Window</span>
                        <span className="font-semibold text-[#101A2E] tabular-nums">
                          {openDate || 'Not set'} to {closeDate || 'Not set'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Minimum attendance</span>
                        <span className="font-semibold text-[#101A2E] tabular-nums">
                          {minAttendance}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#101A2E]/55 block">Questions</span>
                        <span className="font-semibold text-[#101A2E] tabular-nums">
                          {builderQuestions.length} criteria
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="pt-4 border-t border-[#101A2E]/[0.07] flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" onClick={closeBuilder} disabled={saving}>
                  Cancel
                </Button>
                <div className="flex flex-wrap items-center gap-2.5">
                  {builderStep === 'details' && (
                    <Button variant="navy" onClick={() => setBuilderStep('questions')}>
                      Next: Questions
                    </Button>
                  )}
                  {builderStep === 'questions' && (
                    <>
                      <Button variant="secondary" onClick={() => setBuilderStep('details')}>
                        Back
                      </Button>
                      <Button variant="navy" onClick={() => setBuilderStep('review')}>
                        Next: Review
                      </Button>
                    </>
                  )}
                  {builderStep === 'review' && (
                    <>
                      <Button variant="secondary" onClick={() => setBuilderStep('questions')}>
                        Back
                      </Button>
                      <Button
                        variant="primary"
                        disabled={saving || generatingAI}
                        loading={saving}
                        loadingLabel="Saving form…"
                        onClick={() => void handleSaveForm()}
                      >
                        {editingFormId ? 'Update form' : 'Save evaluation form'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Panel>
          </motion.section>
        )}
      </AnimatePresence>

      {loading && <LoadingState label="Loading evaluation forms…" rows={4} />}
      {!loading && error && <ErrorState message={error} onRetry={loadForms} />}

      {!loading && !error && forms.length === 0 && (
        <EmptyState
          title="No evaluation forms"
          description="Create an evaluation form for a class and semester to start collecting student feedback."
          actionLabel="Create evaluation form"
          onAction={openNewBuilder}
        />
      )}

      {!loading && !error && forms.length > 0 && (
        <div className="space-y-4">
          {forms.map((form) => {
            const pct =
              form.eligibleCount > 0
                ? Math.min(100, Math.round((form.submittedCount / form.eligibleCount) * 1000) / 10)
                : 0;
            return (
              <Panel key={form.id} className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-[18px] font-bold text-[#101A2E]">
                        {form.title}
                      </h2>
                      <FeedbackStateBadge state={form.availability} />
                    </div>
                    <p className="text-[13px] text-[#101A2E]/60 mt-1">
                      {form.className} · {form.semester} · Min{' '}
                      <strong className="tabular-nums text-[#101A2E]">
                        {form.minAttendance}%
                      </strong>{' '}
                      · <span className="tabular-nums">{form.openDate} to {form.closeDate}</span> ·{' '}
                      <span className="tabular-nums">{form.questions.length} questions</span>
                    </p>
                    {form.availability === 'expired' && (
                      <p className="text-[13px] text-[#5B358D] mt-1">
                        The evaluation window ended. Edit the dates to accept feedback again.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openEditBuilder(form)}
                      disabled={saving}
                    >
                      Edit form
                    </Button>
                    {form.status !== 'open' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleStatusChange(form.id, 'open')}
                      >
                        Set open
                      </Button>
                    )}
                    {form.status === 'open' && (
                      <Button
                        variant="navy"
                        size="sm"
                        onClick={() => handleStatusChange(form.id, 'closed')}
                      >
                        Close form
                      </Button>
                    )}
                  </div>
                </div>

                <div className="pt-2">
                  <div className="flex justify-between text-[12px] font-medium text-[#101A2E]/70 tabular-nums mb-1.5">
                    <span>Live response rate</span>
                    <span className="font-semibold text-[#101A2E]">
                      {form.submittedCount} of {form.eligibleCount} eligible students ({pct}%)
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${form.title} response rate ${pct}%`}
                    className="h-2 w-full rounded-full bg-[#EDF1F6] overflow-hidden"
                  >
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.5, ease: EASE_SETTLE }}
                      className="h-full rounded-full bg-[#0E6E78]"
                    />
                  </div>
                </div>
              </Panel>
            );
          })}
        </div>
      )}

      <BulkCreateFormsSheet
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onCreated={(result: BulkFormCommitPayload) => {
          setBulkOpen(false);
          setBulkNotice(
            `Created ${result.createdCount} evaluation form${result.createdCount === 1 ? '' : 's'}` +
              (result.skippedCount > 0
                ? ` and skipped ${result.skippedCount} existing or ineligible class semester${result.skippedCount === 1 ? '' : 's'}.`
                : '.')
          );
          void loadForms();
        }}
      />

      <ConfirmSheet
        open={confirmRegenerateOpen}
        onClose={() => setConfirmRegenerateOpen(false)}
        onConfirm={() => {
          setConfirmRegenerateOpen(false);
          void runAiGeneration();
        }}
        title="Replace unsaved questions?"
        description={REGENERATION_WARNING}
        confirmLabel="Regenerate questions"
        tone="primary"
      />
    </div>
  );
}
