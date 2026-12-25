import { bandFor } from '../shared/ratingBand';
import {
  QUESTION_CATEGORIES,
  type Teacher,
  type TeacherAnalysisFilters,
  type TeacherAnalysisListItem,
  type TeacherReportPayload,
  type TeacherReportRow,
} from '../src/types';
import {
  addRatings,
  averageRating,
  emptyRatings,
  loadAnalysisComments,
  loadAnalysisRows,
  publishCount,
  ratingDistribution,
  responseRate,
  rowFilter,
  scoreAnalysisRows,
  type AnalysisRow,
  type ScoredRow,
} from './analysisData';
import { assertStaffPasswordChanged, type AdminSessionRow } from './auth';
import { db } from './db';
import { HttpError } from './errors';
import { round2 } from './queries';

type TeacherViewer = AdminSessionRow & { courseTeacherIds: ReadonlySet<string> };
type TeacherProfile = Pick<Teacher, 'id' | 'name' | 'department'>;

async function loadTeacherViewer(user: AdminSessionRow): Promise<TeacherViewer> {
  const courseTeacherIds = new Set<string>();
  if (user.role === 'hod') {
    const scope = rowFilter(user);
    const { rows } = await db.query<{ teacher_id: string }>(
      `select distinct a.teacher_id
         from assignments a join subjects s on s.id = a.subject_id join classes c on c.id = s.class_id
        where ${scope.sql}`,
      scope.params
    );
    for (const { teacher_id } of rows) courseTeacherIds.add(teacher_id);
  }
  return { ...user, courseTeacherIds };
}

export function canViewTeacher(user: TeacherViewer, teacherId: string) {
  if (user.role === 'teacher') return user.teacher_id === teacherId;
  return user.role === 'admin' || (user.role === 'hod' && user.courseTeacherIds.has(teacherId));
}

function meanRowAverage(rows: ScoredRow[]) {
  const averages = rows.flatMap((row) => row.average === null ? [] : [row.average]);
  return averages.length > 0 ? round2(averages.reduce((sum, score) => sum + score, 0) / averages.length) : null;
}

function summarizeTeacherRows(rows: ScoredRow[]) {
  const overallAverage = meanRowAverage(rows);
  return {
    overallAverage,
    band: overallAverage === null ? null : bandFor(overallAverage),
    responseCount: rows.reduce((total, row) => total + row.response_count, 0),
  };
}

export async function listTeacherAnalysis(user: AdminSessionRow, filters: TeacherAnalysisFilters) {
  const [viewer, rows] = await Promise.all([loadTeacherViewer(user), loadAnalysisRows(user, filters)]);
  const { rows: visible } = scoreAnalysisRows(rows);
  const byTeacher = new Map<string, ScoredRow[]>();
  for (const row of visible) {
    const teacherRows = byTeacher.get(row.teacher_id) ?? [];
    teacherRows.push(row);
    byTeacher.set(row.teacher_id, teacherRows);
  }
  const rowCounts = new Map<string, number>();
  for (const row of rows) rowCounts.set(row.teacher_id, (rowCounts.get(row.teacher_id) ?? 0) + 1);

  const teachers: TeacherAnalysisListItem[] = [];
  for (const [id, teacherRows] of byTeacher) {
    if (!canViewTeacher(viewer, id)) continue;
    teachers.push({
      id, name: teacherRows[0].teacher_name, department: teacherRows[0].department,
      ...summarizeTeacherRows(teacherRows),
      hiddenRowCount: rowCounts.get(id)! - teacherRows.length,
    });
  }
  return teachers.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

function toReportRow(row: AnalysisRow, scored: ScoredRow | undefined, includeAssignmentId: boolean): TeacherReportRow {
  const details = {
    ...(includeAssignmentId ? { assignmentId: row.assignment_id } : {}),
    classId: row.class_id,
    className: row.class_name,
    level: row.level,
    course: row.course,
    subjectCode: row.subject_code,
    subjectName: row.subject_name,
    subjectType: row.subject_type,
    electiveGroup: row.elective_group,
    academicYear: row.academic_year,
    semester: row.semester,
    batch: row.batch,
    teachingMode: row.teaching_mode,
  };
  if (!scored) return { ...details, hidden: true };
  const eligibleCount = publishCount(row.eligible_count);
  return {
    ...details, hidden: false,
    average: scored.average === null ? null : round2(scored.average),
    responseCount: row.response_count,
    eligibleCount,
    responseRate: responseRate(row.response_count, eligibleCount),
  };
}

function categoryAverages(rows: ScoredRow[]) {
  const categories = new Map<string, { sum: number; rows: number }>();
  for (const row of rows) {
    for (const [category, ratings] of row.categories) {
      const total = categories.get(category) ?? { sum: 0, rows: 0 };
      total.sum += averageRating(ratings)!;
      total.rows++;
      categories.set(category, total);
    }
  }
  return [...categories].map(([category, total]) => ({ category, average: round2(total.sum / total.rows) }))
    .sort((a, b) => a.category.localeCompare(b.category));
}

function computeTotalMarksOutOf20(categories: Array<{ category: string; average: number }>): number | null {
  const byCategory = new Map(categories.map((entry) => [entry.category, entry.average]));
  let total = 0;
  for (const category of QUESTION_CATEGORIES) {
    const score = byCategory.get(category);
    if (typeof score !== 'number' || !Number.isFinite(score)) return null;
    total += score;
  }
  return round2(total);
}

function teacherTrend(rows: AnalysisRow[]): TeacherReportPayload['trend'] {
  const byPeriod = new Map<string, AnalysisRow[]>();
  for (const row of rows) {
    if (publishCount(row.response_count) === null) continue;
    const key = JSON.stringify([row.academic_year, row.semester]);
    const periodRows = byPeriod.get(key) ?? [];
    periodRows.push(row);
    byPeriod.set(key, periodRows);
  }
  const trend: TeacherReportPayload['trend'] = [];
  for (const periodRows of byPeriod.values()) {
    const average = meanRowAverage(scoreAnalysisRows(periodRows).rows);
    if (average !== null) {
      const { academic_year: academicYear, semester } = periodRows[0];
      trend.push({ academicYear, semester, average });
    }
  }
  return trend.sort((a, b) => a.academicYear.localeCompare(b.academicYear) || a.semester.localeCompare(b.semester));
}

export async function assertCanViewTeacher(user: AdminSessionRow, requestedTeacherId: string) {
  const viewer = await loadTeacherViewer(user);
  if (!canViewTeacher(viewer, requestedTeacherId)) {
    if (user.role === 'teacher') throw new HttpError(404, 'Teacher not found.');
    throw new HttpError(403, 'You cannot view this teacher report.', 'FORBIDDEN');
  }
  assertStaffPasswordChanged(user);
}

export async function getTeacherReport(
  user: AdminSessionRow,
  requestedTeacherId: string,
  filters: TeacherAnalysisFilters,
  options: { course?: string; includeComments?: boolean } = {}
): Promise<TeacherReportPayload> {
  const isTeacher = user.role === 'teacher';
  await assertCanViewTeacher(user, requestedTeacherId);
  // The request ID only checks the URL. A teacher's data scope is always their linked ID.
  const teacherId = isTeacher ? user.teacher_id! : requestedTeacherId;
  const course = user.role === 'hod' ? user.course : user.role === 'admin' ? options.course ?? null : null;
  // An admin can maintain an interpretation limited to the course visible to its HOD.
  const rowUser: AdminSessionRow = user.role === 'admin' && course !== null ? { ...user, role: 'hod', course } : user;

  const [profile, scopedRows] = await Promise.all([
    db.query<TeacherProfile>('select id, name, department from teachers where id = $1', [teacherId]),
    loadAnalysisRows(rowUser, filters, teacherId),
  ]);
  const [teacher] = profile.rows;
  if (!teacher) throw new HttpError(404, 'Teacher not found.');

  const selected = scopedRows.filter((row) => row.in_selected_period);
  const scored = scoreAnalysisRows(selected);
  const teacherRows = scored.rows.filter((row) => row.teacher_id === teacherId);
  const selectedTeacherRows = selected.filter((row) => row.teacher_id === teacherId);
  const byAssignment = new Map(teacherRows.map((row) => [row.assignment_id, row]));
  const summary = summarizeTeacherRows(teacherRows);

  const benchmarks: TeacherReportPayload['benchmarks'] = { class: null, course: null, college: null };
  if (!isTeacher && summary.overallAverage !== null) {
    const classes = new Set(teacherRows.map((row) => row.class_id));
    const courses = new Set(teacherRows.map((row) => row.course));
    // A question can meet the threshold across the college but still be sparse in a narrower cohort.
    benchmarks.class = meanRowAverage(scoreAnalysisRows(selected.filter((row) => classes.has(row.class_id))).rows);
    benchmarks.course = meanRowAverage(scoreAnalysisRows(selected.filter((row) => courses.has(row.course))).rows);
    if (user.role === 'admin' && course === null) benchmarks.college = meanRowAverage(scored.rows);
  }

  const questions = scored.questions.filter((q) => q.teacherId === teacherId)
    .map((q) => ({
      text: q.text,
      category: q.category,
      average: averageRating(q.distribution)!,
      responseCount: q.responseCount,
      classes: [...q.classes].map(([classId, className]) => ({ classId, className }))
        .sort((a, b) => a.className.localeCompare(b.className)),
    }))
    .sort((a, b) => (isTeacher ? 0 : b.average - a.average) || a.category.localeCompare(b.category) || a.text.localeCompare(b.text))
    .map((q) => ({ ...q, average: round2(q.average) }));
  const strengthCount = Math.min(3, Math.ceil(questions.length / 2));
  const improvementCount = Math.min(3, questions.length - strengthCount);

  const distribution = emptyRatings();
  for (const row of teacherRows) addRatings(distribution, row.distribution);
  const comments = options.includeComments === false ? {} : await loadAnalysisComments(teacherRows, user);
  // Offer periods from the teacher's own report history, even if the selected period is empty.
  const filterOptions = isTeacher
    ? {
        academicYears: [...new Set(scopedRows.map((row) => row.academic_year))].sort().reverse(),
        semesters: [...new Set(scopedRows.map((row) => row.semester))].sort(),
      }
    : undefined;

  const categories = categoryAverages(teacherRows);
  return {
    ...teacher,
    ...summary,
    scope: { ...filters, course },
    responseCount: publishCount(summary.responseCount),
    hiddenRowCount: selectedTeacherRows.length - teacherRows.length,
    rows: selectedTeacherRows.map((row) => toReportRow(row, byAssignment.get(row.assignment_id), !isTeacher)),
    categories,
    // Total marks out of 20 is strictly for admin and HOD only. Never send it to teachers.
    ...(isTeacher ? {} : { totalMarksOutOf20: computeTotalMarksOutOf20(categories) }),
    questions,
    strengths: isTeacher ? [] : questions.slice(0, strengthCount),
    improvements: isTeacher ? [] : questions.slice(questions.length - improvementCount).reverse(),
    benchmarks,
    distribution: ratingDistribution(distribution),
    trend: teacherTrend(scopedRows.filter((row) => row.teacher_id === teacherId)),
    comments: comments[teacherId] ?? [],
    ...(filterOptions ? { filterOptions } : {}),
  };
}
