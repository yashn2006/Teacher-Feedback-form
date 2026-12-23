import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Edit3,
  Lock,
  Save,
  Send,
} from 'lucide-react';
import {
  api,
  getFeedbackDraft,
  getStudentSession,
  saveFeedbackDraft,
  setStudentSession,
} from '../../services/api';
import { RATING_SCALE, type EvaluationQuestion, type StudentDashboardPayload } from '../../types';
import { StudentHeader } from '../../components/StudentHeader';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  Button,
  DrawnCheckmark,
  InitialsAvatar,
  Panel,
  SPRING_GLIDE,
  SPRING_SNAPPY,
  StatusPill,
} from '../../components/ui';

function groupQuestionsByCategory(questions: EvaluationQuestion[]): Array<{ category: string; items: Array<{ q: EvaluationQuestion; index: number }> }> {
  const map = new Map<string, Array<{ q: EvaluationQuestion; index: number }>>();
  questions.forEach((q, idx) => {
    const key = q.category?.trim() || 'General criteria';
    const existing = map.get(key) ?? [];
    existing.push({ q, index: idx });
    map.set(key, existing);
  });
  return Array.from(map.entries()).map(([category, items]) => ({ category, items }));
}

export function StudentFeedbackPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Answers keyed by [assignmentId][questionId] = 1..5 (separate per teacher even when sharing a subject)
  const [answers, setAnswers] = useState<Record<string, Record<string, number>>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [lastSavedText, setLastSavedText] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    referenceId: string;
    submittedAt: string;
  } | null>(null);

  // Horizontal swipe tracking on mobile cards
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const loadForm = useCallback(async () => {
    const session = getStudentSession();
    if (!session || session.mustChangePassword) {
      navigate('/login', { replace: true });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = await api.getStudentDashboard(session.rollNumber);
      setData(payload);

      if (payload.form && payload.feedbackState === 'open') {
        const draft = getFeedbackDraft(payload.student.rollNumber, payload.form.id);
        if (draft) {
          setAnswers(draft.answers ?? {});
          setComments(draft.comments ?? {});
          setLastSavedText(
            `Draft restored (${new Date(draft.updatedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })})`
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load evaluation form.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadForm();
  }, [loadForm]);

  // Autosave to localStorage whenever answers or comments change
  useEffect(() => {
    if (!data?.form || !data?.student || data.feedbackState !== 'open' || submittedReceipt) return;
    if (Object.keys(answers).length === 0 && Object.keys(comments).length === 0) return;

    const now = new Date().toISOString();
    saveFeedbackDraft({
      formId: data.form.id,
      rollNumber: data.student.rollNumber,
      answers,
      comments,
      updatedAt: now,
    });
    setLastSavedText(
      `Saved ${new Date(now).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    );
  }, [answers, comments, data, submittedReceipt]);

  const subjects = data?.subjects ?? [];
  const questions = data?.form?.questions ?? [];
  const groupedQuestions = useMemo(() => groupQuestionsByCategory(questions), [questions]);
  const totalQuestions = subjects.length * questions.length;

  const totalAnswered = useMemo(() => {
    let count = 0;
    for (const sub of subjects) {
      const subAns = answers[sub.assignmentId] ?? {};
      for (const q of questions) {
        if (subAns[q.id]) count++;
      }
    }
    return count;
  }, [answers, subjects, questions]);

  const allQuestionsAnswered = totalQuestions > 0 && totalAnswered === totalQuestions;
  const isReviewPage = activeIndex === subjects.length;
  const currentSubject = !isReviewPage ? subjects[activeIndex] : null;

  function goToStep(nextIndex: number) {
    const clamped = Math.max(0, Math.min(subjects.length, nextIndex));
    if (clamped === activeIndex) return;
    setSlideDirection(clamped > activeIndex ? 1 : -1);
    setActiveIndex(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function setRating(assignmentId: string, questionId: string, value: 1 | 2 | 3 | 4 | 5) {
    setAnswers((prev) => ({
      ...prev,
      [assignmentId]: {
        ...(prev[assignmentId] ?? {}),
        [questionId]: value,
      },
    }));
  }

  function handleRadioKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    assignmentId: string,
    questionId: string,
    currentVal: number | undefined
  ) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = currentVal ? Math.min(5, currentVal + 1) : 1;
      setRating(assignmentId, questionId, next as 1 | 2 | 3 | 4 | 5);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = currentVal ? Math.max(1, currentVal - 1) : 5;
      setRating(assignmentId, questionId, prev as 1 | 2 | 3 | 4 | 5);
    }
  }

  function getSubjectAnsweredCount(assignmentId: string): number {
    const subAns = answers[assignmentId] ?? {};
    return questions.filter((q) => Boolean(subAns[q.id])).length;
  }

  function getSubjectAverage(assignmentId: string): number | null {
    const subAns = answers[assignmentId] ?? {};
    const vals = questions.map((q) => subAns[q.id]).filter((v): v is number => typeof v === 'number');
    if (vals.length === 0) return null;
    const sum = vals.reduce((a, b) => a + b, 0);
    return Math.round((sum / vals.length) * 100) / 100;
  }

  function handleTouchStart(e: React.TouchEvent) {
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, button, [role="radiogroup"]')) {
      touchStartRef.current = null;
      return;
    }
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 72 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0 && activeIndex < subjects.length) {
        goToStep(activeIndex + 1);
      } else if (dx > 0 && activeIndex > 0) {
        goToStep(activeIndex - 1);
      }
    }
  }

  async function handleFinalSubmit() {
    if (!data?.form || !allQuestionsAnswered || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const entries = subjects.map((sub) => ({
        subjectId: sub.subjectId,
        teacherId: sub.teacherId,
        ratings: answers[sub.assignmentId] ?? {},
        comment: comments[sub.assignmentId] ?? '',
      }));
      const receipt = await api.submitStudentFeedback(data.student.rollNumber, data.form.id, entries);
      setSubmittedReceipt(receipt);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit evaluation.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleLogout() {
    setStudentSession(null);
    navigate('/login');
  }

  const session = getStudentSession();
  const progressPct = totalQuestions > 0 ? Math.round((totalAnswered / totalQuestions) * 100) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#EDF1F6]">
      <StudentHeader student={data?.student ?? session} onLogout={handleLogout} backToDashboard />

      {/* Sticky frosted progress bar during active evaluation */}
      {!loading && !error && !submittedReceipt && data?.feedbackState === 'open' && subjects.length > 0 && (
        <div className="sticky top-14 z-20 glass-bar border-b border-[#101A2E]/[0.06]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-3 text-[13px]">
              <span className="font-semibold text-[#101A2E] truncate">
                {isReviewPage
                  ? 'Review & submit'
                  : `Teacher ${activeIndex + 1} of ${subjects.length}`}
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {lastSavedText && (
                  <span
                    className="hidden sm:inline-flex items-center gap-1 text-[12px] font-medium text-[#0E6E78]"
                    aria-live="polite"
                  >
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    {lastSavedText}
                  </span>
                )}
                <span className="font-semibold text-[#101A2E] tabular-nums" aria-live="polite">
                  {totalAnswered}/{totalQuestions} ({progressPct}%)
                </span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-valuenow={totalAnswered}
              aria-valuemin={0}
              aria-valuemax={totalQuestions}
              aria-label={`${totalAnswered} of ${totalQuestions} questions answered`}
              className="h-1.5 w-full rounded-full bg-[#101A2E]/[0.08] overflow-hidden"
            >
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={SPRING_GLIDE}
                className="h-full rounded-full bg-[#0E6E78]"
              />
            </div>
          </div>
        </div>
      )}

      <main
        id="main-content"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-safe"
      >
        {loading && <LoadingState label="Loading evaluation form and saved draft…" rows={5} />}

        {!loading && error && (
          <ErrorState title="Unable to open evaluation form" message={error} onRetry={loadForm} />
        )}

        {/* Drawn-checkmark success screen */}
        {!loading && !error && submittedReceipt && data && (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING_SNAPPY}
            aria-labelledby="thank-you-heading"
            className="max-w-xl mx-auto pt-4 sm:pt-10"
          >
            <Panel className="p-8 sm:p-11 text-center flex flex-col items-center">
              <DrawnCheckmark size={80} />
              <h1
                id="thank-you-heading"
                className="font-heading text-[28px] sm:text-[32px] font-bold text-[#101A2E] mt-6 leading-tight"
              >
                Thank you for your feedback
              </h1>
              <p className="text-[15px] text-[#101A2E]/65 mt-2.5 max-w-md leading-relaxed">
                Your anonymous evaluation for{' '}
                <strong className="text-[#101A2E]">{data.student.className}</strong> (
                {data.student.semester}) has been recorded and locked.
              </p>

              <div className="mt-7 w-full rounded-[16px] bg-[#F4F7FA] p-4 text-left text-[14px] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#101A2E]/60">Confirmation reference</span>
                  <span className="font-semibold text-[#101A2E] tabular-nums">
                    {submittedReceipt.referenceId}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#101A2E]/60">Submitted on</span>
                  <span className="text-[#101A2E] tabular-nums">
                    {new Date(submittedReceipt.submittedAt).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#101A2E]/60">Teachers evaluated</span>
                  <span className="font-semibold text-[#101A2E] tabular-nums">{subjects.length}</span>
                </div>
              </div>

              <div className="mt-7 w-full">
                <Link
                  to="/dashboard"
                  className="w-full min-h-[48px] px-6 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] text-white text-[15px] font-semibold inline-flex items-center justify-center transition-colors"
                >
                  Return to dashboard
                </Link>
              </div>
            </Panel>
          </motion.section>
        )}

        {/* Guard: Already submitted / Not eligible / Closed / No form */}
        {!loading && !error && !submittedReceipt && data && data.feedbackState !== 'open' && (
          <section className="max-w-xl mx-auto pt-6">
            <Panel className="p-7 sm:p-9">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-full bg-[#EDF1F6] text-[#101A2E] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h1 className="font-heading text-[22px] font-bold text-[#101A2E]">
                    {data.feedbackState === 'submitted'
                      ? 'Evaluation already submitted'
                      : data.feedbackState === 'not_eligible'
                      ? 'Not eligible to submit feedback'
                      : data.feedbackState === 'closed'
                      ? 'Evaluation form closed'
                      : 'Evaluation form unavailable'}
                  </h1>
                  <p className="text-[14px] text-[#101A2E]/68 mt-2 leading-relaxed">
                    {data.feedbackState === 'submitted'
                      ? 'You have already submitted your response for this term. Submitted forms cannot be reopened.'
                      : data.feedbackState === 'not_eligible'
                      ? `Your attendance (${data.student.attendancePercent}%) is below the required ${
                          data.form?.minAttendance ?? 75
                        }% minimum.`
                      : data.form?.availability === 'expired'
                      ? `The evaluation window ended on ${data.form.closeDate}.`
                      : data.feedbackState === 'closed'
                      ? 'This evaluation form is closed to submissions.'
                      : 'No evaluation form is currently open for your class and semester.'}
                  </p>
                  <div className="mt-6">
                    <Link
                      to="/dashboard"
                      className="min-h-[44px] px-5 rounded-[12px] bg-[#101A2E] hover:bg-[#182744] text-white text-[14px] font-semibold inline-flex items-center transition-colors"
                    >
                      Return to dashboard
                    </Link>
                  </div>
                </div>
              </div>
            </Panel>
          </section>
        )}

        {/* Active Evaluation Flow */}
        {!loading && !error && !submittedReceipt && data && data.feedbackState === 'open' && data.form && (
          <>
            {(data.missingElectiveGroups?.length ?? 0) > 0 ? (
              <EmptyState
                title="Elective choice not recorded"
                description={`Your choice has not been recorded for: ${data.missingElectiveGroups.join(', ')}. Please ask your administrator to record your elective choice before submitting feedback.`}
                actionLabel="Return to dashboard"
                onAction={() => navigate('/dashboard')}
              />
            ) : subjects.length === 0 ? (
              <EmptyState
                title="No subjects assigned"
                description="No teachers have been mapped to your class for this semester yet. Please contact your department administrator."
                actionLabel="Return to dashboard"
                onAction={() => navigate('/dashboard')}
              />
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Mobile horizontal teacher pill stepper */}
                <div className="lg:hidden -mx-4 px-4 overflow-x-auto pb-1">
                  <div className="flex items-center gap-2 w-max">
                    {subjects.map((sub, idx) => {
                      const answeredCount = getSubjectAnsweredCount(sub.assignmentId);
                      const isComplete = answeredCount === questions.length;
                      const isActive = activeIndex === idx;
                      return (
                        <button
                          key={sub.assignmentId}
                          type="button"
                          onClick={() => goToStep(idx)}
                          className={`min-h-[40px] px-3.5 rounded-full inline-flex items-center gap-2 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#101A2E] text-white'
                              : isComplete
                              ? 'bg-[#E8F5ED] text-[#17643A]'
                              : 'bg-white text-[#101A2E]/75 shadow-panel'
                          }`}
                        >
                          <span className="truncate max-w-[140px]">{sub.teacherName}</span>
                          <span className="tabular-nums text-[11px] opacity-80">
                            {answeredCount}/{questions.length}
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => goToStep(subjects.length)}
                      className={`min-h-[40px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isReviewPage
                          ? 'bg-[#0E6E78] text-white'
                          : 'bg-white text-[#101A2E] shadow-panel'
                      }`}
                    >
                      <span>Review</span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Desktop Teacher Stepper Sidebar */}
                <nav
                  aria-label="Teachers in this evaluation"
                  className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[128px]"
                >
                  <Panel className="overflow-hidden">
                    <div className="px-5 py-4 bg-[#101A2E] text-white">
                      <h2 className="font-heading text-[16px] font-bold">
                        {data.form.title}
                      </h2>
                      <p className="text-[12px] text-white/65 mt-0.5 tabular-nums">
                        {subjects.length} teachers · {questions.length} criteria each
                      </p>
                    </div>
                    <ul className="divide-y divide-[#101A2E]/[0.06]">
                      {subjects.map((sub, idx) => {
                        const answeredCount = getSubjectAnsweredCount(sub.assignmentId);
                        const isComplete = answeredCount === questions.length;
                        const isActive = activeIndex === idx;
                        return (
                          <li key={sub.assignmentId}>
                            <button
                              type="button"
                              onClick={() => goToStep(idx)}
                              aria-current={isActive ? 'step' : undefined}
                              className={`w-full min-h-[64px] px-4 py-3 text-left flex items-center gap-3 transition-colors cursor-pointer ${
                                isActive ? 'bg-[#E4F1F2]' : 'hover:bg-[#F4F7FA]'
                              }`}
                            >
                              <InitialsAvatar
                                name={sub.teacherName}
                                size="sm"
                                tone={isComplete ? 'teal' : isActive ? 'navy' : 'auto'}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[14px] font-semibold text-[#101A2E] truncate">
                                  {sub.teacherName}
                                </p>
                                <p className="text-[12px] text-[#101A2E]/60 truncate">
                                  {sub.subjectName}
                                  {sub.subjectType !== 'Core' ? ` (${sub.subjectType})` : ''} ·{' '}
                                  {sub.teachingMode}
                                  {sub.batch ? ` · ${sub.batch}` : ''}
                                </p>
                              </div>
                              <StatusPill tone={isComplete ? 'green' : isActive ? 'teal' : 'neutral'}>
                                <span className="tabular-nums">
                                  {answeredCount}/{questions.length}
                                </span>
                              </StatusPill>
                            </button>
                          </li>
                        );
                      })}
                      <li>
                        <button
                          type="button"
                          onClick={() => goToStep(subjects.length)}
                          aria-current={isReviewPage ? 'step' : undefined}
                          className={`w-full min-h-[56px] px-4 py-3 text-left flex items-center justify-between gap-3 font-semibold transition-colors cursor-pointer ${
                            isReviewPage
                              ? 'bg-[#0E6E78] text-white'
                              : 'bg-[#F4F7FA] hover:bg-[#EDF1F6] text-[#101A2E]'
                          }`}
                        >
                          <span className="text-[14px]">Review and submit</span>
                          <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        </button>
                      </li>
                    </ul>
                  </Panel>
                </nav>

                {/* Active Teacher Card or Review Step */}
                <div
                  className="lg:col-span-8 min-w-0"
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {!isReviewPage && currentSubject ? (
                      <motion.section
                        key={currentSubject.assignmentId}
                        initial={{ opacity: 0, x: slideDirection * 32 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -slideDirection * 24 }}
                        transition={SPRING_SNAPPY}
                      >
                        <Panel className="p-5 sm:p-8">
                          {/* Teacher identity header */}
                          <div className="pb-6 border-b border-[#101A2E]/[0.07] flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-center gap-4 min-w-0">
                              <InitialsAvatar name={currentSubject.teacherName} size="lg" tone="navy" />
                              <div className="min-w-0">
                                <p className="text-[12px] font-medium text-[#0E6E78] tabular-nums">
                                  Teacher {activeIndex + 1} of {subjects.length} · {currentSubject.subjectCode}
                                </p>
                                <h1 className="font-heading text-[22px] sm:text-[26px] font-bold text-[#101A2E] leading-tight mt-0.5 truncate">
                                  {currentSubject.teacherName}
                                </h1>
                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#101A2E]/65">
                                  <span>{currentSubject.subjectName}</span>
                                  {currentSubject.subjectType !== 'Core' && (
                                    <StatusPill
                                      tone={currentSubject.subjectType === 'OE' ? 'teal' : 'purple'}
                                    >
                                      {currentSubject.electiveGroup
                                        ? `${currentSubject.subjectType} · ${currentSubject.electiveGroup}`
                                        : currentSubject.subjectType}
                                    </StatusPill>
                                  )}
                                  {currentSubject.batch && (
                                    <StatusPill tone="purple">{currentSubject.batch}</StatusPill>
                                  )}
                                  <StatusPill tone="teal">{currentSubject.teachingMode}</StatusPill>
                                </div>
                              </div>
                            </div>

                            <StatusPill
                              tone={
                                getSubjectAnsweredCount(currentSubject.assignmentId) === questions.length
                                  ? 'green'
                                  : 'neutral'
                              }
                            >
                              <span className="tabular-nums">
                                {getSubjectAnsweredCount(currentSubject.assignmentId)}/{questions.length} answered
                              </span>
                            </StatusPill>
                          </div>

                          {/* Questions grouped by category */}
                          <div className="mt-6 space-y-7">
                            {groupedQuestions.map((group) => (
                              <div key={group.category} className="space-y-4">
                                <h2 className="font-heading text-[15px] font-bold text-[#101A2E]/75">
                                  {group.category}
                                </h2>
                                <div className="space-y-4">
                                  {group.items.map(({ q, index: qIdx }) => {
                                    const selectedVal = answers[currentSubject.assignmentId]?.[q.id];
                                    return (
                                      <fieldset
                                        key={q.id}
                                        className="rounded-[16px] bg-[#F4F7FA] p-4 sm:p-5"
                                      >
                                        <legend className="text-[15px] font-semibold text-[#101A2E] leading-snug">
                                          <span className="text-[#0E6E78] tabular-nums mr-1.5">
                                            {qIdx + 1}.
                                          </span>
                                          {q.text}
                                        </legend>

                                        <div
                                          role="radiogroup"
                                          aria-label={`Question ${qIdx + 1}: ${q.text}`}
                                          className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2"
                                        >
                                          {RATING_SCALE.map((opt) => {
                                            const isSelected = selectedVal === opt.value;
                                            return (
                                              <motion.button
                                                key={opt.value}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                whileTap={{ scale: 0.94 }}
                                                transition={SPRING_SNAPPY}
                                                onClick={() =>
                                                  setRating(currentSubject.assignmentId, q.id, opt.value)
                                                }
                                                onKeyDown={(e) =>
                                                  handleRadioKeyDown(
                                                    e,
                                                    currentSubject.assignmentId,
                                                    q.id,
                                                    selectedVal
                                                  )
                                                }
                                                className={`min-h-[58px] sm:min-h-[62px] px-1.5 sm:px-2.5 py-2 rounded-[12px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                                                  isSelected
                                                    ? 'bg-[#0E6E78] text-white shadow-[0_6px_16px_-6px_rgba(14,110,120,0.65)]'
                                                    : 'bg-white text-[#101A2E] hover:bg-[#E4F1F2] hover:text-[#0A565E]'
                                                }`}
                                              >
                                                <span className="font-heading text-[18px] font-bold leading-none tabular-nums">
                                                  {opt.value}
                                                </span>
                                                <span
                                                  className={`text-[10px] sm:text-[11px] font-medium leading-tight text-center ${
                                                    isSelected ? 'text-white/90' : 'text-[#101A2E]/60'
                                                  }`}
                                                >
                                                  {opt.label}
                                                </span>
                                              </motion.button>
                                            );
                                          })}
                                        </div>
                                      </fieldset>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Optional comment */}
                          <div className="mt-7 pt-6 border-t border-[#101A2E]/[0.07]">
                            <label
                              htmlFor={`comment-${currentSubject.assignmentId}`}
                              className="block text-[14px] font-semibold text-[#101A2E] mb-2"
                            >
                              Optional comment for {currentSubject.teacherName}
                            </label>
                            <textarea
                              id={`comment-${currentSubject.assignmentId}`}
                              rows={3}
                              maxLength={500}
                              value={comments[currentSubject.assignmentId] ?? ''}
                              onChange={(e) =>
                                setComments((prev) => ({
                                  ...prev,
                                  [currentSubject.assignmentId]: e.target.value,
                                }))
                              }
                              placeholder="Share constructive feedback on teaching style, pace, or lab guidance…"
                              className="w-full rounded-[12px] p-3.5 bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] placeholder:text-[#101A2E]/40 focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none transition-all resize-y"
                            />
                            <p className="text-[12px] text-[#101A2E]/50 mt-1.5 text-right tabular-nums">
                              {(comments[currentSubject.assignmentId] ?? '').length}/500 characters
                            </p>
                          </div>

                          {/* Footer navigation */}
                          <div className="mt-6 pt-5 border-t border-[#101A2E]/[0.07] flex items-center justify-between gap-3">
                            <Button
                              variant="secondary"
                              disabled={activeIndex === 0}
                              onClick={() => goToStep(activeIndex - 1)}
                            >
                              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                              <span>Back</span>
                            </Button>

                            <Button variant="primary" onClick={() => goToStep(activeIndex + 1)}>
                              <span>
                                {activeIndex === subjects.length - 1
                                  ? 'Review and submit'
                                  : 'Next teacher'}
                              </span>
                              <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </Panel>
                      </motion.section>
                    ) : (
                      <motion.section
                        key="review-step"
                        initial={{ opacity: 0, x: slideDirection * 32 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -slideDirection * 24 }}
                        transition={SPRING_SNAPPY}
                      >
                        <Panel className="p-5 sm:p-8">
                          <div className="pb-5 border-b border-[#101A2E]/[0.07]">
                            <p className="text-[12px] font-medium text-[#0E6E78]">Final check</p>
                            <h1 className="font-heading text-[24px] sm:text-[28px] font-bold text-[#101A2E] mt-0.5 leading-tight">
                              Review and submit
                            </h1>
                            <p className="text-[14px] text-[#101A2E]/65 mt-1.5">
                              Verify every teacher below. Once submitted, this evaluation is anonymous and cannot be reopened.
                            </p>
                          </div>

                          {!allQuestionsAnswered && (
                            <div
                              role="status"
                              className="mt-5 rounded-[14px] bg-[#F3EEFA] px-4 py-3.5 text-[#5B358D] text-[14px] flex items-start gap-2.5"
                            >
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              <span>
                                You have answered <strong className="tabular-nums">{totalAnswered}</strong> of{' '}
                                <strong className="tabular-nums">{totalQuestions}</strong> questions. Complete every teacher before submitting.
                              </span>
                            </div>
                          )}

                          {submitError && (
                            <div
                              role="alert"
                              className="mt-5 rounded-[14px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] text-[14px] flex items-start gap-2.5"
                            >
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              <span>{submitError}</span>
                            </div>
                          )}

                          <div className="mt-5 rounded-[16px] bg-[#F4F7FA] divide-y divide-[#101A2E]/[0.06] overflow-hidden">
                            {subjects.map((sub, idx) => {
                              const answeredCount = getSubjectAnsweredCount(sub.assignmentId);
                              const complete = answeredCount === questions.length;
                              const avg = getSubjectAverage(sub.assignmentId);
                              const commentText = comments[sub.assignmentId]?.trim();

                              return (
                                <div
                                  key={sub.assignmentId}
                                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                                >
                                  <div className="min-w-0 flex items-start gap-3">
                                    <InitialsAvatar name={sub.teacherName} size="md" />
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="font-heading text-[16px] font-bold text-[#101A2E]">
                                          {sub.teacherName}
                                        </h2>
                                        {sub.subjectType !== 'Core' && (
                                          <StatusPill
                                            tone={sub.subjectType === 'OE' ? 'teal' : 'purple'}
                                          >
                                            {sub.electiveGroup
                                              ? `${sub.subjectType} · ${sub.electiveGroup}`
                                              : sub.subjectType}
                                          </StatusPill>
                                        )}
                                        {sub.batch && <StatusPill tone="purple">{sub.batch}</StatusPill>}
                                        <StatusPill tone="teal">{sub.teachingMode}</StatusPill>
                                        <StatusPill tone={complete ? 'green' : 'red'}>
                                          <span className="tabular-nums">
                                            {answeredCount}/{questions.length}
                                          </span>
                                        </StatusPill>
                                      </div>
                                      <p className="text-[13px] text-[#101A2E]/60 mt-0.5">
                                        {sub.subjectCode} · {sub.subjectName}
                                      </p>
                                      {commentText && (
                                        <p className="text-[13px] text-[#101A2E]/75 mt-2 bg-white rounded-[10px] px-3 py-2">
                                          &ldquo;{commentText}&rdquo;
                                        </p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-13 sm:pl-0">
                                    <div className="text-left sm:text-right">
                                      <span className="text-[11px] text-[#101A2E]/50 block">Average</span>
                                      <span className="font-heading text-[18px] font-bold text-[#101A2E] tabular-nums">
                                        {avg !== null ? `${avg.toFixed(2)} / 5` : '—'}
                                      </span>
                                    </div>
                                    <Button
                                      variant="secondary"
                                      size="sm"
                                      onClick={() => goToStep(idx)}
                                    >
                                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Edit</span>
                                    </Button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="mt-6 pt-5 border-t border-[#101A2E]/[0.07] flex flex-wrap items-center justify-between gap-3">
                            <Button
                              variant="secondary"
                              onClick={() => goToStep(subjects.length - 1)}
                            >
                              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                              <span>Back to last teacher</span>
                            </Button>

                            <Button
                              variant="primary"
                              size="lg"
                              disabled={!allQuestionsAnswered || submitting}
                              loading={submitting}
                              loadingLabel="Submitting evaluation…"
                              onClick={handleFinalSubmit}
                            >
                              {allQuestionsAnswered ? (
                                <Check className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Send className="w-4 h-4" aria-hidden="true" />
                              )}
                              <span>Submit final evaluation</span>
                            </Button>
                          </div>
                        </Panel>
                      </motion.section>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
