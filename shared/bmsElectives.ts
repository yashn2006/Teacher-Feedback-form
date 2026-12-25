export type BmsArea = 'Finance' | 'Marketing' | 'HR' | 'Operations';
export type BmsRole = 'major' | 'minor';

export interface BmsChoiceCandidate {
  electiveGroup: string;
  subjectName: string;
}

export interface BmsMajorMinorConflict {
  area: BmsArea;
  majorGroup: string;
  majorSubject: string;
  minorGroup: string;
  minorSubject: string;
  message: string;
}

const BMS_CLASS_PATTERN = /\bbms\b/i;

const BMS_AREA_PATTERNS: Array<{ area: BmsArea; pattern: RegExp }> = [
  { area: 'Finance', pattern: /\bfinance\b|\bfinancial\b/i },
  { area: 'Marketing', pattern: /\bmarketing\b/i },
  { area: 'HR', pattern: /\bhr\b|\bhuman\s+resources?\b/i },
  { area: 'Operations', pattern: /\boperations?\b/i },
];

export function isBmsClass(cls: { course?: string | null; name?: string | null }): boolean {
  return BMS_CLASS_PATTERN.test(cls.course ?? '') || BMS_CLASS_PATTERN.test(cls.name ?? '');
}

export function detectBmsRole(electiveGroup: string | null | undefined): BmsRole | null {
  if (!electiveGroup) return null;
  const hasMajor = /\bmajor\b/i.test(electiveGroup);
  const hasMinor = /\bminor\b/i.test(electiveGroup);
  if (hasMajor && !hasMinor) return 'major';
  if (hasMinor && !hasMajor) return 'minor';
  return null;
}

export function detectBmsArea(subjectName: string | null | undefined): BmsArea | null {
  if (!subjectName) return null;
  for (const entry of BMS_AREA_PATTERNS) {
    if (entry.pattern.test(subjectName)) return entry.area;
  }
  return null;
}

/**
 * For BMS classes, stops a student from holding the same specialization area
 * (Finance, Marketing, HR, or Operations) as both Major and Minor.
 */
export function findBmsMajorMinorConflict(
  cls: { course?: string | null; name?: string | null },
  choices: BmsChoiceCandidate[]
): BmsMajorMinorConflict | null {
  if (!isBmsClass(cls)) return null;

  const majors: Array<{ area: BmsArea; electiveGroup: string; subjectName: string }> = [];
  const minors: Array<{ area: BmsArea; electiveGroup: string; subjectName: string }> = [];

  for (const choice of choices) {
    const role = detectBmsRole(choice.electiveGroup);
    if (!role) continue;
    const area = detectBmsArea(choice.subjectName);
    if (!area) continue;
    const item = {
      area,
      electiveGroup: choice.electiveGroup,
      subjectName: choice.subjectName,
    };
    if (role === 'major') majors.push(item);
    else minors.push(item);
  }

  for (const major of majors) {
    const matchingMinor = minors.find((m) => m.area === major.area);
    if (matchingMinor) {
      return {
        area: major.area,
        majorGroup: major.electiveGroup,
        majorSubject: major.subjectName,
        minorGroup: matchingMinor.electiveGroup,
        minorSubject: matchingMinor.subjectName,
        message: `BMS students cannot choose ${major.area} as both Major (${major.subjectName}) and Minor (${matchingMinor.subjectName}).`,
      };
    }
  }

  return null;
}
