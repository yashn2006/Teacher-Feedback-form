import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { api, getStudentSession } from '../../services/api';
import { StudentHeader } from '../../components/StudentHeader';
import {
  ROLL_NUMBER_MAX_LENGTH,
  ROLL_NUMBER_MIN_LENGTH,
  ROLL_NUMBER_PATTERN,
} from '../../../shared/rollNumber';

export function StudentLoginPage() {
  const navigate = useNavigate();
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // First-login forced password change state
  const [forceChangeStep, setForceChangeStep] = useState(false);
  const [pendingRoll, setPendingRoll] = useState('');
  const [verifiedCurrentPw, setVerifiedCurrentPw] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);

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
    <div className="min-h-screen flex flex-col bg-[#EDF1F5]">
      <StudentHeader />

      <main id="main-content" className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Primary Login / Password Change Card */}
          <section
            aria-labelledby="student-auth-heading"
            className="lg:col-span-7 bg-white border border-slate-300 p-6 sm:p-8"
          >
            {!forceChangeStep ? (
              <>
                <div className="mb-6">
                  <p className="text-xs font-medium text-[#0B6E79] uppercase tracking-wider">
                    Student Evaluation Portal
                  </p>
                  <h1
                    id="student-auth-heading"
                    className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D] mt-1"
                  >
                    Sign in with Roll Number
                  </h1>
                  <p className="text-sm text-slate-600 mt-2">
                    Your responses are strictly confidential and aggregated anonymously by department.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mb-5 p-4 border border-red-700 bg-red-50 text-red-900 text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-5" noValidate>
                  <div>
                    <label
                      htmlFor="roll-number"
                      className="block text-sm font-medium text-[#0F1B2D] mb-1.5"
                    >
                      Roll Number
                    </label>
                    <input
                      id="roll-number"
                      name="rollNumber"
                      type="text"
                      autoComplete="username"
                      required
                      minLength={ROLL_NUMBER_MIN_LENGTH}
                      maxLength={ROLL_NUMBER_MAX_LENGTH}
                      pattern={ROLL_NUMBER_PATTERN.source}
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="e.g. T.24.68"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base font-mono uppercase placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-[#0B6E79]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-password"
                      className="block text-sm font-medium text-[#0F1B2D] mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="student-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base placeholder:text-slate-400 focus:border-[#0B6E79]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-[#0F1B2D] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] px-5 py-3 bg-[#0B6E79] hover:bg-[#08545D] disabled:opacity-60 text-white font-medium text-base transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>{loading ? 'Verifying credentials...' : 'Sign in to Student Portal'}</span>
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-sm">
                  <span className="text-slate-600">Faculty or IQAC administrator?</span>
                  <Link
                    to="/admin/login"
                    className="min-h-[44px] inline-flex items-center font-medium text-[#0B6E79] hover:text-[#08545D] underline underline-offset-4"
                  >
                    Go to Staff Sign In
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div className="mb-6">
                  <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-700 text-amber-900 text-xs font-semibold mb-3">
                    <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                    First Login Security Step
                  </div>
                  <h1
                    id="student-auth-heading"
                    className="font-heading text-2xl font-bold text-[#0F1B2D]"
                  >
                    Change Your Temporary Password
                  </h1>
                  <p className="text-sm text-slate-600 mt-2">
                    Signed in as <span className="font-mono font-semibold text-[#0F1B2D]">{pendingRoll}</span>.
                    You must set a personal password before accessing your evaluation dashboard.
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mb-5 p-4 border border-red-700 bg-red-50 text-red-900 text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handlePasswordChangeSubmit} className="space-y-5" noValidate>
                  <div>
                    <label
                      htmlFor="new-password"
                      className="block text-sm font-medium text-[#0F1B2D] mb-1.5"
                    >
                      New Password (minimum 8 characters)
                    </label>
                    <div className="relative flex items-center">
                      <input
                        id="new-password"
                        type={showNewPw ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base focus:border-[#0B6E79]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((prev) => !prev)}
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        className="absolute right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-[#0F1B2D] cursor-pointer"
                      >
                        {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="block text-sm font-medium text-[#0F1B2D] mb-1.5"
                    >
                      Confirm New Password
                    </label>
                    <input
                      id="confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your new password"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base focus:border-[#0B6E79]"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 min-h-[48px] px-5 py-3 bg-[#0B6E79] hover:bg-[#08545D] disabled:opacity-60 text-white font-medium text-base transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>{loading ? 'Updating password...' : 'Update Password & Continue'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setForceChangeStep(false);
                        setError(null);
                      }}
                      className="min-h-[48px] px-4 py-3 border border-slate-400 bg-white text-[#0F1B2D] font-medium text-sm hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>

          {/* Right Reference Guidelines */}
          <aside className="lg:col-span-5 bg-white border border-slate-300 p-6">
            <h2 className="font-heading text-lg font-semibold text-[#0F1B2D]">
              Evaluation Guidelines
            </h2>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
              <li>1. First-time student sign-in requires updating your temporary password.</li>
              <li>2. Eligibility depends on meeting your course&apos;s minimum attendance requirement.</li>
              <li>3. Your feedback is autosaved locally while you fill out all class subjects.</li>
              <li>4. Once submitted, evaluations are locked and cannot be reopened.</li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
