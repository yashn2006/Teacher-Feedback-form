import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { api, getStudentSession } from '../../services/api';
import { LoginShowcasePanel } from '../../components/LoginShowcasePanel';
import { Button, FloatingField, StatusPill, SPRING_SNAPPY } from '../../components/ui';
import {
  ROLL_NUMBER_MAX_LENGTH,
  ROLL_NUMBER_MIN_LENGTH,
  ROLL_NUMBER_PATTERN,
} from '../../../shared/rollNumber';

const STUDENT_GUIDELINES = [
  'First-time sign-in requires updating your temporary password.',
  'Eligibility depends on meeting your course attendance requirement.',
  'Responses autosave locally while you evaluate every subject.',
  'Once submitted, evaluations are anonymous and permanently locked.',
];

export function StudentLoginPage() {
  const navigate = useNavigate();
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [forceChangeStep, setForceChangeStep] = useState(false);
  const [pendingRoll, setPendingRoll] = useState('');
  const [verifiedCurrentPw, setVerifiedCurrentPw] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const existing = getStudentSession();
    if (existing && !existing.mustChangePassword) {
      navigate('/dashboard', { replace: true });
    }
  }, [navigate]);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!rollNumber.trim() || !password) {
      setError('Enter both your college roll number and password.');
      return;
    }

    setLoading(true);
    try {
      const result = await api.studentLogin(rollNumber, password);
      if (result.mustChangePassword) {
        setPendingRoll(result.student.rollNumber);
        setVerifiedCurrentPw(password);
        setForceChangeStep(true);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordChangeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setLoading(true);
    try {
      await api.changeStudentPassword(pendingRoll, verifiedCurrentPw, newPassword);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101A2E] lg:bg-white grid lg:grid-cols-2">
      <LoginShowcasePanel
        portalLabel="Student portal"
        headline="Honest feedback shapes better classrooms."
        summary="Share confidential, anonymous evaluations for your courses each semester. Responses are aggregated by department before faculty ever see them."
        points={STUDENT_GUIDELINES}
      />

      <main
        id="main-content"
        className="flex flex-col justify-center bg-white max-lg:-mt-5 max-lg:rounded-t-[28px] max-lg:shadow-sheet px-6 py-8 sm:px-10 lg:px-16 lg:py-12 pb-safe"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <AnimatePresence mode="wait">
            {!forceChangeStep ? (
              <motion.div
                key="login"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={SPRING_SNAPPY}
              >
                <div className="mb-7">
                  <p className="text-[13px] font-medium text-[#0E6E78]">Student portal</p>
                  <h2
                    id="student-auth-heading"
                    className="font-heading text-[28px] sm:text-[32px] font-bold text-[#101A2E] mt-1 leading-tight"
                  >
                    Sign in with roll number
                  </h2>
                  <p className="text-[14px] text-[#101A2E]/65 mt-2 leading-relaxed">
                    Your responses stay strictly confidential and anonymous.
                  </p>
                </div>

                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="mb-5 rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[#B42318] text-[14px] flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B42318]" aria-hidden="true" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                  <FloatingField
                    id="roll-number"
                    name="rollNumber"
                    type="text"
                    label="Roll number"
                    hint="Example: T.24.68"
                    autoComplete="username"
                    required
                    minLength={ROLL_NUMBER_MIN_LENGTH}
                    maxLength={ROLL_NUMBER_MAX_LENGTH}
                    pattern={ROLL_NUMBER_PATTERN.source}
                    uppercaseValue
                    value={rollNumber}
                    onChange={(e) => {
                      setRollNumber(e.target.value);
                      if (error) setError(null);
                    }}
                  />

                  <FloatingField
                    id="student-password"
                    name="password"
                    type="password"
                    label="Password"
                    autoComplete="current-password"
                    allowPasswordToggle
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                  />

                  <div className="pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={loading}
                      loadingLabel="Verifying credentials…"
                    >
                      <span>Sign in</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Button>
                  </div>
                </form>

                <div className="mt-8 pt-5 border-t border-[#101A2E]/[0.08] flex items-center justify-between gap-3 text-[14px]">
                  <span className="text-[#101A2E]/60">Faculty or IQAC staff?</span>
                  <Link
                    to="/admin/login"
                    className="min-h-[44px] inline-flex items-center font-semibold text-[#0E6E78] hover:text-[#0A565E] transition-colors whitespace-nowrap"
                  >
                    Staff sign in
                  </Link>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="force-change"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={SPRING_SNAPPY}
              >
                <div className="mb-6">
                  <StatusPill
                    tone="purple"
                    icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="mb-3"
                  >
                    First-login security step
                  </StatusPill>
                  <h2
                    id="student-auth-heading"
                    className="font-heading text-[26px] sm:text-[30px] font-bold text-[#101A2E] leading-tight"
                  >
                    Set your personal password
                  </h2>
                  <p className="text-[14px] text-[#101A2E]/65 mt-2 leading-relaxed">
                    Signed in as{' '}
                    <span className="font-semibold text-[#101A2E] tabular-nums">{pendingRoll}</span>.
                    Replace your temporary password to open your dashboard.
                  </p>
                </div>

                <AnimatePresence initial={false}>
                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="mb-5 rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[#B42318] text-[14px] flex items-start gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B42318]" aria-hidden="true" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form onSubmit={handlePasswordChangeSubmit} className="space-y-4" noValidate>
                  <FloatingField
                    id="new-password"
                    type="password"
                    label="New password"
                    hint="Minimum 8 characters"
                    autoComplete="new-password"
                    allowPasswordToggle
                    required
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (error) setError(null);
                    }}
                  />

                  <FloatingField
                    id="confirm-password"
                    type="password"
                    label="Confirm new password"
                    autoComplete="new-password"
                    allowPasswordToggle
                    required
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                  />

                  <div className="pt-2 flex flex-col gap-2.5">
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      fullWidth
                      loading={loading}
                      loadingLabel="Updating password…"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>Update password and continue</span>
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      fullWidth
                      disabled={loading}
                      onClick={() => {
                        setForceChangeStep(false);
                        setError(null);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
