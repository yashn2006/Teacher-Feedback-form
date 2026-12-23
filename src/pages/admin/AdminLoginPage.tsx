import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { api, getAdminSession } from '../../services/api';
import { LoginShowcasePanel } from '../../components/LoginShowcasePanel';
import { Button, FloatingField } from '../../components/ui';
import type { AdminRole } from '../../types';

const staffHome: Record<AdminRole, string> = {
  admin: '/admin',
  hod: '/admin/analysis',
  teacher: '/teacher',
};

const STAFF_GUIDELINES = [
  'Administrators manage classes, attendance imports, and evaluation forms.',
  'Heads of Department review department-scoped faculty analysis.',
  'Teachers access only their own aggregated feedback report.',
  'Contact the IQAC office for account access or a password reset.',
];

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const existing = getAdminSession();
    if (existing) {
      navigate(staffHome[existing.role], { replace: true });
    }
  }, [navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your institutional email and password.');
      return;
    }

    setLoading(true);
    try {
      const user = await api.adminLogin(email, password);
      navigate(staffHome[user.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#101A2E] lg:bg-white grid lg:grid-cols-2">
      <LoginShowcasePanel
        portalLabel="Staff portal"
        headline="Clarity for teaching, built on trust."
        summary="Run semester evaluation cycles, monitor real response rates, and review anonymous feedback insights across departments."
        points={STAFF_GUIDELINES}
      />

      <main
        id="main-content"
        className="flex flex-col justify-center bg-white max-lg:-mt-5 max-lg:rounded-t-[28px] max-lg:shadow-sheet px-6 py-8 sm:px-10 lg:px-16 lg:py-12 pb-safe"
      >
        <div className="w-full max-w-[400px] mx-auto">
          <div className="mb-7">
            <p className="text-[13px] font-medium text-[#0E6E78]">Staff portal</p>
            <h2
              id="admin-login-heading"
              className="font-heading text-[28px] sm:text-[32px] font-bold text-[#101A2E] mt-1 leading-tight"
            >
              Staff sign in
            </h2>
            <p className="text-[14px] text-[#101A2E]/65 mt-2 leading-relaxed">
              For administrators, Heads of Department, and teachers.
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

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <FloatingField
              id="admin-email"
              type="email"
              label="Institutional email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
            />

            <FloatingField
              id="admin-password"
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
                variant="navy"
                size="lg"
                fullWidth
                loading={loading}
                loadingLabel="Signing in…"
              >
                <span>Sign in</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </form>

          <div className="mt-8 pt-5 border-t border-[#101A2E]/[0.08] flex items-center justify-between gap-3 text-[14px]">
            <span className="text-[#101A2E]/60">Looking for the student portal?</span>
            <Link
              to="/login"
              className="min-h-[44px] inline-flex items-center font-semibold text-[#0E6E78] hover:text-[#0A565E] transition-colors whitespace-nowrap"
            >
              Student sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
