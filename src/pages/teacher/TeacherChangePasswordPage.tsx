import { useState, type FormEvent } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, KeyRound } from 'lucide-react';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import {
  Button,
  DrawnCheckmark,
  FloatingField,
  LargePageHeader,
  Panel,
  StatusPill,
} from '../../components/ui';
import { api } from '../../services/api';

export function TeacherChangePasswordPage() {
  const { adminUser, setAdminUser, sessionAction, setSessionAction } =
    useOutletContext<StaffLayoutContext>();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sessionAction !== null || saved) return;
    setError(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setSessionAction('change-password');
    try {
      const session = await api.changeStaffPassword(currentPassword, newPassword);
      setAdminUser(session);
      setSaved(true);
      window.setTimeout(() => {
        navigate('/teacher', { replace: true });
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change your password.');
    } finally {
      setSessionAction(null);
    }
  }

  return (
    <div className="max-w-lg">
      <LargePageHeader
        title="Change password"
        subtitle={
          adminUser.mustChangePassword
            ? 'Replace your temporary password before viewing your report.'
            : 'Update your sign-in password. Use at least 8 characters.'
        }
        leading={
          adminUser.mustChangePassword ? (
            <StatusPill
              tone="purple"
              icon={<KeyRound className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              First-login security step
            </StatusPill>
          ) : undefined
        }
      />

      <Panel className="p-6 sm:p-8">
        <AnimatePresence mode="wait">
          {saved ? (
            <motion.div
              key="saved"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="py-8 flex flex-col items-center text-center gap-4"
            >
              <DrawnCheckmark size={68} />
              <div>
                <h2 className="font-heading text-[22px] font-bold text-[#101A2E]">
                  Password updated
                </h2>
                <p className="text-[14px] text-[#101A2E]/65 mt-1">
                  Taking you to your report…
                </p>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="form"
              onSubmit={handleSubmit}
              className="space-y-4"
              noValidate
            >
              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    role="alert"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[#B42318] text-[14px] flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B42318]" aria-hidden="true" />
                    <span>{error}</span>
                  </motion.div>
                )}
              </AnimatePresence>

              <FloatingField
                name="currentPassword"
                type="password"
                label="Current password"
                autoComplete="current-password"
                allowPasswordToggle
                required
                maxLength={200}
                disabled={sessionAction !== null}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (error) setError(null);
                }}
              />

              <FloatingField
                name="newPassword"
                type="password"
                label="New password"
                hint="Minimum 8 characters"
                autoComplete="new-password"
                allowPasswordToggle
                required
                minLength={8}
                maxLength={72}
                disabled={sessionAction !== null}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (error) setError(null);
                }}
              />

              <FloatingField
                name="confirmPassword"
                type="password"
                label="Confirm new password"
                autoComplete="new-password"
                allowPasswordToggle
                required
                minLength={8}
                maxLength={72}
                disabled={sessionAction !== null}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError(null);
                }}
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  loading={sessionAction === 'change-password'}
                  loadingLabel="Saving password…"
                >
                  Save password
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </Panel>
    </div>
  );
}
