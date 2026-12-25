import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Plus,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { api, type ImportedStudentCredential } from '../../services/api';
import type {
  AcademicClass,
  ActiveElectiveGroup,
  StudentChoiceImportCommitPayload,
  StudentImportRow,
  StudentPromotionCommitPayload,
  StudentRecord,
} from '../../types';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { StudentFormSheet } from '../../components/StudentFormSheet';
import { PromoteStudentsSheet } from '../../components/PromoteStudentsSheet';
import { ChoicesUploadSheet } from '../../components/ChoicesUploadSheet';
import { findBmsMajorMinorConflict } from '../../../shared/bmsElectives';
import {
  ROLL_NUMBER_ERROR_MESSAGE,
  ROLL_NUMBER_MAX_LENGTH,
  ROLL_NUMBER_MIN_LENGTH,
  ROLL_NUMBER_PATTERN,
} from '../../../shared/rollNumber';
import {
  Button,
  LargePageHeader,
  Panel,
  SelectField,
  Sheet,
  StatusPill,
} from '../../components/ui';

export function AdminStudentsPage() {
  const [students, setStudents] = useState<Array<Omit<StudentRecord, 'password'>>>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [electiveGroups, setElectiveGroups] = useState<ActiveElectiveGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [batchFilter, setBatchFilter] = useState('ALL');
  const [choiceFilter, setChoiceFilter] = useState<'ALL' | 'MISSING'>('ALL');

  // Edit elective choices sheet state
  const [editingStudent, setEditingStudent] = useState<Omit<StudentRecord, 'password'> | null>(null);
  const [draftChoices, setDraftChoices] = useState<Record<string, string>>({});
  const [savingChoices, setSavingChoices] = useState(false);
  const [choiceError, setChoiceError] = useState<string | null>(null);

  // Add / Edit student sheet, Promote students sheet & Upload choices sheet state
  const [studentFormOpen, setStudentFormOpen] = useState(false);
  const [studentFormTarget, setStudentFormTarget] = useState<Omit<StudentRecord, 'password'> | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [choicesUploadOpen, setChoicesUploadOpen] = useState(false);
  const [choicesUploadNotice, setChoicesUploadNotice] = useState<string | null>(null);
  const [promotionNotice, setPromotionNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadFilename, setUploadFilename] = useState<string>('');
  const [previewRows, setPreviewRows] = useState<StudentImportRow[] | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<
    Array<{ rowNumber: number; rollNumber: string; message: string }>
  >([]);
  const [credentials, setCredentials] = useState<ImportedStudentCredential[]>([]);
  const [resetCredential, setResetCredential] = useState<{
    rollNumber: string;
    name: string;
    tempPassword: string;
  } | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getStudents();
      setStudents(res.students);
      setClasses(res.classes);
      setElectiveGroups(res.electiveGroups ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  const missingChoiceStudents = useMemo(
    () => students.filter((s) => (s.missingElectiveGroups?.length ?? 0) > 0),
    [students]
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
      if (batchFilter === 'NONE' && s.batch !== null) return false;
      if (batchFilter !== 'ALL' && batchFilter !== 'NONE' && s.batch !== batchFilter) return false;
      if (choiceFilter === 'MISSING' && (s.missingElectiveGroups?.length ?? 0) === 0) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q) ||
          s.className.toLowerCase().includes(q) ||
          s.batch?.toLowerCase().includes(q) ||
          s.electiveChoices?.some(
            (c) =>
              c.subjectName.toLowerCase().includes(q) ||
              c.subjectCode.toLowerCase().includes(q) ||
              c.electiveGroup.toLowerCase().includes(q)
          )
        );
      }
      return true;
    });
  }, [students, search, classFilter, batchFilter, choiceFilter]);

  const batches = useMemo(
    () =>
      [...new Set(students.flatMap((student) => (student.batch ? [student.batch] : [])))].sort(),
    [students]
  );

  function validateRawRows(rawRows: Array<Record<string, unknown>>): StudentImportRow[] {
    const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c]));
    const studentByRoll = new Map(students.map((s) => [s.rollNumber.toUpperCase(), s]));
    const seenRolls = new Set<string>();

    const validateChoiceCell = (
      cls: AcademicClass,
      semester: string,
      type: 'OE' | 'Elective',
      rawValue: string
    ): { ok: true; subjectId: string; electiveGroup: string } | { ok: false; error: string } => {
      const matchingGroups = electiveGroups.filter(
        (g) => g.classId === cls.id && g.semester === semester && g.subjectType === type
      );
      if (matchingGroups.length === 0) {
        return {
          ok: false,
          error: `No grouped ${type} subject exists for ${cls.name} (${semester})`,
        };
      }
      if (matchingGroups.length > 1) {
        const names = matchingGroups.map((g) => g.electiveGroup).sort().join(', ');
        return {
          ok: false,
          error: `${cls.name} (${semester}) has more than one ${type} choice group (${names}). Edit choices manually per group`,
        };
      }
      const group = matchingGroups[0];
      const needle = rawValue.replace(/\s+/g, ' ').trim().toLowerCase();
      const matches = group.subjects.filter(
        (sub) =>
          sub.code.toLowerCase() === needle ||
          sub.name.replace(/\s+/g, ' ').trim().toLowerCase() === needle
      );
      if (matches.length === 0) {
        return {
          ok: false,
          error: `${type} subject "${rawValue}" was not found in group "${group.electiveGroup}" for ${cls.name} (${semester})`,
        };
      }
      if (matches.length > 1) {
        return {
          ok: false,
          error: `${type} subject "${rawValue}" matches multiple subjects in "${group.electiveGroup}". Use the subject code`,
        };
      }
      return { ok: true, subjectId: matches[0].id, electiveGroup: group.electiveGroup };
    };

    return rawRows.map((raw, index) => {
      const rowNumber = index + 2;
      const rollNumber = String(
        raw.rollNumber ?? raw['Roll Number'] ?? raw['roll_number'] ?? raw.RollNo ?? ''
      )
        .trim()
        .toUpperCase();
      const name = String(raw.name ?? raw['Student Name'] ?? raw.Name ?? '').trim();
      const className = String(raw.className ?? raw['Class Name'] ?? raw.Class ?? '').trim();
      const semester = String(raw.semester ?? raw.Semester ?? '').trim();
      const batchValue = String(raw.batch ?? raw.Batch ?? '').trim().toUpperCase();
      const oeSubject = String(raw.oeSubject ?? raw['oe_subject'] ?? raw['OE Subject'] ?? '').trim();
      const electiveSubject = String(
        raw.electiveSubject ?? raw['elective_subject'] ?? raw['Elective Subject'] ?? ''
      ).trim();
      const rawAtt =
        raw.attendancePercent ?? raw['Attendance %'] ?? raw.Attendance ?? raw.attendance;
      const attendancePercent = Number(rawAtt);

      const rowErrors: string[] = [];

      if (!rollNumber) {
        rowErrors.push('Missing roll number');
      } else if (rollNumber.length < ROLL_NUMBER_MIN_LENGTH) {
        rowErrors.push('Roll number is too short.');
      } else if (rollNumber.length > ROLL_NUMBER_MAX_LENGTH) {
        rowErrors.push('Roll number is too long.');
      } else if (!ROLL_NUMBER_PATTERN.test(rollNumber)) {
        rowErrors.push(ROLL_NUMBER_ERROR_MESSAGE);
      } else if (seenRolls.has(rollNumber)) {
        rowErrors.push(`Duplicate roll number (${rollNumber}) in spreadsheet`);
      } else {
        seenRolls.add(rollNumber);
      }

      if (!name) rowErrors.push('Missing student name');
      const matchedClass = className ? classByName.get(className.toLowerCase()) : undefined;
      if (!className) {
        rowErrors.push('Missing class name');
      } else if (!matchedClass) {
        rowErrors.push(`Unknown class "${className}"`);
      }

      if (!semester || !semester.toLowerCase().startsWith('semester')) {
        rowErrors.push('Invalid semester (expected e.g. "Semester III")');
      } else if (matchedClass && !matchedClass.semesters.includes(semester)) {
        rowErrors.push(`${semester} is not a semester of ${matchedClass.name}`);
      } else if (matchedClass) {
        const existingStu = rollNumber ? studentByRoll.get(rollNumber) : undefined;
        const lockedForTarget = Boolean(
          existingStu &&
            existingStu.choicesLocked &&
            existingStu.classId === matchedClass.id &&
            existingStu.semester === semester
        );

        const checkLock = (groupName: string, subjectId: string) => {
          if (!lockedForTarget || !existingStu) return;
          const current = existingStu.electiveChoices?.find(
            (c) => c.electiveGroup.toUpperCase() === groupName.toUpperCase()
          );
          if (current?.subjectId !== subjectId) {
            rowErrors.push(
              'Student has already submitted feedback for this form, so choices cannot be changed'
            );
          }
        };

        if (oeSubject) {
          const oeRes = validateChoiceCell(matchedClass, semester, 'OE', oeSubject);
          if (!oeRes.ok) rowErrors.push(oeRes.error);
          else checkLock(oeRes.electiveGroup, oeRes.subjectId);
        }
        if (electiveSubject) {
          const elRes = validateChoiceCell(matchedClass, semester, 'Elective', electiveSubject);
          if (!elRes.ok) rowErrors.push(elRes.error);
          else checkLock(elRes.electiveGroup, elRes.subjectId);
        }
      }
      if (batchValue.length > 10) rowErrors.push('Batch can be at most 10 characters.');

      if (rawAtt === undefined || rawAtt === '' || Number.isNaN(attendancePercent)) {
        rowErrors.push('Attendance % must be numeric');
      } else if (attendancePercent < 0 || attendancePercent > 100) {
        rowErrors.push(`Attendance ${attendancePercent}% out of 0–100 range`);
      }

      return {
        rowNumber,
        rollNumber: rollNumber || '—',
        name: name || '—',
        className: className || '—',
        semester: semester || '—',
        batch: batchValue || null,
        attendancePercent: Number.isNaN(attendancePercent)
          ? 0
          : Math.round(attendancePercent * 10) / 10,
        ...(oeSubject ? { oeSubject } : {}),
        ...(electiveSubject ? { electiveSubject } : {}),
        valid: rowErrors.length === 0,
        errors: rowErrors,
      };
    });
  }

  async function processFile(file: File) {
    setParseError(null);
    setImportNotice(null);
    setImportWarnings([]);
    setUploadFilename(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) {
        throw new Error('The uploaded workbook has no worksheets.');
      }
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
        defval: '',
      });
      if (rows.length === 0) {
        throw new Error('The uploaded worksheet is empty.');
      }
      setPreviewRows(validateRawRows(rows));
    } catch (err) {
      setPreviewRows(null);
      setParseError(err instanceof Error ? err.message : 'Unable to parse Excel file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  function handleDownloadTemplate() {
    const sampleRows = [
      {
        rollNumber: 'T.24.68',
        name: 'Ishaan Kulkarni',
        className: 'SY B.Sc. Computer Science',
        semester: 'Semester III',
        batch: 'B1',
        attendancePercent: 88,
        oeSubject: '',
        electiveSubject: '',
      },
      {
        rollNumber: '24CS011',
        name: 'Mehek Sharma',
        className: 'SY B.Sc. Computer Science',
        semester: 'Semester III',
        batch: 'B2',
        attendancePercent: 71,
        oeSubject: '',
        electiveSubject: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'StudentsAttendance');
    XLSX.writeFile(wb, 'SIES_Student_Attendance_Template.xlsx');
  }

  function handleDownloadErrorReport() {
    if (!previewRows) return;
    const bad = previewRows.filter((r) => !r.valid);
    const header = 'Row,Roll Number,Name,Class,Semester,Batch,OE Subject,Elective Subject,Attendance %,Errors\n';
    const body = bad
      .map(
        (r) =>
          `${r.rowNumber},"${r.rollNumber}","${r.name}","${r.className}","${r.semester}","${r.batch ?? ''}","${r.oeSubject ?? ''}","${r.electiveSubject ?? ''}",${r.attendancePercent},"${r.errors.join('; ')}"`
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'SIES_Attendance_Import_Errors.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadLoginSheet() {
    if (credentials.length === 0) return;
    const rows = [...credentials]
      .sort(
        (a, b) => a.className.localeCompare(b.className) || a.rollNumber.localeCompare(b.rollNumber)
      )
      .map((credential) => ({
        Name: credential.name,
        'Roll No': credential.rollNumber,
        Class: credential.className,
        Semester: credential.semester,
        Batch: credential.batch ?? '',
        Username: credential.rollNumber,
        'Temporary Password': credential.tempPassword,
        'Attendance %': credential.attendancePercent,
        Eligible:
          credential.minAttendance === null
            ? 'No form yet'
            : credential.attendancePercent >= credential.minAttendance
            ? 'Yes'
            : 'No',
      }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Student Logins');
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `login-sheet-${date}.xlsx`);
  }

  async function handleResetPassword(student: Omit<StudentRecord, 'password'>) {
    setResetError(null);
    setResettingId(student.id);
    try {
      const result = await api.resetStudentPassword(student.id);
      setCopied(false);
      setResetCredential(result);
      await loadStudents();
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Unable to reset the student password.');
    } finally {
      setResettingId(null);
    }
  }

  async function handleCopyPassword() {
    if (!resetCredential) return;
    await navigator.clipboard.writeText(resetCredential.tempPassword);
    setCopied(true);
  }

  function openEditChoices(student: Omit<StudentRecord, 'password'>) {
    setChoiceError(null);
    const initial: Record<string, string> = {};
    for (const ch of student.electiveChoices ?? []) {
      initial[ch.electiveGroup.toUpperCase()] = ch.subjectId;
    }
    setDraftChoices(initial);
    setEditingStudent(student);
  }

  const editingStudentGroups = useMemo(() => {
    if (!editingStudent) return [];
    return electiveGroups.filter(
      (g) => g.classId === editingStudent.classId && g.semester === editingStudent.semester
    );
  }, [electiveGroups, editingStudent]);

  const editingStudentBmsConflict = useMemo(() => {
    if (!editingStudent) return null;
    const candidates: Array<{ electiveGroup: string; subjectName: string }> = [];
    for (const g of editingStudentGroups) {
      const selectedId = draftChoices[g.electiveGroup.toUpperCase()];
      if (!selectedId) continue;
      const sub = g.subjects.find((s) => s.id === selectedId);
      if (sub) candidates.push({ electiveGroup: g.electiveGroup, subjectName: sub.name });
    }
    return findBmsMajorMinorConflict(
      { name: editingStudent.className, course: editingStudent.course },
      candidates
    );
  }, [editingStudent, editingStudentGroups, draftChoices]);

  async function handleSaveChoices() {
    if (!editingStudent) return;
    if (editingStudentBmsConflict) {
      setChoiceError(editingStudentBmsConflict.message);
      return;
    }
    setSavingChoices(true);
    setChoiceError(null);
    try {
      const choices = editingStudentGroups.map((g) => ({
        electiveGroup: g.electiveGroup,
        subjectId: draftChoices[g.electiveGroup.toUpperCase()] || null,
      }));
      await api.saveStudentChoices(editingStudent.id, choices);
      setEditingStudent(null);
      await loadStudents();
    } catch (err) {
      setChoiceError(err instanceof Error ? err.message : 'Unable to save elective choices.');
    } finally {
      setSavingChoices(false);
    }
  }

  async function handleConfirmImport() {
    if (!previewRows) return;
    const validCount = previewRows.filter((r) => r.valid).length;
    if (validCount === 0) return;

    setImporting(true);
    try {
      const { credentials: newCredentials, importedCount, updatedCount, skipped, warnings } =
        await api.importStudentsAttendance(previewRows);
      if (newCredentials.length > 0) {
        setCredentials(newCredentials);
      }
      setImportWarnings(warnings);
      setImportNotice(
        `Import complete: ${importedCount} new student${importedCount === 1 ? '' : 's'} added ` +
          `and ${updatedCount} existing record${updatedCount === 1 ? '' : 's'} updated.` +
          (skipped.length > 0
            ? ` ${skipped.length} row(s) were skipped (row ${skipped[0].rowNumber}: ${skipped[0].errors[0]}).`
            : '')
      );
      setPreviewRows(null);
      setUploadFilename('');
      await loadStudents();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to commit student import.');
    } finally {
      setImporting(false);
    }
  }

  function handleStudentSaved(result: {
    student: Omit<StudentRecord, 'password'>;
    tempPassword?: string;
  }) {
    setStudentFormOpen(false);
    setStudentFormTarget(null);
    if (result.tempPassword) {
      setCopied(false);
      setResetCredential({
        rollNumber: result.student.rollNumber,
        name: result.student.name,
        tempPassword: result.tempPassword,
      });
    }
    void loadStudents();
  }

  function handlePromotionDone(result: StudentPromotionCommitPayload) {
    setPromoteOpen(false);
    const choiceNote =
      result.targetChoiceGroups.length > 0
        ? ` Record new choices for: ${result.targetChoiceGroups.join(', ')}.`
        : '';
    setPromotionNotice(
      `Promoted ${result.promotedCount} student${result.promotedCount === 1 ? '' : 's'} from ` +
        `${result.sourceClassName} (${result.sourceSemester}, ${result.sourceAcademicYear}) to ` +
        `${result.targetClassName} (${result.targetSemester}, ${result.targetAcademicYear}). ` +
        `Old history is archived and attendance is reset to 0%.${choiceNote}`
    );
    void loadStudents();
  }

  const validPreviewCount = previewRows?.filter((r) => r.valid).length ?? 0;
  const invalidPreviewRows = previewRows?.filter((r) => !r.valid) ?? [];

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Students and attendance"
        subtitle="Upload semester attendance spreadsheets with row-level validation before importing."
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              onClick={() => setChoicesUploadOpen(true)}
              disabled={classes.length === 0}
            >
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Upload choices</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPromoteOpen(true)}
              disabled={classes.length === 0}
            >
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              <span>Promote students</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setStudentFormTarget(null);
                setStudentFormOpen(true);
              }}
              disabled={classes.length === 0}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add student</span>
            </Button>
          </div>
        }
      />

      {choicesUploadNotice && (
        <div
          role="status"
          className="rounded-[16px] bg-[#E8F5ED] px-4 py-3.5 text-[#17643A] text-[14px] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{choicesUploadNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss choices upload notice"
            onClick={() => setChoicesUploadNotice(null)}
            className="text-[#17643A]/70 hover:text-[#17643A] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {promotionNotice && (
        <div
          role="status"
          className="rounded-[16px] bg-[#E8F5ED] px-4 py-3.5 text-[#17643A] text-[14px] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{promotionNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss promotion notice"
            onClick={() => setPromotionNotice(null)}
            className="text-[#17643A]/70 hover:text-[#17643A] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Drag-and-drop Excel Upload Panel */}
      <Panel className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <h2
              id="excel-upload-heading"
              className="font-heading text-[18px] font-bold text-[#101A2E] flex items-center gap-2"
            >
              <FileSpreadsheet className="w-5 h-5 text-[#0E6E78]" aria-hidden="true" />
              <span>Excel attendance upload</span>
            </h2>
            <p className="text-[13px] text-[#101A2E]/65 mt-1 leading-relaxed">
              Required columns: rollNumber, name, className, semester, attendancePercent. Optional:
              batch, oeSubject, electiveSubject (blank cells keep saved choices unchanged).
            </p>
          </div>

          <Button variant="secondary" onClick={handleDownloadTemplate} className="shrink-0">
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Template .xlsx</span>
          </Button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`rounded-[16px] border-2 border-dashed p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
            dragging
              ? 'border-[#0E6E78] bg-[#E4F1F2]'
              : 'border-[#101A2E]/[0.14] bg-[#F4F7FA]'
          }`}
        >
          <div className="flex items-center gap-3.5 text-center sm:text-left flex-col sm:flex-row">
            <span className="w-11 h-11 rounded-[12px] bg-white text-[#0E6E78] shadow-panel flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[14px] font-semibold text-[#101A2E]">
                Drop your attendance spreadsheet here, or browse
              </p>
              <p className="text-[12px] text-[#101A2E]/55 mt-0.5">
                Supports .xlsx, .xls, and .csv files
              </p>
            </div>
          </div>

          <label className="min-h-[44px] px-4 rounded-[12px] bg-[#0E6E78] hover:bg-[#0A565E] text-white text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0">
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Upload Excel / CSV</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        {parseError && (
          <div
            role="alert"
            className="rounded-[14px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] text-[14px]"
          >
            {parseError}
          </div>
        )}

        {importNotice && (
          <div
            role="status"
            className="rounded-[14px] bg-[#E8F5ED] px-4 py-3.5 text-[#17643A] text-[14px] flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{importNotice}</span>
          </div>
        )}

        {importWarnings.length > 0 && (
          <div
            role="status"
            className="rounded-[14px] bg-[#F3EEFA] p-4 text-[#5B358D] text-[13px] space-y-2"
          >
            <p className="font-semibold flex items-center gap-2 text-[14px]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Batch warnings ({importWarnings.length})</span>
            </p>
            <ul className="space-y-1 tabular-nums">
              {importWarnings.map((warning) => (
                <li key={`${warning.rowNumber}-${warning.rollNumber}`}>
                  Row {warning.rowNumber} ({warning.rollNumber}): {warning.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {credentials.length > 0 && (
          <div className="rounded-[16px] bg-[#E4F1F2] p-4 text-[#0A565E] space-y-3">
            <p className="text-[14px] font-semibold text-[#101A2E]">
              {credentials.length} new student account{credentials.length === 1 ? '' : 's'} created.
              Download the login sheet now — passwords are shown only once.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="navy" onClick={handleDownloadLoginSheet}>
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Download login sheet (Excel)</span>
              </Button>
              <Button variant="secondary" onClick={() => setCredentials([])}>
                I have saved it
              </Button>
            </div>
          </div>
        )}

        {previewRows && (
          <div className="border-t border-[#101A2E]/[0.07] pt-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-heading text-[17px] font-bold text-[#101A2E]">
                  Import preview: {uploadFilename}
                </h3>
                <p className="text-[13px] text-[#101A2E]/60 mt-0.5 tabular-nums">
                  {previewRows.length} rows scanned ·{' '}
                  <strong className="text-[#17643A]">{validPreviewCount} valid</strong> ·{' '}
                  <strong className="text-[#B42318]">{invalidPreviewRows.length} errors</strong>
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPreviewRows(null)}
                aria-label="Discard upload preview"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Discard</span>
              </Button>
            </div>

            {invalidPreviewRows.length > 0 && (
              <div
                role="region"
                aria-label="Spreadsheet validation error report"
                className="rounded-[14px] bg-[#FEF3F2] p-4 space-y-3 text-[#B42318]"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-semibold text-[14px]">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Error report ({invalidPreviewRows.length} rows excluded)</span>
                  </div>
                  <Button variant="secondary" size="sm" onClick={handleDownloadErrorReport}>
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download error CSV</span>
                  </Button>
                </div>
                <ul className="space-y-1 text-[12px] tabular-nums">
                  {invalidPreviewRows.map((row) => (
                    <li key={row.rowNumber}>
                      Row {row.rowNumber} ({row.rollNumber}): {row.errors.join(' · ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-[16px] border border-[#101A2E]/[0.08] overflow-x-auto max-h-[420px]">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="sticky top-0 bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60 z-10">
                  <tr>
                    <th className="py-3 px-3.5">Row</th>
                    <th className="py-3 px-3.5">Roll no</th>
                    <th className="py-3 px-3.5">Student name</th>
                    <th className="py-3 px-3.5">Class</th>
                    <th className="py-3 px-3.5">Semester</th>
                    <th className="py-3 px-3.5">Batch</th>
                    <th className="py-3 px-3.5">OE / Elective</th>
                    <th className="py-3 px-3.5 text-right">Attendance</th>
                    <th className="py-3 px-3.5">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#101A2E]/[0.06]">
                  {previewRows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={row.valid ? 'bg-white' : 'bg-[#FEF3F2]/60'}
                    >
                      <td className="py-2.5 px-3.5 tabular-nums text-[#101A2E]/60">
                        {row.rowNumber}
                      </td>
                      <td className="py-2.5 px-3.5 font-semibold text-[#101A2E] tabular-nums">
                        {row.rollNumber}
                      </td>
                      <td className="py-2.5 px-3.5 text-[#101A2E]">{row.name}</td>
                      <td className="py-2.5 px-3.5 text-[#101A2E]/75">{row.className}</td>
                      <td className="py-2.5 px-3.5 text-[#101A2E]/75">{row.semester}</td>
                      <td className="py-2.5 px-3.5 tabular-nums text-[#101A2E]/70">
                        {row.batch ?? '—'}
                      </td>
                      <td className="py-2.5 px-3.5 text-[12px] text-[#101A2E]/75">
                        {row.oeSubject || row.electiveSubject ? (
                          <div className="space-y-0.5">
                            {row.oeSubject && <p>OE: {row.oeSubject}</p>}
                            {row.electiveSubject && <p>Elective: {row.electiveSubject}</p>}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums font-semibold">
                        {row.attendancePercent}%
                      </td>
                      <td className="py-2.5 px-3.5">
                        {row.valid ? (
                          <StatusPill tone="green">Valid</StatusPill>
                        ) : (
                          <span className="text-[12px] text-[#B42318] font-medium">
                            {row.errors.join('; ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <Button
                variant="navy"
                size="lg"
                disabled={validPreviewCount === 0 || importing}
                loading={importing}
                loadingLabel="Importing valid rows…"
                onClick={handleConfirmImport}
              >
                Confirm import ({validPreviewCount} valid row{validPreviewCount === 1 ? '' : 's'})
              </Button>
            </div>
          </div>
        )}
      </Panel>

      {/* Missing elective choices notice */}
      {!loading && !error && missingChoiceStudents.length > 0 && (
        <div
          role="status"
          className="rounded-[16px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-[14px]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="tabular-nums">{missingChoiceStudents.length}</strong> student
              {missingChoiceStudents.length === 1 ? ' is' : 's are'} missing an elective or OE choice
              and cannot submit feedback until recorded.
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setChoiceFilter((cur) => (cur === 'MISSING' ? 'ALL' : 'MISSING'))}
          >
            {choiceFilter === 'MISSING' ? 'Show all students' : 'Show missing only'}
          </Button>
        </div>
      )}

      {/* Filter Toolbar */}
      <Panel className="p-3.5 sm:p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#101A2E]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search students by name or roll number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by roll number, name, or elective…"
            className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[14px] text-[#101A2E] placeholder:text-[#101A2E]/45 focus:bg-white focus:border-[#0E6E78] focus:ring-3 focus:ring-[#0E6E78]/14 outline-none transition-all"
          />
        </div>
        <div className="w-full sm:w-52 shrink-0">
          <SelectField
            ariaLabel="Filter students by class"
            value={classFilter}
            onChange={setClassFilter}
            options={[
              { value: 'ALL', label: 'All classes' },
              ...classes.map((c) => ({ value: c.id, label: c.name })),
            ]}
          />
        </div>
        <div className="w-full sm:w-40 shrink-0">
          <SelectField
            ariaLabel="Filter students by batch"
            value={batchFilter}
            onChange={setBatchFilter}
            options={[
              { value: 'ALL', label: 'All batches' },
              { value: 'NONE', label: 'No batch' },
              ...batches.map((b) => ({ value: b, label: `Batch ${b}` })),
            ]}
          />
        </div>
        <div className="w-full sm:w-48 shrink-0">
          <SelectField
            ariaLabel="Filter students by elective choice status"
            value={choiceFilter}
            onChange={(v) => setChoiceFilter(v as 'ALL' | 'MISSING')}
            options={[
              { value: 'ALL', label: 'All choices' },
              { value: 'MISSING', label: `Missing choice (${missingChoiceStudents.length})` },
            ]}
          />
        </div>
      </Panel>

      {loading && <LoadingState label="Loading student attendance roster…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadStudents} />}

      {resetError && (
        <div
          role="alert"
          className="rounded-[14px] bg-[#FEF3F2] px-4 py-3.5 text-[#B42318] text-[14px]"
        >
          {resetError}
        </div>
      )}

      {!loading && !error && filteredStudents.length === 0 && (
        <EmptyState
          title="No students found"
          description="No students match your search criteria or class filter."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setClassFilter('ALL');
            setBatchFilter('ALL');
            setChoiceFilter('ALL');
          }}
        />
      )}

      {!loading && !error && filteredStudents.length > 0 && (
        <Panel className="overflow-hidden">
          {/* Desktop Table with sticky header & inline attendance bars */}
          <div className="hidden md:block overflow-x-auto max-h-[680px]">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="sticky top-0 bg-[#F4F7FA] text-[12px] font-semibold text-[#101A2E]/60 z-10">
                <tr>
                  <th className="py-3 px-5">Roll no</th>
                  <th className="py-3 px-4">Student name</th>
                  <th className="py-3 px-4">Class &amp; semester</th>
                  <th className="py-3 px-4">Batch</th>
                  <th className="py-3 px-4">Choices</th>
                  <th className="py-3 px-4">Attendance</th>
                  <th className="py-3 px-4">Eligibility (75%)</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#101A2E]/[0.06]">
                {filteredStudents.map((stu) => {
                  const eligible = stu.attendancePercent >= 75;
                  const studentGroups = electiveGroups.filter(
                    (g) => g.classId === stu.classId && g.semester === stu.semester
                  );
                  const missing = stu.missingElectiveGroups ?? [];
                  const choices = stu.electiveChoices ?? [];
                  return (
                    <tr key={stu.id} className="hover:bg-[#F7F9FC] transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-[#101A2E] tabular-nums whitespace-nowrap">
                        {stu.rollNumber}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#101A2E]">{stu.name}</td>
                      <td className="py-3.5 px-4">
                        <p className="text-[#101A2E]/85">{stu.className}</p>
                        <p className="text-[12px] text-[#101A2E]/50">{stu.semester}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        {stu.batch ? (
                          <StatusPill tone="purple">{stu.batch}</StatusPill>
                        ) : (
                          <span className="text-[#101A2E]/40">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 max-w-[220px]">
                          {choices.map((c) => (
                            <StatusPill
                              key={`${c.electiveGroup}-${c.subjectId}`}
                              tone={c.subjectType === 'OE' ? 'teal' : 'purple'}
                            >
                              {c.electiveGroup}: {c.subjectCode}
                            </StatusPill>
                          ))}
                          {missing.map((g) => (
                            <StatusPill key={`missing-${g}`} tone="red">
                              Missing {g}
                            </StatusPill>
                          ))}
                          {choices.length === 0 && missing.length === 0 && (
                            <span className="text-[#101A2E]/40">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-[120px]">
                          <div className="flex-1 h-1.5 rounded-full bg-[#EDF1F6] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                eligible ? 'bg-[#0E6E78]' : 'bg-[#B42318]'
                              }`}
                              style={{
                                width: `${Math.min(100, Math.max(0, stu.attendancePercent))}%`,
                              }}
                            />
                          </div>
                          <span className="tabular-nums font-semibold text-[#101A2E] text-[13px] w-11 text-right">
                            {stu.attendancePercent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill tone={eligible ? 'green' : 'red'}>
                          {eligible ? 'Eligible' : 'Below min'}
                        </StatusPill>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setStudentFormTarget(stu);
                              setStudentFormOpen(true);
                            }}
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>
                          {studentGroups.length > 0 && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditChoices(stu)}
                            >
                              {stu.choicesLocked ? (
                                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>Choices</span>
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleResetPassword(stu)}
                            disabled={resettingId === stu.id}
                            loading={resettingId === stu.id}
                            loadingLabel="Resetting…"
                          >
                            <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Reset password</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked rows */}
          <div className="md:hidden divide-y divide-[#101A2E]/[0.06]">
            {filteredStudents.map((stu) => {
              const eligible = stu.attendancePercent >= 75;
              const studentGroups = electiveGroups.filter(
                (g) => g.classId === stu.classId && g.semester === stu.semester
              );
              const missing = stu.missingElectiveGroups ?? [];
              const choices = stu.electiveChoices ?? [];
              return (
                <div key={stu.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold text-[#101A2E] truncate">
                        {stu.name}
                      </p>
                      <p className="text-[12px] text-[#101A2E]/55 tabular-nums mt-0.5">
                        {stu.rollNumber} · {stu.className} · {stu.semester}
                      </p>
                    </div>
                    <StatusPill tone={eligible ? 'green' : 'red'}>
                      {eligible ? 'Eligible' : 'Below min'}
                    </StatusPill>
                  </div>
                  {(choices.length > 0 || missing.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {choices.map((c) => (
                        <StatusPill
                          key={`${c.electiveGroup}-${c.subjectId}`}
                          tone={c.subjectType === 'OE' ? 'teal' : 'purple'}
                        >
                          {c.electiveGroup}: {c.subjectCode}
                        </StatusPill>
                      ))}
                      {missing.map((g) => (
                        <StatusPill key={`missing-${g}`} tone="red">
                          Missing {g}
                        </StatusPill>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-[#EDF1F6] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          eligible ? 'bg-[#0E6E78]' : 'bg-[#B42318]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, stu.attendancePercent))}%` }}
                      />
                    </div>
                    <span className="text-[13px] font-semibold text-[#101A2E] tabular-nums">
                      {stu.attendancePercent}%
                    </span>
                    {stu.batch && <StatusPill tone="purple">{stu.batch}</StatusPill>}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setStudentFormTarget(stu);
                        setStudentFormOpen(true);
                      }}
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                    {studentGroups.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditChoices(stu)}
                      >
                        {stu.choicesLocked ? (
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Choices</span>
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleResetPassword(stu)}
                      disabled={resettingId === stu.id}
                      loading={resettingId === stu.id}
                      loadingLabel="Resetting…"
                    >
                      <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset password</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Temporary Password Sheet */}
      <Sheet
        open={resetCredential !== null}
        onClose={() => {
          setResetCredential(null);
          setCopied(false);
        }}
        title="Temporary password created"
        description={
          resetCredential ? `${resetCredential.name} (${resetCredential.rollNumber})` : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setResetCredential(null);
              setCopied(false);
            }}
          >
            Done
          </Button>
        }
      >
        {resetCredential && (
          <div className="space-y-4">
            <p className="rounded-[14px] bg-[#E4F1F2] p-3.5 text-[13px] font-medium text-[#0A565E]">
              This password is shown only once. Copy and share it securely now.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="student-temp-pw"
                  className="block text-[12px] font-medium text-[#101A2E]/65 mb-1.5"
                >
                  Temporary password
                </label>
                <input
                  id="student-temp-pw"
                  readOnly
                  aria-label="Temporary password"
                  value={resetCredential.tempPassword}
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F4F7FA] border border-[#101A2E]/[0.1] text-[15px] font-semibold text-[#101A2E] tabular-nums"
                />
              </div>
              <Button variant="secondary" onClick={handleCopyPassword}>
                {copied ? (
                  <Check className="w-4 h-4 text-[#17643A]" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </Button>
            </div>
          </div>
        )}
      </Sheet>

      {/* Edit Elective Choices Sheet */}
      <Sheet
        open={editingStudent !== null}
        onClose={() => setEditingStudent(null)}
        title="Elective and OE choices"
        description={
          editingStudent
            ? `${editingStudent.name} (${editingStudent.rollNumber}) · ${editingStudent.className} · ${editingStudent.semester}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingStudent(null)}
              disabled={savingChoices}
            >
              {editingStudent?.choicesLocked ? 'Close' : 'Cancel'}
            </Button>
            {!editingStudent?.choicesLocked && (
              <Button
                variant="primary"
                onClick={handleSaveChoices}
                loading={savingChoices}
                loadingLabel="Saving…"
              >
                Save choices
              </Button>
            )}
          </>
        }
      >
        {editingStudent && (
          <div className="space-y-4">
            {editingStudent.choicesLocked && (
              <div
                role="status"
                className="rounded-[12px] bg-[#F4F7FA] px-3.5 py-2.5 text-[13px] text-[#101A2E]/75 flex items-start gap-2"
              >
                <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  This student has already submitted feedback for this form, so their choices are
                  locked and cannot be changed.
                </span>
              </div>
            )}
            {(choiceError || editingStudentBmsConflict) && (
              <div
                role="alert"
                className="rounded-[12px] bg-[#FEF3F2] px-3.5 py-2.5 text-[13px] text-[#B42318]"
              >
                {editingStudentBmsConflict?.message ?? choiceError}
              </div>
            )}
            {editingStudentGroups.map((group) => (
              <SelectField
                key={`${group.classId}-${group.semester}-${group.electiveGroup}`}
                id={`choice-${group.electiveGroup}`}
                label={`${group.electiveGroup} (${group.subjectType})`}
                placeholder="No choice recorded"
                disabled={Boolean(editingStudent.choicesLocked) || savingChoices}
                value={draftChoices[group.electiveGroup.toUpperCase()] ?? ''}
                onChange={(val) =>
                  setDraftChoices((prev) => ({
                    ...prev,
                    [group.electiveGroup.toUpperCase()]: val,
                  }))
                }
                options={[
                  { value: '', label: 'Not recorded' },
                  ...group.subjects.map((sub) => ({
                    value: sub.id,
                    label: `${sub.code} · ${sub.name}`,
                  })),
                ]}
              />
            ))}
          </div>
        )}
      </Sheet>

      <StudentFormSheet
        open={studentFormOpen}
        student={studentFormTarget}
        classes={classes}
        electiveGroups={electiveGroups}
        onClose={() => {
          setStudentFormOpen(false);
          setStudentFormTarget(null);
        }}
        onSaved={handleStudentSaved}
      />

      <PromoteStudentsSheet
        open={promoteOpen}
        classes={classes}
        onClose={() => setPromoteOpen(false)}
        onPromoted={handlePromotionDone}
      />

      <ChoicesUploadSheet
        open={choicesUploadOpen}
        onClose={() => setChoicesUploadOpen(false)}
        onImported={(result: StudentChoiceImportCommitPayload) => {
          setChoicesUploadOpen(false);
          setChoicesUploadNotice(
            `Updated ${result.updatedCount} student choice${result.updatedCount === 1 ? '' : 's'}` +
              (result.skippedCount > 0
                ? ` (${result.skippedCount} skipped: unchanged, locked, or invalid).`
                : '.')
          );
          void loadStudents();
        }}
      />
    </div>
  );
}
