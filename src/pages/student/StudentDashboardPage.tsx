import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Calendar, CheckCircle2, ClipboardList, Lock, ShieldAlert, UserCheck } from 'lucide-react';
import { api, getFeedbackDraft, getStudentSession, setStudentSession } from '../../services/api';
import { StudentDashboardPayload } from '../../types';
import { StudentHeader } from '../../components/StudentHeader';
import { EmptyState, ErrorState, FeedbackStateBadge, LoadingState } from '../../components/StateBlocks';

export function StudentDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const session = getStudentSession();
    if (!session) {
      navigate('/login', { replace: true });
      return;
    }
    if (session.mustChangePassword) {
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

  const existingDraft =
    data?.form && data?.student
      ? getFeedbackDraft(data.student.rollNumber, data.form.id)
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#EDF1F5]">
      <StudentHeader student={data?.student ?? session} onLogout={handleLogout} />

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {loading && <LoadingState label="Loading your academic profile and evaluation status..." rows={3} />}

        {!loading && error && (
          <ErrorState
            title="Could not load student dashboard"
            message={error}
            onRetry={loadDashboard}
          />
        )}

        {!loading && !error && data && (
          <div className="space-y-6">
            {/* Student Class & Semester Summary */}
            <section
              aria-labelledby="student-overview-heading"
              className="bg-white border border-slate-300 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <div>
                <p className="text-xs font-medium text-[#0B6E79] uppercase tracking-wider">
                  Academic Enrollment
                </p>
                <h1
                  id="student-overview-heading"
                  className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D] mt-1"
                >
                  {data.student.className}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700">
                  <span>{data.student.semester}</span>
                  {data.student.batch && (
                    <span className="border border-violet-600 bg-violet-50 px-2 py-0.5 text-xs font-bold text-violet-800">
                      Batch {data.student.batch}
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>Course: {data.student.course}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Roll No: <span className="font-mono font-semibold text-[#0F1B2D]">{data.student.rollNumber}</span>
                  </span>
                </div>
              </div>

              <div className="border border-slate-200 bg-[#EDF1F5] px-4 py-3 shrink-0">
                <p className="text-xs text-slate-600">Assigned Class Subjects</p>
                <p className="font-heading text-xl font-bold text-[#0F1B2D] tabular-nums mt-0.5">
                  {data.subjects.length} Subjects
                </p>
              </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Attendance Card */}
              <section
                aria-labelledby="attendance-card-heading"
                className="lg:col-span-5 bg-white border border-slate-300 p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2
                        id="attendance-card-heading"
                        className="font-heading text-lg font-semibold text-[#0F1B2D]"
                      >
                        Semester Attendance
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        {data.student.attendedClasses} of {data.student.totalClasses} lectures attended
                      </p>
                    </div>
                    <span
                      className={`font-heading text-2xl font-bold tabular-nums ${
                        meetsAttendance ? 'text-[#0B6E79]' : 'text-red-700'
                      }`}
                    >
                      {studentAttendance}%
                    </span>
                  </div>

                  {/* Attendance bar with required minimum marker */}
                  <div className="mt-7 mb-2">
                    <div className="relative pt-6 pb-6">
                      {/* Minimum label above marker */}
                      <div
                        className="absolute top-0 -translate-x-1/2 text-xs font-semibold text-[#0F1B2D] whitespace-nowrap tabular-nums"
                        style={{ left: `${minAttendance}%` }}
                      >
                        Min {minAttendance}%
                      </div>

                      {/* Track */}
                      <div
                        role="progressbar"
                        aria-valuenow={studentAttendance}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`Attendance ${studentAttendance} percent, minimum required ${minAttendance} percent`}
                        className="h-5 w-full bg-[#EDF1F5] border border-slate-300 relative overflow-visible"
                      >
                        <div
                          className={`h-full transition-all duration-300 ${
                            meetsAttendance ? 'bg-[#0B6E79]' : 'bg-red-700'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, studentAttendance))}%` }}
                        />
                        {/* Vertical minimum marker line */}
                        <div
                          aria-hidden="true"
                          className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-[#0F1B2D]"
                          style={{ left: `${minAttendance}%` }}
                        />
                      </div>

                      {/* Scale ticks */}
                      <div className="flex justify-between text-xs text-slate-500 tabular-nums mt-1.5">
                        <span>0%</span>
                        <span>50%</span>
                        <span>100%</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className={`mt-2 p-3.5 border text-sm flex items-start gap-2.5 ${
                    meetsAttendance
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                      : 'border-red-700 bg-red-50 text-red-950'
                  }`}
                >
                  {meetsAttendance ? (
                    <UserCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-800" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-800" aria-hidden="true" />
                  )}
                  <span>
                    {meetsAttendance
                      ? `Eligible: Your attendance (${studentAttendance}%) meets the ${minAttendance}% minimum requirement.`
                      : `Shortfall: Your attendance is ${studentAttendance}%, which is ${(minAttendance - studentAttendance).toFixed(0)}% below the ${minAttendance}% minimum required.`}
                  </span>
                </div>
              </section>

              {/* Feedback Card (One Card) */}
              <section
                aria-labelledby="feedback-card-heading"
                className="lg:col-span-7 bg-white border border-slate-300 p-6 flex flex-col justify-between"
              >
                {!data.form ? (
                  <EmptyState
                    title="No Evaluation Form Active"
                    description={`No teacher evaluation form has been published yet for ${data.student.className} (${data.student.semester}).`}
                  />
                ) : (
                  <>
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-slate-600 uppercase tracking-wider">
                            Teacher Evaluation Form
                          </p>
                          <h2
                            id="feedback-card-heading"
                            className="font-heading text-xl font-bold text-[#0F1B2D] mt-1"
                          >
                            {data.form.title}
                          </h2>
                        </div>
                        <FeedbackStateBadge state={data.feedbackState} />
                      </div>

                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 border-y border-slate-200 py-4 text-sm">
                        <div>
                          <span className="text-xs text-slate-500 block">Evaluation Window</span>
                          <span className="font-medium text-[#0F1B2D] inline-flex items-center gap-1.5 mt-0.5 tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                            {data.form.openDate} to {data.form.closeDate}
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 block">Minimum Attendance</span>
                          <span className="font-medium text-[#0F1B2D] tabular-nums mt-0.5 block">
                            {data.form.minAttendance}% required
                          </span>
                        </div>
                        <div>
                          <span className="text-xs text-slate-500 block">Form Scope</span>
                          <span className="font-medium text-[#0F1B2D] tabular-nums mt-0.5 block">
                            {data.subjects.length} teachers · {data.form.questions.length} criteria each
                          </span>
                        </div>
                      </div>

                      {/* State-specific messaging */}
                      {data.feedbackState === 'open' && (
                        <p className="mt-4 text-sm text-slate-700">
                          Complete ratings for all {data.subjects.length} subjects in one unified form. Progress is
                          automatically saved to your browser until you submit.
                        </p>
                      )}

                      {data.feedbackState === 'not_eligible' && (
                        <div
                          role="status"
                          className="mt-4 p-4 border border-red-300 bg-red-50 text-red-950 text-sm space-y-1"
                        >
                          <p className="font-semibold">
                            Not eligible to submit teacher evaluation
                          </p>
                          <p>
                            Your recorded attendance is <strong className="tabular-nums">{data.student.attendancePercent}%</strong>,
                            while the required minimum for this evaluation form is{' '}
                            <strong className="tabular-nums">{data.form.minAttendance}%</strong>. Please contact your
                            class coordinator if your attendance record needs correction.
                          </p>
                        </div>
                      )}

                      {data.feedbackState === 'submitted' && (
                        <div
                          role="status"
                          className="mt-4 p-4 border border-[#0B6E79] bg-[#E6F2F3] text-[#0F1B2D] text-sm space-y-1"
                        >
                          <p className="font-semibold flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-[#0B6E79]" aria-hidden="true" />
                            Evaluation Submitted
                          </p>
                          <p>
                            Your feedback has been recorded anonymously. For integrity reasons, the form cannot be
                            reopened or modified.
                          </p>
                          {data.submissionRecord && (
                            <p className="text-xs text-slate-700 font-mono pt-1">
                              Reference: {data.submissionRecord.referenceId} ·{' '}
                              {new Date(data.submissionRecord.submittedAt).toLocaleString()}
                            </p>
                          )}
                        </div>
                      )}

                      {data.feedbackState === 'closed' && (
                        <div
                          role="status"
                          className="mt-4 p-4 border border-slate-300 bg-slate-100 text-slate-800 text-sm flex items-start gap-2.5"
                        >
                          <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            The evaluation window closed on <strong className="tabular-nums">{data.form.closeDate}</strong>.
                            Submissions are no longer accepted.
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      {data.feedbackState === 'open' ? (
                        <>
                          <span className="text-xs text-slate-600 inline-flex items-center gap-1.5">
                            <ClipboardList className="w-4 h-4 text-[#0B6E79]" aria-hidden="true" />
                            {existingDraft
                              ? `Draft saved (${new Date(existingDraft.updatedAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })})`
                              : 'Not started yet'}
                          </span>
                          <Link
                            to="/feedback"
                            className="min-h-[44px] px-5 py-2.5 bg-[#0B6E79] hover:bg-[#08545D] text-white text-sm font-medium transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                          >
                            <span>{existingDraft ? 'Continue Evaluation Draft' : 'Start Evaluation'}</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </Link>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] px-5 py-2.5 bg-slate-200 text-slate-500 text-sm font-medium cursor-not-allowed whitespace-nowrap"
                        >
                          {data.feedbackState === 'submitted'
                            ? 'Form Locked (Submitted)'
                            : data.feedbackState === 'not_eligible'
                            ? 'Evaluation Locked (Attendance Below Minimum)'
                            : 'Evaluation Closed'}
                        </button>
                      )}
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
