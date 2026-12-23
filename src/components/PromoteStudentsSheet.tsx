import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckSquare, Square } from 'lucide-react';
import { api } from '../services/api';
import type {
  AcademicClass,
  StudentPromotionCommitPayload,
  StudentPromotionPreviewPayload,
} from '../types';
import {
  firstSemesterOfClass,
  isFinalYearLevel,
  isSecondSemesterOfYear,
  NEXT_CLASS_LEVEL,
  nextAcademicYear,
  nextSemesterInClass,
  sortSemesters,
} from '../../shared/studentPromotion';
import { currentAcademicYear } from '../../shared/teacherImport';
import { Button, SelectField, Sheet, StatusPill } from './ui';

interface PromoteStudentsSheetProps {
  open: boolean;
  classes: AcademicClass[];
  onClose: () => void;
  onPromoted: (result: StudentPromotionCommitPayload) => void;
}

export function PromoteStudentsSheet({
  open,
  classes,
  onClose,
  onPromoted,
}: PromoteStudentsSheetProps) {
  const [promotionType, setPromotionType] = useState<'semester' | 'year'>('semester');
  const [sourceClassId, setSourceClassId] = useState('');
  const [sourceSemester, setSourceSemester] = useState('');
  const [sourceAcademicYear, setSourceAcademicYear] = useState('');
  const [targetClassId, setTargetClassId] = useState('');
  const [targetAcademicYear, setTargetAcademicYear] = useState('');
  const [keepBatch, setKeepBatch] = useState(true);

  const [preview, setPreview] = useState<StudentPromotionPreviewPayload | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setPreview(null);
    setSelectedIds(new Set());
    setPromotionType('semester');
    setKeepBatch(true);
    const first = classes[0];
    const firstSem = first ? sortSemesters(first.semesters)[0] ?? '' : '';
    const yr = currentAcademicYear();
    setSourceClassId(first?.id ?? '');
    setSourceSemester(firstSem);
    setSourceAcademicYear(yr);
    setTargetClassId('');
    setTargetAcademicYear(nextAcademicYear(yr));
  }, [open, classes]);

  const sourceClass = useMemo(
    () => classes.find((c) => c.id === sourceClassId) ?? null,
    [classes, sourceClassId]
  );

  const sourceSemesters = useMemo(
    () => (sourceClass ? sortSemesters(sourceClass.semesters) : []),
    [sourceClass]
  );

  const targetClassOptions = useMemo(() => {
    if (!sourceClass || promotionType === 'semester') return [];
    const expectedLevel = NEXT_CLASS_LEVEL[sourceClass.level];
    if (!expectedLevel) return [];
    const matches = classes.filter((c) => c.level === expectedLevel && c.id !== sourceClass.id);
    // Prefer same course first.
    return [...matches].sort((a, b) => {
      const aSame = a.course === sourceClass.course ? 0 : 1;
      const bSame = b.course === sourceClass.course ? 0 : 1;
      return aSame - bSame || a.name.localeCompare(b.name);
    });
  }, [classes, sourceClass, promotionType]);

  function handleTypeChange(nextType: 'semester' | 'year') {
    setPromotionType(nextType);
    setKeepBatch(nextType === 'semester');
    setPreview(null);
    setSelectedIds(new Set());
    setError(null);
    if (sourceClass) {
      if (nextType === 'year') {
        const ordered = sortSemesters(sourceClass.semesters);
        const secondSem = ordered.length >= 2 ? ordered[ordered.length - 1] : sourceSemester;
        setSourceSemester(secondSem);
        const expectedLevel = NEXT_CLASS_LEVEL[sourceClass.level];
        const nextMatch = expectedLevel
          ? classes.find(
              (c) => c.level === expectedLevel && c.course === sourceClass.course && c.id !== sourceClass.id
            ) ?? classes.find((c) => c.level === expectedLevel && c.id !== sourceClass.id)
          : undefined;
        setTargetClassId(nextMatch?.id ?? '');
        setTargetAcademicYear(nextAcademicYear(sourceAcademicYear || currentAcademicYear()));
      } else {
        setTargetClassId('');
      }
    }
  }

  function handleSourceClassChange(nextId: string) {
    setSourceClassId(nextId);
    setPreview(null);
    setSelectedIds(new Set());
    setError(null);
    const cls = classes.find((c) => c.id === nextId);
    if (!cls) {
      setSourceSemester('');
      setTargetClassId('');
      return;
    }
    const ordered = sortSemesters(cls.semesters);
    if (promotionType === 'year') {
      setSourceSemester(ordered.length >= 2 ? ordered[ordered.length - 1] : ordered[0] ?? '');
      const expectedLevel = NEXT_CLASS_LEVEL[cls.level];
      const nextMatch = expectedLevel
        ? classes.find((c) => c.level === expectedLevel && c.course === cls.course && c.id !== cls.id) ??
          classes.find((c) => c.level === expectedLevel && c.id !== cls.id)
        : undefined;
      setTargetClassId(nextMatch?.id ?? '');
    } else {
      setSourceSemester(ordered[0] ?? '');
      setTargetClassId('');
    }
  }

  const nextSemesterPreview = useMemo(() => {
    if (!sourceClass || !sourceSemester) return null;
    if (promotionType === 'semester') return nextSemesterInClass(sourceClass, sourceSemester);
    const targetCls = classes.find((c) => c.id === targetClassId);
    return targetCls ? firstSemesterOfClass(targetCls) : null;
  }, [sourceClass, sourceSemester, promotionType, classes, targetClassId]);

  async function handleLoadPreview() {
    if (!sourceClassId || !sourceSemester) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const res = await api.previewStudentPromotion({
        promotionType,
        sourceClassId,
        sourceSemester,
        sourceAcademicYear: sourceAcademicYear.trim() || undefined,
        targetClassId: promotionType === 'year' && targetClassId ? targetClassId : undefined,
        targetAcademicYear:
          promotionType === 'year' && targetAcademicYear.trim()
            ? targetAcademicYear.trim()
            : undefined,
      });
      setPreview(res);
      setKeepBatch(res.keepBatchDefault);
      setSelectedIds(new Set(res.students.filter((s) => s.defaultSelected).map((s) => s.id)));
    } catch (err) {
      setPreview(null);
      setSelectedIds(new Set());
      setError(err instanceof Error ? err.message : 'Unable to load promotion preview.');
    } finally {
      setLoadingPreview(false);
    }
  }

  function toggleStudent(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllEligible() {
    if (!preview) return;
    setSelectedIds(new Set(preview.students.filter((s) => s.eligible).map((s) => s.id)));
  }

  function clearAllSelected() {
    setSelectedIds(new Set());
  }

  async function handleConfirmPromote() {
    if (!preview || preview.blockedReason || selectedIds.size === 0) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await api.commitStudentPromotion({
        promotionType: preview.promotionType,
        sourceClassId: preview.sourceClassId,
        sourceSemester: preview.sourceSemester,
        sourceAcademicYear: preview.sourceAcademicYear,
        targetClassId: preview.promotionType === 'year' ? preview.targetClassId : undefined,
        targetSemester: preview.targetSemester,
        targetAcademicYear: preview.targetAcademicYear,
        studentIds: [...selectedIds],
        keepBatch,
      });
      onPromoted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to promote students.');
    } finally {
      setCommitting(false);
    }
  }

  const eligibleCount = preview?.students.filter((s) => s.eligible).length ?? 0;
  const sourceIsFinalYear = sourceClass ? isFinalYearLevel(sourceClass.level) : false;
  const sourceIsSecondSem =
    sourceClass && sourceSemester ? isSecondSemesterOfYear(sourceClass, sourceSemester) : false;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Promote students"
      description="Archive old class history, reset attendance to 0%, and require fresh OE/Elective choices."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={committing}>
            Cancel
          </Button>
          {preview && !preview.blockedReason && (
            <Button
              variant="navy"
              onClick={() => void handleConfirmPromote()}
              disabled={selectedIds.size === 0 || committing}
              loading={committing}
              loadingLabel="Promoting…"
            >
              Promote {selectedIds.size} student{selectedIds.size === 1 ? '' : 's'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {/* Promotion type segmented switch */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[14px] bg-[#EDF1F6]">
          <button
            type="button"
            onClick={() => handleTypeChange('semester')}
            className={`min-h-[40px] rounded-[11px] text-[13px] font-semibold transition-all cursor-pointer ${
              promotionType === 'semester'
                ? 'bg-white text-[#101A2E] shadow-panel'
                : 'text-[#101A2E]/65 hover:text-[#101A2E]'
            }`}
          >
            Semester promotion
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('year')}
            className={`min-h-[40px] rounded-[11px] text-[13px] font-semibold transition-all cursor-pointer ${
              promotionType === 'year'
                ? 'bg-white text-[#101A2E] shadow-panel'
                : 'text-[#101A2E]/65 hover:text-[#101A2E]'
            }`}
          >
            Year promotion
          </button>
        </div>

        <p className="text-[13px] text-[#101A2E]/65 leading-relaxed">
          {promotionType === 'semester'
            ? 'Moves students to the next semester in the same class (e.g. I to II, III to IV, V to VI). Allowed for TY and PG-II too. Batch is kept by default.'
            : 'Moves students from the second semester to the next class’s first semester (FY to SY, SY to TY, PG-I to PG-II). Blocked for TY and PG-II. Batch is cleared by default.'}
        </p>

        {/* Selection form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <SelectField
            id="promote-source-class"
            label="Source class"
            value={sourceClassId}
            onChange={handleSourceClassChange}
            options={classes.map((c) => ({
              value: c.id,
              label: isFinalYearLevel(c.level) ? `${c.name} (Final year)` : c.name,
            }))}
          />
          <SelectField
            id="promote-source-sem"
            label="Source semester"
            value={sourceSemester}
            onChange={(val) => {
              setSourceSemester(val);
              setPreview(null);
              setSelectedIds(new Set());
            }}
            options={sourceSemesters.map((s) => ({ value: s, label: s }))}
          />
          <div>
            <label
              htmlFor="promote-source-year"
              className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
            >
              Source academic year
            </label>
            <input
              id="promote-source-year"
              type="text"
              value={sourceAcademicYear}
              onChange={(e) => {
                setSourceAcademicYear(e.target.value);
                if (promotionType === 'year') {
                  setTargetAcademicYear(nextAcademicYear(e.target.value));
                }
                setPreview(null);
              }}
              placeholder="e.g. 2026-27"
              className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] tabular-nums focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none transition-all"
            />
          </div>
          {promotionType === 'year' ? (
            <SelectField
              id="promote-target-class"
              label="Target class"
              value={targetClassId}
              placeholder={
                sourceIsFinalYear ? 'Blocked for final year' : 'Select next-level class'
              }
              disabled={sourceIsFinalYear || targetClassOptions.length === 0}
              onChange={(val) => {
                setTargetClassId(val);
                setPreview(null);
                setSelectedIds(new Set());
              }}
              options={targetClassOptions.map((c) => ({ value: c.id, label: c.name }))}
            />
          ) : (
            <div className="rounded-[12px] bg-[#F4F7FA] px-3.5 py-2.5 flex flex-col justify-center">
              <p className="text-[12px] text-[#101A2E]/55">Next semester</p>
              <p className="text-[14px] font-semibold text-[#101A2E]">
                {nextSemesterPreview ?? 'Final semester of this class'}
              </p>
            </div>
          )}
        </div>

        {promotionType === 'year' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="promote-target-year"
                className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
              >
                Target academic year
              </label>
              <input
                id="promote-target-year"
                type="text"
                value={targetAcademicYear}
                onChange={(e) => {
                  setTargetAcademicYear(e.target.value);
                  setPreview(null);
                }}
                placeholder="e.g. 2027-28"
                className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] tabular-nums focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none transition-all"
              />
            </div>
            <div className="rounded-[12px] bg-[#F4F7FA] px-3.5 py-2.5 flex flex-col justify-center">
              <p className="text-[12px] text-[#101A2E]/55">Target starting semester</p>
              <p className="text-[14px] font-semibold text-[#101A2E]">
                {nextSemesterPreview ?? '—'}
              </p>
            </div>
          </div>
        )}

        {promotionType === 'year' && sourceClass && sourceIsFinalYear && (
          <div
            role="alert"
            className="rounded-[14px] bg-[#FEF3F2] px-4 py-3 text-[13px] text-[#B42318] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>{sourceClass.name} ({sourceClass.level})</strong> is a final-year class. Year
              promotion is blocked for final-year students; switch to Semester promotion if moving
              within the same year (e.g. Semester V to VI).
            </span>
          </div>
        )}

        {promotionType === 'year' && sourceClass && !sourceIsFinalYear && !sourceIsSecondSem && (
          <div
            role="status"
            className="rounded-[14px] bg-[#F3EEFA] px-4 py-3 text-[13px] text-[#5B358D] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Year promotion is only available from the second semester of {sourceClass.name}.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-[13px] text-[#101A2E]/80 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={keepBatch}
              onChange={(e) => setKeepBatch(e.target.checked)}
              className="w-4 h-4 rounded accent-[#0E6E78]"
            />
            <span>Keep existing batch after promotion</span>
          </label>

          <Button
            variant="primary"
            onClick={() => void handleLoadPreview()}
            loading={loadingPreview}
            loadingLabel="Loading preview…"
            disabled={!sourceClassId || !sourceSemester}
          >
            Preview promotion
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]"
          >
            {error}
          </div>
        )}

        {/* Preview section */}
        {preview && (
          <div className="border-t border-[#101A2E]/[0.07] pt-5 space-y-4">
            <div className="rounded-[14px] bg-[#F4F7FA] p-3.5 flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#101A2E]">
              <span>
                {preview.sourceClassName} · {preview.sourceSemester} ({preview.sourceAcademicYear})
              </span>
              <ArrowRight className="w-4 h-4 text-[#0E6E78]" aria-hidden="true" />
              <span className="text-[#0A565E]">
                {preview.targetClassName} · {preview.targetSemester || '—'} (
                {preview.targetAcademicYear})
              </span>
            </div>

            {preview.blockedReason && (
              <div
                role="alert"
                className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-3 text-[13px] text-[#B42318] flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{preview.blockedReason}</span>
              </div>
            )}

            {preview.warnings.length > 0 && (
              <div
                role="status"
                className="rounded-[12px] bg-[#F3EEFA] px-3.5 py-3 text-[13px] text-[#5B358D] space-y-1"
              >
                {preview.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <p className="text-[#101A2E]/70 tabular-nums">
                {preview.students.length} student{preview.students.length === 1 ? '' : 's'} found ·{' '}
                <strong className="text-[#101A2E]">{selectedIds.size} selected</strong>
              </p>
              {eligibleCount > 0 && (
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={selectAllEligible}>
                    <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Select all</span>
                  </Button>
                  <Button variant="secondary" size="sm" onClick={clearAllSelected}>
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </Button>
                </div>
              )}
            </div>

            {preview.students.length === 0 ? (
              <p className="text-[13px] text-[#101A2E]/55 py-4 text-center">
                No students found in {preview.sourceClassName} ({preview.sourceSemester},{' '}
                {preview.sourceAcademicYear}).
              </p>
            ) : (
              <div className="rounded-[14px] border border-[#101A2E]/[0.08] overflow-x-auto max-h-[340px]">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="sticky top-0 bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60 z-10">
                    <tr>
                      <th className="py-2.5 px-3 w-10"></th>
                      <th className="py-2.5 px-3">Roll no</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Batch</th>
                      <th className="py-2.5 px-3 text-right">Old att.</th>
                      <th className="py-2.5 px-3">Archived</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#101A2E]/[0.06]">
                    {preview.students.map((stu) => {
                      const checked = selectedIds.has(stu.id);
                      return (
                        <tr
                          key={stu.id}
                          className={stu.eligible ? 'bg-white' : 'bg-[#FEF3F2]/50'}
                        >
                          <td className="py-2.5 px-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${stu.name} (${stu.rollNumber})`}
                              checked={checked}
                              disabled={!stu.eligible}
                              onChange={() => toggleStudent(stu.id)}
                              className="w-4 h-4 rounded accent-[#0E6E78] disabled:opacity-40"
                            />
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#101A2E] tabular-nums whitespace-nowrap">
                            {stu.rollNumber}
                          </td>
                          <td className="py-2.5 px-3 text-[#101A2E]">{stu.name}</td>
                          <td className="py-2.5 px-3 text-[#101A2E]/70">
                            {stu.batch ?? '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[#101A2E]/80">
                            {stu.attendancePercent}%
                          </td>
                          <td className="py-2.5 px-3 text-[12px] text-[#101A2E]/60 tabular-nums">
                            {stu.choicesCount} choice{stu.choicesCount === 1 ? '' : 's'} ·{' '}
                            {stu.submissionsCount} form{stu.submissionsCount === 1 ? '' : 's'}
                          </td>
                          <td className="py-2.5 px-3">
                            {stu.eligible ? (
                              <StatusPill tone="green">Ready</StatusPill>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {stu.flags.map((f) => (
                                  <StatusPill key={f} tone="red">
                                    {f}
                                  </StatusPill>
                                ))}
                              </div>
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
        )}
      </div>
    </Sheet>
  );
}
