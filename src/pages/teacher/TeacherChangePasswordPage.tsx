import { useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { api } from '../../services/api';

const passwordFields = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password' },
];

export function TeacherChangePasswordPage() {
  const { adminUser, setAdminUser, sessionAction, setSessionAction } = useOutletContext<StaffLayoutContext>();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sessionAction !== null) return;
    setError(null);
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get('currentPassword') ?? '');
    const newPassword = String(fields.get('newPassword') ?? '');
    if (newPassword !== fields.get('confirmPassword')) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSessionAction('change-password');
    try {
      const session = await api.changeStaffPassword(currentPassword, newPassword);
      setAdminUser(session);
      navigate('/teacher', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change your password.');
    } finally {
      setSessionAction(null);
    }
  }

  return (
    <section aria-labelledby="change-password-heading" className="max-w-lg space-y-5 border border-slate-300 bg-white p-5 sm:p-6">
      <div>
        <h1 id="change-password-heading" className="font-heading text-2xl font-bold text-navy">Change password</h1>
        <p className="mt-1 text-sm text-slate-600">
          {adminUser.mustChangePassword && 'Change your temporary password to view your report. '}
          Use at least 8 characters for your new password.
        </p>
      </div>
      {error && <p role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        {passwordFields.map(({ name, label, autoComplete }) => (
          <label key={name} className="block text-sm font-medium text-navy">
            {label}
            <input
              name={name}
              type="password"
              autoComplete={autoComplete}
              required
              minLength={name === 'currentPassword' ? undefined : 8}
              maxLength={name === 'currentPassword' ? 200 : 72}
              disabled={sessionAction !== null}
              className="mt-1 block min-h-[44px] w-full border border-slate-400 px-3 text-base"
            />
          </label>
        ))}
        <button type="submit" disabled={sessionAction !== null} className="min-h-[44px] bg-teal px-4 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-60">
          {sessionAction === 'change-password' ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </section>
  );
}
