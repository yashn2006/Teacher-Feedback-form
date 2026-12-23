import type { AcademicClass, ClassLevel } from '../src/types';

export type PromotionType = 'semester' | 'year';

export const NEXT_CLASS_LEVEL: Partial<Record<ClassLevel, ClassLevel>> = {
  FY: 'SY',
  SY: 'TY',
  'PG-I': 'PG-II',
};

export const FINAL_YEAR_LEVELS: ReadonlySet<ClassLevel> = new Set<ClassLevel>(['TY', 'PG-II']);

export function isFinalYearLevel(level: ClassLevel): boolean {
  return FINAL_YEAR_LEVELS.has(level);
}

const ROMAN_ORDER: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
  VII: 7,
  VIII: 8,
};

export function semesterNumber(semester: string): number | null {
  const m = semester.trim().match(/^Semester\s+(VIII|VII|VI|V|IV|III|II|I|\d+)$/i);
  if (!m) return null;
  const token = m[1].toUpperCase();
  if (ROMAN_ORDER[token] !== undefined) return ROMAN_ORDER[token];
  const n = Number(token);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
}

export function sortSemesters(semesters: string[]): string[] {
  return [...semesters].sort((a, b) => {
    const na = semesterNumber(a);
    const nb = semesterNumber(b);
    if (na !== null && nb !== null) return na - nb;
    if (na !== null) return -1;
    if (nb !== null) return 1;
    return a.localeCompare(b);
  });
}

/**
 * Returns the next semester within the same class (I -> II, III -> IV, V -> VI, etc.),
 * or null if the semester is already the final semester of that class.
 */
export function nextSemesterInClass(cls: Pick<AcademicClass, 'semesters'>, currentSemester: string): string | null {
  const ordered = sortSemesters(cls.semesters);
  const idx = ordered.findIndex((s) => s === currentSemester);
  if (idx === -1 || idx + 1 >= ordered.length) return null;
  return ordered[idx + 1];
}

/**
 * Returns true if currentSemester is the second (last) semester of the class's academic year.
 * Works for UG (II, IV, VI) and PG (II, IV) based on the class's ordered semester list.
 */
export function isSecondSemesterOfYear(cls: Pick<AcademicClass, 'semesters'>, currentSemester: string): boolean {
  const ordered = sortSemesters(cls.semesters);
  if (ordered.length < 2) return false;
  return ordered[ordered.length - 1] === currentSemester;
}

export function firstSemesterOfClass(cls: Pick<AcademicClass, 'semesters'>): string | null {
  const ordered = sortSemesters(cls.semesters);
  return ordered[0] ?? null;
}

/** Advances an academic year string like "2026-27" to "2027-28". */
export function nextAcademicYear(academicYear: string): string {
  const m = academicYear.trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return academicYear;
  const start = Number(m[1]) + 1;
  const end = String((start + 1) % 100).padStart(2, '0');
  return `${start}-${end}`;
}
