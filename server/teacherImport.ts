import { z } from 'zod';
import {
  currentAcademicYear,
  DEFAULT_SUBJECT_CREDITS,
  DEFAULT_TEACHER_DESIGNATION,
  generateSubjectCode,
  LEVEL_SEMESTERS,
  normalizeBatch,
  normalizeEmail,
  normalizeKey,
  normalizeSemester,
  normalizeTeachingMode,
  normalizeWhitespace,
  parseClassName,
  splitClassDivision,
  TEACHER_IMPORT_MAX_ROWS,
} from '../shared/teacherImport';
import type {
  ClassLevel,
  TeacherImportCommitPayload,
  TeacherImportEntityStatus,
  TeacherImportPreviewPayload,
  TeacherImportRowResult,
  TeachingMode,
} from '../src/types';
import { db } from './db';
import type { Queryable } from './queries';

const YEAR_RE = /^\d{4}-\d{2}$/;
const emailCheck = z.string().email();

export const teacherImportRequestSchema = z.object({
  rows: z
    .array(z.record(z.string(), z.unknown()))
    .min(1, 'The file has no rows.')
    .max(TEACHER_IMPORT_MAX_ROWS, `Import at most ${TEACHER_IMPORT_MAX_ROWS} rows at a time.`),
});

interface DbTeacher {
  id: string;
  employee_code: string;
  name: string;
  department: string;
  designation: string;
  email: string;
  active: boolean;
}

interface DbClass {
  id: string;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
}

interface DbSubject {
  id: string;
  code: string;
  name: string;
  class_id: string;
  semester: string;
  credits: number;
}

interface DbAssignment {
  id: string;
  subject_id: string;
  teacher_id: string;
  academic_year: string;
  batch: string | null;
  teaching_mode: TeachingMode;
}

interface DbForm {
  id: string;
  class_id: string;
  semester: string;
  academic_year: string;
  status: 'draft' | 'open' | 'closed';
  has_feedback: boolean;
}

interface PlannedTeacher {
  key: string;
  existingId: string | null;
  name: string;
  department: string;
  email: string;
}

interface PlannedClass {
  key: string;
  existingId: string | null;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
}

interface PlannedSubject {
  key: string;
  existingId: string | null;
  classKey: string;
  code: string;
  name: string;
  semester: string;
  credits: number;
}

interface PlannedAssignment {
  key: string;
  subjectKey: string;
  teacherKey: string;
  academicYear: string;
  batch: string | null;
  teachingMode: TeachingMode;
}

interface RawParsedRow {
  rowNumber: number;
  teacherName: string;
  teacherDepartment: string;
  teacherEmail: string;
  normalizedEmail: string;
  className: string;
  semester: string;
  subjectCode: string;
  subjectName: string;
  teachingMode: TeachingMode | null;
  rawTeachingMode: string;
  batch: string | null;
  academicYear: string;
  errors: string[];
  warnings: string[];
  teacherStatus: TeacherImportEntityStatus;
  classStatus: TeacherImportEntityStatus;
  subjectStatus: TeacherImportEntityStatus;
  assignmentStatus: TeacherImportEntityStatus;
  teacherKey: string | null;
  classKey: string | null;
  classCourse: string | null;
  subjectKey: string | null;
}

interface ImportPlan {
  payload: TeacherImportPreviewPayload;
  newTeachers: PlannedTeacher[];
  newClasses: PlannedClass[];
  newSubjects: PlannedSubject[];
  newAssignments: PlannedAssignment[];
}

function fieldString(raw: Record<string, unknown>, key: string): string {
  const val = raw[key];
  return val === undefined || val === null ? '' : String(val);
}

function nameDeptKey(name: string, department: string): string {
  return `${normalizeKey(name)}\0${normalizeKey(department)}`;
}

function pushToMap<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function nextEmployeeCode(taken: Set<string>, startNum: { value: number }): string {
  while (true) {
    const candidate = `SIES-IMP-${String(startNum.value).padStart(4, '0')}`;
    startNum.value += 1;
    if (!taken.has(candidate.toUpperCase())) {
      taken.add(candidate.toUpperCase());
      return candidate;
    }
  }
}

function formWarningMessage(form: DbForm): string | null {
  if (form.status === 'open' && form.has_feedback) {
    return `Class has an open feedback form with submitted feedback for ${form.semester} (${form.academic_year}).`;
  }
  if (form.status === 'open') {
    return `Class has an open feedback form for ${form.semester} (${form.academic_year}).`;
  }
  if (form.has_feedback) {
    return `Class already has submitted feedback for ${form.semester} (${form.academic_year}).`;
  }
  return null;
}

async function planTeacherImport(q: Queryable, rawRows: Array<Record<string, unknown>>): Promise<ImportPlan> {
  const defaultYear = currentAcademicYear();

  const [teachersRes, classesRes, subjectsRes, assignmentsRes, formsRes] = await Promise.all([
    q.query(`select id, employee_code, name, department, designation, email, active from teachers`),
    q.query(`select id, name, level, course, division, semesters from classes`),
    q.query(`select id, code, name, class_id, semester, credits from subjects`),
    q.query(`select id, subject_id, teacher_id, academic_year, batch, teaching_mode from assignments`),
    q.query(
      `select f.id, f.class_id, f.semester, f.academic_year, f.status,
              (exists (select 1 from submissions sub where sub.form_id = f.id)
               or exists (select 1 from responses r where r.form_id = f.id)) as has_feedback
         from forms f`
    ),
  ]);

  const teacherRows = teachersRes.rows as DbTeacher[];
  const classRows = classesRes.rows as DbClass[];
  const subjectRows = subjectsRes.rows as DbSubject[];
  const assignmentRows = assignmentsRes.rows as DbAssignment[];
  const formRows = formsRes.rows as DbForm[];

  // ---------- Index existing DB state
  const dbTeachersByEmail = new Map<string, DbTeacher[]>();
  const dbTeachersByNameDept = new Map<string, DbTeacher[]>();
  for (const t of teacherRows) {
    const email = normalizeEmail(t.email);
    if (email) pushToMap(dbTeachersByEmail, email, t);
    pushToMap(dbTeachersByNameDept, nameDeptKey(t.name, t.department), t);
  }

  const dbClassesByName = new Map<string, DbClass>();
  const dbClassesByBase = new Map<string, DbClass[]>();
  for (const c of classRows) {
    dbClassesByName.set(normalizeKey(c.name), c);
    const { baseName } = splitClassDivision(c.name);
    pushToMap(dbClassesByBase, normalizeKey(baseName), c);
  }

  const dbSubjectsByClassCode = new Map<string, DbSubject>();
  const dbSubjectsByClassSemName = new Map<string, DbSubject[]>();
  const takenCodesByClassKey = new Map<string, Set<string>>();
  for (const s of subjectRows) {
    const classKey = `db:${s.class_id}`;
    dbSubjectsByClassCode.set(`${classKey}\0${s.code.toUpperCase()}`, s);
    pushToMap(dbSubjectsByClassSemName, `${classKey}\0${normalizeKey(s.semester)}\0${normalizeKey(s.name)}`, s);
    let set = takenCodesByClassKey.get(classKey);
    if (!set) {
      set = new Set();
      takenCodesByClassKey.set(classKey, set);
    }
    set.add(s.code.toUpperCase());
  }

  const dbAssignmentsByKey = new Map<string, DbAssignment>();
  for (const a of assignmentRows) {
    const key = `db:${a.subject_id}\0db:${a.teacher_id}\0${a.academic_year}\0${a.batch ?? ''}`;
    dbAssignmentsByKey.set(key, a);
  }

  const dbFormsByClassSemYear = new Map<string, DbForm>();
  for (const f of formRows) {
    dbFormsByClassSemYear.set(`${f.class_id}\0${normalizeKey(f.semester)}\0${f.academic_year}`, f);
  }

  // ---------- Pass 1: Field validation
  const rows: RawParsedRow[] = rawRows.map((raw, index) => {
    const rowNumber = typeof raw.rowNumber === 'number' && Number.isInteger(raw.rowNumber) ? raw.rowNumber : index + 2;
    const teacherName = normalizeWhitespace(fieldString(raw, 'teacherName'));
    const teacherDepartment = normalizeWhitespace(fieldString(raw, 'teacherDepartment'));
    const rawEmail = normalizeWhitespace(fieldString(raw, 'teacherEmail'));
    const normalizedEmail = normalizeEmail(rawEmail);
    const className = normalizeWhitespace(fieldString(raw, 'className'));
    const rawSemester = normalizeWhitespace(fieldString(raw, 'semester'));
    const semester = rawSemester ? normalizeSemester(rawSemester) : '';
    const subjectCode = normalizeWhitespace(fieldString(raw, 'subjectCode')).toUpperCase();
    const subjectName = normalizeWhitespace(fieldString(raw, 'subjectName'));
    const rawTeachingMode = normalizeWhitespace(fieldString(raw, 'teachingMode'));
    const teachingMode = normalizeTeachingMode(rawTeachingMode);
    const rawBatch = normalizeWhitespace(fieldString(raw, 'batch'));
    const batch = normalizeBatch(rawBatch);
    const rawAcademicYear = normalizeWhitespace(fieldString(raw, 'academicYear'));
    const academicYear = rawAcademicYear || defaultYear;

    const errors: string[] = [];
    if (!teacherName || teacherName.length < 2) errors.push('Teacher name is required (at least 2 characters).');
    else if (teacherName.length > 100) errors.push('Teacher name can be at most 100 characters.');

    if (!teacherDepartment || teacherDepartment.length < 2) errors.push('Teacher department is required (at least 2 characters).');
    else if (teacherDepartment.length > 100) errors.push('Teacher department can be at most 100 characters.');

    if (rawEmail) {
      if (rawEmail.length > 150) errors.push('Teacher email can be at most 150 characters.');
      else if (!emailCheck.safeParse(rawEmail).success) errors.push(`Invalid teacher email "${rawEmail}".`);
    }

    if (!className || className.length < 2) errors.push('Class name is required.');
    else if (className.length > 100) errors.push('Class name can be at most 100 characters.');

    if (!semester) errors.push('Semester is required.');
    else if (!/^Semester (I|II|III|IV|V|VI)$/.test(semester)) {
      errors.push(`Invalid semester "${rawSemester}" (expected Semester I through Semester VI).`);
    }

    if (subjectCode.length > 20) errors.push('Subject code can be at most 20 characters.');
    if (!subjectName || subjectName.length < 2) errors.push('Subject name is required (at least 2 characters).');
    else if (subjectName.length > 150) errors.push('Subject name can be at most 150 characters.');

    if (!teachingMode) {
      errors.push(`Invalid teaching mode "${rawTeachingMode}" (expected Lecture, Practical, or Lecture + Practical).`);
    }

    if (batch && batch.length > 10) errors.push('Batch can be at most 10 characters.');

    if (!YEAR_RE.test(academicYear)) {
      errors.push(`Invalid academic year "${rawAcademicYear}" (expected e.g. ${defaultYear}).`);
    }

    return {
      rowNumber,
      teacherName,
      teacherDepartment,
      teacherEmail: rawEmail,
      normalizedEmail,
      className,
      semester,
      subjectCode,
      subjectName,
      teachingMode,
      rawTeachingMode,
      batch,
      academicYear,
      errors,
      warnings: [],
      teacherStatus: 'error',
      classStatus: 'error',
      subjectStatus: 'error',
      assignmentStatus: 'error',
      teacherKey: null,
      classKey: null,
      classCourse: null,
      subjectKey: null,
    };
  });

  // ---------- Pass 2: Pre-group same-person rows within file (Req #2) & resolve teachers (Req #1)
  const fileEmailsByNameDept = new Map<string, Set<string>>();
  for (const row of rows) {
    if (row.errors.length > 0 || !row.normalizedEmail) continue;
    const ndKey = nameDeptKey(row.teacherName, row.teacherDepartment);
    let set = fileEmailsByNameDept.get(ndKey);
    if (!set) {
      set = new Set();
      fileEmailsByNameDept.set(ndKey, set);
    }
    set.add(row.normalizedEmail);
  }

  const plannedTeachers = new Map<string, PlannedTeacher>();
  const plannedTeacherByEmail = new Map<string, PlannedTeacher>();
  const plannedTeacherByNameDept = new Map<string, PlannedTeacher>();
  const seenTeacherKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0) continue;

    const ndKey = nameDeptKey(row.teacherName, row.teacherDepartment);
    const fileEmails = fileEmailsByNameDept.get(ndKey);
    let effectiveEmail = row.normalizedEmail;
    let displayEmail = row.teacherEmail;

    if (!effectiveEmail && fileEmails) {
      if (fileEmails.size === 1) {
        effectiveEmail = [...fileEmails][0];
        displayEmail = effectiveEmail;
        row.teacherEmail = effectiveEmail;
        row.normalizedEmail = effectiveEmail;
      } else if (fileEmails.size > 1) {
        row.errors.push(
          `Ambiguous teacher "${row.teacherName}" (${row.teacherDepartment}): this file lists multiple emails (${[...fileEmails].join(', ')}). Add an email to this row.`
        );
        continue;
      }
    }

    if (effectiveEmail) {
      const emailMatches = dbTeachersByEmail.get(effectiveEmail) ?? [];
      if (emailMatches.length > 1) {
        row.errors.push(`Multiple existing teachers already share email "${effectiveEmail}". Clean up duplicates first.`);
        continue;
      }
      if (emailMatches.length === 1) {
        const existing = emailMatches[0];
        if (!existing.active) {
          row.errors.push(`Teacher "${existing.name}" (${existing.email}) is marked inactive and cannot be assigned.`);
          continue;
        }
        if (
          normalizeKey(existing.name) !== normalizeKey(row.teacherName) ||
          normalizeKey(existing.department) !== normalizeKey(row.teacherDepartment)
        ) {
          row.warnings.push(
            `Matched existing teacher by email: "${existing.name}" (${existing.department}). Existing profile kept unchanged.`
          );
        }
        row.teacherKey = `db:${existing.id}`;
        row.teacherStatus = 'existing';
        seenTeacherKeys.set(row.teacherKey, 'existing');
        continue;
      }

      // Requirement #1: email matches no existing teacher, check if name + department already exists.
      const ndMatches = dbTeachersByNameDept.get(ndKey) ?? [];
      if (ndMatches.length > 0) {
        const existingEmail = ndMatches[0].email ? `"${ndMatches[0].email}"` : 'no email on file';
        row.errors.push(
          `Email "${displayEmail}" matches no teacher, but "${ndMatches[0].name}" already exists in ${ndMatches[0].department} with ${existingEmail}. Will not create a duplicate teacher.`
        );
        continue;
      }

      // Check planned new teachers in this file.
      const plannedByEmail = plannedTeacherByEmail.get(effectiveEmail);
      if (plannedByEmail) {
        if (
          normalizeKey(plannedByEmail.name) !== normalizeKey(row.teacherName) ||
          normalizeKey(plannedByEmail.department) !== normalizeKey(row.teacherDepartment)
        ) {
          row.warnings.push(
            `Grouped with earlier row sharing email "${effectiveEmail}": "${plannedByEmail.name}" (${plannedByEmail.department}).`
          );
        }
        row.teacherKey = plannedByEmail.key;
        row.teacherStatus = 'create';
        continue;
      }

      const plannedByNd = plannedTeacherByNameDept.get(ndKey);
      if (plannedByNd && plannedByNd.email && plannedByNd.email !== effectiveEmail) {
        row.errors.push(
          `Conflicting email for "${row.teacherName}" (${row.teacherDepartment}) in this file: earlier row used "${plannedByNd.email}", this row uses "${effectiveEmail}".`
        );
        continue;
      }

      const key = `new-t:${effectiveEmail}`;
      const planned: PlannedTeacher = {
        key,
        existingId: null,
        name: row.teacherName,
        department: row.teacherDepartment,
        email: effectiveEmail,
      };
      plannedTeachers.set(key, planned);
      plannedTeacherByEmail.set(effectiveEmail, planned);
      plannedTeacherByNameDept.set(ndKey, planned);
      seenTeacherKeys.set(key, 'create');
      row.teacherKey = key;
      row.teacherStatus = 'create';
      continue;
    }

    // Blank email (and no single email inherited from another row for the same person in this file).
    const ndMatches = dbTeachersByNameDept.get(ndKey) ?? [];
    if (ndMatches.length > 1) {
      row.errors.push(
        `Multiple existing teachers named "${row.teacherName}" exist in ${row.teacherDepartment}. Provide teacherEmail to disambiguate.`
      );
      continue;
    }
    if (ndMatches.length === 1) {
      const existing = ndMatches[0];
      if (!existing.active) {
        row.errors.push(`Teacher "${existing.name}" is marked inactive and cannot be assigned.`);
        continue;
      }
      row.teacherKey = `db:${existing.id}`;
      row.teacherStatus = 'existing';
      seenTeacherKeys.set(row.teacherKey, 'existing');
      continue;
    }

    const planned = plannedTeacherByNameDept.get(ndKey);
    if (planned) {
      row.teacherKey = planned.key;
      row.teacherStatus = 'create';
      continue;
    }

    const key = `new-t:nd:${ndKey}`;
    const created: PlannedTeacher = {
      key,
      existingId: null,
      name: row.teacherName,
      department: row.teacherDepartment,
      email: '',
    };
    plannedTeachers.set(key, created);
    plannedTeacherByNameDept.set(ndKey, created);
    seenTeacherKeys.set(key, 'create');
    row.teacherKey = key;
    row.teacherStatus = 'create';
  }

  // ---------- Pass 3: Resolve classes (Req #3)
  const plannedClasses = new Map<string, PlannedClass>();
  const seenClassKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0) continue;

    const { baseName, division: explicitDivision } = splitClassDivision(row.className);
    const baseKey = normalizeKey(baseName);
    const exactMatch = dbClassesByName.get(normalizeKey(row.className));
    const baseMatches = dbClassesByBase.get(baseKey) ?? [];

    let matchedClass: DbClass | null = null;
    if (!explicitDivision && baseMatches.length > 1) {
      const divs = [...new Set(baseMatches.map((c) => c.division))].sort().join(', ');
      row.errors.push(
        `Class "${row.className}" matches multiple divisions (${divs}). Specify a division (e.g. Div ${baseMatches[0].division}).`
      );
      continue;
    } else if (exactMatch) {
      matchedClass = exactMatch;
    } else if (baseMatches.length > 0) {
      const filtered = explicitDivision
        ? baseMatches.filter((c) => c.division.toUpperCase() === explicitDivision.toUpperCase())
        : baseMatches;
      if (filtered.length === 1) {
        matchedClass = filtered[0];
      } else if (filtered.length > 1) {
        row.errors.push(`Class "${row.className}" matches multiple existing classes. Use the exact class name.`);
        continue;
      }
    }

    if (matchedClass) {
      if (!LEVEL_SEMESTERS[matchedClass.level].includes(row.semester)) {
        row.errors.push(
          `${row.semester} does not belong to level ${matchedClass.level} (allowed: ${LEVEL_SEMESTERS[matchedClass.level].join(', ')}).`
        );
        continue;
      }
      if (!matchedClass.semesters.includes(row.semester)) {
        row.errors.push(`${row.semester} is not configured for class "${matchedClass.name}".`);
        continue;
      }
      row.className = matchedClass.name;
      row.classKey = `db:${matchedClass.id}`;
      row.classCourse = matchedClass.course;
      row.classStatus = 'existing';
      seenClassKeys.set(row.classKey, 'existing');
      continue;
    }

    // No existing class matched: parse to create a new class.
    const parsed = parseClassName(row.className);
    if (!parsed) {
      row.errors.push(
        `Cannot determine class level (FY, SY, TY, PG-I, PG-II) and course from "${row.className}".`
      );
      continue;
    }
    if (!LEVEL_SEMESTERS[parsed.level].includes(row.semester)) {
      row.errors.push(
        `${row.semester} does not belong to level ${parsed.level} (allowed: ${LEVEL_SEMESTERS[parsed.level].join(', ')}).`
      );
      continue;
    }

    const newKey = `new-c:${normalizeKey(parsed.name)}`;
    let planned = plannedClasses.get(newKey);
    if (!planned) {
      planned = {
        key: newKey,
        existingId: null,
        name: parsed.name,
        level: parsed.level,
        course: parsed.course,
        division: parsed.division,
        semesters: parsed.semesters,
      };
      plannedClasses.set(newKey, planned);
      seenClassKeys.set(newKey, 'create');
    }
    row.className = planned.name;
    row.classKey = planned.key;
    row.classCourse = planned.course;
    row.classStatus = 'create';
  }

  // ---------- Pass 4: Reserve explicit subject codes first so generated codes never collide
  for (const row of rows) {
    if (row.errors.length > 0 || !row.classKey || !row.subjectCode) continue;
    let set = takenCodesByClassKey.get(row.classKey);
    if (!set) {
      set = new Set();
      takenCodesByClassKey.set(row.classKey, set);
    }
    set.add(row.subjectCode);
  }

  const plannedSubjects = new Map<string, PlannedSubject>();
  const plannedSubjectsByClassCode = new Map<string, PlannedSubject>();
  const plannedSubjectsByClassSemName = new Map<string, PlannedSubject>();
  const seenSubjectKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0 || !row.classKey || !row.classCourse) continue;
    const classKey = row.classKey;
    const semKey = normalizeKey(row.semester);
    const subjNameKey = normalizeKey(row.subjectName);

    if (row.subjectCode) {
      const codeKey = `${classKey}\0${row.subjectCode}`;
      const existing = dbSubjectsByClassCode.get(codeKey);
      if (existing) {
        if (existing.semester !== row.semester) {
          row.errors.push(
            `Subject code "${row.subjectCode}" already exists in "${row.className}" under ${existing.semester} (cannot reuse in ${row.semester}).`
          );
          continue;
        }
        if (normalizeKey(existing.name) !== subjNameKey) {
          row.warnings.push(
            `Matched existing subject "${existing.code}" ("${existing.name}"); existing subject name kept unchanged.`
          );
        }
        row.subjectCode = existing.code;
        row.subjectKey = `db:${existing.id}`;
        row.subjectStatus = 'existing';
        seenSubjectKeys.set(row.subjectKey, 'existing');
        continue;
      }

      const plannedByCode = plannedSubjectsByClassCode.get(codeKey);
      if (plannedByCode) {
        if (plannedByCode.semester !== row.semester) {
          row.errors.push(
            `Subject code "${row.subjectCode}" is used for both ${plannedByCode.semester} and ${row.semester} in "${row.className}".`
          );
          continue;
        }
        if (normalizeKey(plannedByCode.name) !== subjNameKey) {
          row.warnings.push(
            `Grouped with earlier row sharing code "${row.subjectCode}" ("${plannedByCode.name}").`
          );
        }
        row.subjectKey = plannedByCode.key;
        row.subjectStatus = 'create';
        continue;
      }

      const key = `new-s:${classKey}:${row.subjectCode}`;
      const created: PlannedSubject = {
        key,
        existingId: null,
        classKey,
        code: row.subjectCode,
        name: row.subjectName,
        semester: row.semester,
        credits: DEFAULT_SUBJECT_CREDITS,
      };
      plannedSubjects.set(key, created);
      plannedSubjectsByClassCode.set(codeKey, created);
      plannedSubjectsByClassSemName.set(`${classKey}\0${semKey}\0${subjNameKey}`, created);
      seenSubjectKeys.set(key, 'create');
      row.subjectKey = key;
      row.subjectStatus = 'create';
      continue;
    }

    // Blank subjectCode: match by class + semester + normalized subject name
    const nameLookupKey = `${classKey}\0${semKey}\0${subjNameKey}`;
    const existingMatches = dbSubjectsByClassSemName.get(nameLookupKey) ?? [];
    if (existingMatches.length > 1) {
      row.errors.push(
        `Multiple subjects named "${row.subjectName}" exist in "${row.className}" (${row.semester}). Provide subjectCode.`
      );
      continue;
    }
    if (existingMatches.length === 1) {
      const existing = existingMatches[0];
      row.subjectCode = existing.code;
      row.subjectKey = `db:${existing.id}`;
      row.subjectStatus = 'existing';
      seenSubjectKeys.set(row.subjectKey, 'existing');
      continue;
    }

    const plannedByName = plannedSubjectsByClassSemName.get(nameLookupKey);
    if (plannedByName) {
      row.subjectCode = plannedByName.code;
      row.subjectKey = plannedByName.key;
      row.subjectStatus = 'create';
      continue;
    }

    let taken = takenCodesByClassKey.get(classKey);
    if (!taken) {
      taken = new Set();
      takenCodesByClassKey.set(classKey, taken);
    }
    const generatedCode = generateSubjectCode(row.subjectName, row.classCourse, row.semester, taken);
    taken.add(generatedCode);

    const key = `new-s:${classKey}:${generatedCode}`;
    const created: PlannedSubject = {
      key,
      existingId: null,
      classKey,
      code: generatedCode,
      name: row.subjectName,
      semester: row.semester,
      credits: DEFAULT_SUBJECT_CREDITS,
    };
    plannedSubjects.set(key, created);
    plannedSubjectsByClassCode.set(`${classKey}\0${generatedCode}`, created);
    plannedSubjectsByClassSemName.set(nameLookupKey, created);
    seenSubjectKeys.set(key, 'create');
    row.subjectCode = generatedCode;
    row.subjectKey = key;
    row.subjectStatus = 'create';
  }

  // ---------- Pass 5: Resolve assignments & warnings (Req #4 & #5)
  const plannedAssignments = new Map<string, PlannedAssignment>();
  let existingAssignmentsCount = 0;
  let skippedDuplicatesCount = 0;

  for (const row of rows) {
    if (row.errors.length > 0 || !row.subjectKey || !row.teacherKey || !row.teachingMode || !row.classKey) continue;

    const asgKey = `${row.subjectKey}\0${row.teacherKey}\0${row.academicYear}\0${row.batch ?? ''}`;
    const existingAsg = dbAssignmentsByKey.get(asgKey);
    if (existingAsg) {
      row.assignmentStatus = 'existing';
      existingAssignmentsCount += 1;
      if (existingAsg.teaching_mode !== row.teachingMode) {
        row.warnings.push(
          `Existing assignment kept unchanged (${existingAsg.teaching_mode}; file had ${row.teachingMode}).`
        );
      }
      continue;
    }

    const plannedAsg = plannedAssignments.get(asgKey);
    if (plannedAsg) {
      row.assignmentStatus = 'duplicate_in_file';
      skippedDuplicatesCount += 1;
      if (plannedAsg.teachingMode !== row.teachingMode) {
        row.warnings.push(
          `Duplicate assignment in file skipped (kept ${plannedAsg.teachingMode}; this row had ${row.teachingMode}).`
        );
      } else {
        row.warnings.push('Duplicate assignment row in file skipped.');
      }
      continue;
    }

    plannedAssignments.set(asgKey, {
      key: asgKey,
      subjectKey: row.subjectKey,
      teacherKey: row.teacherKey,
      academicYear: row.academicYear,
      batch: row.batch,
      teachingMode: row.teachingMode,
    });
    row.assignmentStatus = 'create';

    // Requirement #5: warn when a new assignment affects a class with an open form or existing feedback.
    if (row.classKey.startsWith('db:')) {
      const classId = row.classKey.slice(3);
      const form = dbFormsByClassSemYear.get(`${classId}\0${normalizeKey(row.semester)}\0${row.academicYear}`);
      if (form) {
        const warning = formWarningMessage(form);
        if (warning) row.warnings.push(warning);
      }
    }
  }

  // ---------- Build summary & row results
  const results: TeacherImportRowResult[] = rows.map((row) => {
    const valid = row.errors.length === 0;
    return {
      rowNumber: row.rowNumber,
      teacherName: row.teacherName,
      teacherDepartment: row.teacherDepartment,
      teacherEmail: row.teacherEmail,
      className: row.className,
      semester: row.semester,
      subjectCode: row.subjectCode,
      subjectName: row.subjectName,
      teachingMode: row.teachingMode ?? row.rawTeachingMode,
      batch: row.batch,
      academicYear: row.academicYear,
      valid,
      errors: row.errors,
      warnings: row.warnings,
      teacherStatus: valid ? row.teacherStatus : 'error',
      classStatus: valid ? row.classStatus : 'error',
      subjectStatus: valid ? row.subjectStatus : 'error',
      assignmentStatus: valid ? row.assignmentStatus : 'error',
    };
  });

  // Count only entities referenced by at least one valid row.
  const activeTeacherKeys = new Set<string>();
  const activeClassKeys = new Set<string>();
  const activeSubjectKeys = new Set<string>();
  for (const row of rows) {
    if (row.errors.length > 0) continue;
    if (row.teacherKey) activeTeacherKeys.add(row.teacherKey);
    if (row.classKey) activeClassKeys.add(row.classKey);
    if (row.subjectKey) activeSubjectKeys.add(row.subjectKey);
  }

  const countEntity = (keys: Set<string>, map: Map<string, 'create' | 'existing'>) => {
    let create = 0;
    let existing = 0;
    for (const k of keys) {
      if (map.get(k) === 'create') create += 1;
      else existing += 1;
    }
    return { create, existing };
  };

  const validRows = results.filter((r) => r.valid).length;
  const errorRows = results.length - validRows;
  const warningCount = results.reduce((sum, r) => sum + r.warnings.length, 0);

  return {
    payload: {
      summary: {
        totalRows: results.length,
        validRows,
        errorRows,
        warningCount,
        teachers: countEntity(activeTeacherKeys, seenTeacherKeys),
        classes: countEntity(activeClassKeys, seenClassKeys),
        subjects: countEntity(activeSubjectKeys, seenSubjectKeys),
        assignments: {
          create: plannedAssignments.size,
          existing: existingAssignmentsCount,
          skippedDuplicates: skippedDuplicatesCount,
        },
      },
      rows: results,
    },
    newTeachers: [...plannedTeachers.values()].filter((t) => activeTeacherKeys.has(t.key)),
    newClasses: [...plannedClasses.values()].filter((c) => activeClassKeys.has(c.key)),
    newSubjects: [...plannedSubjects.values()].filter((s) => activeSubjectKeys.has(s.key)),
    newAssignments: [...plannedAssignments.values()],
  };
}

export async function previewTeacherImport(
  rawRows: Array<Record<string, unknown>>
): Promise<TeacherImportPreviewPayload> {
  const plan = await planTeacherImport(db, rawRows);
  return plan.payload;
}

export async function commitTeacherImport(
  rawRows: Array<Record<string, unknown>>
): Promise<TeacherImportCommitPayload> {
  return db.tx(async (client) => {
    const plan = await planTeacherImport(client, rawRows);

    const teacherIds = new Map<string, string>();
    const classIds = new Map<string, string>();
    const subjectIds = new Map<string, string>();

    let createdTeachers = 0;
    let createdClasses = 0;
    let createdSubjects = 0;
    let createdAssignments = 0;
    let skippedConflicts = 0;

    // 1. Insert new teachers (no login accounts created)
    if (plan.newTeachers.length > 0) {
      const codeRes = await client.query<{ employee_code: string }>(`select employee_code from teachers`);
      const takenCodes = new Set(codeRes.rows.map((r) => String(r.employee_code).toUpperCase()));
      let maxNum = 0;
      for (const code of takenCodes) {
        const match = code.match(/^SIES-IMP-(\d+)$/);
        if (match) maxNum = Math.max(maxNum, Number(match[1]));
      }
      const counter = { value: maxNum + 1 };

      for (const t of plan.newTeachers) {
        const employeeCode = nextEmployeeCode(takenCodes, counter);
        const inserted = await client.query<{ id: string }>(
          `insert into teachers (employee_code, name, department, designation, email, active)
           values ($1, $2, $3, $4, $5, true)
           returning id`,
          [employeeCode, t.name, t.department, DEFAULT_TEACHER_DESIGNATION, t.email]
        );
        teacherIds.set(t.key, inserted.rows[0].id);
        createdTeachers += 1;
      }
    }

    // 2. Insert new classes
    for (const c of plan.newClasses) {
      const inserted = await client.query<{ id: string }>(
        `insert into classes (name, level, course, division, semesters)
         values ($1, $2, $3, $4, $5)
         returning id`,
        [c.name, c.level, c.course, c.division, c.semesters]
      );
      classIds.set(c.key, inserted.rows[0].id);
      createdClasses += 1;
    }

    const resolveClassId = (key: string) => (key.startsWith('db:') ? key.slice(3) : classIds.get(key)!);
    const resolveTeacherId = (key: string) => (key.startsWith('db:') ? key.slice(3) : teacherIds.get(key)!);

    // 3. Insert new subjects
    for (const s of plan.newSubjects) {
      const inserted = await client.query<{ id: string }>(
        `insert into subjects (code, name, class_id, semester, credits)
         values ($1, $2, $3, $4, $5)
         returning id`,
        [s.code, s.name, resolveClassId(s.classKey), s.semester, s.credits]
      );
      subjectIds.set(s.key, inserted.rows[0].id);
      createdSubjects += 1;
    }

    const resolveSubjectId = (key: string) => (key.startsWith('db:') ? key.slice(3) : subjectIds.get(key)!);

    // 4. Insert missing assignments (never replace, update, or remove existing ones)
    for (const a of plan.newAssignments) {
      const inserted = await client.query<{ id: string }>(
        `insert into assignments (subject_id, teacher_id, academic_year, batch, teaching_mode)
         values ($1, $2, $3, $4, $5)
         on conflict (subject_id, teacher_id, academic_year, coalesce(batch, '')) do nothing
         returning id`,
        [resolveSubjectId(a.subjectKey), resolveTeacherId(a.teacherKey), a.academicYear, a.batch, a.teachingMode]
      );
      if (inserted.rows.length > 0) createdAssignments += 1;
      else skippedConflicts += 1;
    }

    const rejected = plan.payload.rows.filter((r) => !r.valid);

    return {
      ...plan.payload,
      created: {
        teachers: createdTeachers,
        classes: createdClasses,
        subjects: createdSubjects,
        assignments: createdAssignments,
      },
      skippedAssignments:
        plan.payload.summary.assignments.existing +
        plan.payload.summary.assignments.skippedDuplicates +
        skippedConflicts,
      rejected,
    };
  });
}
