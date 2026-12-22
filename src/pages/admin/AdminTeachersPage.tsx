import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Edit2, Plus, Search } from 'lucide-react';
import { api, type TeacherLoginCredentials } from '../../services/api';
import type { Teacher, TeacherWithLogin } from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { TeacherImportPanel } from '../../components/TeacherImportPanel';

type LoginAction = 'create' | 'reset' | 'toggle';

function TeacherLoginDialog({ teacher, action, onClose, onLoginChanged }: {
  teacher: TeacherWithLogin;
  action: LoginAction;
  onClose: () => void;
  onLoginChanged: (login: NonNullable<TeacherWithLogin['login']>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(teacher.email);
  const [credentials, setCredentials] = useState<TeacherLoginCredentials | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { dialog.current?.showModal(); }, []);

  const nextActive = !teacher.login?.active;
  const actionLabel = action === 'create' ? 'Create login'
    : action === 'reset' ? 'Reset password' : nextActive ? 'Reactivate login' : 'Deactivate login';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (action === 'toggle' && teacher.login) {
        const { active } = await api.setTeacherLoginActive(teacher.id, nextActive);
        onLoginChanged({ ...teacher.login, active });
        dialog.current?.close();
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
      setCopyStatus('Password copied.');
    } catch {
      passwordInput.current?.select();
      setCopyStatus('Copy the selected password manually.');
    }
  }

  const secondaryButton = 'min-h-[44px] border border-slate-400 bg-white px-4 text-sm font-medium text-navy cursor-pointer';
  return (
    <dialog
      ref={dialog}
      aria-labelledby="teacher-login-dialog-title"
      onClose={onClose}
      onCancel={(event) => { if (saving) event.preventDefault(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md border border-slate-300 bg-white p-5 text-navy backdrop:bg-navy/60 sm:p-6"
    >
      <h2 id="teacher-login-dialog-title" className="mb-2 font-heading text-xl font-bold">{credentials ? 'Temporary password' : actionLabel}</h2>
      <p className="mb-4 break-words text-sm text-slate-700">{teacher.name}</p>
      {credentials ? (
        <div className="space-y-3">
          <p className="break-words text-sm">Staff sign-in email: <strong>{credentials.email}</strong></p>
          <p className="text-sm font-medium text-navy">This password is shown only once. The teacher must change it at sign-in.</p>
          <div className="flex items-end gap-2">
            <label className="block min-w-0 flex-1 text-sm font-medium">
              Temporary password
              <input ref={passwordInput} readOnly value={credentials.tempPassword} className="mt-1 block min-h-[44px] w-full border border-slate-400 px-3 font-mono" />
            </label>
            <button type="button" className={secondaryButton} onClick={copyPassword}>Copy</button>
          </div>
          <p role="status" className="text-sm text-slate-700">{copyStatus}</p>
          <div className="flex justify-end">
            <button type="button" className={secondaryButton} onClick={() => dialog.current?.close()}>Done</button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {action === 'create' ? (
            <label className="block text-sm font-medium">
              Staff sign-in email
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={200}
                disabled={saving} className="mt-1 block min-h-[44px] w-full border border-slate-400 px-3 text-base" />
            </label>
          ) : (
            <p className="text-sm text-slate-700">
              {action === 'reset' ? 'This replaces the current password and signs the teacher out.'
                : nextActive ? 'The teacher will be able to sign in again.' : 'The teacher will be signed out and unable to sign in.'}
            </p>
          )}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={saving} className={secondaryButton} onClick={() => dialog.current?.close()}>Cancel</button>
            <button type="submit" disabled={saving} className="min-h-[44px] bg-teal px-4 text-sm font-medium text-white hover:bg-teal-dark disabled:opacity-60">
              {saving ? 'Saving…' : actionLabel}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

export function AdminTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherWithLogin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [loginDialog, setLoginDialog] = useState<{ teacher: TeacherWithLogin; action: LoginAction } | null>(null);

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
    () => Array.from(new Set(teachers.map((t) => t.department))),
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D]">
            Faculty Directory
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage teaching staff profiles eligible for semester subject mapping.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="min-h-[44px] px-4 py-2.5 bg-[#0B6E79] hover:bg-[#08545D] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Teacher</span>
        </button>
      </div>

      <TeacherImportPanel onImported={loadTeachers} />

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4">
          <h2 className="font-heading text-lg font-semibold text-[#0F1B2D]">
            {editingId ? 'Edit Faculty Profile' : 'Add New Faculty Member'}
          </h2>
          {formError && (
            <div role="alert" className="p-3 border border-red-700 bg-red-50 text-red-900 text-sm">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="t-code" className="block text-xs font-medium text-slate-700 mb-1">
                Employee Code
              </label>
              <input
                id="t-code"
                type="text"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
                placeholder="SIES-F155"
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label htmlFor="t-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full Name
              </label>
              <input
                id="t-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. / Prof. Full Name"
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm"
              />
            </div>
            <div>
              <label htmlFor="t-email" className="block text-xs font-medium text-slate-700 mb-1">
                Institutional Email (optional)
              </label>
              <input
                id="t-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="faculty@sies.edu.in"
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm"
              />
            </div>
            <div>
              <label htmlFor="t-dept" className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <input
                id="t-dept"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm"
              />
            </div>
            <div>
              <label htmlFor="t-desig" className="block text-xs font-medium text-slate-700 mb-1">
                Designation
              </label>
              <input
                id="t-desig"
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm"
              />
            </div>
            <div className="flex items-end">
              <label className="min-h-[44px] flex items-center gap-2.5 text-sm text-[#0F1B2D] cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="w-4 h-4 accent-[#0B6E79]"
                />
                <span>Active for current academic year</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[44px] px-4 py-2 border border-slate-400 bg-white text-sm font-medium text-[#0F1B2D] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 bg-[#0F1B2D] text-white text-sm font-medium hover:bg-[#1A2B45] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Update Faculty' : 'Save Faculty'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-300 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search teachers by name, code, or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by teacher name, code, or email..."
            className="w-full min-h-[44px] pl-10 pr-3.5 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
          />
        </div>
        <select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="min-h-[44px] px-3.5 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {loading && <LoadingState label="Loading faculty records..." rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadTeachers} />}

      {!loading && !error && filteredTeachers.length === 0 && (
        <EmptyState
          title="No Matching Faculty"
          description="No teachers match your search or department filter."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch('');
            setDeptFilter('ALL');
          }}
        />
      )}

      {!loading && !error && filteredTeachers.length > 0 && (
        <div className="bg-white border border-slate-300 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#EDF1F5] border-b border-slate-300 text-xs uppercase text-slate-700">
              <tr>
                <th className="py-3 px-4 font-semibold">Code</th>
                <th className="py-3 px-4 font-semibold">Faculty Name</th>
                <th className="py-3 px-4 font-semibold">Department</th>
                <th className="py-3 px-4 font-semibold">Designation</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Staff sign-in</th>
                <th className="py-3 px-4 font-semibold text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredTeachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0F1B2D]">
                    {t.employeeCode}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-[#0F1B2D]">{t.name}</p>
                    <p className="text-xs text-slate-500">{t.email || 'No email on file'}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{t.department}</td>
                  <td className="py-3 px-4 text-slate-700">{t.designation}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-block px-2.5 py-1 text-xs font-semibold border ${
                        t.active
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-slate-400 bg-slate-100 text-slate-700'
                      }`}
                    >
                      {t.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {t.login ? (
                      <>
                        <span className="inline-block border border-slate-300 bg-canvas px-2 py-0.5 text-xs font-semibold">Has login</span>
                        <p className="mt-1 break-words text-xs text-slate-600">{t.login.email}{t.login.active ? '' : ' · Deactivated'}</p>
                        <div className="flex flex-wrap gap-x-3">
                          <button type="button" onClick={() => setLoginDialog({ teacher: t, action: 'reset' })}
                            className="min-h-[44px] whitespace-nowrap font-medium text-teal hover:underline">Reset password</button>
                          <button type="button" onClick={() => setLoginDialog({ teacher: t, action: 'toggle' })}
                            className="min-h-[44px] font-medium text-teal hover:underline">{t.login.active ? 'Deactivate' : 'Reactivate'}</button>
                        </div>
                      </>
                    ) : (
                      <button type="button" onClick={() => setLoginDialog({ teacher: t, action: 'create' })}
                        className="min-h-[44px] whitespace-nowrap font-medium text-teal hover:underline">Create login</button>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => openEditForm(t)}
                      aria-label={`Edit ${t.name}`}
                      className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#0B6E79] hover:text-[#08545D] cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {loginDialog && (
        <TeacherLoginDialog
          {...loginDialog}
          onClose={() => setLoginDialog(null)}
          onLoginChanged={(login) => setTeachers((current) => current.map((teacher) =>
            teacher.id === loginDialog.teacher.id ? { ...teacher, login } : teacher
          ))}
        />
      )}
    </div>
  );
}
