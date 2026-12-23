import { SUBJECT_TYPES, TEACHING_MODES, type ClassLevel, type SubjectType, type TeachingMode } from '../src/types';

export const TEACHER_IMPORT_MAX_ROWS = 5000;
export const TEACHER_IMPORT_SHEET_NAME = 'TeachersImport';
export const TEACHER_IMPORT_TEMPLATE_URL = '/SIES_Teacher_Import_Template.xlsx';
export const DEFAULT_TEACHER_DESIGNATION = 'Assistant Professor';
export const DEFAULT_SUBJECT_CREDITS = 3;
export const DEFAULT_SUBJECT_TYPE: SubjectType = 'Core';
export const DEFAULT_TEACHING_MODE: TeachingMode = 'Lecture + Practical';

export const TEACHER_EMAIL_DOMAIN = 'sies.edu.in';

export const TEACHER_IMPORT_COLUMNS = [
  'teacherName',
  'teacherDepartment',
  'className',
  'semester',
  'subjectName',
  'subjectType',
  'electiveGroup',
  'teachingMode',
  'batch',
  'academicYear',
] as const;

export const LEVEL_SEMESTERS: Record<ClassLevel, string[]> = {
  FY: ['Semester I', 'Semester II'],
  SY: ['Semester III', 'Semester IV'],
  TY: ['Semester V', 'Semester VI'],
  'PG-I': ['Semester I', 'Semester II'],
  'PG-II': ['Semester III', 'Semester IV'],
};

const SEMESTER_BY_KEY = new Map<string, string>([
  ['1', 'Semester I'],
  ['i', 'Semester I'],
  ['sem1', 'Semester I'],
  ['semi', 'Semester I'],
  ['semester1', 'Semester I'],
  ['semesteri', 'Semester I'],
  ['2', 'Semester II'],
  ['ii', 'Semester II'],
  ['sem2', 'Semester II'],
  ['semii', 'Semester II'],
  ['semester2', 'Semester II'],
  ['semesterii', 'Semester II'],
  ['3', 'Semester III'],
  ['iii', 'Semester III'],
  ['sem3', 'Semester III'],
  ['semiii', 'Semester III'],
  ['semester3', 'Semester III'],
  ['semesteriii', 'Semester III'],
  ['4', 'Semester IV'],
  ['iv', 'Semester IV'],
  ['sem4', 'Semester IV'],
  ['semiv', 'Semester IV'],
  ['semester4', 'Semester IV'],
  ['semesteriv', 'Semester IV'],
  ['5', 'Semester V'],
  ['v', 'Semester V'],
  ['sem5', 'Semester V'],
  ['semv', 'Semester V'],
  ['semester5', 'Semester V'],
  ['semesterv', 'Semester V'],
  ['6', 'Semester VI'],
  ['vi', 'Semester VI'],
  ['sem6', 'Semester VI'],
  ['semvi', 'Semester VI'],
  ['semester6', 'Semester VI'],
  ['semestervi', 'Semester VI'],
]);

const SEMESTER_NUMBER: Record<string, string> = {
  'Semester I': '1',
  'Semester II': '2',
  'Semester III': '3',
  'Semester IV': '4',
  'Semester V': '5',
  'Semester VI': '6',
};

const TEACHING_MODE_BY_KEY = new Map<string, TeachingMode>(
  TEACHING_MODES.map((mode) => [mode.toLowerCase().replace(/\s+/g, ' '), mode])
);

const SUBJECT_TYPE_BY_KEY = new Map<string, SubjectType>([
  ...SUBJECT_TYPES.map((t): [string, SubjectType] => [t.toLowerCase(), t]),
  ['open elective', 'OE'],
  ['openelective', 'OE'],
  ['compulsory', 'Core'],
  ['mandatory', 'Core'],
]);

const HEADER_ALIASES: Record<(typeof TEACHER_IMPORT_COLUMNS)[number], string[]> = {
  teacherName: ['teacherName', 'teacherName*', 'teacher_name', 'Teacher Name', 'Teacher Name*', 'Teacher', 'Faculty Name'],
  teacherDepartment: ['teacherDepartment', 'teacherDepartment*', 'teacher_department', 'Teacher Department', 'Teacher Department*', 'Department'],
  className: ['className', 'className*', 'class_name', 'Class Name', 'Class Name*', 'Class'],
  semester: ['semester', 'semester*', 'Semester', 'Semester*', 'Sem'],
  subjectName: ['subjectName', 'subjectName*', 'subject_name', 'Subject Name', 'Subject Name*', 'Subject'],
  subjectType: ['subjectType', 'subject_type', 'Subject Type', 'Type'],
  electiveGroup: ['electiveGroup', 'elective_group', 'Elective Group', 'choiceGroup', 'choice_group', 'Choice Group'],
  teachingMode: ['teachingMode', 'teaching_mode', 'Teaching Mode', 'Mode'],
  batch: ['batch', 'Batch'],
  academicYear: ['academicYear', 'academic_year', 'Academic Year', 'Year'],
};

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeKey(value: string): string {
  return normalizeWhitespace(value).toLowerCase();
}

export function normalizeEmail(value: string | null | undefined): string {
  return normalizeWhitespace(value ?? '').toLowerCase();
}

export function normalizeBatch(value: string | null | undefined): string | null {
  const cleaned = normalizeWhitespace(value ?? '').toUpperCase();
  return cleaned || null;
}

export function normalizeElectiveGroup(value: string | null | undefined): string | null {
  const cleaned = normalizeWhitespace(value ?? '');
  return cleaned || null;
}

export function normalizeSubjectType(value: string | null | undefined): SubjectType | null {
  const cleaned = normalizeWhitespace(value ?? '');
  if (!cleaned) return DEFAULT_SUBJECT_TYPE;
  return SUBJECT_TYPE_BY_KEY.get(cleaned.toLowerCase()) ?? null;
}

export function normalizeSemester(value: string): string {
  const cleaned = normalizeWhitespace(value);
  const compact = cleaned.toLowerCase().replace(/[\s._-]+/g, '');
  return SEMESTER_BY_KEY.get(compact) ?? cleaned;
}

export function normalizeTeachingMode(value: string | null | undefined): TeachingMode | null {
  const cleaned = normalizeWhitespace(value ?? '');
  if (!cleaned) return DEFAULT_TEACHING_MODE;
  const key = cleaned.toLowerCase().replace(/\s*\+\s*/g, ' + ').replace(/\s+/g, ' ');
  return TEACHING_MODE_BY_KEY.get(key) ?? null;
}

/** June–May academic year in India timezone, e.g. "2026-27". */
export function currentAcademicYear(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const startYear = month >= 6 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export interface ParsedClassName {
  /** Normalized class name preserving original casing/order with collapsed spaces. */
  name: string;
  /** Class name without an explicit trailing division suffix. */
  baseName: string;
  level: ClassLevel;
  course: string;
  explicitDivision: string | null;
  division: string;
  semesters: string[];
}

const EXPLICIT_DIV_RE = /(?:\s*[-–,]?\s*\(\s*div(?:ision)?\.?\s+([A-Za-z0-9]{1,10})\s*\)|\s*[-–,]?\s*\bdiv(?:ision)?\.?\s+([A-Za-z0-9]{1,10})|\s*\(\s*([A-Za-z])\s*\)|\s*[-–]\s*([A-Za-z]))$/i;

/** Removes an explicit trailing division marker such as "Div A", "Division B", "(B)", or "- A". */
export function splitClassDivision(rawClassName: string): { baseName: string; division: string | null } {
  const normalized = normalizeWhitespace(rawClassName);
  const match = normalized.match(EXPLICIT_DIV_RE);
  if (!match) return { baseName: normalized, division: null };
  const division = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').trim().toUpperCase();
  const baseName = normalizeWhitespace(normalized.slice(0, match.index));
  if (!baseName || !division) return { baseName: normalized, division: null };
  return { baseName, division };
}

const LEVEL_PREFIX_PATTERNS: Array<{ pattern: RegExp; level: ClassLevel }> = [
  { pattern: /^pg[\s-]*ii\b/i, level: 'PG-II' },
  { pattern: /^pg[\s-]*2\b/i, level: 'PG-II' },
  { pattern: /^pg[\s-]*i\b/i, level: 'PG-I' },
  { pattern: /^pg[\s-]*1\b/i, level: 'PG-I' },
  { pattern: /^fy\b/i, level: 'FY' },
  { pattern: /^sy\b/i, level: 'SY' },
  { pattern: /^ty\b/i, level: 'TY' },
];

/**
 * Parses a class name into level, course, optional division, and allowed semesters.
 * Returns null if the level or course cannot be determined unambiguously.
 */
export function parseClassName(rawClassName: string): ParsedClassName | null {
  const name = normalizeWhitespace(rawClassName);
  if (!name) return null;
  const { baseName, division: explicitDivision } = splitClassDivision(name);

  let level: ClassLevel | null = null;
  let remainder = '';
  for (const entry of LEVEL_PREFIX_PATTERNS) {
    const match = baseName.match(entry.pattern);
    if (match) {
      level = entry.level;
      remainder = baseName.slice(match[0].length);
      break;
    }
  }
  if (!level) return null;

  const course = normalizeWhitespace(remainder.replace(/^[\s\-–:,]+/, ''));
  if (course.length < 2 || !/[A-Za-z]/.test(course)) return null;

  return {
    name,
    baseName,
    level,
    course,
    explicitDivision,
    division: explicitDivision ?? 'A',
    semesters: LEVEL_SEMESTERS[level],
  };
}

/** Generates a short uppercase subject code (max 20 chars) unique within takenCodes. */
export function generateSubjectCode(
  subjectName: string,
  course: string,
  semester: string,
  takenCodes: ReadonlySet<string>
): string {
  const courseWords = course
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(b|m|sc|ba|com|of|in|and|honors|hons)$/i.test(w));
  const coursePrefix = (
    courseWords.length > 0
      ? courseWords.map((w) => w[0]).join('').slice(0, 3)
      : course.replace(/[^A-Za-z0-9]+/g, '').slice(0, 3) || 'SUB'
  ).toUpperCase();

  const semDigit = SEMESTER_NUMBER[semester] ?? '0';

  const titleWords = subjectName
    .replace(/[^A-Za-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(of|in|and|the|for|to|with|on|a|an)$/i.test(w));
  const titlePart = (
    titleWords.length >= 2
      ? titleWords.map((w) => w[0]).join('').slice(0, 4)
      : (titleWords[0] ?? 'SUB').slice(0, 4)
  ).toUpperCase();

  const base = `${coursePrefix}${semDigit}${titlePart}`.replace(/[^A-Z0-9]/g, '').slice(0, 16) || 'SUB';
  if (!takenCodes.has(base)) return base;

  for (let n = 1; n < 10000; n++) {
    const suffix = String(n).padStart(2, '0');
    const candidate = `${base.slice(0, 20 - suffix.length)}${suffix}`;
    if (!takenCodes.has(candidate)) return candidate;
  }
  return `SUB${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
}

const TEACHER_TITLE_RE = /^(?:dr|prof|professor|mr|mrs|ms|miss|shri|smt|mx)(?:\.|\b)\s*/i;

/**
 * Generates a unique lowercase institutional email (`firstname.lastname@sies.edu.in`).
 * Strips leading titles (e.g. Dr., Prof., Mr., Mrs., Ms.) and appends 2, 3, ... on collisions.
 */
export function generateTeacherEmail(teacherName: string, takenEmails: ReadonlySet<string>): string {
  let cleaned = normalizeWhitespace(teacherName);
  while (TEACHER_TITLE_RE.test(cleaned)) {
    const next = normalizeWhitespace(cleaned.replace(TEACHER_TITLE_RE, ''));
    if (!next) break;
    cleaned = next;
  }

  const tokens = cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .map((part) => part.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);

  const localPart =
    tokens.length >= 2
      ? `${tokens[0]}.${tokens[tokens.length - 1]}`
      : tokens[0] ?? 'teacher';

  const baseEmail = `${localPart}@${TEACHER_EMAIL_DOMAIN}`;
  if (!takenEmails.has(baseEmail)) return baseEmail;

  for (let n = 2; ; n++) {
    const candidate = `${localPart}${n}@${TEACHER_EMAIL_DOMAIN}`;
    if (!takenEmails.has(candidate)) return candidate;
  }
}

/** Prevents spreadsheet formula injection when exporting user-supplied text to CSV/Excel. */
export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

export function extractTeacherImportRow(raw: Record<string, unknown>, rowNumber: number) {
  const pick = (col: (typeof TEACHER_IMPORT_COLUMNS)[number]) => {
    for (const key of HEADER_ALIASES[col]) {
      if (Object.prototype.hasOwnProperty.call(raw, key) && raw[key] !== undefined && raw[key] !== null) {
        return String(raw[key]);
      }
    }
    // Fallback: case-insensitive / space-insensitive header match
    const want = col.toLowerCase();
    for (const [k, v] of Object.entries(raw)) {
      if (v === undefined || v === null) continue;
      if (k.toLowerCase().replace(/[\s_*]+/g, '') === want) return String(v);
    }
    return '';
  };

  return {
    rowNumber,
    teacherName: normalizeWhitespace(pick('teacherName')),
    teacherDepartment: normalizeWhitespace(pick('teacherDepartment')),
    className: normalizeWhitespace(pick('className')),
    semester: normalizeWhitespace(pick('semester')),
    subjectName: normalizeWhitespace(pick('subjectName')),
    subjectType: normalizeWhitespace(pick('subjectType')),
    electiveGroup: normalizeWhitespace(pick('electiveGroup')),
    teachingMode: normalizeWhitespace(pick('teachingMode')),
    batch: normalizeWhitespace(pick('batch')).toUpperCase(),
    academicYear: normalizeWhitespace(pick('academicYear')),
  };
}
