import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import {
  clearSession,
  hashPassword,
  issueSession,
  requireStaff,
  requireStudent,
  staffSessionColumns,
  verifyPassword,
  type AdminSessionRow,
} from '../auth';
import { db } from '../db';
import { asyncHandler, HttpError } from '../errors';
import { loadStudents } from '../queries';
import type { StaffSession } from '../../src/types';
import {
  normalizeRollNumber,
  ROLL_NUMBER_ERROR_MESSAGE,
  ROLL_NUMBER_MAX_LENGTH,
  ROLL_NUMBER_MIN_LENGTH,
  ROLL_NUMBER_PATTERN,
} from '../../shared/rollNumber';

export const authRouter = Router();

/**
 * Counts only FAILED logins, per person and per network address. A whole class logging in
 * from one college Wi-Fi does not hit the limit, but guessing one account's password does.
 */
function failedLoginLimiter(field: 'rollNumber' | 'email') {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 8,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req) =>
      `${ipKeyGenerator(req.ip ?? '')}:${String(req.body?.[field] ?? '')
        .toLowerCase()
        .slice(0, 80)}`,
    handler: (_req, res) =>
      res.status(429).json({
        error: 'Too many failed attempts. Please wait 15 minutes and try again.',
        code: 'RATE_LIMITED',
      }),
  });
}

const BAD_CREDENTIALS = 'Invalid roll number or password. Please verify your credentials and try again.';

// ------------------------------------------------------------- student

const studentLoginSchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .min(ROLL_NUMBER_MIN_LENGTH, 'Roll number is too short.')
    .max(ROLL_NUMBER_MAX_LENGTH, 'Roll number is too long.')
    .regex(ROLL_NUMBER_PATTERN, ROLL_NUMBER_ERROR_MESSAGE)
    .transform(normalizeRollNumber),
  password: z.string().min(1).max(200),
});

authRouter.post(
  '/student/login',
  failedLoginLimiter('rollNumber'),
  asyncHandler(async (req, res) => {
    const { rollNumber, password } = studentLoginSchema.parse(req.body);
    const { rows } = await db.query<{ id: string; password_hash: string; must_change_password: boolean }>(
      `select id, password_hash, must_change_password from students where roll_number = $1`,
      [rollNumber]
    );
    const row = rows[0];
    if (!(await verifyPassword(password, row?.password_hash))) {
      throw new HttpError(401, BAD_CREDENTIALS, 'BAD_CREDENTIALS');
    }
    issueSession(res, 'student', row.id);
    const [student] = await loadStudents('s.id = $1', [row.id]);
    res.json({ student, mustChangePassword: row.must_change_password });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long.').max(72),
});

authRouter.post(
  '/student/change-password',
  requireStudent,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const id = req.student!.id;

    const { rows } = await db.query<{ password_hash: string }>(
      `select password_hash from students where id = $1`,
      [id]
    );
    if (!(await verifyPassword(currentPassword, rows[0]?.password_hash))) {
      throw new HttpError(400, 'Current password is incorrect.', 'BAD_CURRENT_PASSWORD');
    }
    if (newPassword === currentPassword) {
      throw new HttpError(400, 'New password must be different from your temporary password.');
    }

    await db.query(
      `update students
          set password_hash = $2, must_change_password = false, updated_at = now()
        where id = $1`,
      [id, await hashPassword(newPassword)]
    );
    issueSession(res, 'student', id);
    const [student] = await loadStudents('s.id = $1', [id]);
    res.json({ student });
  })
);

authRouter.post('/student/logout', (_req, res) => {
  clearSession(res, 'student');
  res.json({ ok: true });
});

// --------------------------------------------------------------- staff

const adminLoginSchema = z.object({
  email: z.string().trim().min(3).max(200),
  password: z.string().min(1).max(200),
});

function staffSessionJson(row: AdminSessionRow): StaffSession {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    course: row.course ?? undefined,
    designation: row.designation,
    teacherId: row.teacher_id ?? undefined,
    mustChangePassword: row.must_change_password,
  };
}

authRouter.post(
  '/admin/login',
  failedLoginLimiter('email'),
  asyncHandler(async (req, res) => {
    const { email, password } = adminLoginSchema.parse(req.body);
    const { rows } = await db.query<AdminSessionRow & { password_hash: string }>(
      `select ${staffSessionColumns}, password_hash
         from admins where lower(email) = lower($1) and active`,
      [email]
    );
    const [row] = rows;
    if (!(await verifyPassword(password, row?.password_hash))) {
      throw new HttpError(401, 'Invalid staff email or password.', 'BAD_CREDENTIALS');
    }
    issueSession(res, 'admin', row.id, row.session_version);
    res.json(staffSessionJson(row));
  })
);

authRouter.get('/admin/session', requireStaff, (req, res) => {
  res.json(staffSessionJson(req.admin!));
});

const staffChangePasswordSchema = changePasswordSchema.refine(
  ({ newPassword }) => Buffer.byteLength(newPassword, 'utf8') <= 72,
  { path: ['newPassword'], message: 'New password must be at most 72 bytes.' }
);

authRouter.post(
  '/admin/change-password',
  requireStaff,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = staffChangePasswordSchema.parse(req.body);
    const admin = req.admin!;

    const { rows } = await db.query<{ password_hash: string }>(
      `select password_hash from admins where id = $1`,
      [admin.id]
    );
    if (!(await verifyPassword(currentPassword, rows[0]?.password_hash))) {
      throw new HttpError(400, 'Current password is incorrect.', 'BAD_CURRENT_PASSWORD');
    }
    if (newPassword === currentPassword) {
      throw new HttpError(400, 'New password must be different from your current password.');
    }

    // Do not overwrite a simultaneous password reset, change, or deactivation.
    const { rows: [updated] } = await db.query<AdminSessionRow>(
      `update admins
          set password_hash = $2, must_change_password = false, session_version = session_version + 1
        where id = $1 and active and session_version = $3 and password_hash = $4
        returning ${staffSessionColumns}`,
      [admin.id, await hashPassword(newPassword), admin.session_version, rows[0].password_hash]
    );
    if (!updated) throw new HttpError(401, 'Please sign in again.', 'UNAUTHENTICATED');
    issueSession(res, 'admin', updated.id, updated.session_version);
    res.json(staffSessionJson(updated));
  })
);

authRouter.post('/admin/logout', (_req, res) => {
  clearSession(res, 'admin');
  res.json({ ok: true });
});
