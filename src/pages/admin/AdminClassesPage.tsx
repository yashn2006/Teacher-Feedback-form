import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { AcademicClass, CLASS_LEVELS, ClassLevel, Subject } from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';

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

  // Add class form
  const [showAddClass, setShowAddClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassLevel, setNewClassLevel] = useState<ClassLevel>('FY');
  const [newCourse, setNewCourse] = useState('B.Sc. Computer Science');
  const [newDivision, setNewDivision] = useState('A');
  const [savingClass, setSavingClass] = useState(false);

  // Add subject form
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subSemester, setSubSemester] = useState('Semester I');
  const [subCredits, setSubCredits] = useState(4);
  const [savingSubject, setSavingSubject] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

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
    setFormError(null);
    if (!newClassName.trim() || !newCourse.trim()) {
      setFormError('Class name and course are required.');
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
      setFormError(err instanceof Error ? err.message : 'Unable to create class.');
    } finally {
      setSavingClass(false);
    }
  }

  async function handleDeleteClass(id: string) {
    try {
      await api.deleteClass(id);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete class.');
    }
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!selectedClassId || !subCode.trim() || !subName.trim()) {
      setFormError('Enter subject code and subject name.');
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
      });
      setSubCode('');
      setSubName('');
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to add subject.');
    } finally {
      setSavingSubject(false);
    }
  }

  async function handleDeleteSubject(id: string) {
    try {
      await api.deleteSubject(id);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to delete subject.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#0F1B2D]">
            Classes and Subjects
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configure academic divisions and semester-wise subject catalogs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddClass((p) => !p)}
          className="min-h-[44px] px-4 py-2.5 bg-[#0B6E79] hover:bg-[#08545D] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{showAddClass ? 'Close Form' : 'Add Class'}</span>
        </button>
      </div>

      {formError && (
        <div role="alert" className="p-4 border border-red-700 bg-red-50 text-red-900 text-sm">
          {formError}
        </div>
      )}

      {showAddClass && (
        <form
          onSubmit={handleAddClass}
          className="bg-white border border-slate-300 p-5 sm:p-6 space-y-4"
        >
          <h2 className="font-heading text-lg font-semibold text-[#0F1B2D]">Create Academic Class</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="cls-level" className="block text-xs font-medium text-slate-700 mb-1">
                Level
              </label>
              <select
                id="cls-level"
                value={newClassLevel}
                onChange={(e) => setNewClassLevel(e.target.value as ClassLevel)}
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
              >
                {CLASS_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cls-course" className="block text-xs font-medium text-slate-700 mb-1">
                Course / Department
              </label>
              <input
                id="cls-course"
                type="text"
                value={newCourse}
                onChange={(e) => setNewCourse(e.target.value)}
                placeholder="B.Sc. Computer Science"
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
              />
            </div>
            <div>
              <label htmlFor="cls-name" className="block text-xs font-medium text-slate-700 mb-1">
                Class Name
              </label>
              <input
                id="cls-name"
                type="text"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="e.g. FY B.Sc. Biotechnology"
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
              />
            </div>
            <div>
              <label htmlFor="cls-div" className="block text-xs font-medium text-slate-700 mb-1">
                Division
              </label>
              <input
                id="cls-div"
                type="text"
                value={newDivision}
                onChange={(e) => setNewDivision(e.target.value)}
                className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm text-[#0F1B2D]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddClass(false)}
              className="min-h-[44px] px-4 py-2 border border-slate-400 bg-white text-sm font-medium text-[#0F1B2D] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingClass}
              className="min-h-[44px] px-5 py-2 bg-[#0F1B2D] text-white text-sm font-medium hover:bg-[#1A2B45] disabled:opacity-60 cursor-pointer"
            >
              {savingClass ? 'Saving...' : 'Create Class'}
            </button>
          </div>
        </form>
      )}

      {loading && <LoadingState label="Loading classes and subjects..." rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadData} />}

      {!loading && !error && classes.length === 0 && (
        <EmptyState
          title="No Classes Configured"
          description="Add your first academic class to begin attaching semester subjects."
          actionLabel="Add Class"
          onAction={() => setShowAddClass(true)}
        />
      )}

      {!loading && !error && classes.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Class Selector List */}
          <section
            aria-label="Academic classes"
            className="lg:col-span-4 bg-white border border-slate-300"
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-[#0F1B2D] text-white">
              <h2 className="font-heading text-sm font-semibold">Classes ({classes.length})</h2>
            </div>
            <ul className="divide-y divide-slate-200">
              {classes.map((cls) => {
                const count = subjects.filter((s) => s.classId === cls.id).length;
                const isSelected = cls.id === selectedClassId;
                return (
                  <li key={cls.id} className="flex items-stretch">
                    <button
                      type="button"
                      onClick={() => setSelectedClassId(cls.id)}
                      className={`flex-1 min-h-[54px] px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#E6F2F3] text-[#0F1B2D]'
                          : 'bg-white hover:bg-slate-50 text-[#0F1B2D]'
                      }`}
                    >
                      <p className="text-sm font-semibold">{cls.name}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {cls.level} · {cls.course} · {count} subjects
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClass(cls.id)}
                      aria-label={`Delete ${cls.name}`}
                      className="min-w-[44px] min-h-[44px] px-3 border-l border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Subjects Panel for Active Class */}
          <section className="lg:col-span-8 bg-white border border-slate-300 p-5 sm:p-6 space-y-6">
            {activeClass ? (
              <>
                <div className="pb-4 border-b border-slate-200">
                  <p className="text-xs font-medium text-[#0B6E79] uppercase tracking-wider">
                    {activeClass.level} · {activeClass.course}
                  </p>
                  <h2 className="font-heading text-xl font-bold text-[#0F1B2D] mt-1">
                    {activeClass.name} — Subjects
                  </h2>
                </div>

                {/* Add Subject Form */}
                <form onSubmit={handleAddSubject} className="p-4 bg-[#EDF1F5] border border-slate-300 space-y-3">
                  <h3 className="font-heading text-sm font-semibold text-[#0F1B2D]">Add Subject</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-3">
                      <label htmlFor="sub-code" className="block text-xs text-slate-700 mb-1">
                        Code
                      </label>
                      <input
                        id="sub-code"
                        type="text"
                        value={subCode}
                        onChange={(e) => setSubCode(e.target.value)}
                        placeholder="CS306"
                        className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm font-mono uppercase"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor="sub-name" className="block text-xs text-slate-700 mb-1">
                        Subject Name
                      </label>
                      <input
                        id="sub-name"
                        type="text"
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                        placeholder="Software Engineering"
                        className="w-full min-h-[44px] px-3 bg-white border border-slate-400 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="sub-sem" className="block text-xs text-slate-700 mb-1">
                        Semester
                      </label>
                      <select
                        id="sub-sem"
                        value={subSemester}
                        onChange={(e) => setSubSemester(e.target.value)}
                        className="w-full min-h-[44px] px-2.5 bg-white border border-slate-400 text-sm"
                      >
                        {SEMESTERS.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="sub-credits" className="block text-xs text-slate-700 mb-1">
                        Credits
                      </label>
                      <input
                        id="sub-credits"
                        type="number"
                        min={1}
                        max={8}
                        value={subCredits}
                        onChange={(e) => setSubCredits(Number(e.target.value))}
                        className="w-full min-h-[44px] px-2.5 bg-white border border-slate-400 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingSubject}
                      className="min-h-[44px] px-4 py-2 bg-[#0B6E79] hover:bg-[#08545D] text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>{savingSubject ? 'Adding...' : 'Add Subject'}</span>
                    </button>
                  </div>
                </form>

                {classSubjects.length === 0 ? (
                  <EmptyState
                    title="No Subjects in This Class"
                    description="Use the form above to add subjects for this class and semester."
                  />
                ) : (
                  <div className="overflow-x-auto border border-slate-200">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead className="bg-[#EDF1F5] border-b border-slate-300 text-xs uppercase text-slate-700">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Code</th>
                          <th className="py-3 px-4 font-semibold">Subject Title</th>
                          <th className="py-3 px-4 font-semibold">Semester</th>
                          <th className="py-3 px-4 font-semibold text-right">Credits</th>
                          <th className="py-3 px-4 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {classSubjects.map((sub) => (
                          <tr key={sub.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-semibold text-[#0F1B2D]">
                              {sub.code}
                            </td>
                            <td className="py-3 px-4 text-[#0F1B2D] font-medium">{sub.name}</td>
                            <td className="py-3 px-4 text-slate-700">{sub.semester}</td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-700">
                              {sub.credits}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDeleteSubject(sub.id)}
                                aria-label={`Remove ${sub.name}`}
                                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-slate-600 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
