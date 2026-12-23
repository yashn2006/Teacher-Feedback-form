import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Edit2,
  KeyRound,
  MoreHorizontal,
  Plus,
  Search,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { api, type TeacherLoginCredentials } from '../../services/api';
import type { Teacher, TeacherWithLogin } from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { TeacherImportPanel } from '../../components/TeacherImportPanel';
import {
  Button,
  FloatingField,
  InitialsAvatar,
  LargePageHeader,
  Panel,
  SelectField,
  Sheet,
  SPRING_SNAPPY,
  StatusPill,
} from '../../components/ui';

type LoginAction = 'create' | 'reset' | 'toggle';

function TeacherActionsMenu({
  teacher,
  onEdit,
  onLoginAction,
}: {
  teacher: TeacherWithLogin;
  onEdit: () => void;
  onLoginAction: (action: LoginAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    openUpward: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const menuItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      tone?: 'default' | 'danger';
      action: () => void;
    }> = [
      { id: 'edit', label: 'Edit profile', icon: Edit2, action: onEdit },
    ];
    if (teacher.login) {
      items.push({
        id: 'reset',
        label: 'Reset password',
        icon: KeyRound,
        action: () => onLoginAction('reset'),
      });
      items.push({
        id: 'toggle',
        label: teacher.login.active ? 'Deactivate login' : 'Reactivate login',
        icon: teacher.login.active ? UserX : UserCheck,
        tone: teacher.login.active ? 'danger' : 'default',
        action: () => onLoginAction('toggle'),
      });
    } else {
      items.push({
        id: 'create',
        label: 'Create login',
        icon: UserPlus,
        action: () => onLoginAction('create'),
      });
    }
    return items;
  }, [teacher.login, onEdit, onLoginAction]);

  const updateCoords = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 204;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.right - menuWidth;
    if (left < 12) left = 12;
    if (left + menuWidth > vw - 12) left = vw - 12 - menuWidth;

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 170 && spaceAbove > spaceBelow;

    if (openUpward) {
      setCoords({ left, bottom: vh - rect.top + 6, openUpward: true });
    } else {
      setCoords({ left, top: rect.bottom + 6, openUpward: false });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updateCoords();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => itemRefs.current[activeIndex]?.focus());
  }, [open, activeIndex]);

  function handleMenuKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % menuItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + menuItems.length) % menuItems.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(menuItems.length - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${teacher.name}`}
        onClick={() => {
          setActiveIndex(0);
          setOpen((prev) => !prev);
        }}
        className={`min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-[#E4F1F2] text-[#0A565E]'
            : 'text-[#101A2E]/60 hover:bg-[#EDF1F6] hover:text-[#101A2E]'
        }`}
      >
        <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={`Actions for ${teacher.name}`}
                onKeyDown={handleMenuKeyDown}
                initial={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.96 }}
                transition={SPRING_SNAPPY}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: 204,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom, transformOrigin: 'bottom right' }
                    : { top: coords.top, transformOrigin: 'top right' }),
                  zIndex: 70,
                }}
                className="glass-sheet shadow-sheet rounded-[16px] border border-[#101A2E]/[0.08] p-1.5"
              >
                {menuItems.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        item.action();
                      }}
                      className={`w-full min-h-[40px] px-3 rounded-[10px] flex items-center gap-2.5 text-[14px] font-medium text-left transition-colors cursor-pointer ${
                        item.tone === 'danger'
                          ? 'text-[#B42318] hover:bg-[#FEF3F2]'
                          : 'text-[#101A2E] hover:bg-[#EDF1F6]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

function TeacherLoginSheet({
  teacher,
  action,
  onClose,
  onLoginChanged,
}: {
  teacher: TeacherWithLogin;
  action: LoginAction;
  onClose: () => void;
  onLoginChanged: (login: NonNullable<TeacherWithLogin['login']>) => void;
}) {
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(teacher.email);
  const [credentials, setCredentials] = useState<TeacherLoginCredentials | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nextActive = !teacher.login?.active;
  const actionLabel =
    action === 'create'
      ? 'Create login'
      : action === 'reset'
      ? 'Reset password'
      : nextActive
      ? 'Reactivate login'
      : 'Deactivate login';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (action === 'toggle' && teacher.login) {
        const { active } = await api.setTeacherLoginActive(teacher.id, nextActive);
        onLoginChanged({ ...teacher.login, active });
        onClose();
      } else if (action === 'create') {
        const login = await api.createTeacherLogin(teacher.id, email);
        onLoginChanged({ email: login.email, active: true });
        setCredentials(login);
      } else {
        setCredentials(await api.resetTeacherLoginPassword(teacher.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update this login.');
    } finally {
      setSaving(false);
    }
  }

  async function copyPassword() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(credentials.tempPassword);
      setCopied(true);
      setCopyStatus('Password copied.');
    } catch {
      passwordInput.current?.select();
      setCopyStatus('Copy the selected password manually.');
    }
  }

  return (
    <Sheet
      open
      onClose={saving ? () => undefined : onClose}
      title={credentials ? 'Temporary password' : actionLabel}
      description={teacher.name}
      maxWidthClass="max-w-md"
      footer={
        credentials ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="teacher-login-form"
              variant={action === 'toggle' && !nextActive ? 'danger' : 'primary'}
              loading={saving}
              loadingLabel="Saving…"
            >
              {actionLabel}
            </Button>
          </>
        )
      }
    >
      {credentials ? (
        <div className="space-y-4">
          <div className="rounded-[14px] bg-[#F4F7FA] p-3.5 text-[14px]">
            <p className="text-[12px] text-[#101A2E]/55">Staff sign-in email</p>
            <p className="font-semibold text-[#101A2E] break-words mt-0.5">{credentials.email}</p>
          </div>
          <p className="text-[13px] text-[#101A2E]/75 leading-relaxed">
            This password is shown only once. The teacher must change it on first sign-in.
          </p>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="temp-password-value"
                className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
              >
                Temporary password
              </label>
              <input
                id="temp-password-value"
                ref={passwordInput}
                readOnly
                value={credentials.tempPassword}
                className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[15px] font-semibold text-[#101A2E] tabular-nums"
              />
            </div>
            <Button variant="secondary" onClick={copyPassword}>
              {copied ? (
                <Check className="w-4 h-4 text-[#17643A]" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
          {copyStatus && (
            <p role="status" className="text-[13px] font-medium text-[#0E6E78]">
              {copyStatus}
            </p>
          )}
        </div>
      ) : (
        <form id="teacher-login-form" onSubmit={handleSubmit} className="space-y-4">
          {action === 'create' ? (
            <FloatingField
              id="login-email-field"
              type="email"
              label="Staff sign-in email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={200}
              disabled={saving}
            />
          ) : (
            <p className="text-[14px] text-[#101A2E]/75 leading-relaxed">
              {action === 'reset'
                ? 'This replaces the current password and signs the teacher out.'
                : nextActive
                ? 'The teacher will be able to sign in again.'
                : 'The teacher will be signed out and unable to sign in.'}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {error}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}

export function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherWithLogin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [loginDialog, setLoginDialog] = useState<{
    teacher: TeacherWithLogin;
    action: LoginAction;
  } | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [employeeCode, setEmployeeCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Computer Science');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [email, setEmail] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getTeachers();
      setTeachers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty list.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const departments = useMemo(
    () => Array.from(new Set(teachers.map((t) => t.department))).sort(),
    [teachers]
  );

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (deptFilter !== 'ALL' && t.department !== deptFilter) return false;
      if (q) {
        return (
          t.name.toLowerCase().includes(q) ||
          t.employeeCode.toLowerCase().includes(q) ||
          (t.email ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [teachers, search, deptFilter]);

  function openNewForm() {
    setEditingId(null);
    setEmployeeCode('');
    setName('');
    setDepartment('Computer Science');
    setDesignation('Assistant Professor');
    setEmail('');
    setActive(true);
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(t: Teacher) {
    setEditingId(t.id);
    setEmployeeCode(t.employeeCode);
    setName(t.name);
    setDepartment(t.department);
    setDesignation(t.designation);
    setEmail(t.email);
    setActive(t.active);
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!employeeCode.trim() || !name.trim()) {
      setFormError('Employee code and full name are required.');
      return;
    }
    setSaving(true);
    try {
      await api.upsertTeacher({
        id: editingId ?? undefined,
        employeeCode: employeeCode.trim().toUpperCase(),
        name: name.trim(),
        department: department.trim(),
        designation: designation.trim(),
        email: email.trim(),
        active,
      });
      setShowForm(false);
      await loadTeachers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save teacher.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Teachers"
        subtitle="Manage teaching staff profiles and portal logins."
        actions={
          <Button variant="primary" onClick={openNewForm}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add teacher</span>
          </Button>
        }
      />

      <TeacherImportPanel onImported={loadTeachers} />

      {/* Search & Filter Toolbar */}
      <Panel className="p-3.5 sm:p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#101A2E]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search teachers by name, code, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by teacher name, code, or email…"
            className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] placeholder:text-[#101A2E]/45 focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none transition-all"
          />
        </div>
        <div className="w-full sm:w-64 shrink-0">
          <SelectField
            ariaLabel="Filter by department"
            value={deptFilter}
            onChange={setDeptFilter}
            options={[
              { value: 'ALL', label: 'All departments' },
              ...departments.map((d) => ({ value: d, label: d })),
            ]}
          />
        </div>
      </Panel>

      {loading && <LoadingState label="Loading faculty records…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadTeachers} />}

      {!loading && !error && filteredTeachers.length === 0 && (
        <EmptyState
          title="No matching faculty"
          description="No teachers match your search or department filter."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setDeptFilter('ALL');
          }}
        />
      )}

      {!loading && !error && filteredTeachers.length > 0 && (
        <Panel className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60">
                <tr>
                  <th className="py-3 px-5">Faculty</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Staff sign-in</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101A2E]/[0.06]">
                {filteredTeachers.map((t) => (
                  <tr key={t.id} className="hover:bg-[#F7F9FC] transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3 min-w-0">
                        <InitialsAvatar name={t.name} size="md" />
                        <div className="min-w-0">
                          <p className="font-semibold text-[#101A2E] truncate">{t.name}</p>
                          <p className="text-[12px] text-[#101A2E]/55 truncate">
                            {t.email || 'No email on file'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[13px] font-semibold text-[#101A2E]/75 tabular-nums whitespace-nowrap">
                      {t.employeeCode}
                    </td>
                    <td className="py-3.5 px-4 text-[#101A2E]/80">{t.department}</td>
                    <td className="py-3.5 px-4 text-[#101A2E]/70">{t.designation}</td>
                    <td className="py-3.5 px-4">
                      <StatusPill tone={t.active ? 'green' : 'neutral'}>
                        {t.active ? 'Active' : 'Inactive'}
                      </StatusPill>
                    </td>
                    <td className="py-3.5 px-4">
                      {t.login ? (
                        <div>
                          <StatusPill tone={t.login.active ? 'teal' : 'neutral'}>
                            {t.login.active ? 'Has login' : 'Deactivated'}
                          </StatusPill>
                          <p className="text-[12px] text-[#101A2E]/55 mt-1 truncate max-w-[180px]">
                            {t.login.email}
                          </p>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setLoginDialog({ teacher: t, action: 'create' })}
                          className="text-[13px] font-semibold text-[#0E6E78] hover:text-[#0A565E] cursor-pointer whitespace-nowrap"
                        >
                          Create login
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <TeacherActionsMenu
                        teacher={t}
                        onEdit={() => openEditForm(t)}
                        onLoginAction={(action) => setLoginDialog({ teacher: t, action })}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked rows */}
          <div className="md:hidden divide-y divide-[#101A2E]/[0.06]">
            {filteredTeachers.map((t) => (
              <div key={t.id} className="p-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <InitialsAvatar name={t.name} size="md" />
                  <div className="min-w-0 space-y-1">
                    <p className="text-[15px] font-semibold text-[#101A2E] truncate">{t.name}</p>
                    <p className="text-[12px] text-[#101A2E]/55 truncate">
                      {t.email || 'No email on file'}
                    </p>
                    <p className="text-[12px] text-[#101A2E]/65 tabular-nums">
                      {t.employeeCode} · {t.department}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <StatusPill tone={t.active ? 'green' : 'neutral'}>
                        {t.active ? 'Active' : 'Inactive'}
                      </StatusPill>
                      {t.login && (
                        <StatusPill tone={t.login.active ? 'teal' : 'neutral'}>
                          {t.login.active ? 'Has login' : 'Deactivated'}
                        </StatusPill>
                      )}
                    </div>
                  </div>
                </div>
                <TeacherActionsMenu
                  teacher={t}
                  onEdit={() => openEditForm(t)}
                  onLoginAction={(action) => setLoginDialog({ teacher: t, action })}
                />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {/* Add / Edit Teacher Sheet */}
      <Sheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? 'Edit faculty profile' : 'Add faculty member'}
        description="Leave institutional email blank if not yet assigned."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowForm(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="teacher-profile-form"
              variant="primary"
              loading={saving}
              loadingLabel="Saving…"
            >
              {editingId ? 'Update faculty' : 'Save faculty'}
            </Button>
          </>
        }
      >
        <form id="teacher-profile-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {formError}
            </div>
          )}
          <FloatingField
            id="t-code"
            label="Employee code"
            hint="Example: SIES-F155"
            uppercaseValue
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            required
          />
          <FloatingField
            id="t-name"
            label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <FloatingField
            id="t-email"
            type="email"
            label="Institutional email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FloatingField
              id="t-dept"
              label="Department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <FloatingField
              id="t-desig"
              label="Designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
            />
          </div>
          <label className="min-h-[44px] flex items-center gap-2.5 text-[14px] font-medium text-[#101A2E] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#0E6E78] rounded"
            />
            <span>Active for current academic year</span>
          </label>
        </form>
      </Sheet>

      {loginDialog && (
        <TeacherLoginSheet
          {...loginDialog}
          onClose={() => setLoginDialog(null)}
          onLoginChanged={(login) =>
            setTeachers((current) =>
              current.map((teacher) =>
                teacher.id === loginDialog.teacher.id ? { ...teacher, login } : teacher
              )
            )
          }
        />
      )}
    </div>
  );
}
