import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Eye, EyeOff, Lock, Shield } from 'lucide-react';
import { api, getAdminSession } from '../../services/api';
import { StudentHeader } from '../../components/StudentHeader';
import type { AdminRole } from '../../types';

const staffHome: Record<AdminRole, string> = {
  admin: '/admin',
  hod: '/admin/analysis',
  teacher: '/teacher',
};

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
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
    <div className="min-h-screen flex flex-col bg-[#EDF1F5]">
      <StudentHeader />

      <main id="main-content" className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section
            aria-labelledby="admin-login-heading"
            className="lg:col-span-7 bg-white border border-slate-300 p-6 sm:p-8"
          >
            <div className="mb-6">
              <p className="text-xs font-medium text-[#0B6E79] uppercase tracking-wider inline-flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                Staff Portal
              </p>
              <h1
                id="admin-login-heading"
                className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D] mt-1"
              >
                Staff Sign In
              </h1>
              <p className="text-sm text-slate-600 mt-2">
                For administrators, Heads of Department, and teachers.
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

            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              <div>
                <label htmlFor="admin-email" className="block text-sm font-medium text-[#0F1B2D] mb-1.5">
                  Institutional Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your institutional email"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base focus:border-[#0B6E79]"
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-sm font-medium text-[#0F1B2D] mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] pl-3.5 pr-12 py-2.5 bg-white border border-slate-400 text-[#0F1B2D] text-base focus:border-[#0B6E79]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((p) => !p)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-0 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 hover:text-[#0F1B2D] cursor-pointer"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 bg-[#0F1B2D] hover:bg-[#1A2B45] disabled:opacity-60 text-white font-medium text-base transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>{loading ? 'Signing in...' : 'Sign in'}</span>
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-slate-600">Looking for the student portal?</span>
              <Link
                to="/login"
                className="min-h-[44px] inline-flex items-center font-medium text-[#0B6E79] hover:text-[#08545D] underline underline-offset-4"
              >
                Student Roll Number Login
              </Link>
            </div>
          </section>

          <aside className="lg:col-span-5 bg-white border border-slate-300 p-6">
            <h2 className="font-heading text-lg font-semibold text-[#0F1B2D]">
              Access &amp; Security
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Sign in with your institutional credentials. Staff accounts are provisioned by the IQAC
              administrator.
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              <li>Administrators can manage classes, attendance imports, and evaluation forms.</li>
              <li>Heads of Department can view department-scoped faculty analysis.</li>
              <li>Teachers can view their own feedback report.</li>
              <li>Contact the IQAC office if you need access or a password reset.</li>
            </ul>
          </aside>
        </div>
      </main>
    </div>
  );
}
