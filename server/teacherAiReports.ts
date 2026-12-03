import type { StaffTeacherAiReport, TeacherAiReport, TeacherAiReportContent } from '../src/types';
import { generateTeacherAiReport } from './ai';
import { assertStaffPasswordChanged, type AdminSessionRow } from './auth';
import { db } from './db';
import { HttpError } from './errors';
import { assertCanViewTeacher, getTeacherReport } from './teacherAnalysis';
import { editedTeacherAiReportSchema } from './teacherAiContent';
import { buildTeacherAiInput, hashTeacherAiInput } from './teacherAiInput';

export type TeacherAiPeriod = { academicYear: string; semester: string | null };

interface AiReportRow {
  id: string;
  teacher_id: string;
  academic_year: string;
  semester: string | null;
  scope_course: string | null;
  content: TeacherAiReportContent;
  status: TeacherAiReport['status'];
  include_comments: boolean;
  data_hash: string;
  updated_at: string;
  released_at: Date | null;
}

const reportColumns = `id, teacher_id, academic_year, semester, scope_course, content, status,
  include_comments, data_hash, released_at,
  to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as updated_at`;
const periodPredicate = `academic_year = $2 and coalesce(semester, '') = coalesce($3::text, '')`;

function toReport(row: AiReportRow): TeacherAiReport {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    academicYear: row.academic_year,
    semester: row.semester || null,
    scopeCourse: row.scope_course,
    content: row.content,
    status: row.status,
    releasedAt: row.released_at?.toISOString() ?? null,
  };
}

function toStaffReport(row: AiReportRow, currentHash: string): StaffTeacherAiReport {
  return {
    ...toReport(row),
    includeComments: row.include_comments,
    dataHash: row.data_hash,
    dataChanged: row.data_hash !== currentHash,
    updatedAt: row.updated_at,
  };
}

async function loadScopedSavedReport(user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod) {
  await assertCanViewTeacher(user, teacherId);
  const { rows: [saved] } = await db.query<AiReportRow>(
    `select ${reportColumns} from teacher_ai_reports where teacher_id = $1 and ${periodPredicate}`,
    [teacherId, period.academicYear, period.semester]
  );
  if (saved && user.role === 'hod' && saved.scope_course !== user.course) {
    throw new HttpError(403, 'This period’s interpretation is managed outside your course.', 'AI_REPORT_OUT_OF_SCOPE');
  }
  return saved;
}

async function initialCourseScope(user: AdminSessionRow, teacherId: string) {
  if (user.role === 'hod') return user.course;
  // A single-course teacher's draft can be shared with the HOD, without the college benchmark.
  const { rows } = await db.query<{ course: string }>(
    `select distinct c.course from assignments a
      join subjects s on s.id = a.subject_id join classes c on c.id = s.class_id
     where a.teacher_id = $1 limit 2`, [teacherId]
  );
  return rows.length === 1 ? rows[0].course : null;
}

async function loadAiInput(
  user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod, course: string | null, includeComments: boolean
) {
  const report = await getTeacherReport(user, teacherId, {
    academicYear: period.academicYear,
    semester: period.semester ?? 'ALL',
  }, { course: course ?? undefined, includeComments });
  return buildTeacherAiInput(report, includeComments);
}

function loadSavedAiInput(user: AdminSessionRow, row: AiReportRow) {
  return loadAiInput(user, row.teacher_id, {
    academicYear: row.academic_year, semester: row.semester || null,
  }, row.scope_course, row.include_comments);
}

async function currentDataHash(user: AdminSessionRow, row: AiReportRow) {
  return hashTeacherAiInput(await loadSavedAiInput(user, row));
}

function conflict(): never {
  throw new HttpError(409, 'This interpretation changed while you were working. Reload it and try again.', 'AI_REPORT_CONFLICT');
}

function checkRevision(row: AiReportRow | undefined, expected?: string | null) {
  if (expected !== undefined && (row?.updated_at ?? null) !== expected) conflict();
}

export async function getSavedTeacherAiReport(user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod) {
  const saved = await loadScopedSavedReport(user, teacherId, period);
  return saved ? toStaffReport(saved, await currentDataHash(user, saved)) : null;
}

export async function saveGeneratedTeacherAiReport(
  user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod, includeComments: boolean, expected?: string | null
) {
  const saved = await loadScopedSavedReport(user, teacherId, period);
  checkRevision(saved, expected);
  const course = saved ? saved.scope_course : await initialCourseScope(user, teacherId);
  const input = await loadAiInput(user, teacherId, period, course, includeComments);
  if (input.metrics.rows.length === 0) {
    throw new HttpError(422, 'Not enough responses yet', 'NOT_ENOUGH_RESPONSES');
  }
  const hash = hashTeacherAiInput(input);
  const content = await generateTeacherAiReport(input);
  const latestHash = hashTeacherAiInput(await loadAiInput(user, teacherId, period, course, includeComments));
  const { rows: [written] } = await db.query<AiReportRow>(
    `insert into teacher_ai_reports (teacher_id, academic_year, semester, scope_course, content, include_comments, data_hash, created_by)
     values ($1, $2, $3, $4, $5, $6, $7, $8)
     on conflict (teacher_id, academic_year, coalesce(semester, '')) do update
       set content = excluded.content, include_comments = excluded.include_comments, data_hash = excluded.data_hash,
           status = 'draft', released_at = null, updated_at = clock_timestamp()
     where teacher_ai_reports.updated_at = $9::timestamptz
       and teacher_ai_reports.scope_course is not distinct from excluded.scope_course
     returning ${reportColumns}`,
    [teacherId, period.academicYear, period.semester, course, content, includeComments, hash, user.id, saved?.updated_at ?? null]
  );
  if (!written) conflict();
  return toStaffReport(written, latestHash);
}

async function requireSavedReport(user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod, expected?: string) {
  const saved = await loadScopedSavedReport(user, teacherId, period);
  if (!saved) throw new HttpError(404, 'No saved AI interpretation for this period.', 'AI_REPORT_NOT_FOUND');
  checkRevision(saved, expected);
  return saved;
}

export async function editTeacherAiReport(
  user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod, content: TeacherAiReportContent, expected?: string
) {
  const saved = await requireSavedReport(user, teacherId, period, expected);
  if (saved.status === 'released') {
    throw new HttpError(409, 'Withdraw the interpretation before editing it.', 'AI_REPORT_RELEASED');
  }
  const input = await loadSavedAiInput(user, saved);
  const edited = editedTeacherAiReportSchema(input, saved.content).parse(content);
  const { rows: [written] } = await db.query<AiReportRow>(
    `update teacher_ai_reports set content = $3, updated_at = clock_timestamp()
      where id = $1 and updated_at = $2::timestamptz returning ${reportColumns}`,
    [saved.id, saved.updated_at, edited]
  );
  if (!written) conflict();
  return toStaffReport(written, hashTeacherAiInput(input));
}

export async function setTeacherAiReportStatus(
  user: AdminSessionRow, teacherId: string, period: TeacherAiPeriod, status: TeacherAiReport['status'], expected?: string
) {
  const saved = await requireSavedReport(user, teacherId, period, expected);
  const hash = await currentDataHash(user, saved);
  if (saved.status === status) return toStaffReport(saved, hash);
  const { rows: [written] } = await db.query<AiReportRow>(
    `update teacher_ai_reports set status = $3, updated_at = clock_timestamp(),
         released_at = case when $3 = 'released' then now() else null end
      where id = $1 and updated_at = $2::timestamptz returning ${reportColumns}`,
    [saved.id, saved.updated_at, status]
  );
  if (!written) conflict();
  return toStaffReport(written, hash);
}

export async function getReleasedTeacherAiReport(user: AdminSessionRow, period?: TeacherAiPeriod) {
  if (user.role !== 'teacher' || !user.teacher_id) {
    throw new HttpError(403, 'Only teachers can view their released interpretation here.', 'FORBIDDEN');
  }
  assertStaffPasswordChanged(user);
  const { rows: [released] } = await db.query<AiReportRow>(
    `select ${reportColumns} from teacher_ai_reports where teacher_id = $1 and status = 'released'
       ${period ? `and ${periodPredicate}` : ''}
       order by released_at desc nulls last, id limit 1`,
    period ? [user.teacher_id, period.academicYear, period.semester] : [user.teacher_id]
  );
  return released ? toReport(released) : null;
}
