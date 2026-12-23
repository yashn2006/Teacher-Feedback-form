import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Calendar, ClipboardList, Lock, ShieldAlert, UserCheck } from 'lucide-react';
import { api, getFeedbackDraft, getStudentSession, setStudentSession } from '../../services/api';
import type { StudentDashboardPayload } from '../../types';
import { StudentHeader } from '../../components/StudentHeader';
import { EmptyState, ErrorState, FeedbackStateBadge, LoadingState } from '../../components/StateBlocks';
import {
  AnimatedNumber,
  DrawnCheckmark,
  EASE_SETTLE,
  LargePageHeader,
  Panel,
  StatusPill,
} from '../../components/ui';

function AttendanceRing({
  percent,
  minPercent,
  attended,
  total,
}: {
  percent: number;
  minPercent: number;
  attended: number;
  total: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const threshold = Math.max(0, Math.min(100, minPercent));
  const meets = percent >= minPercent;

  const size = 196;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  // Threshold notch coordinates starting from 12 o'clock (-90deg)
  const angleRad = ((threshold / 100) * 360 - 90) * (Math.PI / 180);
  const center = size / 2;
  const innerR = radius - stroke / 2 - 4;
  const outerR = radius + stroke / 2 + 4;
  const x1 = center + innerR * Math.cos(angleRad);
  const y1 = center + innerR * Math.sin(angleRad);
  const x2 = center + outerR * Math.cos(angleRad);
  const y2 = center + outerR * Math.sin(angleRad);

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Attendance ${percent} percent, minimum required ${minPercent} percent`}
      >
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="#EDF1F6"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={meets ? '#0E6E78' : '#B42318'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.72, ease: EASE_SETTLE }}
          transform={`rotate(-90 ${center} ${center})`}
        />
        {/* Threshold notch marker */}
        <line
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke="#101A2E"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
        <span
          className={`font-heading text-[38px] font-bold leading-none tabular-nums ${
            meets ? 'text-[#101A2E]' : 'text-[#B42318]'
          }`}
        >
          <AnimatedNumber value={percent} suffix="%" />
        </span>
        <span className="text-[12px] font-medium text-[#101A2E]/55 mt-1.5 tabular-nums">
          {attended} / {total} lectures
        </span>
        <span className="text-[11px] font-semibold text-[#101A2E]/45 mt-1 tabular-nums">
          Min {minPercent}%
        </span>
      </div>
    </div>
  );
}

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  function handleLogout() {
    setStudentSession(null);
    navigate('/login');
  }

  const session = getStudentSession();
  const minAttendance = data?.form?.minAttendance ?? 75;
  const studentAttendance = data?.student.attendancePercent ?? 0;
  const meetsAttendance = studentAttendance >= minAttendance;
  const shortfall = Math.max(0, minAttendance - studentAttendance);

  const existingDraft =
    data?.form && data?.student
      ? getFeedbackDraft(data.student.rollNumber, data.form.id)
      : null;

  const draftAnsweredCount = (() => {
    if (!existingDraft || !data?.form) return 0;
    let count = 0;
    for (const sub of data.subjects) {
      const subAns = existingDraft.answers?.[sub.assignmentId] ?? {};
      for (const q of data.form.questions) {
        if (subAns[q.id]) count++;
      }
    }
    return count;
  })();

  const totalFormQuestions = (data?.subjects.length ?? 0) * (data?.form?.questions.length ?? 0);
  const draftProgressPct =
    totalFormQuestions > 0 ? Math.round((draftAnsweredCount / totalFormQuestions) * 100) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#EDF1F6]">
      <StudentHeader student={data?.student ?? session} onLogout={handleLogout} />

      <main
        id="main-content"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-12 sm:pt-8"
      >
        {loading && (
          <LoadingState label="Loading your academic profile and evaluation status…" rows={3} />
        )}

        {!loading && error && (
          <ErrorState
            title="Could not load student dashboard"
            message={error}
            onRetry={loadDashboard}
          />
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            <LargePageHeader
              title={data.student.className}
              subtitle={`${data.student.semester} · ${data.student.course} · Roll ${data.student.rollNumber}`}
              leading={
                data.student.batch ? (
                  <StatusPill tone="purple">Batch {data.student.batch}</StatusPill>
                ) : undefined
              }
              actions={
                <div className="rounded-[16px] bg-white shadow-panel px-4 py-2.5 flex items-center gap-3">
                  <span className="text-[13px] text-[#101A2E]/60">Assigned subjects</span>
                  <span className="font-heading text-[20px] font-bold text-[#101A2E] tabular-nums">
                    {data.subjects.length}
                  </span>
                </div>
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Focal Attendance Ring Card */}
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, ease: EASE_SETTLE }}
                aria-labelledby="attendance-card-heading"
                className="lg:col-span-5"
              >
                <Panel className="h-full p-6 sm:p-8 flex flex-col items-center justify-between text-center gap-6">
                  <div className="w-full flex items-center justify-between gap-2 text-left">
                    <div>
                      <h2
                        id="attendance-card-heading"
                        className="font-heading text-[18px] font-bold text-[#101A2E]"
                      >
                        Attendance
                      </h2>
                      <p className="text-[13px] text-[#101A2E]/55 mt-0.5">
                        Required minimum is <span className="tabular-nums">{minAttendance}%</span>
                      </p>
                    </div>
                    <StatusPill tone={meetsAttendance ? 'green' : 'red'}>
                      {meetsAttendance ? 'Eligible' : 'Below min'}
                    </StatusPill>
                  </div>

                  <AttendanceRing
                    percent={studentAttendance}
                    minPercent={minAttendance}
                    attended={data.student.attendedClasses}
                    total={data.student.totalClasses}
                  />

                  <div
                    className={`w-full rounded-[16px] px-4 py-3.5 text-[14px] text-left flex items-start gap-2.5 ${
                      meetsAttendance
                        ? 'bg-[#E8F5ED] text-[#17643A]'
                        : 'bg-[#FEF3F2] text-[#B42318]'
                    }`}
                  >
                    {meetsAttendance ? (
                      <UserCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span className="leading-snug">
                      {meetsAttendance
                        ? `You meet the ${minAttendance}% attendance threshold and can submit feedback.`
                        : `You are ${shortfall.toFixed(0)}% below the ${minAttendance}% minimum needed to submit feedback.`}
                    </span>
                  </div>
                </Panel>
              </motion.section>

              {/* Active Evaluation Card */}
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, delay: 0.06, ease: EASE_SETTLE }}
                aria-labelledby="feedback-card-heading"
                className="lg:col-span-7"
              >
                {!data.form ? (
                  <EmptyState
                    title="No evaluation form active"
                    description={`No teacher evaluation form has been published yet for ${data.student.className} (${data.student.semester}).`}
                  />
                ) : (
                  <Panel className="h-full p-6 sm:p-8 flex flex-col justify-between gap-6">
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#0E6E78]">
                            Teacher evaluation
                          </p>
                          <h2
                            id="feedback-card-heading"
                            className="font-heading text-[24px] font-bold text-[#101A2E] mt-1 leading-tight"
                          >
                            {data.form.title}
                          </h2>
                        </div>
                        <FeedbackStateBadge state={data.feedbackState} />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="rounded-[14px] bg-[#F4F7FA] px-4 py-3">
                          <span className="text-[12px] text-[#101A2E]/55 block">Window closes</span>
                          <span className="text-[14px] font-semibold text-[#101A2E] inline-flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-[#0E6E78]" aria-hidden="true" />
                            {data.form.closeDate}
                          </span>
                        </div>
                        <div className="rounded-[14px] bg-[#F4F7FA] px-4 py-3">
                          <span className="text-[12px] text-[#101A2E]/55 block">Minimum required</span>
                          <span className="text-[14px] font-semibold text-[#101A2E] tabular-nums mt-0.5 block">
                            {data.form.minAttendance}% attendance
                          </span>
                        </div>
                        <div className="rounded-[14px] bg-[#F4F7FA] px-4 py-3">
                          <span className="text-[12px] text-[#101A2E]/55 block">Scope</span>
                          <span className="text-[14px] font-semibold text-[#101A2E] tabular-nums mt-0.5 block">
                            {data.subjects.length} teachers · {data.form.questions.length} criteria
                          </span>
                        </div>
                      </div>

                      {/* Subject preview list */}
                      {data.subjects.length > 0 && data.feedbackState !== 'submitted' && (
                        <div className="rounded-[16px] bg-[#F4F7FA] divide-y divide-[#101A2E]/[0.06] overflow-hidden">
                          {data.subjects.slice(0, 5).map((sub) => (
                            <div
                              key={sub.assignmentId}
                              className="px-4 py-2.5 flex items-center justify-between gap-3 text-[13px]"
                            >
                              <div className="min-w-0 flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-[#101A2E] truncate">
                                  {sub.subjectName}
                                </span>
                                {sub.subjectType !== 'Core' && (
                                  <StatusPill tone={sub.subjectType === 'OE' ? 'teal' : 'purple'}>
                                    {sub.electiveGroup
                                      ? `${sub.subjectType} · ${sub.electiveGroup}`
                                      : sub.subjectType}
                                  </StatusPill>
                                )}
                                <span className="text-[#101A2E]/55 truncate">
                                  · {sub.teacherName}
                                </span>
                              </div>
                              <StatusPill tone="teal">{sub.teachingMode}</StatusPill>
                            </div>
                          ))}
                          {data.subjects.length > 5 && (
                            <div className="px-4 py-2 text-[12px] text-[#101A2E]/55 tabular-nums">
                              +{data.subjects.length - 5} more subjects in this evaluation
                            </div>
                          )}
                        </div>
                      )}

                      {/* State-specific messages */}
                      {data.feedbackState === 'open' && existingDraft && totalFormQuestions > 0 && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-[13px]">
                            <span className="font-medium text-[#101A2E]/75 inline-flex items-center gap-1.5">
                              <ClipboardList className="w-4 h-4 text-[#0E6E78]" aria-hidden="true" />
                              Draft saved
                            </span>
                            <span className="font-semibold text-[#0E6E78] tabular-nums">
                              {draftAnsweredCount} / {totalFormQuestions} ({draftProgressPct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EDF1F6] overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${draftProgressPct}%` }}
                              transition={{ duration: 0.45, ease: EASE_SETTLE }}
                              className="h-full rounded-full bg-[#0E6E78]"
                            />
                          </div>
                        </div>
                      )}

                      {data.feedbackState === 'not_eligible' && (
                        <div
                          role="status"
                          className="rounded-[16px] bg-[#FEF3F2] p-4 text-[#B42318] text-[14px] space-y-1"
                        >
                          <p className="font-semibold">Not eligible to submit evaluation</p>
                          <p className="leading-relaxed text-[#B42318]/90">
                            Your recorded attendance is{' '}
                            <strong className="tabular-nums">{data.student.attendancePercent}%</strong>,
                            while this form requires at least{' '}
                            <strong className="tabular-nums">{data.form.minAttendance}%</strong>. Contact
                            your class coordinator if your attendance needs correction.
                          </p>
                        </div>
                      )}

                      {data.feedbackState === 'submitted' && (
                        <div
                          role="status"
                          className="rounded-[20px] bg-[#E4F1F2] p-5 flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <DrawnCheckmark size={56} />
                          <div className="min-w-0 space-y-1">
                            <p className="font-heading text-[18px] font-bold text-[#101A2E]">
                              Evaluation submitted
                            </p>
                            <p className="text-[14px] text-[#0A565E] leading-relaxed">
                              Your feedback has been recorded anonymously and permanently locked.
                            </p>
                            {data.submissionRecord && (
                              <p className="text-[12px] text-[#0A565E]/80 tabular-nums pt-0.5">
                                Reference {data.submissionRecord.referenceId} ·{' '}
                                {new Date(data.submissionRecord.submittedAt).toLocaleString()}
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      {data.feedbackState === 'closed' && (
                        <div
                          role="status"
                          className="rounded-[16px] bg-[#F4F7FA] p-4 text-[#101A2E]/75 text-[14px] flex items-start gap-2.5"
                        >
                          <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            This evaluation window closed on{' '}
                            <strong className="text-[#101A2E] tabular-nums">{data.form.closeDate}</strong>.
                            Submissions are no longer accepted.
                          </span>
                        </div>
                      )}
                      {data.feedbackState === 'open' && (data.missingElectiveGroups?.length ?? 0) > 0 && (
                        <div
                          role="alert"
                          className="rounded-[16px] bg-[#FEF3F2] p-4 text-[#B42318] text-[14px] space-y-1"
                        >
                          <p className="font-semibold">Elective choice not recorded</p>
                          <p className="leading-relaxed text-[#B42318]/90">
                            Your subject choice has not been recorded for:{' '}
                            <strong>{data.missingElectiveGroups.join(', ')}</strong>. You cannot
                            submit feedback until your administrator records it.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="pt-5 border-t border-[#101A2E]/[0.06] flex flex-wrap items-center justify-between gap-3">
                      {data.feedbackState === 'open' ? (
                        (data.missingElectiveGroups?.length ?? 0) > 0 ? (
                          <>
                            <span className="text-[13px] text-[#B42318]">
                              Waiting for admin to record your choice
                            </span>
                            <button
                              type="button"
                              disabled
                              className="min-h-[44px] px-5 rounded-[12px] bg-[#EDF1F6] text-[#101A2E]/45 text-[14px] font-medium cursor-not-allowed whitespace-nowrap"
                            >
                              Locked (missing choice)
                            </button>
                          </>
                        ) : (
                          <>
                            <span className="text-[13px] text-[#101A2E]/55">
                              {existingDraft
                                ? `Updated ${new Date(existingDraft.updatedAt).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}`
                                : `Opens ${data.form.openDate} · anonymous`}
                            </span>
                            <Link
                              to="/feedback"
                              className="min-h-[46px] px-6 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] active:scale-[0.97] text-white text-[14px] font-semibold transition-all inline-flex items-center gap-2 whitespace-nowrap shadow-[0_8px_20px_-8px_rgba(14,110,120,0.65)]"
                            >
                              <span>{existingDraft ? 'Continue draft' : 'Start evaluation'}</span>
                              <ArrowRight className="w-4 h-4" aria-hidden="true" />
                            </Link>
                          </>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] px-5 rounded-[12px] bg-[#EDF1F6] text-[#101A2E]/45 text-[14px] font-medium cursor-not-allowed whitespace-nowrap"
                        >
                          {data.feedbackState === 'submitted'
                            ? 'Form locked (submitted)'
                            : data.feedbackState === 'not_eligible'
                            ? 'Locked (attendance below minimum)'
                            : 'Evaluation closed'}
                        </button>
                      )}
                    </div>
                  </Panel>
                )}
              </motion.section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
