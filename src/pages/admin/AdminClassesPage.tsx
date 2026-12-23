import React, { useCallback, useEffect, useState } from 'react';
import { Edit3, AlertCircle, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import {
  CLASS_LEVELS,
  SUBJECT_TYPES,
  type AcademicClass,
  type ClassLevel,
  type Subject,
  type SubjectType,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  Button,
  ConfirmSheet,
  FloatingField,
  LargePageHeader,
  Panel,
  SelectField,
  Sheet,
  StatusPill,
} from '../../components/ui';

const SEMESTERS = [
  'Semester I',
  'Semester II',
  'Semester III',
  'Semester IV',
  'Semester V',
  'Semester VI',
];

export function AdminClassesPage() {
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Add class sheet state
  const [showAddClass, setShowAddClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<ClassLevel>('FY');
  const [newCourse, setNewCourse] = useState('B.Sc. Computer Science');
  const [newDivision, setNewDivision] = useState('A');
  const [savingClass, setSavingClass] = useState(false);
  const [classModalError, setClassModalError] = useState<string | null>(null);

  // Add subject sheet state
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subSemester, setSubSemester] = useState('Semester I');
  const [subCredits, setSubCredits] = useState('4');
  const [subType, setSubType] = useState<SubjectType>('Core');
  const [subGroup, setSubGroup] = useState('');
  const [savingSubject, setSavingSubject] = useState(false);
  const [subjectModalError, setSubjectModalError] = useState<string | null>(null);

  // Edit subject type/group sheet state
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [editSubType, setEditSubType] = useState<SubjectType>('Core');
  const [editSubGroup, setEditSubGroup] = useState('');
  const [savingEditSubject, setSavingEditSubject] = useState(false);
  const [editSubjectError, setEditSubjectError] = useState<string | null>(null);

  // Confirm delete state
  const [confirmDelete, setConfirmDelete] = useState<
    | { type: 'class'; item: AcademicClass }
    | { type: 'subject'; item: Subject }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getClassesAndSubjects();
      setClasses(res.classes);
      setSubjects(res.subjects);
      setSelectedClassId((prev) =>
        prev && res.classes.some((c) => c.id === prev) ? prev : res.classes[0]?.id ?? ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load classes and subjects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const classSubjects = subjects.filter((s) => s.classId === selectedClassId);

  async function handleAddClass(e: React.FormEvent) {
    e.preventDefault();
    setClassModalError(null);
    if (!newClassName.trim() || !newCourse.trim()) {
      setClassModalError('Class name and course are required.');
      return;
    }
    setSavingClass(true);
    try {
      const created = await api.createClass({
        name: newClassName.trim(),
        level: newClassLevel,
        course: newCourse.trim(),
        division: newDivision.trim() || 'A',
        semesters: SEMESTERS,
      });
      setNewClassName('');
      setShowAddClass(false);
      await loadData();
      setSelectedClassId(created.id);
    } catch (err) {
      setClassModalError(err instanceof Error ? err.message : 'Unable to create class.');
    } finally {
      setSavingClass(false);
    }
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    setSubjectModalError(null);
    if (!selectedClassId || !subCode.trim() || !subName.trim()) {
      setSubjectModalError('Enter subject code and subject name.');
      return;
    }
    const cleanGroup = subType === 'Core' ? null : subGroup.trim() || null;
    if (subType === 'Elective' && !cleanGroup) {
      setSubjectModalError('Elective subjects must have a choice group.');
      return;
    }
    setSavingSubject(true);
    try {
      await api.createSubject({
        classId: selectedClassId,
        code: subCode.trim(),
        name: subName.trim(),
        semester: subSemester,
        credits: Number(subCredits) || 4,
        subjectType: subType,
        electiveGroup: cleanGroup,
      });
      setSubCode('');
      setSubName('');
      setSubType('Core');
      setSubGroup('');
      setShowAddSubject(false);
      await loadData();
    } catch (err) {
      setSubjectModalError(err instanceof Error ? err.message : 'Failed to add subject.');
    } finally {
      setSavingSubject(false);
    }
  }

  function openEditSubject(sub: Subject) {
    setEditSubjectError(null);
    setEditingSubject(sub);
    setEditSubType(sub.subjectType);
    setEditSubGroup(sub.electiveGroup ?? '');
  }

  async function handleSaveEditSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSubject) return;
    setEditSubjectError(null);
    const cleanGroup = editSubType === 'Core' ? null : editSubGroup.trim() || null;
    if (editSubType === 'Elective' && !cleanGroup) {
      setEditSubjectError('Elective subjects must have a choice group.');
      return;
    }
    setSavingEditSubject(true);
    try {
      await api.updateSubject(editingSubject.id, {
        subjectType: editSubType,
        electiveGroup: cleanGroup,
      });
      setEditingSubject(null);
      await loadData();
    } catch (err) {
      setEditSubjectError(err instanceof Error ? err.message : 'Failed to update subject.');
    } finally {
      setSavingEditSubject(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    setFormError(null);
    try {
      if (confirmDelete.type === 'class') {
        await api.deleteClass(confirmDelete.item.id);
      } else {
        await api.deleteSubject(confirmDelete.item.id);
      }
      setConfirmDelete(null);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Delete failed.');
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Classes and subjects"
        subtitle="Configure academic divisions and semester-wise subject catalogs."
        actions={
          <Button
            variant="primary"
            onClick={() => {
              setClassModalError(null);
              setShowAddClass(true);
            }}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add class</span>
          </Button>
        }
      />

      {formError && (
        <div
          role="alert"
          className="rounded-[16px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] text-[14px] flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {loading && <LoadingState label="Loading classes and subjects…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && classes.length === 0 && (
        <EmptyState
          title="No classes configured"
          description="Add your first academic class to begin attaching semester subjects."
          actionLabel="Add class"
          onAction={() => setShowAddClass(true)}
        />
      )}

      {!loading && !error && classes.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Master list: iOS Settings-style grouped class selector */}
          <section aria-label="Academic classes" className="lg:col-span-4">
            <div className="px-2 pb-2.5 flex items-center justify-between">
              <h2 className="font-heading text-[15px] font-semibold text-[#101A2E]/70">
                Classes <span className="tabular-nums">({classes.length})</span>
              </h2>
            </div>
            <Panel className="divide-y divide-[#101A2E]/[0.06] overflow-hidden">
              {classes.map((cls) => {
                const count = subjects.filter((s) => s.classId === cls.id).length;
                const isSelected = cls.id === selectedClassId;
                return (
                  <div
                    key={cls.id}
                    className={`flex items-center transition-colors ${
                      isSelected ? 'bg-[#E4F1F2]' : 'hover:bg-[#F7F9FC]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedClassId(cls.id)}
                      className="flex-1 min-w-0 min-h-[60px] px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-[15px] font-semibold truncate ${
                            isSelected ? 'text-[#0A565E]' : 'text-[#101A2E]'
                          }`}
                        >
                          {cls.name}
                        </p>
                        <p className="text-[12px] text-[#101A2E]/55 mt-0.5 truncate tabular-nums">
                          {cls.level} · {cls.course} · {count} subject{count === 1 ? '' : 's'}
                        </p>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-[#0E6E78]' : 'text-[#101A2E]/25'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ type: 'class', item: cls })}
                      aria-label={`Delete ${cls.name}`}
                      className="min-w-[44px] min-h-[44px] mr-1 rounded-full text-[#101A2E]/40 hover:text-[#B42318] hover:bg-[#FEF3F2] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </Panel>
          </section>

          {/* Detail panel: Subjects for selected class */}
          <section className="lg:col-span-8">
            {activeClass && (
              <Panel className="overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-[#101A2E]/[0.06] flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-[#0E6E78]">
                      {activeClass.level} · {activeClass.course} · Division {activeClass.division}
                    </p>
                    <h2 className="font-heading text-[22px] font-bold text-[#101A2E] mt-0.5 leading-tight">
                      {activeClass.name}
                    </h2>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSubjectModalError(null);
                      setShowAddSubject(true);
                    }}
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Add subject</span>
                  </Button>
                </div>

                {classSubjects.length === 0 ? (
                  <div className="p-10 text-center">
                    <p className="font-heading text-[18px] font-bold text-[#101A2E]">
                      No subjects in this class
                    </p>
                    <p className="text-[14px] text-[#101A2E]/55 mt-1">
                      Add subjects to map faculty and open semester evaluations.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Desktop table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-[14px]">
                        <thead className="bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60">
                          <tr>
                            <th className="py-3 px-5">Code</th>
                            <th className="py-3 px-4">Subject title</th>
                            <th className="py-3 px-4">Type</th>
                            <th className="py-3 px-4">Semester</th>
                            <th className="py-3 px-4 text-right">Credits</th>
                            <th className="py-3 px-5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#101A2E]/[0.06]">
                          {classSubjects.map((sub) => (
                            <tr key={sub.id} className="hover:bg-[#F7F9FC] transition-colors">
                              <td className="py-3.5 px-5 font-semibold text-[#0E6E78] tabular-nums whitespace-nowrap">
                                {sub.code}
                              </td>
                              <td className="py-3.5 px-4 text-[#101A2E] font-medium">
                                {sub.name}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <StatusPill
                                    tone={
                                      sub.subjectType === 'OE'
                                        ? 'teal'
                                        : sub.subjectType === 'Elective'
                                        ? 'purple'
                                        : 'neutral'
                                    }
                                  >
                                    {sub.subjectType}
                                  </StatusPill>
                                  {sub.electiveGroup && (
                                    <span className="text-[12px] text-[#101A2E]/60">
                                      {sub.electiveGroup}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <StatusPill tone="neutral">{sub.semester}</StatusPill>
                              </td>
                              <td className="py-3.5 px-4 text-right tabular-nums text-[#101A2E]/75">
                                {sub.credits}
                              </td>
                              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditSubject(sub)}
                                    aria-label={`Edit type for ${sub.name}`}
                                    className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[#101A2E]/50 hover:text-[#0E6E78] hover:bg-[#E4F1F2] transition-colors cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete({ type: 'subject', item: sub })}
                                    aria-label={`Remove ${sub.name}`}
                                    className="min-h-[40px] min-w-[40px] rounded-full inline-flex items-center justify-center text-[#101A2E]/45 hover:text-[#B42318] hover:bg-[#FEF3F2] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile stacked rows */}
                    <div className="sm:hidden divide-y divide-[#101A2E]/[0.06]">
                      {classSubjects.map((sub) => (
                        <div key={sub.id} className="p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <p className="text-[15px] font-semibold text-[#101A2E] truncate">
                              {sub.name}
                            </p>
                            <p className="text-[12px] text-[#101A2E]/60 tabular-nums">
                              {sub.code} · {sub.semester} · {sub.credits} credits
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusPill
                                tone={
                                  sub.subjectType === 'OE'
                                    ? 'teal'
                                    : sub.subjectType === 'Elective'
                                    ? 'purple'
                                    : 'neutral'
                                }
                              >
                                {sub.electiveGroup
                                  ? `${sub.subjectType} · ${sub.electiveGroup}`
                                  : sub.subjectType}
                              </StatusPill>
                            </div>
                          </div>
                          <div className="flex items-center shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditSubject(sub)}
                              aria-label={`Edit type for ${sub.name}`}
                              className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[#101A2E]/50 hover:text-[#0E6E78] hover:bg-[#E4F1F2] cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete({ type: 'subject', item: sub })}
                              aria-label={`Remove ${sub.name}`}
                              className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-[#101A2E]/45 hover:text-[#B42318] hover:bg-[#FEF3F2] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Panel>
            )}
          </section>
        </div>
      )}

      {/* Add Class Sheet */}
      <Sheet
        open={showAddClass}
        onClose={() => setShowAddClass(false)}
        title="Add academic class"
        description="Create a new class division to attach subjects and student rosters."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowAddClass(false)} disabled={savingClass}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-class-form"
              variant="primary"
              loading={savingClass}
              loadingLabel="Creating…"
            >
              Create class
            </Button>
          </>
        }
      >
        <form id="add-class-form" onSubmit={handleAddClass} className="space-y-4">
          {classModalError && (
            <div role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {classModalError}
            </div>
          )}
          <SelectField
            id="cls-level"
            label="Level"
            value={newClassLevel}
            onChange={(v) => setNewClassLevel(v as ClassLevel)}
            options={CLASS_LEVELS.map((lvl) => ({ value: lvl, label: lvl }))}
          />
          <FloatingField
            id="cls-course"
            label="Course / department"
            value={newCourse}
            onChange={(e) => setNewCourse(e.target.value)}
            required
          />
          <FloatingField
            id="cls-name"
            label="Class name"
            hint="Example: FY B.Sc. Biotechnology"
            value={newClassName}
            onChange={(e) => setNewClassName(e.target.value)}
            required
          />
          <FloatingField
            id="cls-div"
            label="Division"
            value={newDivision}
            onChange={(e) => setNewDivision(e.target.value)}
          />
        </form>
      </Sheet>

      {/* Add Subject Sheet */}
      <Sheet
        open={showAddSubject}
        onClose={() => setShowAddSubject(false)}
        title="Add subject"
        description={activeClass ? `Attaching to ${activeClass.name}` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowAddSubject(false)} disabled={savingSubject}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-subject-form"
              variant="primary"
              loading={savingSubject}
              loadingLabel="Adding…"
            >
              Add subject
            </Button>
          </>
        }
      >
        <form id="add-subject-form" onSubmit={handleAddSubject} className="space-y-4">
          {subjectModalError && (
            <div role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {subjectModalError}
            </div>
          )}
          <FloatingField
            id="sub-code"
            label="Subject code"
            hint="Example: CS306"
            uppercaseValue
            value={subCode}
            onChange={(e) => setSubCode(e.target.value)}
            required
          />
          <FloatingField
            id="sub-name"
            label="Subject name"
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              id="sub-sem"
              label="Semester"
              value={subSemester}
              onChange={setSubSemester}
              options={SEMESTERS.map((sem) => ({ value: sem, label: sem }))}
            />
            <FloatingField
              id="sub-credits"
              type="number"
              label="Credits"
              min={1}
              max={8}
              value={subCredits}
              onChange={(e) => setSubCredits(e.target.value)}
            />
          </div>
          <SelectField
            id="sub-type"
            label="Subject type"
            value={subType}
            onChange={(val) => {
              const next = val as SubjectType;
              setSubType(next);
              if (next === 'Core') setSubGroup('');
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
          {subType !== 'Core' && (
            <FloatingField
              id="sub-group"
              label={subType === 'Elective' ? 'Choice group' : 'Choice group (optional)'}
              hint={
                subType === 'Elective'
                  ? 'Required. Example: Elective-1'
                  : 'Leave blank if compulsory OE, or enter e.g. OE-1'
              }
              value={subGroup}
              onChange={(e) => setSubGroup(e.target.value)}
              maxLength={50}
              required={subType === 'Elective'}
            />
          )}
        </form>
      </Sheet>

      {/* Edit Subject Type Sheet */}
      <Sheet
        open={editingSubject !== null}
        onClose={() => setEditingSubject(null)}
        title="Edit subject type"
        description={editingSubject ? `${editingSubject.code} · ${editingSubject.name}` : undefined}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingSubject(null)}
              disabled={savingEditSubject}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="edit-subject-form"
              variant="primary"
              loading={savingEditSubject}
              loadingLabel="Saving…"
            >
              Save changes
            </Button>
          </>
        }
      >
        <form id="edit-subject-form" onSubmit={handleSaveEditSubject} className="space-y-4">
          {editSubjectError && (
            <div role="alert" className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]">
              {editSubjectError}
            </div>
          )}
          <SelectField
            id="edit-sub-type"
            label="Subject type"
            value={editSubType}
            onChange={(val) => {
              const next = val as SubjectType;
              setEditSubType(next);
              if (next === 'Core') setEditSubGroup('');
            }}
            options={SUBJECT_TYPES.map((t) => ({ value: t, label: t }))}
          />
          {editSubType !== 'Core' && (
            <FloatingField
              id="edit-sub-group"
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

      {/* Confirm Delete Sheet */}
      <ConfirmSheet
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title={confirmDelete?.type === 'class' ? 'Delete class?' : 'Remove subject?'}
        description={
          confirmDelete?.type === 'class'
            ? `This will remove "${confirmDelete.item.name}" and cannot be undone.`
            : confirmDelete?.type === 'subject'
            ? `This will remove "${confirmDelete.item.name}" (${confirmDelete.item.code}) from ${activeClass?.name ?? 'this class'}.`
            : ''
        }
        confirmLabel={confirmDelete?.type === 'class' ? 'Delete class' : 'Remove subject'}
      />
    </div>
  );
}
