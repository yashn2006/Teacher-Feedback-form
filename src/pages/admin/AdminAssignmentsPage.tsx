import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Link2, X } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import {
  AcademicClass,
  Subject,
  Teacher,
  TEACHING_MODES,
  TeachingAssignment,
  TeachingMode,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';

const ACADEMIC_YEAR = '2026-27';

export function AdminAssignmentsPage() {
  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savingSubjectId, setSavingSubjectId] = useState<string | null>(null);
  const [addTeacherIds, setAddTeacherIds] = useState<Record<string, string>>({});
  const [addTeachingModes, setAddTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [addBatches, setAddBatches] = useState<Record<string, string>>({});
  const [replaceTeacherIds, setReplaceTeacherIds] = useState<Record<string, string>>({});
  const [replaceTeachingModes, setReplaceTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [replaceBatches, setReplaceBatches] = useState<Record<string, string>>({});
  const [replacingSubjectId, setReplacingSubjectId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const res = await api.getAssignments();
      setAssignments(res.assignments);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setTeachers(res.teachers);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load teaching assignments.');
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => (classFilter === 'ALL' ? true : s.classId === classFilter));
  }, [subjects, classFilter]);

  function clearRowError(subjectId: string) {
    setRowErrors((current) => {
      const next = { ...current };
      delete next[subjectId];
      return next;
    });
  }

  function showSaved(subjectId: string) {
    setSavedId(subjectId);
    window.setTimeout(() => setSavedId((current) => (current === subjectId ? null : current)), 2000);
  }

  async function handleAssign(
    subject: Subject,
    teacherId: string,
    teachingMode: TeachingMode,
    batch: string,
    addAnother: boolean
  ) {
    if (!teacherId) return;
    setSavingSubjectId(subject.id);
    clearRowError(subject.id);
    try {
      await api.saveAssignment({
        classId: subject.classId,
        semester: subject.semester,
        subjectId: subject.id,
        teacherId,
        academicYear: ACADEMIC_YEAR,
        batch: batch.trim().toUpperCase() || null,
        teachingMode,
        addAnother,
      });
      const reloaded = await loadData(false);
      if (reloaded) {
        setAddTeacherIds((current) => ({ ...current, [subject.id]: '' }));
        setAddTeachingModes((current) => ({ ...current, [subject.id]: 'Lecture + Practical' }));
        setAddBatches((current) => ({ ...current, [subject.id]: '' }));
        setReplaceTeacherIds((current) => ({ ...current, [subject.id]: '' }));
        setReplaceTeachingModes((current) => ({ ...current, [subject.id]: 'Lecture + Practical' }));
        setReplaceBatches((current) => ({ ...current, [subject.id]: '' }));
        setReplacingSubjectId(null);
        showSaved(subject.id);
      }
    } catch (err) {
      setRowErrors((current) => ({
        ...current,
        [subject.id]: err instanceof Error ? err.message : 'Failed to update assignment.',
      }));
    } finally {
      setSavingSubjectId(null);
    }
  }

  async function handleClearAssignment(subject: Subject, assignmentId: string) {
    setSavingSubjectId(subject.id);
    clearRowError(subject.id);
    try {
      await api.deleteAssignment(assignmentId);
      const reloaded = await loadData(false);
      if (reloaded) showSaved(subject.id);
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 409 && err.code === 'IN_USE'
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to remove assignment.';
      setRowErrors((current) => ({ ...current, [subject.id]: message }));
    } finally {
      setSavingSubjectId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D]">
            Teaching Assignments
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Map each class subject to its assigned faculty members for Academic Year 2026–27.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <label htmlFor="assign-class-filter" className="sr-only">
            Filter by Class
          </label>
          <select
            id="assign-class-filter"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="w-full min-h-[44px] px-3.5 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
          >
            <option value="ALL">All Classes ({subjects.length} subjects)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <LoadingState label="Loading subject-teacher mappings..." rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={() => void loadData()} />}

      {!loading && !error && filteredSubjects.length === 0 && (
        <EmptyState
          title="No Subjects Found"
          description="Add subjects under Classes and Subjects before mapping teachers."
        />
      )}

      {!loading && !error && filteredSubjects.length > 0 && (
        <div className="bg-white border border-slate-300 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead className="bg-[#EDF1F5] border-b border-slate-300 text-xs uppercase text-slate-700">
              <tr>
                <th className="py-3 px-4 font-semibold">Class &amp; Semester</th>
                <th className="py-3 px-4 font-semibold">Subject</th>
                <th className="py-3 px-4 font-semibold">Assigned Teacher</th>
                <th className="py-3 px-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredSubjects.map((sub) => {
                const cls = classes.find((c) => c.id === sub.classId);
                const currentAssignments = assignments.filter(
                  (a) =>
                    a.subjectId === sub.id &&
                    a.classId === sub.classId &&
                    a.academicYear === ACADEMIC_YEAR
                );
                const isSaving = savingSubjectId === sub.id;
                const addTeacherId = addTeacherIds[sub.id] ?? '';
                const addTeachingMode = addTeachingModes[sub.id] ?? 'Lecture + Practical';
                const addBatch = addBatches[sub.id] ?? '';
                const replaceTeacherId = replaceTeacherIds[sub.id] ?? '';
                const replaceTeachingMode = replaceTeachingModes[sub.id] ?? 'Lecture + Practical';
                const replaceBatch = replaceBatches[sub.id] ?? '';
                const isReplacing = replacingSubjectId === sub.id;
                const assignmentsForBatch = (batch: string) => {
                  const normalized = batch.trim().toUpperCase() || null;
                  return currentAssignments.filter((assignment) => assignment.batch === normalized);
                };
                const addAssignedIds = new Set(assignmentsForBatch(addBatch).map((item) => item.teacherId));
                const replaceAssignedIds = new Set(assignmentsForBatch(replaceBatch).map((item) => item.teacherId));
                const availableAddTeachers = teachers.filter(
                  (teacher) => teacher.active && !addAssignedIds.has(teacher.id)
                );
                const availableReplaceTeachers = teachers.filter(
                  (teacher) => teacher.active && !replaceAssignedIds.has(teacher.id)
                );
                const groupedAssignments = [...currentAssignments.reduce((groups, assignment) => {
                  const key = assignment.batch ?? '';
                  const group = groups.get(key) ?? [];
                  group.push(assignment);
                  groups.set(key, group);
                  return groups;
                }, new Map<string, TeachingAssignment[]>())].sort(([a], [b]) => {
                  if (!a) return -1;
                  if (!b) return 1;
                  return a.localeCompare(b);
                });

                return (
                  <tr key={sub.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1B2D]">{cls?.name ?? 'Unknown Class'}</p>
                      <p className="text-xs text-slate-500">{sub.semester}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#0F1B2D]">
                        <span className="font-mono text-xs text-[#0B6E79] mr-2">{sub.code}</span>
                        {sub.name}
                      </p>
                    </td>
                    <td className="py-3 px-4 min-w-[240px]">
                      <div className="space-y-2.5">
                        {currentAssignments.length > 0 ? (
                          <div className="space-y-2" aria-label={`Teachers assigned to ${sub.code}`}>
                            {groupedAssignments.map(([batch, group]) => (
                              <div key={batch || 'whole-class'}>
                                <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                  {batch || 'Whole class'}
                                </p>
                                <div className="flex flex-wrap gap-2">
                            {group.map((assignment) => {
                              const teacher = teachers.find((item) => item.id === assignment.teacherId);
                              const teacherName = teacher?.name ?? 'Unknown teacher';
                              return (
                                <span
                                  key={assignment.id}
                                  className="inline-flex min-h-[44px] items-center border border-[#0B6E79] bg-[#E6F2F3] pl-3 text-sm font-medium text-[#0F1B2D]"
                                >
                                  <span className="flex flex-col py-1.5 leading-tight">
                                     <span>{teacherName}</span>
                                    {assignment.batch && (
                                      <span className="mt-1 w-fit border border-[#0B6E79] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#08545D]">
                                        {assignment.batch}
                                      </span>
                                    )}
                                    <span className="mt-0.5 text-xs font-normal text-[#08545D]">
                                      {assignment.teachingMode}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleClearAssignment(sub, assignment.id)}
                                    disabled={isSaving}
                                    aria-label={`Remove ${teacherName} from ${sub.code}`}
                                    className="ml-2 min-w-[44px] min-h-[44px] text-[#08545D] hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                  >
                                    <X className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </span>
                              );
                            })}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs font-medium text-amber-800">No teacher assigned</p>
                        )}

                        {currentAssignments.length >= 2 && (
                          <p className="text-xs text-slate-600">Students will rate each teacher separately.</p>
                        )}

                        <form
                          className="flex flex-col sm:flex-row gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void handleAssign(sub, addTeacherId, addTeachingMode, addBatch, true);
                          }}
                        >
                          <label htmlFor={`add-teacher-${sub.id}`} className="sr-only">
                            Add teacher to {sub.code}
                          </label>
                          <select
                            id={`add-teacher-${sub.id}`}
                            aria-label={`Add teacher to ${sub.code}`}
                            value={addTeacherId}
                            onChange={(event) => {
                              clearRowError(sub.id);
                              setAddTeacherIds((current) => ({ ...current, [sub.id]: event.target.value }));
                            }}
                            disabled={isSaving || availableAddTeachers.length === 0}
                            className="flex-1 min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D] disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <option value="">
                              {availableAddTeachers.length > 0 ? 'Add teacher' : 'No other active teachers'}
                            </option>
                            {availableAddTeachers.map((teacher) => (
                              <option key={teacher.id} value={teacher.id}>
                                {teacher.name} ({teacher.department})
                              </option>
                            ))}
                          </select>
                          <label htmlFor={`add-batch-${sub.id}`} className="sr-only">
                            Optional batch for {sub.code}
                          </label>
                          <input
                            id={`add-batch-${sub.id}`}
                            value={addBatch}
                            maxLength={10}
                            onChange={(event) =>
                              setAddBatches((current) => ({
                                ...current,
                                [sub.id]: event.target.value.toUpperCase(),
                              }))
                            }
                            placeholder="Batch (optional)"
                            disabled={isSaving}
                            className="w-full sm:w-36 min-h-[44px] px-3 bg-white border border-slate-400 text-sm uppercase text-[#0F1B2D] disabled:bg-slate-100"
                          />
                          <label htmlFor={`add-mode-${sub.id}`} className="sr-only">
                            Teaching mode for {sub.code}
                          </label>
                          <select
                            id={`add-mode-${sub.id}`}
                            aria-label={`Teaching mode for new teacher on ${sub.code}`}
                            value={addTeachingMode}
                            onChange={(event) =>
                              setAddTeachingModes((current) => ({
                                ...current,
                                [sub.id]: event.target.value as TeachingMode,
                              }))
                            }
                            disabled={isSaving || availableAddTeachers.length === 0}
                            className="min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D] disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            {TEACHING_MODES.map((mode) => (
                              <option key={mode} value={mode}>
                                {mode}
                              </option>
                            ))}
                          </select>
                          <button
                            type="submit"
                            disabled={isSaving || !addTeacherId}
                            className="min-h-[44px] px-4 bg-[#0B6E79] text-white text-sm font-semibold hover:bg-[#08545D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                          >
                            {isSaving ? 'Saving...' : 'Add'}
                          </button>
                        </form>

                        {currentAssignments.length > 0 && !isReplacing && (
                          <button
                            type="button"
                            onClick={() => {
                              clearRowError(sub.id);
                              setReplacingSubjectId(sub.id);
                            }}
                            disabled={isSaving || teachers.every((teacher) => !teacher.active)}
                            aria-expanded="false"
                            className="min-h-[44px] px-2 text-xs font-semibold text-[#08545D] underline underline-offset-2 hover:text-[#0F1B2D] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                          >
                            Replace teacher
                          </button>
                        )}

                        {currentAssignments.length > 0 && isReplacing && (
                          <div className="border-l-2 border-slate-300 pl-3 space-y-2">
                            <label htmlFor={`replace-teacher-${sub.id}`} className="block text-xs font-medium text-slate-700">
                              Replace current teacher with
                            </label>
                            <label htmlFor={`replace-batch-${sub.id}`} className="block text-xs font-medium text-slate-700">
                              Batch to replace (leave blank for whole class)
                            </label>
                            <input
                              id={`replace-batch-${sub.id}`}
                              value={replaceBatch}
                              maxLength={10}
                              onChange={(event) => {
                                clearRowError(sub.id);
                                setReplaceBatches((current) => ({
                                  ...current,
                                  [sub.id]: event.target.value.toUpperCase(),
                                }));
                                setReplaceTeacherIds((current) => ({ ...current, [sub.id]: '' }));
                              }}
                              placeholder="Batch (optional)"
                              disabled={isSaving}
                              className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm uppercase text-[#0F1B2D] disabled:bg-slate-100"
                            />
                            <select
                              id={`replace-teacher-${sub.id}`}
                              value={replaceTeacherId}
                              onChange={(event) => {
                                clearRowError(sub.id);
                                setReplaceTeacherIds((current) => ({
                                  ...current,
                                  [sub.id]: event.target.value,
                                }));
                              }}
                              disabled={isSaving}
                              className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D] disabled:bg-slate-100"
                            >
                              <option value="">Select active teacher</option>
                              {availableReplaceTeachers.map((teacher) => (
                                <option key={teacher.id} value={teacher.id}>
                                  {teacher.name} ({teacher.department})
                                </option>
                              ))}
                            </select>
                            <label htmlFor={`replace-mode-${sub.id}`} className="block text-xs font-medium text-slate-700">
                              Teaching mode
                            </label>
                            <select
                              id={`replace-mode-${sub.id}`}
                              value={replaceTeachingMode}
                              onChange={(event) =>
                                setReplaceTeachingModes((current) => ({
                                  ...current,
                                  [sub.id]: event.target.value as TeachingMode,
                                }))
                              }
                              disabled={isSaving}
                              className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D] disabled:bg-slate-100"
                            >
                              {TEACHING_MODES.map((mode) => (
                                <option key={mode} value={mode}>
                                  {mode}
                                </option>
                              ))}
                            </select>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleAssign(
                                    sub,
                                    replaceTeacherId,
                                    replaceTeachingMode,
                                    replaceBatch,
                                    false
                                  )
                                }
                                disabled={isSaving || !replaceTeacherId}
                                className="min-h-[44px] px-4 bg-[#0F1B2D] text-white text-sm font-semibold hover:bg-[#182A43] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                              >
                                {isSaving ? 'Saving...' : 'Replace'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setReplacingSubjectId(null)}
                                disabled={isSaving}
                                className="min-h-[44px] px-4 border border-slate-400 bg-white text-sm font-medium text-[#0F1B2D] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {rowErrors[sub.id] && (
                          <p role="alert" className="text-xs font-medium leading-relaxed text-red-700">
                            {rowErrors[sub.id]}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {savedId === sub.id ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                          <Check className="w-4 h-4" aria-hidden="true" />
                          Saved
                        </span>
                      ) : currentAssignments.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0B6E79]">
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          {currentAssignments.length} mapped
                        </span>
                      ) : (
                        <span className="text-xs text-amber-800 font-medium">Unassigned</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
