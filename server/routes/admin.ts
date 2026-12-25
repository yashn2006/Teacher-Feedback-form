import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { hashPassword, requireAdmin } from '../auth';
import { db } from '../db';
import { asyncHandler, HttpError, idParam, UUID_RE } from '../errors';
import { loadActiveElectiveGroups, loadForms, loadStudents, round1, type Queryable } from '../queries';
import {
  normalizeRollNumber,
  ROLL_NUMBER_ERROR_MESSAGE,
  ROLL_NUMBER_MAX_LENGTH,
  ROLL_NUMBER_MIN_LENGTH,
  ROLL_NUMBER_PATTERN,
} from '../../shared/rollNumber';
import {
  commitTeacherImport,
  previewTeacherImport,
  teacherImportRequestSchema,
} from '../teacherImport';
import { currentAcademicYear } from '../../shared/teacherImport';
import {
  firstSemesterOfClass,
  isFinalYearLevel,
  isSecondSemesterOfYear,
  NEXT_CLASS_LEVEL,
  nextAcademicYear,
  nextSemesterInClass,
} from '../../shared/studentPromotion';
import { findBmsMajorMinorConflict } from '../../shared/bmsElectives';

export const adminRouter = Router();
adminRouter.use(requireAdmin);

// ---------------------------------------------------------------- helpers

const uuid = z.string().regex(UUID_RE, 'That id is not valid.');
const yearString = z.string().regex(/^\d{4}-\d{2}$/, 'Academic year must look like 2026-27.');
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must look like 2026-11-25.')
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)), 'That is not a real date.');
const LEVELS = ['FY', 'SY', 'TY', 'PG-I', 'PG-II'] as const;
const optionalBatch = z
  .string()
  .trim()
  .toUpperCase()
  .max(10, 'Batch can be at most 10 characters.')
  .nullish()
  .transform((value) => value || null);
const SUBJECT_TYPES = ['Core', 'OE', 'Elective'] as const;
const optionalElectiveGroup = z
  .string()
  .trim()
  .max(50, 'Choice group can be at most 50 characters.')
  .nullish()
  .transform((value) => {
    const cleaned = value?.replace(/\s+/g, ' ').trim() ?? '';
    return cleaned || null;
  });

function validateSubjectTypeAndGroup(
  subjectType: (typeof SUBJECT_TYPES)[number],
  electiveGroup: string | null
) {
  if (subjectType === 'Core' && electiveGroup !== null) {
    throw new HttpError(422, 'Core subjects cannot have a choice group.');
  }
  if (subjectType === 'Elective' && electiveGroup === null) {
    throw new HttpError(
      422,
      'Elective subjects must have a choice group so they are not shown to the whole class by mistake.'
    );
  }
}

async function isSubjectLockedByForm(client: Queryable, classId: string, semester: string): Promise<boolean> {
  const { rows } = await client.query(
    `select exists (
       select 1
         from forms f
        where f.class_id = $1
          and f.semester = $2
          and (
            f.status = 'open'
            or exists (select 1 from submissions sub where sub.form_id = f.id)
            or exists (select 1 from responses r where r.form_id = f.id)
          )
     ) as locked`,
    [classId, semester]
  );
  return Boolean(rows[0]?.locked);
}

async function updateSubjectTypeGroupSafely(
  client: Queryable,
  subjectId: string,
  subjectType: (typeof SUBJECT_TYPES)[number],
  electiveGroup: string | null
) {
  validateSubjectTypeAndGroup(subjectType, electiveGroup);
  const res = await client.query(
    `select id, class_id, semester, subject_type, elective_group from subjects where id = $1 for update`,
    [subjectId]
  );
  if (res.rows.length === 0) throw new HttpError(404, 'Subject not found.');
  const current = res.rows[0];
  const groupChanged = (current.elective_group ?? null) !== electiveGroup;
  const typeChanged = current.subject_type !== subjectType;
  if (!typeChanged && !groupChanged) return current;

  if (await isSubjectLockedByForm(client, current.class_id, current.semester)) {
    throw new HttpError(
      409,
      'This subject’s type or choice group cannot be changed while its feedback form is open or already has feedback.',
      'SUBJECT_LOCKED'
    );
  }
  if (groupChanged) {
    const choiceUse = await client.query(
      `select exists(select 1 from student_subject_choices where subject_id = $1) as used`,
      [subjectId]
    );
    if (choiceUse.rows[0]?.used) {
      throw new HttpError(
        409,
        'Students already have choices recorded for this subject. Clear those choices before changing its choice group.',
        'IN_USE'
      );
    }
  }
  const updated = await client.query(
    `update subjects set subject_type = $2, elective_group = $3 where id = $1 returning *`,
    [subjectId, subjectType, electiveGroup]
  );
  return updated.rows[0];
}

// No lookalike characters: no 0/O, 1/l/I.
const TEMP_PASSWORD_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const TEMP_PASSWORD_LENGTH = 10;

/** A random one-time password. Never log the result. */
function generateTempPassword() {
  let password = '';
  for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
    password += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  }
  return password;
}

/** Generates and hashes passwords in small batches so large uploads stay responsive. */
async function createTempPasswords(rows: Array<{ rollNumber: string }>, batchSize = 10) {
  const generated = new Map<string, { tempPassword: string; hash: string }>();
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (row) => {
        const tempPassword = generateTempPassword();
        return { rollNumber: row.rollNumber, tempPassword, hash: await hashPassword(tempPassword) };
      })
    );
    for (const result of results) generated.set(result.rollNumber, result);
  }
  return generated;
}

/** Turns a foreign-key failure (code 23503) or a RESTRICT violation (code 23001) into a clear message. */
async function withInUseMessage<T>(message: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (err?.code === '23503' || err?.code === '23001') throw new HttpError(409, message, 'IN_USE');
    throw err;
  }
}

/** Turns a duplicate-key failure (code 23505) into a clear message. */
async function withDuplicateMessage<T>(message: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    if (err?.code === '23505') throw new HttpError(409, message, 'DUPLICATE');
    throw err;
  }
}

const classJson = (r: any) => ({
  id: r.id,
  name: r.name,
  level: r.level,
  course: r.course,
  division: r.division,
  semesters: r.semesters,
  active: r.active === undefined || r.active === null ? true : Boolean(r.active),
  minAttendance:
    r.min_attendance === undefined || r.min_attendance === null ? 75 : Number(r.min_attendance),
});
const subjectJson = (r: any) => ({
  id: r.id,
  code: r.code,
  name: r.name,
  classId: r.class_id,
  semester: r.semester,
  credits: r.credits,
  subjectType: r.subject_type,
  electiveGroup: r.elective_group ?? null,
});
const teacherJson = (r: any) => ({
  id: r.id,
  employeeCode: r.employee_code,
  name: r.name,
  department: r.department,
  designation: r.designation,
  email: r.email,
  active: r.active,
});

async function requireClass(id: string, q: Queryable = db) {
  const { rows } = await q.query(`select * from classes where id = $1`, [id]);
  if (rows.length === 0) throw new HttpError(404, 'Selected class was not found.');
  return rows[0];
}

// --------------------------------------------------------------- overview

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const { rows } = await db.query(
      `select (select count(*) from classes)::int                    as total_classes,
              (select count(*) from teachers where active)::int      as total_teachers,
              (select count(*) from students)::int                   as total_students`
    );
    const forms = await loadForms('');
    const eligible = forms.reduce((n, f) => n + f.eligibleCount, 0);
    const submitted = forms.reduce((n, f) => n + f.submittedCount, 0);
    res.json({
      totalClasses: rows[0].total_classes,
      totalTeachers: rows[0].total_teachers,
      totalStudents: rows[0].total_students,
      openFormsCount: forms.filter((form) => form.availability === 'open').length,
      overallResponseRate: eligible > 0 ? round1((submitted / eligible) * 100) : 0,
      recentForms: forms,
    });
  })
);

// ------------------------------------------------------------- comments

const commentModerationSchema = z.object({ hidden: z.boolean() });

adminRouter.patch(
  '/comments/:responseId',
  asyncHandler(async (req, res) => {
    const responseId = idParam(req.params.responseId);
    const { hidden } = commentModerationSchema.parse(req.body);
    const { rows } = await db.query<{ id: string; hidden: boolean }>(
      `update responses set comment_hidden = $2
        where id = $1 and nullif(btrim(comment), '') is not null
        returning id, comment_hidden as hidden`,
      [responseId, hidden]
    );
    if (rows.length === 0) throw new HttpError(404, 'Comment not found.');
    res.json(rows[0]);
  })
);

// ------------------------------------------------------ classes & subjects

adminRouter.get(
  '/classes',
  asyncHandler(async (_req, res) => {
    const classes = await db.query(`select * from classes order by level, name`);
    const subjects = await db.query(`select * from subjects order by code`);
    res.json({ classes: classes.rows.map(classJson), subjects: subjects.rows.map(subjectJson) });
  })
);

const classSchema = z.object({
  name: z.string().trim().min(2).max(100),
  level: z.enum(LEVELS),
  course: z.string().trim().min(2).max(100),
  division: z.string().trim().min(1).max(10).default('A'),
  semesters: z.array(z.string().trim().min(1).max(30)).min(1).max(8),
});

adminRouter.post(
  '/classes',
  asyncHandler(async (req, res) => {
    const body = classSchema.parse(req.body);
    const { rows } = await withDuplicateMessage('A class with that name already exists.', () =>
      db.query(
        `insert into classes (name, level, course, division, semesters)
         values ($1, $2, $3, $4, $5) returning *`,
        [body.name, body.level, body.course, body.division, body.semesters]
      )
    );
    res.status(201).json(classJson(rows[0]));
  })
);

adminRouter.delete(
  '/classes/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const result = await withInUseMessage(
      'This class has students, forms or feedback attached, so it cannot be deleted.',
      () => db.query(`delete from classes where id = $1`, [id])
    );
    if (result.rowCount === 0) throw new HttpError(404, 'Class not found.');
    res.json({ ok: true });
  })
);

const subjectSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(150),
  classId: uuid,
  semester: z.string().trim().min(1).max(30),
  credits: z.number().int().min(0).max(20),
  subjectType: z.enum(SUBJECT_TYPES).default('Core'),
  electiveGroup: optionalElectiveGroup,
});

const subjectUpdateSchema = z.object({
  subjectType: z.enum(SUBJECT_TYPES),
  electiveGroup: optionalElectiveGroup,
});

adminRouter.post(
  '/subjects',
  asyncHandler(async (req, res) => {
    const body = subjectSchema.parse(req.body);
    validateSubjectTypeAndGroup(body.subjectType, body.electiveGroup);
    const cls = await requireClass(body.classId);
    if (!cls.semesters.includes(body.semester)) {
      throw new HttpError(422, `${body.semester} is not one of the semesters of ${cls.name}.`);
    }
    const code = body.code.toUpperCase();
    const { rows } = await withDuplicateMessage(`Subject code ${code} already exists for this class.`, () =>
      db.query(
        `insert into subjects (code, name, class_id, semester, credits, subject_type, elective_group)
         values ($1, $2, $3, $4, $5, $6, $7) returning *`,
        [code, body.name, body.classId, body.semester, body.credits, body.subjectType, body.electiveGroup]
      )
    );
    res.status(201).json(subjectJson(rows[0]));
  })
);

adminRouter.patch(
  '/subjects/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const body = subjectUpdateSchema.parse(req.body);
    const updated = await db.tx((client) =>
      updateSubjectTypeGroupSafely(client, id, body.subjectType, body.electiveGroup)
    );
    res.json(subjectJson(updated));
  })
);

adminRouter.delete(
  '/subjects/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const result = await withInUseMessage(
      'Feedback or student choices already exist for this subject, so it cannot be deleted.',
      () => db.query(`delete from subjects where id = $1`, [id])
    );
    if (result.rowCount === 0) throw new HttpError(404, 'Subject not found.');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------- teachers

adminRouter.get(
  '/teachers',
  asyncHandler(async (_req, res) => {
    const { rows } = await db.query(
      `select t.*, a.email as login_email, a.active as login_active
         from teachers t
         left join admins a on a.teacher_id = t.id
        order by t.name`
    );
    res.json(rows.map((row) => ({
      ...teacherJson(row),
      login: row.login_email === null ? null : { email: row.login_email, active: row.login_active },
    })));
  })
);

const teacherSchema = z.object({
  employeeCode: z.string().trim().min(1).max(30),
  name: z.string().trim().min(2).max(100),
  department: z.string().trim().min(2).max(100),
  designation: z.string().trim().min(2).max(100),
  email: z
    .string()
    .trim()
    .max(150)
    .refine(
      (value) => value === '' || z.string().email().safeParse(value).success,
      'Enter a valid email address.'
    ),
  active: z.boolean().default(true),
});

adminRouter.post(
  '/teachers',
  asyncHandler(async (req, res) => {
    const b = teacherSchema.parse(req.body);
    const { rows } = await withDuplicateMessage('A teacher with that employee code already exists.', () =>
      db.query(
        `insert into teachers (employee_code, name, department, designation, email, active)
         values ($1, $2, $3, $4, $5, $6) returning *`,
        [b.employeeCode, b.name, b.department, b.designation, b.email, b.active]
      )
    );
    res.status(201).json(teacherJson(rows[0]));
  })
);

adminRouter.put(
  '/teachers/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const b = teacherSchema.parse(req.body);
    const { rows } = await withDuplicateMessage('A teacher with that employee code already exists.', () =>
      db.query(
        `update teachers
            set employee_code = $2, name = $3, department = $4, designation = $5, email = $6, active = $7
          where id = $1 returning *`,
        [id, b.employeeCode, b.name, b.department, b.designation, b.email, b.active]
      )
    );
    if (rows.length === 0) throw new HttpError(404, 'Teacher not found.');
    res.json(teacherJson(rows[0]));
  })
);

adminRouter.post(
  '/teachers/import/preview',
  asyncHandler(async (req, res) => {
    const { rows } = teacherImportRequestSchema.parse(req.body);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await previewTeacherImport(rows));
  })
);

adminRouter.post(
  '/teachers/import',
  asyncHandler(async (req, res) => {
    const { rows } = teacherImportRequestSchema.parse(req.body);
    res.setHeader('Cache-Control', 'no-store');
    res.json(await commitTeacherImport(rows));
  })
);

// ------------------------------------------------------- teacher staff logins
// A teacher login is an `admins` row with role = 'teacher' and teacher_id set. It can only
// ever read that one teacher's report. Passwords are generated here and returned exactly
// once; only the hash is stored and the plain password is never logged.

const teacherLoginSchema = z.object({ email: z.string().trim().email('Enter a valid email address.').max(200) });

adminRouter.post(
  '/teachers/:id/create-login',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const { email } = teacherLoginSchema.parse(req.body);
    const tempPassword = generateTempPassword();
    const hash = await hashPassword(tempPassword);
    const { rows: [login] } = await withDuplicateMessage('This teacher already has a login or the email is already in use.', () =>
      db.query<{ email: string }>(
        `insert into admins (email, name, role, designation, teacher_id, password_hash, must_change_password)
         select lower($2), t.name, 'teacher', t.designation, t.id, $3, true from teachers t where t.id = $1
         returning email`,
        [id, email, hash]
      )
    );
    if (!login) throw new HttpError(404, 'Teacher not found.');

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ email: login.email, tempPassword });
  })
);

adminRouter.post(
  '/teachers/:id/reset-login-password',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const tempPassword = generateTempPassword();
    const { rows: [login] } = await db.query<{ email: string }>(
      `update admins
          set password_hash = $2, must_change_password = true, session_version = session_version + 1
        where teacher_id = $1 and role = 'teacher' returning email`,
      [id, await hashPassword(tempPassword)]
    );
    if (!login) throw new HttpError(404, 'Teacher login not found.');

    res.setHeader('Cache-Control', 'no-store');
    res.json({ email: login.email, tempPassword });
  })
);

const teacherLoginStatusSchema = z.object({ active: z.boolean() });

adminRouter.patch(
  '/teachers/:id/login-status',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const { active } = teacherLoginStatusSchema.parse(req.body);
    const { rows: [login] } = await db.query<{ active: boolean }>(
      `update admins
          set active = $2, session_version = session_version + case when active and not $2 then 1 else 0 end
        where teacher_id = $1 and role = 'teacher' returning active`,
      [id, active]
    );
    if (!login) throw new HttpError(404, 'Teacher login not found.');
    res.json(login);
  })
);

// ------------------------------------------------------------- assignments

const assignmentJson = (r: any) => ({
  id: r.id,
  classId: r.class_id,
  semester: r.semester,
  subjectId: r.subject_id,
  teacherId: r.teacher_id,
  academicYear: r.academic_year,
  batch: r.batch,
  teachingMode: r.teaching_mode,
});

const ASSIGNMENT_SELECT = `
  select a.id, s.class_id, s.semester, a.subject_id, a.teacher_id, a.academic_year, a.batch, a.teaching_mode
    from assignments a
    join subjects s on s.id = a.subject_id`;

adminRouter.get(
  '/assignments',
  asyncHandler(async (_req, res) => {
    const [assignments, classes, subjects, teachers] = await Promise.all([
      db.query(`${ASSIGNMENT_SELECT} order by s.code`),
      db.query(`select * from classes order by level, name`),
      db.query(`select * from subjects order by code`),
      db.query(`select * from teachers order by name`),
    ]);
    res.json({
      assignments: assignments.rows.map(assignmentJson),
      classes: classes.rows.map(classJson),
      subjects: subjects.rows.map(subjectJson),
      teachers: teachers.rows.map(teacherJson),
    });
  })
);

const assignmentSchema = z.object({
  classId: uuid,
  semester: z.string().trim().min(1).max(30),
  subjectId: uuid,
  teacherId: uuid,
  academicYear: yearString,
  batch: optionalBatch,
  teachingMode: z.enum(['Lecture', 'Practical', 'Lecture + Practical']).default('Lecture + Practical'),
  /** false (default): this teacher replaces the subject's current teacher. true: adds a second teacher. */
  addAnother: z.boolean().default(false),
  subjectType: z.enum(SUBJECT_TYPES).optional(),
  electiveGroup: optionalElectiveGroup.optional(),
});

adminRouter.post(
  '/assignments',
  asyncHandler(async (req, res) => {
    const b = assignmentSchema.parse(req.body);

    const subject = await db.query(
      `select class_id, semester, subject_type, elective_group from subjects where id = $1`,
      [b.subjectId]
    );
    if (subject.rows.length === 0) throw new HttpError(404, 'Subject not found.');
    if (subject.rows[0].class_id !== b.classId || subject.rows[0].semester !== b.semester) {
      throw new HttpError(422, 'That subject does not belong to the selected class and semester.');
    }
    const teacher = await db.query(`select active from teachers where id = $1`, [b.teacherId]);
    if (teacher.rows.length === 0) throw new HttpError(404, 'Teacher not found.');
    if (!teacher.rows[0].active) throw new HttpError(422, 'That teacher is marked inactive.');

    const id = await db.tx(async (client) => {
      if (b.subjectType !== undefined || b.electiveGroup !== undefined) {
        const nextType = b.subjectType ?? subject.rows[0].subject_type;
        const nextGroup =
          b.electiveGroup !== undefined
            ? b.electiveGroup
            : nextType === 'Core'
            ? null
            : subject.rows[0].elective_group;
        await updateSubjectTypeGroupSafely(client, b.subjectId, nextType, nextGroup);
      }

      const existing = await client.query(
        `select id, teacher_id from assignments
          where subject_id = $1 and academic_year = $2 and batch is not distinct from $3`,
        [b.subjectId, b.academicYear, b.batch]
      );
      const same = existing.rows.find((r) => r.teacher_id === b.teacherId);
      if (same) {
        await client.query(`update assignments set teaching_mode = $2 where id = $1`, [same.id, b.teachingMode]);
        return same.id as string;
      }

      if (!b.addAnother && existing.rows.length > 0) {
        await withInUseMessage(
          'Feedback has already been collected for the current teacher of this subject, so they cannot be replaced. Add the new teacher as an additional teacher instead.',
          () => client.query(
            `delete from assignments
              where subject_id = $1 and academic_year = $2
                and batch is not distinct from $3 and teacher_id <> $4`,
            [b.subjectId, b.academicYear, b.batch, b.teacherId]
          )
        );
      }
      const inserted = await client.query(
        `insert into assignments (subject_id, teacher_id, academic_year, batch, teaching_mode)
         values ($1, $2, $3, $4, $5) returning id`,
        [b.subjectId, b.teacherId, b.academicYear, b.batch, b.teachingMode]
      );
      return inserted.rows[0].id as string;
    });

    const { rows } = await db.query(`${ASSIGNMENT_SELECT} where a.id = $1`, [id]);
    res.status(201).json(assignmentJson(rows[0]));
  })
);

adminRouter.delete(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const result = await withInUseMessage(
      'Feedback has already been collected for this teacher, so the assignment cannot be removed.',
      () => db.query(`delete from assignments where id = $1`, [id])
    );
    if (result.rowCount === 0) throw new HttpError(404, 'Assignment not found.');
    res.json({ ok: true });
  })
);

// ---------------------------------------------------------------- students

adminRouter.get(
  '/students',
  asyncHandler(async (_req, res) => {
    const [students, classes, electiveGroups] = await Promise.all([
      loadStudents(''),
      db.query(`select * from classes order by level, name`),
      loadActiveElectiveGroups(),
    ]);
    res.json({ students, classes: classes.rows.map(classJson), electiveGroups });
  })
);

const studentChoicesSchema = z.object({
  choices: z
    .array(
      z.object({
        electiveGroup: z.string().trim().min(1).max(50),
        subjectId: uuid.nullable(),
      })
    )
    .max(20),
});

async function applyStudentChoices(
  client: Queryable,
  studentId: string,
  classId: string,
  semester: string,
  choices: Array<{ electiveGroup: string; subjectId: string | null }>
) {
  if (choices.length === 0) return;
  const [clsRes, existingChoicesRes, lockedRes, subjectsRes] = await Promise.all([
    client.query(`select name, course from classes where id = $1`, [classId]),
    client.query(
      `select elective_group, subject_id from student_subject_choices
        where student_id = $1 and class_id = $2 and semester = $3`,
      [studentId, classId, semester]
    ),
    client.query(
      `select exists (
         select 1 from submissions sub
         join forms f on f.id = sub.form_id
        where sub.student_id = $1 and f.class_id = $2 and f.semester = $3
       ) as locked`,
      [studentId, classId, semester]
    ),
    client.query(
      `select id, name, elective_group from subjects where class_id = $1 and semester = $2 and elective_group is not null`,
      [classId, semester]
    ),
  ]);

  const cls = clsRes.rows[0] ?? { name: '', course: '' };
  const currentByGroup = new Map<string, string>();
  for (const row of existingChoicesRes.rows) {
    currentByGroup.set(String(row.elective_group).toUpperCase(), String(row.subject_id));
  }
  const subjectsById = new Map<string, { id: string; name: string; electiveGroup: string }>();
  for (const row of subjectsRes.rows) {
    subjectsById.set(String(row.id), {
      id: String(row.id),
      name: String(row.name),
      electiveGroup: String(row.elective_group),
    });
  }

  const hasChange = choices.some((c) => {
    const key = c.electiveGroup.replace(/\s+/g, ' ').trim().toUpperCase();
    return (currentByGroup.get(key) ?? null) !== c.subjectId;
  });
  if (lockedRes.rows[0]?.locked && hasChange) {
    throw new HttpError(
      409,
      'This student has already submitted feedback for this form, so their elective choices cannot be changed.',
      'CHOICES_LOCKED'
    );
  }

  // Validate group membership first and compute the resulting set of choices for BMS rules.
  const resultingByGroup = new Map<string, { electiveGroup: string; subjectName: string }>();
  for (const row of existingChoicesRes.rows) {
    const sub = subjectsById.get(String(row.subject_id));
    if (!sub) continue;
    resultingByGroup.set(String(row.elective_group).toUpperCase(), {
      electiveGroup: sub.electiveGroup,
      subjectName: sub.name,
    });
  }

  for (const choice of choices) {
    const cleanGroup = choice.electiveGroup.replace(/\s+/g, ' ').trim();
    const groupKey = cleanGroup.toUpperCase();
    if (choice.subjectId === null) {
      resultingByGroup.delete(groupKey);
      continue;
    }
    const sub = subjectsById.get(choice.subjectId);
    if (!sub || sub.electiveGroup.toUpperCase() !== groupKey) {
      throw new HttpError(422, `Selected subject does not belong to group "${cleanGroup}" for this student’s class and semester.`);
    }
    resultingByGroup.set(groupKey, { electiveGroup: sub.electiveGroup, subjectName: sub.name });
  }

  const bmsConflict = findBmsMajorMinorConflict(cls, [...resultingByGroup.values()]);
  if (bmsConflict) {
    throw new HttpError(422, bmsConflict.message, 'BMS_MAJOR_MINOR_CONFLICT');
  }

  for (const choice of choices) {
    const cleanGroup = choice.electiveGroup.replace(/\s+/g, ' ').trim();
    const groupKey = cleanGroup.toUpperCase();
    if (choice.subjectId === null) {
      await client.query(
        `delete from student_subject_choices
          where student_id = $1 and class_id = $2 and semester = $3 and upper(elective_group) = $4`,
        [studentId, classId, semester, groupKey]
      );
      continue;
    }
    const sub = subjectsById.get(choice.subjectId)!;
    await client.query(
      `insert into student_subject_choices (student_id, class_id, semester, elective_group, subject_id, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (student_id, class_id, semester, upper(elective_group))
       do update set subject_id = excluded.subject_id, elective_group = excluded.elective_group, updated_at = now()`,
      [studentId, classId, semester, sub.electiveGroup, sub.id]
    );
  }
}

const createStudentSchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .min(ROLL_NUMBER_MIN_LENGTH, 'Roll number is too short.')
    .max(ROLL_NUMBER_MAX_LENGTH, 'Roll number is too long.')
    .regex(ROLL_NUMBER_PATTERN, ROLL_NUMBER_ERROR_MESSAGE)
    .transform(normalizeRollNumber),
  name: z.string().trim().min(2, 'Name is too short.').max(100),
  classId: uuid,
  semester: z.string().trim().min(1, 'Semester is missing.').max(30),
  academicYear: yearString.optional(),
  batch: optionalBatch,
  attendancePercent: z.number().min(0).max(100).default(0),
  choices: studentChoicesSchema.shape.choices.default([]),
});

const updateStudentSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short.').max(100),
  batch: optionalBatch,
  choices: studentChoicesSchema.shape.choices.default([]),
});

adminRouter.post(
  '/students',
  asyncHandler(async (req, res) => {
    const b = createStudentSchema.parse(req.body);
    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);

    const created = await db.tx(async (client) => {
      const cls = await requireClass(b.classId, client);
      if (!cls.semesters.includes(b.semester)) {
        throw new HttpError(422, `${b.semester} is not one of the semesters of ${cls.name}.`);
      }

      let academicYear = b.academicYear;
      if (!academicYear) {
        const latestForm = await client.query(
          `select academic_year from forms where class_id = $1 and semester = $2 order by academic_year desc, created_at desc limit 1`,
          [b.classId, b.semester]
        );
        academicYear = latestForm.rows[0]?.academic_year ?? currentAcademicYear();
      }

      const { rows } = await withDuplicateMessage('A student with that roll number already exists.', () =>
        client.query(
          `insert into students
             (roll_number, name, class_id, semester, academic_year, batch, attendance_percent, attended_classes, total_classes,
              password_hash, must_change_password)
           values ($1, $2, $3, $4, $5, $6, $7, 0, 0, $8, true)
           returning id`,
          [b.rollNumber, b.name, b.classId, b.semester, academicYear, b.batch, b.attendancePercent, passwordHash]
        )
      );
      const studentId = rows[0].id as string;

      await client.query(
        `insert into student_enrollments
           (student_id, academic_year, class_id, semester, batch, attendance_percent, attended_classes, total_classes, status)
         values ($1, $2, $3, $4, $5, $6, 0, 0, 'active')
         on conflict (student_id, academic_year, class_id, semester)
         do update set batch = excluded.batch, attendance_percent = excluded.attendance_percent, updated_at = now()`,
        [studentId, academicYear, b.classId, b.semester, b.batch, b.attendancePercent]
      );

      if (b.choices.length > 0) {
        await applyStudentChoices(client, studentId, b.classId, b.semester, b.choices);
      }

      const [loaded] = await loadStudents('s.id = $1', [studentId], client);
      return loaded;
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ student: created, tempPassword });
  })
);

adminRouter.put(
  '/students/:id',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const b = updateStudentSchema.parse(req.body);

    const updatedStudent = await db.tx(async (client) => {
      const stuRes = await client.query(
        `select id, class_id, semester, academic_year, attendance_percent, attended_classes, total_classes from students where id = $1 for update`,
        [id]
      );
      if (stuRes.rows.length === 0) throw new HttpError(404, 'Student not found.');
      const stu = stuRes.rows[0];

      await applyStudentChoices(client, stu.id, stu.class_id, stu.semester, b.choices);

      await client.query(
        `update students set name = $2, batch = $3, updated_at = now() where id = $1`,
        [stu.id, b.name, b.batch]
      );

      if (stu.academic_year) {
        await client.query(
          `update student_enrollments
              set batch = $5, attendance_percent = $6, attended_classes = $7, total_classes = $8, updated_at = now()
            where student_id = $1 and academic_year = $2 and class_id = $3 and semester = $4 and status = 'active'`,
          [stu.id, stu.academic_year, stu.class_id, stu.semester, b.batch, stu.attendance_percent, stu.attended_classes, stu.total_classes]
        );
      }

      const [loaded] = await loadStudents('s.id = $1', [stu.id], client);
      return loaded;
    });

    res.json(updatedStudent);
  })
);

adminRouter.put(
  '/students/:id/choices',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const { choices } = studentChoicesSchema.parse(req.body);

    const updatedStudent = await db.tx(async (client) => {
      const stuRes = await client.query(
        `select id, class_id, semester from students where id = $1 for update`,
        [id]
      );
      if (stuRes.rows.length === 0) throw new HttpError(404, 'Student not found.');
      const stu = stuRes.rows[0];
      await applyStudentChoices(client, stu.id, stu.class_id, stu.semester, choices);
      const [loaded] = await loadStudents('s.id = $1', [stu.id], client);
      return loaded;
    });

    res.json(updatedStudent);
  })
);

// ------------------------------------------------------ promote students

const promotePreviewSchema = z.object({
  promotionType: z.enum(['semester', 'year']),
  sourceClassId: uuid,
  sourceSemester: z.string().trim().min(1).max(30),
  sourceAcademicYear: yearString.optional(),
  targetClassId: uuid.optional(),
  targetSemester: z.string().trim().min(1).max(30).optional(),
  targetAcademicYear: yearString.optional(),
});

const promoteCommitSchema = promotePreviewSchema.extend({
  studentIds: z.array(uuid).min(1, 'Select at least one student to promote.').max(2000),
  keepBatch: z.boolean().optional(),
});

async function resolvePromotionPlan(
  q: Queryable,
  input: z.infer<typeof promotePreviewSchema>
) {
  const sourceClass = await requireClass(input.sourceClassId, q);
  if (!sourceClass.semesters.includes(input.sourceSemester)) {
    throw new HttpError(422, `${input.sourceSemester} is not one of the semesters of ${sourceClass.name}.`);
  }

  let sourceAcademicYear: string = input.sourceAcademicYear ?? '';
  if (!sourceAcademicYear) {
    const yearRes = await q.query(
      `select academic_year from students
        where class_id = $1 and semester = $2 and academic_year is not null
        order by academic_year desc limit 1`,
      [sourceClass.id, input.sourceSemester]
    );
    if (yearRes.rows[0]?.academic_year) {
      sourceAcademicYear = String(yearRes.rows[0].academic_year);
    } else {
      const formRes = await q.query(
        `select academic_year from forms where class_id = $1 and semester = $2 order by academic_year desc, created_at desc limit 1`,
        [sourceClass.id, input.sourceSemester]
      );
      sourceAcademicYear = String(formRes.rows[0]?.academic_year ?? currentAcademicYear());
    }
  }

  const warnings: string[] = [];
  let blockedReason: string | null = null;
  let blockedCode: string | null = null;
  let isFinalYear = false;
  let targetClass = sourceClass;
  let targetSemester = '';
  let targetAcademicYear = '';
  const keepBatchDefault = input.promotionType === 'semester';

  if (input.promotionType === 'semester') {
    const expectedNext = nextSemesterInClass(sourceClass, input.sourceSemester);
    targetClass = sourceClass;
    targetAcademicYear = input.targetAcademicYear ?? sourceAcademicYear;
    targetSemester = input.targetSemester ?? expectedNext ?? '';

    if (input.targetClassId && input.targetClassId !== sourceClass.id) {
      blockedReason = 'Semester promotion must stay within the same class.';
      blockedCode = 'INVALID_TARGET_CLASS';
    } else if (!expectedNext) {
      blockedReason = `${sourceClass.name} (${input.sourceSemester}) is already the final semester of this class.`;
      blockedCode = 'INVALID_SOURCE_SEMESTER';
    } else if (targetSemester !== expectedNext) {
      blockedReason = `Semester promotion from ${input.sourceSemester} must move to ${expectedNext}.`;
      blockedCode = 'INVALID_TARGET_SEMESTER';
    }
    if (targetAcademicYear !== sourceAcademicYear) {
      warnings.push(`Academic year changes from ${sourceAcademicYear} to ${targetAcademicYear}.`);
    }
  } else {
    isFinalYear = isFinalYearLevel(sourceClass.level);
    targetAcademicYear = input.targetAcademicYear ?? nextAcademicYear(sourceAcademicYear);
    if (input.targetClassId) {
      targetClass = await requireClass(input.targetClassId, q);
    }
    targetSemester = input.targetSemester ?? firstSemesterOfClass(targetClass) ?? '';

    if (isFinalYear) {
      blockedReason = `${sourceClass.name} (${sourceClass.level}) is a final-year class. Final-year students cannot be promoted automatically.`;
      blockedCode = 'FINAL_YEAR';
    } else if (!isSecondSemesterOfYear(sourceClass, input.sourceSemester)) {
      blockedReason = `Year promotion is only allowed from the second semester of ${sourceClass.name}. Promote to the next semester first.`;
      blockedCode = 'INVALID_SOURCE_SEMESTER';
    } else if (!input.targetClassId) {
      blockedReason = 'Select a target class for year promotion.';
      blockedCode = 'INVALID_TARGET_CLASS';
    } else {
      const expectedLevel = NEXT_CLASS_LEVEL[sourceClass.level as keyof typeof NEXT_CLASS_LEVEL];
      const expectedFirstSem = firstSemesterOfClass(targetClass);
      if (targetClass.id === sourceClass.id) {
        blockedReason = 'Year promotion must move students to a different target class.';
        blockedCode = 'INVALID_TARGET_CLASS';
      } else if (targetClass.level !== expectedLevel) {
        blockedReason = `Year promotion from ${sourceClass.level} must move to a ${expectedLevel} class, not ${targetClass.level}.`;
        blockedCode = 'INVALID_TARGET_CLASS';
      } else if (!expectedFirstSem || targetSemester !== expectedFirstSem) {
        blockedReason = `Year promotion into ${targetClass.name} must start at its first semester (${expectedFirstSem ?? 'none configured'}).`;
        blockedCode = 'INVALID_TARGET_SEMESTER';
      }
      if (!blockedReason && targetClass.course !== sourceClass.course) {
        warnings.push(`Target course (${targetClass.course}) differs from source course (${sourceClass.course}).`);
      }
      if (!blockedReason && targetAcademicYear === sourceAcademicYear) {
        warnings.push(`Target academic year (${targetAcademicYear}) is the same as the source academic year.`);
      }
    }
  }

  const targetGroupsRes = await q.query(
    `select distinct elective_group from subjects
      where class_id = $1 and semester = $2 and elective_group is not null
      order by elective_group`,
    [targetClass.id, targetSemester]
  );
  const targetChoiceGroups = targetGroupsRes.rows.map((r) => String(r.elective_group));
  if (targetChoiceGroups.length > 0 && !blockedReason) {
    warnings.push(
      `New choices will be required in ${targetClass.name} (${targetSemester}) for: ${targetChoiceGroups.join(', ')}.`
    );
  }

  return {
    sourceClass,
    sourceAcademicYear,
    targetClass,
    targetSemester,
    targetAcademicYear,
    keepBatchDefault,
    isFinalYear,
    blockedReason,
    blockedCode,
    warnings,
    targetChoiceGroups,
  };
}

adminRouter.post(
  '/students/promote/preview',
  asyncHandler(async (req, res) => {
    const input = promotePreviewSchema.parse(req.body);
    const plan = await resolvePromotionPlan(db, input);

    const studentsRes = await db.query(
      `select s.id,
              s.roll_number,
              s.name,
              s.batch,
              s.attendance_percent,
              coalesce(s.academic_year, $3) as academic_year,
              (select count(*)::int from student_subject_choices ssc
                where ssc.student_id = s.id and ssc.class_id = s.class_id and ssc.semester = s.semester) as choices_count,
              (select count(*)::int from submissions sub
                join forms f on f.id = sub.form_id
                where sub.student_id = s.id and f.class_id = s.class_id and f.semester = s.semester and f.academic_year = coalesce(s.academic_year, $3)) as submissions_count,
              exists (
                select 1 from student_enrollments e
                 where e.student_id = s.id
                   and e.academic_year = $4
                   and e.class_id = $5
                   and e.semester = $6
                   and e.status = 'promoted'
              ) as target_already_promoted
         from students s
        where s.class_id = $1
          and s.semester = $2
          and coalesce(s.academic_year, $3) = $3
        order by s.roll_number`,
      [
        plan.sourceClass.id,
        input.sourceSemester,
        plan.sourceAcademicYear,
        plan.targetAcademicYear,
        plan.targetClass.id,
        plan.targetSemester,
      ]
    );

    const students = studentsRes.rows.map((r) => {
      const flags: string[] = [];
      if (plan.isFinalYear) flags.push('Final year — cannot promote automatically');
      if (r.target_already_promoted) flags.push('Already has a promoted record in target period');
      const eligible = !plan.blockedReason && !r.target_already_promoted;
      return {
        id: String(r.id),
        rollNumber: String(r.roll_number),
        name: String(r.name),
        batch: r.batch ? String(r.batch) : null,
        attendancePercent: Number(r.attendance_percent),
        academicYear: String(r.academic_year),
        choicesCount: Number(r.choices_count),
        submissionsCount: Number(r.submissions_count),
        eligible,
        flags,
        defaultSelected: eligible,
      };
    });

    res.json({
      promotionType: input.promotionType,
      sourceClassId: plan.sourceClass.id,
      sourceClassName: plan.sourceClass.name,
      sourceLevel: plan.sourceClass.level,
      sourceSemester: input.sourceSemester,
      sourceAcademicYear: plan.sourceAcademicYear,
      targetClassId: plan.targetClass.id,
      targetClassName: plan.targetClass.name,
      targetLevel: plan.targetClass.level,
      targetSemester: plan.targetSemester,
      targetAcademicYear: plan.targetAcademicYear,
      keepBatchDefault: plan.keepBatchDefault,
      isFinalYear: plan.isFinalYear,
      blockedReason: plan.blockedReason,
      warnings: plan.warnings,
      targetChoiceGroups: plan.targetChoiceGroups,
      students,
    });
  })
);

adminRouter.post(
  '/students/promote',
  asyncHandler(async (req, res) => {
    const input = promoteCommitSchema.parse(req.body);
    const uniqueStudentIds = [...new Set(input.studentIds)];

    const result = await db.tx(async (client) => {
      const plan = await resolvePromotionPlan(client, input);
      if (plan.blockedReason) {
        throw new HttpError(422, plan.blockedReason, plan.blockedCode ?? 'PROMOTION_BLOCKED');
      }
      const keepBatch = input.keepBatch ?? plan.keepBatchDefault;

      const lockedRes = await client.query(
        `select id, roll_number, class_id, semester, coalesce(academic_year, $2) as academic_year,
                batch, attendance_percent, attended_classes, total_classes
           from students
          where id = any($1::uuid[])
          for update`,
        [uniqueStudentIds, plan.sourceAcademicYear]
      );
      if (lockedRes.rows.length !== uniqueStudentIds.length) {
        throw new HttpError(409, 'One or more selected students could not be found. Please reload and try again.', 'STUDENT_CHANGED');
      }

      for (const stu of lockedRes.rows) {
        if (
          stu.class_id !== plan.sourceClass.id ||
          stu.semester !== input.sourceSemester ||
          stu.academic_year !== plan.sourceAcademicYear
        ) {
          throw new HttpError(
            409,
            `Student ${stu.roll_number} is no longer in ${plan.sourceClass.name} (${input.sourceSemester}, ${plan.sourceAcademicYear}). Please refresh the preview.`,
            'STUDENT_CHANGED'
          );
        }
      }

      const conflictRes = await client.query(
        `select s.roll_number
           from student_enrollments e
           join students s on s.id = e.student_id
          where e.student_id = any($1::uuid[])
            and e.academic_year = $2
            and e.class_id = $3
            and e.semester = $4
            and e.status = 'promoted'
          limit 1`,
        [uniqueStudentIds, plan.targetAcademicYear, plan.targetClass.id, plan.targetSemester]
      );
      if (conflictRes.rows.length > 0) {
        throw new HttpError(
          409,
          `Student ${conflictRes.rows[0].roll_number} already has a promoted record for ${plan.targetClass.name} (${plan.targetSemester}, ${plan.targetAcademicYear}).`,
          'DUPLICATE_ENROLLMENT'
        );
      }

      const adminId = req.admin?.id ?? null;

      // Archive each student's source enrollment. If an 'active' row already exists, mark it 'promoted' and save latest attendance.
      for (const stu of lockedRes.rows) {
        await client.query(
          `insert into student_enrollments (
             student_id, academic_year, class_id, semester, batch,
             attendance_percent, attended_classes, total_classes,
             status, promoted_at, promoted_to_class_id, promoted_to_semester,
             promoted_to_academic_year, promoted_by, updated_at
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, 'promoted', now(), $9, $10, $11, $12, now())
           on conflict (student_id, academic_year, class_id, semester) do update
              set batch = excluded.batch,
                  attendance_percent = excluded.attendance_percent,
                  attended_classes = excluded.attended_classes,
                  total_classes = excluded.total_classes,
                  status = 'promoted',
                  promoted_at = now(),
                  promoted_to_class_id = excluded.promoted_to_class_id,
                  promoted_to_semester = excluded.promoted_to_semester,
                  promoted_to_academic_year = excluded.promoted_to_academic_year,
                  promoted_by = excluded.promoted_by,
                  updated_at = now()`,
          [
            stu.id,
            stu.academic_year,
            stu.class_id,
            stu.semester,
            stu.batch,
            stu.attendance_percent,
            stu.attended_classes,
            stu.total_classes,
            plan.targetClass.id,
            plan.targetSemester,
            plan.targetAcademicYear,
            adminId,
          ]
        );

        const nextBatch = keepBatch ? stu.batch : null;

        await client.query(
          `update students
              set class_id = $2,
                  semester = $3,
                  academic_year = $4,
                  batch = $5,
                  attendance_percent = 0,
                  attended_classes = 0,
                  total_classes = 0,
                  updated_at = now()
            where id = $1`,
          [stu.id, plan.targetClass.id, plan.targetSemester, plan.targetAcademicYear, nextBatch]
        );

        await client.query(
          `insert into student_enrollments (
             student_id, academic_year, class_id, semester, batch,
             attendance_percent, attended_classes, total_classes, status, updated_at
           )
           values ($1, $2, $3, $4, $5, 0, 0, 0, 'active', now())
           on conflict (student_id, academic_year, class_id, semester) do update
              set batch = excluded.batch,
                  attendance_percent = 0,
                  attended_classes = 0,
                  total_classes = 0,
                  status = 'active',
                  updated_at = now()`,
          [stu.id, plan.targetAcademicYear, plan.targetClass.id, plan.targetSemester, nextBatch]
        );
      }

      const logRes = await client.query(
        `insert into student_promotions (
           promotion_type, source_academic_year, source_class_id, source_semester,
           target_academic_year, target_class_id, target_semester, promoted_count, promoted_by
         )
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning id`,
        [
          input.promotionType,
          plan.sourceAcademicYear,
          plan.sourceClass.id,
          input.sourceSemester,
          plan.targetAcademicYear,
          plan.targetClass.id,
          plan.targetSemester,
          lockedRes.rows.length,
          adminId,
        ]
      );

      return {
        promotionId: String(logRes.rows[0].id),
        promotionType: input.promotionType,
        promotedCount: lockedRes.rows.length,
        sourceClassName: plan.sourceClass.name,
        sourceSemester: input.sourceSemester,
        sourceAcademicYear: plan.sourceAcademicYear,
        targetClassName: plan.targetClass.name,
        targetSemester: plan.targetSemester,
        targetAcademicYear: plan.targetAcademicYear,
        targetChoiceGroups: plan.targetChoiceGroups,
      };
    });

    res.json(result);
  })
);

const optionalChoiceCell = z
  .string()
  .trim()
  .max(150)
  .nullish()
  .transform((value) => {
    const cleaned = value?.replace(/\s+/g, ' ').trim() ?? '';
    return cleaned || null;
  });

const importRowSchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .min(ROLL_NUMBER_MIN_LENGTH, 'Roll number is too short.')
    .max(ROLL_NUMBER_MAX_LENGTH, 'Roll number is too long.')
    .regex(ROLL_NUMBER_PATTERN, ROLL_NUMBER_ERROR_MESSAGE)
    .transform(normalizeRollNumber),
  name: z.string().trim().min(2, 'Name is too short.').max(100),
  className: z.string().trim().min(1, 'Class is missing.').max(100),
  semester: z.string().trim().min(1, 'Semester is missing.').max(30),
  batch: optionalBatch,
  attendancePercent: z.number('Attendance must be a number.').min(0).max(100, 'Attendance cannot exceed 100.'),
  attendedClasses: z.number().int().min(0).optional(),
  totalClasses: z.number().int().min(0).optional(),
  oeSubject: optionalChoiceCell,
  electiveSubject: optionalChoiceCell,
});

const importSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1, 'The file has no rows.').max(5000, 'Import at most 5000 rows at a time.'),
});

adminRouter.post(
  '/students/import',
  asyncHandler(async (req, res) => {
    const { rows: rawRows } = importSchema.parse(req.body);

    const [classRowsRes, groupedSubjectsRes] = await Promise.all([
      db.query(`select id, name, semesters from classes`),
      db.query(
        `select id, code, name, class_id, semester, subject_type, elective_group
           from subjects
          where elective_group is not null`
      ),
    ]);
    const classByName = new Map(classRowsRes.rows.map((c) => [String(c.name).toLowerCase(), c]));

    // Index grouped subjects by (class_id, semester, subject_type) -> distinct group key -> subjects
    const groupsByClassSemType = new Map<string, Map<string, Array<{ id: string; code: string; name: string; electiveGroup: string }>>>();
    for (const s of groupedSubjectsRes.rows) {
      const key = `${s.class_id}\0${s.semester}\0${s.subject_type}`;
      let gmap = groupsByClassSemType.get(key);
      if (!gmap) {
        gmap = new Map();
        groupsByClassSemType.set(key, gmap);
      }
      const gkey = String(s.elective_group).toUpperCase();
      const list = gmap.get(gkey) ?? [];
      list.push({ id: String(s.id), code: String(s.code), name: String(s.name), electiveGroup: String(s.elective_group) });
      gmap.set(gkey, list);
    }

    const resolveChoiceCell = (
      classId: string,
      className: string,
      semester: string,
      type: 'OE' | 'Elective',
      rawValue: string
    ): { ok: true; electiveGroup: string; subjectId: string; subjectName: string } | { ok: false; error: string } => {
      const gmap = groupsByClassSemType.get(`${classId}\0${semester}\0${type}`);
      if (!gmap || gmap.size === 0) {
        return { ok: false, error: `No grouped ${type} subject exists for ${className} (${semester}).` };
      }
      if (gmap.size > 1) {
        const names = [...gmap.values()].map((list) => list[0].electiveGroup).sort().join(', ');
        return {
          ok: false,
          error: `${className} (${semester}) has more than one ${type} choice group (${names}). Edit this student’s choices manually per group.`,
        };
      }
      const [subjects] = [...gmap.values()];
      const needle = rawValue.replace(/\s+/g, ' ').trim().toLowerCase();
      const matches = subjects.filter(
        (s) => s.code.toLowerCase() === needle || s.name.replace(/\s+/g, ' ').trim().toLowerCase() === needle
      );
      if (matches.length === 0) {
        return {
          ok: false,
          error: `${type} subject "${rawValue}" was not found in group "${subjects[0].electiveGroup}" for ${className} (${semester}).`,
        };
      }
      if (matches.length > 1) {
        return {
          ok: false,
          error: `${type} subject "${rawValue}" matches multiple subjects in "${subjects[0].electiveGroup}". Use the subject code instead.`,
        };
      }
      return {
        ok: true,
        electiveGroup: matches[0].electiveGroup,
        subjectId: matches[0].id,
        subjectName: matches[0].name,
      };
    };

    const skipped: Array<{ rowNumber: number; errors: string[] }> = [];
    const valid = new Map<string, any>(); // roll number -> row (last one wins)

    rawRows.forEach((raw, index) => {
      const rowNumber = typeof raw.rowNumber === 'number' ? raw.rowNumber : index + 1;
      const parsed = importRowSchema.safeParse(raw);
      const errors: string[] = parsed.success ? [] : parsed.error.issues.map((i) => i.message);

      if (parsed.success) {
        const r = parsed.data;
        const cls = classByName.get(r.className.toLowerCase());
        const resolvedChoices: Array<{ electiveGroup: string; subjectId: string; subjectName: string }> = [];

        if (!cls) errors.push(`Class "${r.className}" does not exist.`);
        else if (!cls.semesters.includes(r.semester)) {
          errors.push(`${r.semester} is not a semester of ${cls.name}.`);
        } else {
          if (r.oeSubject) {
            const resOe = resolveChoiceCell(cls.id, cls.name, r.semester, 'OE', r.oeSubject);
            if (!resOe.ok) errors.push(resOe.error);
            else resolvedChoices.push({ electiveGroup: resOe.electiveGroup, subjectId: resOe.subjectId, subjectName: resOe.subjectName });
          }
          if (r.electiveSubject) {
            const resEl = resolveChoiceCell(cls.id, cls.name, r.semester, 'Elective', r.electiveSubject);
            if (!resEl.ok) errors.push(resEl.error);
            else resolvedChoices.push({ electiveGroup: resEl.electiveGroup, subjectId: resEl.subjectId, subjectName: resEl.subjectName });
          }
          if (resolvedChoices.length > 0) {
            const conflict = findBmsMajorMinorConflict(cls, resolvedChoices);
            if (conflict) errors.push(conflict.message);
          }
        }
        const total = r.totalClasses ?? 150;
        const attended = r.attendedClasses ?? Math.round((r.attendancePercent / 100) * total);
        if (attended > total) errors.push('Attended classes cannot exceed total classes.');

        if (errors.length === 0) {
          valid.set(r.rollNumber, {
            rowNumber,
            rollNumber: r.rollNumber,
            name: r.name,
            classId: cls!.id,
            className: cls!.name,
            course: cls!.course,
            semester: r.semester,
            batch: r.batch,
            percent: r.attendancePercent,
            attended,
            total,
            resolvedChoices,
          });
        }
      }
      if (errors.length > 0) skipped.push({ rowNumber, errors });
    });

    let updatedCount = 0;
    const warnings: Array<{ rowNumber: number; rollNumber: string; message: string }> = [];
    const credentials: Array<{
      rollNumber: string;
      name: string;
      className: string;
      semester: string;
      batch: string | null;
      attendancePercent: number;
      tempPassword: string;
      minAttendance: number | null;
    }> = [];

    if (valid.size > 0) {
      let list = [...valid.values()];
      const existingRes = await db.query(
        `select s.id,
                s.roll_number,
                s.class_id,
                s.semester,
                exists (
                  select 1 from submissions sub
                  join forms f on f.id = sub.form_id
                 where sub.student_id = s.id and f.class_id = s.class_id and f.semester = s.semester
                ) as choices_locked
           from students s
          where s.roll_number = any($1::text[])`,
        [list.map((r) => r.rollNumber)]
      );
      const existingByRoll = new Map<string, { id: string; classId: string; semester: string; choicesLocked: boolean }>(
        existingRes.rows.map((r) => [
          String(r.roll_number),
          { id: String(r.id), classId: String(r.class_id), semester: String(r.semester), choicesLocked: Boolean(r.choices_locked) },
        ])
      );

      // Block changing choices for submitted students AND stop BMS Major/Minor conflicts against existing saved choices.
      const existingWithChoicesIds = [...existingByRoll.values()].map((s) => s.id);
      const existingChoicesByStudentGroup = new Map<string, string>();
      const existingChoiceObjectsByStudent = new Map<string, Array<{ electiveGroup: string; subjectName: string }>>();
      if (existingWithChoicesIds.length > 0) {
        const chRes = await db.query(
          `select ssc.student_id, ssc.class_id, ssc.semester, ssc.elective_group, ssc.subject_id, sub.name as subject_name
             from student_subject_choices ssc
             join subjects sub on sub.id = ssc.subject_id
            where ssc.student_id = any($1::uuid[])`,
          [existingWithChoicesIds]
        );
        for (const ch of chRes.rows) {
          existingChoicesByStudentGroup.set(
            `${ch.student_id}\0${ch.class_id}\0${ch.semester}\0${String(ch.elective_group).toUpperCase()}`,
            String(ch.subject_id)
          );
          const sKey = `${ch.student_id}\0${ch.class_id}\0${ch.semester}`;
          const existingList = existingChoiceObjectsByStudent.get(sKey) ?? [];
          existingList.push({
            electiveGroup: String(ch.elective_group),
            subjectName: String(ch.subject_name),
          });
          existingChoiceObjectsByStudent.set(sKey, existingList);
        }
      }

      const allowedList: any[] = [];
      for (const row of list) {
        const existing = existingByRoll.get(row.rollNumber);
        if (existing && existing.choicesLocked && row.resolvedChoices.length > 0) {
          const wouldChange = row.resolvedChoices.some((c: { electiveGroup: string; subjectId: string }) => {
            const key = `${existing.id}\0${row.classId}\0${row.semester}\0${c.electiveGroup.toUpperCase()}`;
            return existingChoicesByStudentGroup.get(key) !== c.subjectId;
          });
          if (wouldChange) {
            skipped.push({
              rowNumber: row.rowNumber,
              errors: ['This student has already submitted feedback for this form, so their elective choices cannot be changed.'],
            });
            valid.delete(row.rollNumber);
            continue;
          }
        }
        if (existing && row.resolvedChoices.length > 0) {
          const merged = new Map<string, { electiveGroup: string; subjectName: string }>();
          const prev = existingChoiceObjectsByStudent.get(`${existing.id}\0${row.classId}\0${row.semester}`) ?? [];
          for (const p of prev) merged.set(p.electiveGroup.toUpperCase(), p);
          for (const ch of row.resolvedChoices as Array<{ electiveGroup: string; subjectName: string }>) {
            merged.set(ch.electiveGroup.toUpperCase(), { electiveGroup: ch.electiveGroup, subjectName: ch.subjectName });
          }
          const conflict = findBmsMajorMinorConflict({ name: row.className, course: row.course }, [...merged.values()]);
          if (conflict) {
            skipped.push({ rowNumber: row.rowNumber, errors: [conflict.message] });
            valid.delete(row.rollNumber);
            continue;
          }
        }
        allowedList.push(row);
      }
      list = allowedList;

      const existingRolls = new Set<string>(existingByRoll.keys());
      const newRows = list.filter((r) => !existingRolls.has(r.rollNumber));

      // Only new students get a generated password and a hash. Existing students keep theirs.
      const tempPasswords = await createTempPasswords(newRows);
      const passwordHashes = list.map((r) => tempPasswords.get(r.rollNumber)?.hash ?? 'unused');

      if (list.length > 0) {
        const batchAssignmentRows = await db.query(
          `select distinct s.class_id
             from assignments a
             join subjects s on s.id = a.subject_id
            where a.batch is not null
              and s.class_id = any($1::uuid[])`,
          [[...new Set(list.map((r) => r.classId))]]
        );
        const classesWithBatches = new Set(batchAssignmentRows.rows.map((r) => r.class_id));
        for (const row of list) {
          if (row.batch === null && classesWithBatches.has(row.classId)) {
            warnings.push({
              rowNumber: row.rowNumber,
              rollNumber: row.rollNumber,
              message: `${row.className} has batch-specific assignments, but this student has no batch.`,
            });
          }
        }

        // Commit the import only after the one-time login sheet can be prepared.
        updatedCount = await db.tx(async (client) => {
          const result = await client.query<{ id: string; roll_number: string; inserted: boolean }>(
            `insert into students
               (roll_number, name, class_id, semester, batch, attendance_percent, attended_classes, total_classes,
                password_hash, must_change_password)
             select t.roll, t.name, t.class_id, t.semester, t.batch, t.pct, t.attended, t.total, t.password_hash, true
               from unnest($1::text[], $2::text[], $3::uuid[], $4::text[], $5::text[], $6::numeric[], $7::int[], $8::int[], $9::text[])
                    as t(roll, name, class_id, semester, batch, pct, attended, total, password_hash)
             on conflict (roll_number) do update
                set name = excluded.name,
                    class_id = excluded.class_id,
                    semester = excluded.semester,
                    batch = excluded.batch,
                    attendance_percent = excluded.attendance_percent,
                    attended_classes = excluded.attended_classes,
                    total_classes = excluded.total_classes,
                    updated_at = now()
             returning id, roll_number, (xmax = 0) as inserted`,
            [
              list.map((r) => r.rollNumber),
              list.map((r) => r.name),
              list.map((r) => r.classId),
              list.map((r) => r.semester),
              list.map((r) => r.batch),
              list.map((r) => r.percent),
              list.map((r) => r.attended),
              list.map((r) => r.total),
              passwordHashes,
            ]
          );

          // Upsert only non-blank elective/OE choices. Blank cells never erase existing choices.
          const idByRoll = new Map(result.rows.map((r) => [r.roll_number, r.id]));
          for (const row of list) {
            if (!row.resolvedChoices || row.resolvedChoices.length === 0) continue;
            const studentId = idByRoll.get(row.rollNumber);
            if (!studentId) continue;
            for (const ch of row.resolvedChoices as Array<{ electiveGroup: string; subjectId: string }>) {
              await client.query(
                `insert into student_subject_choices (student_id, class_id, semester, elective_group, subject_id, updated_at)
                 values ($1, $2, $3, $4, $5, now())
                 on conflict (student_id, class_id, semester, upper(elective_group))
                 do update set subject_id = excluded.subject_id, elective_group = excluded.elective_group, updated_at = now()`,
                [studentId, row.classId, row.semester, ch.electiveGroup, ch.subjectId]
              );
            }
          }

          const insertedStudents = result.rows.filter((r) => r.inserted).map(({ roll_number }) => {
            const row = valid.get(roll_number);
            const generated = tempPasswords.get(roll_number);
            if (!row || !generated) {
              throw new HttpError(409, 'Student records changed during the import. Please retry.');
            }
            return { row, tempPassword: generated.tempPassword };
          });
          if (insertedStudents.length === 0) return result.rows.length;

        // The minimum attendance of the newest form for each new student's class + semester.
        const classIds = [...new Set(insertedStudents.map(({ row }) => row.classId))];
        const semesters = [...new Set(insertedStudents.map(({ row }) => row.semester))];
        const formRows = await client.query(
          `select distinct on (class_id, semester) class_id, semester, min_attendance
             from forms
            where class_id = any($1::uuid[]) and semester = any($2::text[])
            order by class_id, semester, academic_year desc, created_at desc`,
          [classIds, semesters]
        );
        const minByClassSemester = new Map<string, number>();
        for (const f of formRows.rows) {
          minByClassSemester.set(`${f.class_id}\u0000${f.semester}`, Number(f.min_attendance));
        }

        for (const { row, tempPassword } of insertedStudents) {
          credentials.push({
            rollNumber: row.rollNumber,
            name: row.name,
            className: row.className,
            semester: row.semester,
            batch: row.batch,
            attendancePercent: row.percent,
            tempPassword,
            minAttendance: minByClassSemester.get(`${row.classId}\u0000${row.semester}`) ?? null,
          });
        }
          return result.rows.length - insertedStudents.length;
        });
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ importedCount: credentials.length, updatedCount, skipped, warnings, credentials });
  })
);

adminRouter.post(
  '/students/:id/reset-password',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const { rows } = await db.query(`select roll_number, name from students where id = $1`, [id]);
    if (rows.length === 0) throw new HttpError(404, 'Student not found.');

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);
    await db.query(
      `update students
          set password_hash = $2, must_change_password = true, updated_at = now()
        where id = $1`,
      [id, passwordHash]
    );

    res.setHeader('Cache-Control', 'no-store');
    res.json({ rollNumber: rows[0].roll_number, name: rows[0].name, tempPassword });
  })
);

// ---------------------------------------------------- standalone choices upload

const choiceImportRowSchema = z.object({
  rowNumber: z.number().int().min(1).optional(),
  rollNumber: z
    .string()
    .trim()
    .min(1, 'Roll number is missing.')
    .transform(normalizeRollNumber),
  groupName: z
    .string()
    .trim()
    .min(1, 'Group name is missing.')
    .max(50, 'Group name is too long.')
    .transform((v) => v.replace(/\s+/g, ' ').trim()),
  subjectName: z
    .string()
    .trim()
    .min(1, 'Subject name is missing.')
    .max(150, 'Subject name is too long.')
    .transform((v) => v.replace(/\s+/g, ' ').trim()),
});

const choiceImportRequestSchema = z.object({
  rows: z.array(z.record(z.string(), z.unknown())).min(1, 'Upload contains no rows.').max(2000),
});

interface EvaluatedChoiceRow {
  rowNumber: number;
  rollNumber: string;
  studentId: string | null;
  studentName: string | null;
  classId: string | null;
  className: string | null;
  course: string | null;
  semester: string | null;
  groupName: string;
  resolvedGroupName: string | null;
  subjectName: string;
  resolvedSubjectId: string | null;
  resolvedSubjectCode: string | null;
  resolvedSubjectName: string | null;
  status: 'ready' | 'unchanged' | 'locked' | 'error';
  errors: string[];
}

async function evaluateChoiceImportRows(
  q: Queryable,
  rawRows: Array<Record<string, unknown>>,
  forUpdate = false
) {
  const parsedRows = rawRows.map((raw, idx) => {
    const rowNumber = typeof raw.rowNumber === 'number' ? raw.rowNumber : idx + 1;
    return { rowNumber, parsed: choiceImportRowSchema.safeParse(raw), raw };
  });

  const rollNumbers = [
    ...new Set(
      parsedRows
        .filter((r) => r.parsed.success)
        .map((r) => (r.parsed as { success: true; data: z.infer<typeof choiceImportRowSchema> }).data.rollNumber)
    ),
  ];

  const studentsByRoll = new Map<
    string,
    {
      id: string;
      rollNumber: string;
      name: string;
      classId: string;
      className: string;
      course: string;
      semester: string;
      choicesLocked: boolean;
    }
  >();

  if (rollNumbers.length > 0) {
    const lockClause = forUpdate ? 'for update of s' : '';
    const stuRes = await q.query(
      `select s.id, s.roll_number, s.name, s.class_id, s.semester,
              c.name as class_name, c.course,
              exists (
                select 1 from submissions sub
                join forms f on f.id = sub.form_id
               where sub.student_id = s.id and f.class_id = s.class_id and f.semester = s.semester
              ) as choices_locked
         from students s
         join classes c on c.id = s.class_id
        where s.roll_number = any($1::text[])
        ${lockClause}`,
      [rollNumbers]
    );
    for (const r of stuRes.rows) {
      studentsByRoll.set(String(r.roll_number), {
        id: String(r.id),
        rollNumber: String(r.roll_number),
        name: String(r.name),
        classId: String(r.class_id),
        className: String(r.class_name),
        course: String(r.course),
        semester: String(r.semester),
        choicesLocked: Boolean(r.choices_locked),
      });
    }
  }

  const studentIds = [...studentsByRoll.values()].map((s) => s.id);
  const classIds = [...new Set([...studentsByRoll.values()].map((s) => s.classId))];

  const subjectsByClassSemGroup = new Map<
    string,
    Array<{ id: string; code: string; name: string; electiveGroup: string }>
  >();
  if (classIds.length > 0) {
    const subRes = await q.query(
      `select id, code, name, class_id, semester, elective_group
         from subjects
        where class_id = any($1::uuid[]) and elective_group is not null`,
      [classIds]
    );
    for (const s of subRes.rows) {
      const key = `${s.class_id}\0${s.semester}\0${String(s.elective_group).replace(/\s+/g, ' ').trim().toUpperCase()}`;
      const list = subjectsByClassSemGroup.get(key) ?? [];
      list.push({
        id: String(s.id),
        code: String(s.code),
        name: String(s.name),
        electiveGroup: String(s.elective_group),
      });
      subjectsByClassSemGroup.set(key, list);
    }
  }

  const savedChoicesByStudent = new Map<
    string,
    Map<string, { electiveGroup: string; subjectId: string; subjectName: string }>
  >();
  if (studentIds.length > 0) {
    const chRes = await q.query(
      `select ssc.student_id, ssc.class_id, ssc.semester, ssc.elective_group, ssc.subject_id, sub.name as subject_name
         from student_subject_choices ssc
         join subjects sub on sub.id = ssc.subject_id
        where ssc.student_id = any($1::uuid[])`,
      [studentIds]
    );
    for (const ch of chRes.rows) {
      const sKey = `${ch.student_id}\0${ch.class_id}\0${ch.semester}`;
      const gMap = savedChoicesByStudent.get(sKey) ?? new Map();
      gMap.set(String(ch.elective_group).replace(/\s+/g, ' ').trim().toUpperCase(), {
        electiveGroup: String(ch.elective_group),
        subjectId: String(ch.subject_id),
        subjectName: String(ch.subject_name),
      });
      savedChoicesByStudent.set(sKey, gMap);
    }
  }

  // Track duplicates per (rollNumber, groupName) inside the same file.
  const rowCountsByKey = new Map<string, number>();
  for (const item of parsedRows) {
    if (!item.parsed.success) continue;
    const key = `${item.parsed.data.rollNumber}\0${item.parsed.data.groupName.toUpperCase()}`;
    rowCountsByKey.set(key, (rowCountsByKey.get(key) ?? 0) + 1);
  }

  const evaluated: EvaluatedChoiceRow[] = parsedRows.map(({ rowNumber, parsed, raw }) => {
    if (!parsed.success) {
      return {
        rowNumber,
        rollNumber: String(raw.rollNumber ?? '').trim(),
        studentId: null,
        studentName: null,
        classId: null,
        className: null,
        course: null,
        semester: null,
        groupName: String(raw.groupName ?? '').trim(),
        resolvedGroupName: null,
        subjectName: String(raw.subjectName ?? '').trim(),
        resolvedSubjectId: null,
        resolvedSubjectCode: null,
        resolvedSubjectName: null,
        status: 'error',
        errors: parsed.error.issues.map((i) => i.message),
      };
    }

    const { rollNumber, groupName, subjectName } = parsed.data;
    const dupKey = `${rollNumber}\0${groupName.toUpperCase()}`;
    const student = studentsByRoll.get(rollNumber);
    if (!student) {
      return {
        rowNumber,
        rollNumber,
        studentId: null,
        studentName: null,
        classId: null,
        className: null,
        course: null,
        semester: null,
        groupName,
        resolvedGroupName: null,
        subjectName,
        resolvedSubjectId: null,
        resolvedSubjectCode: null,
        resolvedSubjectName: null,
        status: 'error',
        errors: [`Student with roll number "${rollNumber}" was not found.`],
      };
    }

    const errors: string[] = [];
    if ((rowCountsByKey.get(dupKey) ?? 0) > 1) {
      errors.push(`Duplicate row for ${rollNumber} in group "${groupName}". Keep only one row per student and group.`);
    }

    const gKey = `${student.classId}\0${student.semester}\0${groupName.toUpperCase()}`;
    const groupSubjects = subjectsByClassSemGroup.get(gKey);
    let resolvedSubject: { id: string; code: string; name: string; electiveGroup: string } | null = null;

    if (!groupSubjects || groupSubjects.length === 0) {
      errors.push(`Choice group "${groupName}" does not exist for ${student.className} (${student.semester}).`);
    } else {
      const needle = subjectName.toLowerCase();
      const matches = groupSubjects.filter(
        (s) => s.code.toLowerCase() === needle || s.name.replace(/\s+/g, ' ').trim().toLowerCase() === needle
      );
      if (matches.length === 0) {
        errors.push(`Subject "${subjectName}" was not found in group "${groupSubjects[0].electiveGroup}" for ${student.className} (${student.semester}).`);
      } else if (matches.length > 1) {
        errors.push(`Subject "${subjectName}" matches multiple subjects in "${groupSubjects[0].electiveGroup}". Use the subject code.`);
      } else {
        resolvedSubject = matches[0];
      }
    }

    if (errors.length > 0 || !resolvedSubject) {
      return {
        rowNumber,
        rollNumber,
        studentId: student.id,
        studentName: student.name,
        classId: student.classId,
        className: student.className,
        course: student.course,
        semester: student.semester,
        groupName,
        resolvedGroupName: groupSubjects?.[0]?.electiveGroup ?? null,
        subjectName,
        resolvedSubjectId: null,
        resolvedSubjectCode: null,
        resolvedSubjectName: null,
        status: 'error',
        errors,
      };
    }

    const savedMap = savedChoicesByStudent.get(`${student.id}\0${student.classId}\0${student.semester}`);
    const saved = savedMap?.get(resolvedSubject.electiveGroup.replace(/\s+/g, ' ').trim().toUpperCase());
    if (saved && saved.subjectId === resolvedSubject.id) {
      return {
        rowNumber,
        rollNumber,
        studentId: student.id,
        studentName: student.name,
        classId: student.classId,
        className: student.className,
        course: student.course,
        semester: student.semester,
        groupName,
        resolvedGroupName: resolvedSubject.electiveGroup,
        subjectName,
        resolvedSubjectId: resolvedSubject.id,
        resolvedSubjectCode: resolvedSubject.code,
        resolvedSubjectName: resolvedSubject.name,
        status: 'unchanged',
        errors: [],
      };
    }

    if (student.choicesLocked) {
      return {
        rowNumber,
        rollNumber,
        studentId: student.id,
        studentName: student.name,
        classId: student.classId,
        className: student.className,
        course: student.course,
        semester: student.semester,
        groupName,
        resolvedGroupName: resolvedSubject.electiveGroup,
        subjectName,
        resolvedSubjectId: resolvedSubject.id,
        resolvedSubjectCode: resolvedSubject.code,
        resolvedSubjectName: resolvedSubject.name,
        status: 'locked',
        errors: ['This student has already submitted feedback for this form, so their choices cannot be changed.'],
      };
    }

    return {
      rowNumber,
      rollNumber,
      studentId: student.id,
      studentName: student.name,
      classId: student.classId,
      className: student.className,
      course: student.course,
      semester: student.semester,
      groupName,
      resolvedGroupName: resolvedSubject.electiveGroup,
      subjectName,
      resolvedSubjectId: resolvedSubject.id,
      resolvedSubjectCode: resolvedSubject.code,
      resolvedSubjectName: resolvedSubject.name,
      status: 'ready',
      errors: [],
    };
  });

  // Check BMS Major/Minor same-area conflicts combining saved choices + ready rows per student.
  const readyByStudent = new Map<string, EvaluatedChoiceRow[]>();
  for (const row of evaluated) {
    if (row.status !== 'ready' || !row.studentId) continue;
    const list = readyByStudent.get(row.studentId) ?? [];
    list.push(row);
    readyByStudent.set(row.studentId, list);
  }
  for (const [studentId, rows] of readyByStudent.entries()) {
    const first = rows[0];
    const merged = new Map<string, { electiveGroup: string; subjectName: string }>();
    const saved = savedChoicesByStudent.get(`${studentId}\0${first.classId}\0${first.semester}`);
    if (saved) {
      for (const [k, v] of saved.entries()) merged.set(k, { electiveGroup: v.electiveGroup, subjectName: v.subjectName });
    }
    for (const r of rows) {
      if (!r.resolvedGroupName || !r.resolvedSubjectName) continue;
      merged.set(r.resolvedGroupName.replace(/\s+/g, ' ').trim().toUpperCase(), {
        electiveGroup: r.resolvedGroupName,
        subjectName: r.resolvedSubjectName,
      });
    }
    const conflict = findBmsMajorMinorConflict(
      { name: first.className, course: first.course },
      [...merged.values()]
    );
    if (conflict) {
      for (const r of rows) {
        r.status = 'error';
        r.errors.push(conflict.message);
      }
    }
  }

  const publicRows = evaluated.map((r) => ({
    rowNumber: r.rowNumber,
    rollNumber: r.rollNumber,
    studentName: r.studentName,
    className: r.className,
    semester: r.semester,
    groupName: r.groupName,
    subjectName: r.subjectName,
    resolvedSubjectCode: r.resolvedSubjectCode,
    resolvedSubjectName: r.resolvedSubjectName,
    status: r.status,
    errors: r.errors,
  }));

  const summary = {
    totalRows: evaluated.length,
    readyRows: evaluated.filter((r) => r.status === 'ready').length,
    unchangedRows: evaluated.filter((r) => r.status === 'unchanged').length,
    lockedRows: evaluated.filter((r) => r.status === 'locked').length,
    errorRows: evaluated.filter((r) => r.status === 'error').length,
  };

  return { evaluated, publicRows, summary };
}

adminRouter.post(
  '/students/choices/import/preview',
  asyncHandler(async (req, res) => {
    const { rows } = choiceImportRequestSchema.parse(req.body);
    const { publicRows, summary } = await evaluateChoiceImportRows(db, rows, false);
    res.json({ summary, rows: publicRows });
  })
);

adminRouter.post(
  '/students/choices/import',
  asyncHandler(async (req, res) => {
    const { rows } = choiceImportRequestSchema.parse(req.body);
    const result = await db.tx(async (client) => {
      const { evaluated, publicRows, summary } = await evaluateChoiceImportRows(client, rows, true);
      const readyByStudent = new Map<string, EvaluatedChoiceRow[]>();
      for (const row of evaluated) {
        if (row.status !== 'ready' || !row.studentId || !row.resolvedGroupName || !row.resolvedSubjectId) continue;
        const list = readyByStudent.get(row.studentId) ?? [];
        list.push(row);
        readyByStudent.set(row.studentId, list);
      }

      let updatedCount = 0;
      for (const studentRows of readyByStudent.values()) {
        const first = studentRows[0];
        await applyStudentChoices(
          client,
          first.studentId!,
          first.classId!,
          first.semester!,
          studentRows.map((r) => ({
            electiveGroup: r.resolvedGroupName!,
            subjectId: r.resolvedSubjectId!,
          }))
        );
        updatedCount += studentRows.length;
      }

      return {
        summary,
        rows: publicRows,
        updatedCount,
        skippedCount: evaluated.length - updatedCount,
      };
    });
    res.json(result);
  })
);

// ------------------------------------------------------------------- forms

adminRouter.get(
  '/forms',
  asyncHandler(async (_req, res) => {
    const [forms, classes] = await Promise.all([
      loadForms(''),
      db.query(`select * from classes order by level, name`),
    ]);
    res.json({ forms, classes: classes.rows.map(classJson) });
  })
);

const questionSchema = z.object({
  category: z.string().trim().min(1).max(80),
  text: z.string().trim().min(5, 'Each question needs at least a few words.').max(255),
});

const formSchema = z.object({
  id: uuid.optional(),
  title: z.string().trim().max(150).default(''),
  classId: uuid,
  semester: z.string().trim().min(1).max(30),
  academicYear: yearString,
  minAttendance: z.number().min(0).max(100),
  openDate: dateString,
  closeDate: dateString,
  status: z.enum(['draft', 'open', 'closed']),
  questions: z
    .array(questionSchema)
    .min(1, 'Please add or generate at least one evaluation question.')
    .max(30, 'A form can have at most 30 questions.'),
});

/** A form can only be opened if it has questions and at least one teacher to rate. */
async function assertCanOpen(client: Queryable, classId: string, semester: string, academicYear: string) {
  const { rows } = await client.query(
    `select exists(
       select 1 from assignments a
       join subjects s on s.id = a.subject_id
       join teachers t on t.id = a.teacher_id
       where s.class_id = $1 and s.semester = $2 and a.academic_year = $3 and t.active
     ) as has_teacher`,
    [classId, semester, academicYear]
  );
  if (!rows[0].has_teacher) {
    throw new HttpError(
      422,
      'Assign at least one teacher to this class and semester before opening the form.',
      'NO_TEACHERS'
    );
  }
}

async function hasFeedback(client: Queryable, formId: string): Promise<boolean> {
  const { rows } = await client.query(
    `select exists(select 1 from submissions where form_id = $1)
         or exists(select 1 from responses   where form_id = $1) as used`,
    [formId]
  );
  return rows[0].used;
}

adminRouter.post(
  '/forms',
  asyncHandler(async (req, res) => {
    const b = formSchema.parse(req.body);
    if (b.closeDate < b.openDate) throw new HttpError(422, 'The closing date cannot be before the opening date.');

    const formId = await db.tx(async (client) => {
      const cls = await requireClass(b.classId, client);
      if (!cls.semesters.includes(b.semester)) {
        throw new HttpError(422, `${b.semester} is not one of the semesters of ${cls.name}.`);
      }
      const title = b.title || `Faculty Evaluation · ${cls.name} (${b.semester})`;

      if (!b.id) {
        if (b.status === 'open') await assertCanOpen(client, b.classId, b.semester, b.academicYear);
        const created = await withDuplicateMessage(
          'A form already exists for this class, semester and academic year. Edit that form instead.',
          () =>
            client.query(
              `insert into forms (title, class_id, semester, academic_year, min_attendance, open_date, close_date, status, questions_published)
               values ($1, $2, $3, $4, $5, $6, $7, $8, $8 <> 'draft') returning id`,
              [title, b.classId, b.semester, b.academicYear, b.minAttendance, b.openDate, b.closeDate, b.status]
            )
        );
        const id = created.rows[0].id as string;
        await insertQuestions(client, id, b.questions);
        return id;
      }

      // ---- update an existing form
      const existing = await client.query(`select * from forms where id = $1 for update`, [b.id]);
      if (existing.rows.length === 0) throw new HttpError(404, 'Form not found.');
      const old = existing.rows[0];
      const used = await hasFeedback(client, b.id);

      const identityChanged =
        old.class_id !== b.classId || old.semester !== b.semester || old.academic_year !== b.academicYear;
      if (used && identityChanged) {
        throw new HttpError(409, 'Feedback has already been submitted, so the class, semester and year cannot change.');
      }
      if (used && b.status === 'draft') {
        throw new HttpError(409, 'Feedback has already been submitted, so this form cannot go back to draft.');
      }
      if (b.status === 'open') await assertCanOpen(client, b.classId, b.semester, b.academicYear);

      const locked = old.questions_published || old.status !== 'draft' || used;
      if (locked) {
        const stored = await client.query(
          `select category, text from form_questions where form_id = $1 order by sort_order`,
          [b.id]
        );
        const same =
          stored.rows.length === b.questions.length &&
          stored.rows.every((s, i) => s.category === b.questions[i].category && s.text === b.questions[i].text);
        if (!same) {
          throw new HttpError(
            409,
            'Questions are locked once a form has been opened, so every student answers the same questions.',
            'QUESTIONS_LOCKED'
          );
        }
      }

      await withDuplicateMessage(
        'A form already exists for this class, semester and academic year.',
        () =>
          client.query(
            `update forms
                set title = $2, class_id = $3, semester = $4, academic_year = $5, min_attendance = $6,
                    open_date = $7, close_date = $8, status = $9, updated_at = now(),
                    questions_published = $10 or $9 <> 'draft'
              where id = $1`,
            [b.id, title, b.classId, b.semester, b.academicYear, b.minAttendance, b.openDate, b.closeDate, b.status, locked]
          )
      );
      if (!locked) {
        await client.query(`delete from form_questions where form_id = $1`, [b.id]);
        await insertQuestions(client, b.id, b.questions);
      }
      return b.id;
    });

    const [form] = await loadForms('f.id = $1', [formId]);
    res.status(b.id ? 200 : 201).json(form);
  })
);

async function insertQuestions(
  client: Queryable,
  formId: string,
  questions: Array<{ category: string; text: string }>
) {
  await client.query(
    `insert into form_questions (form_id, category, text, sort_order)
     select $1, t.category, t.text, t.ord
       from unnest($2::text[], $3::text[], $4::int[]) as t(category, text, ord)`,
    [formId, questions.map((q) => q.category), questions.map((q) => q.text), questions.map((_, i) => i + 1)]
  );
}

const statusSchema = z.object({ status: z.enum(['draft', 'open', 'closed']) });

adminRouter.patch(
  '/forms/:id/status',
  asyncHandler(async (req, res) => {
    const id = idParam(req.params.id);
    const { status } = statusSchema.parse(req.body);

    await db.tx(async (client) => {
      const existing = await client.query(`select * from forms where id = $1 for update`, [id]);
      if (existing.rows.length === 0) throw new HttpError(404, 'Form not found.');
      const f = existing.rows[0];

      if (status === 'draft' && (await hasFeedback(client, id))) {
        throw new HttpError(409, 'Feedback has already been submitted, so this form cannot go back to draft.');
      }
      if (status === 'open') {
        const q = await client.query(`select count(*)::int as n from form_questions where form_id = $1`, [id]);
        if (q.rows[0].n === 0) throw new HttpError(422, 'Add at least one question before opening the form.');
        await assertCanOpen(client, f.class_id, f.semester, f.academic_year);
      }
      await client.query(
        `update forms set status = $2, updated_at = now(),
                          questions_published = questions_published or status <> 'draft' or $2 <> 'draft'
          where id = $1`,
        [id, status]
      );
    });

    const [form] = await loadForms('f.id = $1', [id]);
    res.json(form);
  })
);

// ------------------------------------------------------- bulk form creation

const bulkFormSchema = z.object({
  titlePrefix: z.string().trim().max(100).default(''),
  academicYear: yearString,
  openDate: dateString,
  closeDate: dateString,
  status: z.enum(['draft', 'open', 'closed']).default('draft'),
  questions: z
    .array(questionSchema)
    .min(1, 'Please add or generate at least one evaluation question.')
    .max(30, 'A form can have at most 30 questions.'),
});

async function resolveBulkFormPlan(
  q: Queryable,
  input: z.infer<typeof bulkFormSchema>
) {
  if (input.closeDate < input.openDate) {
    throw new HttpError(422, 'The closing date cannot be before the opening date.');
  }

  const [classesRes, existingFormsRes, latestMinRes, teacherPairsRes] = await Promise.all([
    q.query(`select * from classes order by level, name`),
    q.query(`select class_id, semester from forms where academic_year = $1`, [input.academicYear]),
    q.query(
      `select distinct on (class_id) class_id, min_attendance
         from forms
        order by class_id, academic_year desc, created_at desc`
    ),
    q.query(
      `select distinct s.class_id, s.semester
         from assignments a
         join subjects s on s.id = a.subject_id
         join teachers t on t.id = a.teacher_id
        where a.academic_year = $1 and t.active`,
      [input.academicYear]
    ),
  ]);

  const existingSet = new Set(existingFormsRes.rows.map((r) => `${r.class_id}\0${r.semester}`));
  const latestMinByClass = new Map<string, number>(
    latestMinRes.rows.map((r) => [String(r.class_id), Number(r.min_attendance)])
  );
  const teacherPairSet = new Set(teacherPairsRes.rows.map((r) => `${r.class_id}\0${r.semester}`));

  const rows: Array<{
    classId: string;
    className: string;
    level: string;
    course: string;
    semester: string;
    minAttendance: number;
    minAttendanceSource: 'class' | 'latest_form' | 'default';
    hasActiveTeacher: boolean;
    action: 'create' | 'skip';
    reason: string | null;
  }> = [];

  for (const cls of classesRes.rows) {
    // Skip inactive classes when the active column is present and false.
    if (cls.active === false) continue;

    let minAttendance = 75;
    let minAttendanceSource: 'class' | 'latest_form' | 'default' = 'default';
    if (cls.min_attendance !== undefined && cls.min_attendance !== null) {
      minAttendance = Number(cls.min_attendance);
      minAttendanceSource = 'class';
    } else if (latestMinByClass.has(String(cls.id))) {
      minAttendance = latestMinByClass.get(String(cls.id))!;
      minAttendanceSource = 'latest_form';
    }

    const semesters: string[] = Array.isArray(cls.semesters) ? cls.semesters : [];
    for (const semester of semesters) {
      const key = `${cls.id}\0${semester}`;
      const alreadyExists = existingSet.has(key);
      const hasActiveTeacher = teacherPairSet.has(key);
      let action: 'create' | 'skip' = 'create';
      let reason: string | null = null;
      if (alreadyExists) {
        action = 'skip';
        reason = `A form already exists for ${input.academicYear}.`;
      } else if (input.status === 'open' && !hasActiveTeacher) {
        action = 'skip';
        reason = 'No active teacher is assigned yet, so it cannot be opened.';
      }
      rows.push({
        classId: String(cls.id),
        className: String(cls.name),
        level: String(cls.level),
        course: String(cls.course),
        semester,
        minAttendance,
        minAttendanceSource,
        hasActiveTeacher,
        action,
        reason,
      });
    }
  }

  return {
    academicYear: input.academicYear,
    openDate: input.openDate,
    closeDate: input.closeDate,
    status: input.status,
    summary: {
      totalTargets: rows.length,
      createCount: rows.filter((r) => r.action === 'create').length,
      skipCount: rows.filter((r) => r.action === 'skip').length,
    },
    rows,
  };
}

adminRouter.post(
  '/forms/bulk/preview',
  asyncHandler(async (req, res) => {
    const input = bulkFormSchema.parse(req.body);
    const plan = await resolveBulkFormPlan(db, input);
    res.json(plan);
  })
);

adminRouter.post(
  '/forms/bulk',
  asyncHandler(async (req, res) => {
    const input = bulkFormSchema.parse(req.body);
    const prefix = input.titlePrefix || 'Faculty Evaluation';

    const { createdIds, skipped } = await db.tx(async (client) => {
      const plan = await resolveBulkFormPlan(client, input);
      const ids: string[] = [];
      const skippedRows: Array<{ className: string; semester: string; reason: string }> = [];

      for (const row of plan.rows) {
        if (row.action === 'skip') {
          skippedRows.push({
            className: row.className,
            semester: row.semester,
            reason: row.reason ?? 'Skipped.',
          });
          continue;
        }
        const title = `${prefix} · ${row.className} (${row.semester})`;
        const inserted = await client.query(
          `insert into forms (title, class_id, semester, academic_year, min_attendance, open_date, close_date, status, questions_published)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $8 <> 'draft')
           returning id`,
          [title, row.classId, row.semester, input.academicYear, row.minAttendance, input.openDate, input.closeDate, input.status]
        );
        const id = String(inserted.rows[0].id);
        await insertQuestions(client, id, input.questions);
        ids.push(id);
      }

      return { createdIds: ids, skipped: skippedRows };
    });

    const createdForms = createdIds.length > 0 ? await loadForms('f.id = any($1::uuid[])', [createdIds]) : [];
    res.status(201).json({
      createdCount: createdForms.length,
      skippedCount: skipped.length,
      createdForms,
      skipped,
    });
  })
);
