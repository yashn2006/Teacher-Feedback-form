import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Edit3, Link2, Plus, RefreshCw, X } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import {
  SUBJECT_TYPES,
  TEACHING_MODES,
  type AcademicClass,
  type Subject,
  type SubjectType,
  type Teacher,
  type TeachingAssignment,
  type TeachingMode,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  Button,
  FloatingField,
  LargePageHeader,
  Panel,
  SelectField,
  Sheet,
  SPRING_SNAPPY,
  StatusPill,
} from '../../components/ui';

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
  const [addingSubjectId, setAddingSubjectId] = useState<string | null>(null);
  const [replacingSubjectId, setReplacingSubjectId] = useState<string | null>(null);

  const [addTeacherIds, setAddTeacherIds] = useState<Record<string, string>>({});
  const [addTeachingModes, setAddTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [addBatches, setAddBatches] = useState<Record<string, string>>({});
  const [replaceTeacherIds, setReplaceTeacherIds] = useState<Record<string, string>>({});
  const [replaceTeachingModes, setReplaceTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [replaceBatches, setReplaceBatches] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [editSubType, setEditSubType] = useState<SubjectType>('Core');
  const [editSubGroup, setEditSubGroup] = useState('');
  const [savingSubjectType, setSavingSubjectType] = useState(false);
  const [editSubjectError, setEditSubjectError] = useState<string | null>(null);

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

  const groupedByClass = useMemo(() => {
    const filtered = subjects.filter((s) =>
      classFilter === 'ALL' ? true : s.classId === classFilter
    );
    const map = new Map<string, Subject[]>();
    for (const sub of filtered) {
      const list = map.get(sub.classId) ?? [];
      list.push(sub);
      map.set(sub.classId, list);
    }
    return Array.from(map.entries()).map(([classId, classSubjects]) => ({
      cls: classes.find((c) => c.id === classId) ?? null,
      classId,
      subjects: classSubjects,
    }));
  }, [subjects, classes, classFilter]);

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
        setAddingSubjectId(null);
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

  function openEditSubject(sub: Subject) {
    setEditSubjectError(null);
    setEditingSubject(sub);
    setEditSubType(sub.subjectType);
    setEditSubGroup(sub.electiveGroup ?? '');
  }

  async function handleSaveSubjectType(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSubject) return;
    setEditSubjectError(null);
    const cleanGroup = editSubType === 'Core' ? null : editSubGroup.trim() || null;
    if (editSubType === 'Elective' && !cleanGroup) {
      setEditSubjectError('Elective subjects must have a choice group.');
      return;
    }
    setSavingSubjectType(true);
    try {
      await api.updateSubject(editingSubject.id, {
        subjectType: editSubType,
        electiveGroup: cleanGroup,
      });
      const updatedId = editingSubject.id;
      setEditingSubject(null);
      await loadData(false);
      showSaved(updatedId);
    } catch (err) {
      setEditSubjectError(err instanceof Error ? err.message : 'Failed to update subject type.');
    } finally {
      setSavingSubjectType(false);
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Assignments"
        subtitle="Map class subjects to assigned faculty members for academic year 2026–27."
        actions={
          <div className="w-full sm:w-72">
            <SelectField
              id="assign-class-filter"
              ariaLabel="Filter by class"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'ALL', label: `All classes (${subjects.length} subjects)` },
                ...classes.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>
        }
      />

      {loading && <LoadingState label="Loading subject-teacher mappings…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={() => void loadData()} />}

      {!loading && !error && groupedByClass.length === 0 && (
        <EmptyState
          title="No subjects found"
          description="Add subjects under Classes and subjects before mapping teachers."
        />
      )}

      {!loading && !error && groupedByClass.length > 0 && (
        <div className="space-y-6">
          {groupedByClass.map(({ cls, classId, subjects: classSubjects }) => (
            <section key={classId} aria-label={cls?.name ?? 'Class subjects'}>
              <div className="px-1.5 pb-2.5 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-heading text-[18px] font-bold text-[#101A2E]">
                    {cls?.name ?? 'Unknown class'}
                  </h2>
                  {cls && (
                    <p className="text-[12px] text-[#101A2E]/55">
                      {cls.level} · {cls.course} · Division {cls.division}
                    </p>
                  )}
                </div>
                <span className="text-[12px] font-medium text-[#101A2E]/55 tabular-nums">
                  {classSubjects.length} subject{classSubjects.length === 1 ? '' : 's'}
                </span>
              </div>

              <Panel className="divide-y divide-[#101A2E]/[0.06] overflow-hidden">
                {classSubjects.map((sub) => {
                  const currentAssignments = assignments.filter(
                    (a) =>
                      a.subjectId === sub.id &&
                      a.classId === sub.classId &&
                      a.academicYear === ACADEMIC_YEAR
                  );
                  const isSaving = savingSubjectId === sub.id;
                  const isAdding = addingSubjectId === sub.id;
                  const isReplacing = replacingSubjectId === sub.id;

                  const addTeacherId = addTeacherIds[sub.id] ?? '';
                  const addTeachingMode = addTeachingModes[sub.id] ?? 'Lecture + Practical';
                  const addBatch = addBatches[sub.id] ?? '';
                  const replaceTeacherId = replaceTeacherIds[sub.id] ?? '';
                  const replaceTeachingMode =
                    replaceTeachingModes[sub.id] ?? 'Lecture + Practical';
                  const replaceBatch = replaceBatches[sub.id] ?? '';

                  const assignmentsForBatch = (batch: string) => {
                    const normalized = batch.trim().toUpperCase() || null;
                    return currentAssignments.filter(
                      (assignment) => assignment.batch === normalized
                    );
                  };
                  const addAssignedIds = new Set(
                    assignmentsForBatch(addBatch).map((item) => item.teacherId)
                  );
                  const replaceAssignedIds = new Set(
                    assignmentsForBatch(replaceBatch).map((item) => item.teacherId)
                  );
                  const availableAddTeachers = teachers.filter(
                    (teacher) => teacher.active && !addAssignedIds.has(teacher.id)
                  );
                  const availableReplaceTeachers = teachers.filter(
                    (teacher) => teacher.active && !replaceAssignedIds.has(teacher.id)
                  );

                  const groupedAssignments = [
                    ...currentAssignments.reduce((groups, assignment) => {
                      const key = assignment.batch ?? '';
                      const group = groups.get(key) ?? [];
                      group.push(assignment);
                      groups.set(key, group);
                      return groups;
                    }, new Map<string, TeachingAssignment[]>()),
                  ].sort(([a], [b]) => {
                    if (!a) return -1;
                    if (!b) return 1;
                    return a.localeCompare(b);
                  });

                  return (
                    <div key={sub.id} className="p-5 space-y-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] font-semibold text-[#0E6E78] tabular-nums">
                              {sub.code}
                            </span>
                            <h3 className="font-heading text-[16px] font-bold text-[#101A2E]">
                              {sub.name}
                            </h3>
                            <StatusPill tone="neutral">{sub.semester}</StatusPill>
                            {sub.subjectType !== 'Core' && (
                              <StatusPill tone={sub.subjectType === 'OE' ? 'teal' : 'purple'}>
                                {sub.electiveGroup
                                  ? `${sub.subjectType} · ${sub.electiveGroup}`
                                  : sub.subjectType}
                              </StatusPill>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {savedId === sub.id ? (
                            <StatusPill
                              tone="green"
                              icon={<Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Saved
                            </StatusPill>
                          ) : currentAssignments.length > 0 ? (
                            <StatusPill
                              tone="teal"
                              icon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              <span className="tabular-nums">
                                {currentAssignments.length} mapped
                              </span>
                            </StatusPill>
                          ) : (
                            <StatusPill tone="purple">Unassigned</StatusPill>
                          )}

                          <button
                            type="button"
                            onClick={() => openEditSubject(sub)}
                            className="min-h-[36px] px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 bg-[#F4F7FA] hover:bg-[#EDF1F6] text-[#101A2E] transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Type</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              clearRowError(sub.id);
                              setReplacingSubjectId(null);
                              setAddingSubjectId(isAdding ? null : sub.id);
                            }}
                            aria-expanded={isAdding}
                            className={`min-h-[36px] px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              isAdding
                                ? 'bg-[#E4F1F2] text-[#0A565E]'
                                : 'bg-[#F4F7FA] hover:bg-[#EDF1F6] text-[#101A2E]'
                            }`}
                          >
                            <Plus
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                isAdding ? 'rotate-45 text-[#0E6E78]' : ''
                              }`}
                              aria-hidden="true"
                            />
                            <span>Add teacher</span>
                          </button>

                          {currentAssignments.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                clearRowError(sub.id);
                                setAddingSubjectId(null);
                                setReplacingSubjectId(isReplacing ? null : sub.id);
                              }}
                              aria-expanded={isReplacing}
                              className={`min-h-[36px] px-3 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                isReplacing
                                  ? 'bg-[#E4F1F2] text-[#0A565E]'
                                  : 'bg-[#F4F7FA] hover:bg-[#EDF1F6] text-[#101A2E]'
                              }`}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                  isReplacing ? 'rotate-180 text-[#0E6E78]' : ''
                                }`}
                                aria-hidden="true"
                              />
                              <span>Replace teacher</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Assigned teacher chips grouped by batch */}
                      {currentAssignments.length > 0 ? (
                        <div
                          className="space-y-2.5"
                          aria-label={`Teachers assigned to ${sub.code}`}
                        >
                          {groupedAssignments.map(([batch, group]) => (
                            <div key={batch || 'whole-class'} className="space-y-1.5">
                              <p className="text-[12px] font-medium text-[#101A2E]/50">
                                {batch ? `Batch ${batch}` : 'Whole class'}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {group.map((assignment) => {
                                  const teacher = teachers.find(
                                    (item) => item.id === assignment.teacherId
                                  );
                                  const teacherName = teacher?.name ?? 'Unknown teacher';
                                  return (
                                    <span
                                      key={assignment.id}
                                      className="inline-flex items-center gap-2 rounded-full bg-[#E4F1F2] text-[#0A565E] pl-3.5 pr-1 py-1 text-[13px] font-medium"
                                    >
                                      <span className="truncate max-w-[200px]">
                                        <span className="font-semibold text-[#101A2E]">
                                          {teacherName}
                                        </span>
                                        <span className="text-[#0A565E]/80">
                                          {' · '}
                                          {assignment.teachingMode}
                                        </span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleClearAssignment(sub, assignment.id)}
                                        disabled={isSaving}
                                        aria-label={`Remove ${teacherName} from ${sub.code}`}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-[#0A565E]/70 hover:bg-[#FEF3F2] hover:text-[#B42318] disabled:opacity-40 transition-colors cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                          {currentAssignments.length >= 2 && (
                            <p className="text-[12px] text-[#101A2E]/55">
                              Students evaluate each assigned teacher separately.
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#101A2E]/50">
                          No teacher assigned yet.
                        </p>
                      )}

                      {/* Expandable Add Teacher form */}
                      <AnimatePresence initial={false}>
                        {isAdding && (
                          <motion.form
                            key="add-form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={SPRING_SNAPPY}
                            className="overflow-hidden"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void handleAssign(sub, addTeacherId, addTeachingMode, addBatch, true);
                            }}
                          >
                            <div className="pt-2 rounded-[16px] bg-[#F4F7FA] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              <div className="sm:col-span-5">
                                <SelectField
                                  id={`add-teacher-${sub.id}`}
                                  label="Teacher"
                                  placeholder={
                                    availableAddTeachers.length > 0
                                      ? 'Select teacher'
                                      : 'No other active teachers'
                                  }
                                  value={addTeacherId}
                                  onChange={(val) => {
                                    clearRowError(sub.id);
                                    setAddTeacherIds((current) => ({ ...current, [sub.id]: val }));
                                  }}
                                  disabled={isSaving || availableAddTeachers.length === 0}
                                  options={availableAddTeachers.map((teacher) => ({
                                    value: teacher.id,
                                    label: teacher.name,
                                    description: teacher.department,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label
                                  htmlFor={`add-batch-${sub.id}`}
                                  className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                                >
                                  Batch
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
                                  placeholder="Optional"
                                  disabled={isSaving}
                                  className="w-full min-h-[46px] px-3 rounded-[12px] bg-white border border-[#101A2E]/[0.1] text-[14px] uppercase text-[#101A2E] focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <SelectField
                                  id={`add-mode-${sub.id}`}
                                  label="Teaching mode"
                                  value={addTeachingMode}
                                  onChange={(val) =>
                                    setAddTeachingModes((current) => ({
                                      ...current,
                                      [sub.id]: val as TeachingMode,
                                    }))
                                  }
                                  disabled={isSaving || availableAddTeachers.length === 0}
                                  options={TEACHING_MODES.map((mode) => ({
                                    value: mode,
                                    label: mode,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Button
                                  type="submit"
                                  variant="primary"
                                  fullWidth
                                  disabled={isSaving || !addTeacherId}
                                  loading={isSaving}
                                  loadingLabel="Saving…"
                                >
                                  Add
                                </Button>
                              </div>
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>

                      {/* Expandable Replace Teacher form */}
                      <AnimatePresence initial={false}>
                        {currentAssignments.length > 0 && isReplacing && (
                          <motion.div
                            key="replace-form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={SPRING_SNAPPY}
                            className="overflow-hidden"
                          >
                            <div className="rounded-[16px] bg-[#F4F7FA] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              <div className="sm:col-span-5">
                                <SelectField
                                  id={`replace-teacher-${sub.id}`}
                                  label="Replace with"
                                  placeholder="Select active teacher"
                                  value={replaceTeacherId}
                                  onChange={(val) => {
                                    clearRowError(sub.id);
                                    setReplaceTeacherIds((current) => ({
                                      ...current,
                                      [sub.id]: val,
                                    }));
                                  }}
                                  disabled={isSaving}
                                  options={availableReplaceTeachers.map((teacher) => ({
                                    value: teacher.id,
                                    label: teacher.name,
                                    description: teacher.department,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label
                                  htmlFor={`replace-batch-${sub.id}`}
                                  className="block text-[13px] font-medium text-[#101A2E]/75 mb-1.5"
                                >
                                  Batch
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
                                    setReplaceTeacherIds((current) => ({
                                      ...current,
                                      [sub.id]: '',
                                    }));
                                  }}
                                  placeholder="Optional"
                                  disabled={isSaving}
                                  className="w-full min-h-[46px] px-3 rounded-[12px] bg-white border border-[#101A2E]/[0.1] text-[14px] uppercase text-[#101A2E] focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <SelectField
                                  id={`replace-mode-${sub.id}`}
                                  label="Teaching mode"
                                  value={replaceTeachingMode}
                                  onChange={(val) =>
                                    setReplaceTeachingModes((current) => ({
                                      ...current,
                                      [sub.id]: val as TeachingMode,
                                    }))
                                  }
                                  disabled={isSaving}
                                  options={TEACHING_MODES.map((mode) => ({
                                    value: mode,
                                    label: mode,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Button
                                  type="button"
                                  variant="navy"
                                  fullWidth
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
                                  loading={isSaving}
                                  loadingLabel="Saving…"
                                >
                                  Replace
                                </Button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {rowErrors[sub.id] && (
                        <p
                          role="alert"
                          className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] font-medium text-[#B42318]"
                        >
                          {rowErrors[sub.id]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </Panel>
            </section>
          ))}
        </div>
      )}

      <Sheet
        open={editingSubject !== null}
        onClose={() => setEditingSubject(null)}
        title="Set subject type"
        description={editingSubject ? `${editingSubject.code} · ${editingSubject.name}` : undefined}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingSubject(null)}
              disabled={savingSubjectType}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-edit-subject-type"
              variant="primary"
              loading={savingSubjectType}
              loadingLabel="Saving…"
            >
              Save changes
            </Button>
          </>
        }
      >
        <form id="assign-edit-subject-type" onSubmit={handleSaveSubjectType} className="space-y-4">
          {editSubjectError && (
            <div role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {editSubjectError}
            </div>
          )}
          <SelectField
            id="assign-sub-type"
            label="Subject type"
            value={editSubType}
            onChange={(val) => {
              const next = val as SubjectType;
              setEditSubType(next);
              if (next === 'Core') setEditSubGroup('');
            }}
            options={SUBJECT_TYPES.map((t) => ({
              value: t,
              label: t,
              description:
                t === 'Core'
                  ? 'Compulsory for every student'
                  : t === 'OE'
                  ? 'Open elective (group optional)'
                  : 'Requires a choice group',
            }))}
          />
          {editSubType !== 'Core' && (
            <FloatingField
              id="assign-sub-group"
              label={editSubType === 'Elective' ? 'Choice group' : 'Choice group (optional)'}
              hint={
                editSubType === 'Elective'
                  ? 'Required. Example: Elective-1'
                  : 'Leave blank if compulsory OE, or enter e.g. OE-1'
              }
              value={editSubGroup}
              onChange={(e) => setEditSubGroup(e.target.value)}
              maxLength={50}
              required={editSubType === 'Elective'}
            />
          )}
        </form>
      </Sheet>
    </div>
  );
}
