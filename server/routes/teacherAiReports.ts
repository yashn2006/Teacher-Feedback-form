import { Router } from 'express';
import { z } from 'zod';
import { requireStaff } from '../auth';
import { asyncHandler, idParam } from '../errors';
import { teacherAiReportContentSchema } from '../teacherAiContent';
import {
  editTeacherAiReport,
  getReleasedTeacherAiReport,
  getSavedTeacherAiReport,
  saveGeneratedTeacherAiReport,
  setTeacherAiReportStatus,
} from '../teacherAiReports';
import { aiLimiter } from './ai';

// This router is mounted after requireAnalysisStaff.
export const staffTeacherAiReportRouter = Router({ mergeParams: true });
export const teacherAiReportRouter = Router();

const periodSchema = z.object({
  academicYear: z.string().trim().min(1).max(20),
  semester: z.string().trim().max(30).nullish().transform((semester) => !semester || semester === 'ALL' ? null : semester),
});
const viewSchema = periodSchema.extend({ academicYear: periodSchema.shape.academicYear.default('ALL') });
const revisionSchema = periodSchema.extend({ updatedAt: z.iso.datetime().optional() });
const generateSchema = revisionSchema.extend({
  updatedAt: revisionSchema.shape.updatedAt.nullable(),
  includeComments: z.boolean().default(false),
});
const editSchema = revisionSchema.extend({ content: teacherAiReportContentSchema });

staffTeacherAiReportRouter.post('/', aiLimiter, asyncHandler(async (req, res) => {
  const { includeComments, updatedAt, ...period } = generateSchema.parse(req.body);
  const teacherId = idParam(req.params.teacherId).toLowerCase();
  res.json(await saveGeneratedTeacherAiReport(req.admin!, teacherId, period, includeComments, updatedAt));
}));

staffTeacherAiReportRouter.get('/', asyncHandler(async (req, res) => {
  const period = viewSchema.parse(req.query);
  res.json(await getSavedTeacherAiReport(req.admin!, idParam(req.params.teacherId).toLowerCase(), period));
}));

staffTeacherAiReportRouter.patch('/', asyncHandler(async (req, res) => {
  const { content, updatedAt, ...period } = editSchema.parse({ ...req.query, ...req.body });
  const teacherId = idParam(req.params.teacherId).toLowerCase();
  res.json(await editTeacherAiReport(req.admin!, teacherId, period, content, updatedAt));
}));

for (const [path, status] of [['/release', 'released'], ['/unrelease', 'draft']] as const) {
  staffTeacherAiReportRouter.post(path, asyncHandler(async (req, res) => {
    const { updatedAt, ...period } = revisionSchema.parse({ ...req.query, ...req.body });
    const teacherId = idParam(req.params.teacherId).toLowerCase();
    res.json(await setTeacherAiReportStatus(req.admin!, teacherId, period, status, updatedAt));
  }));
}

teacherAiReportRouter.get('/ai-report', requireStaff, asyncHandler(async (req, res) => {
  const requestedPeriod = req.query.academicYear !== undefined || req.query.semester !== undefined;
  const period = requestedPeriod ? viewSchema.parse(req.query) : undefined;
  res.json(await getReleasedTeacherAiReport(req.admin!, period));
}));
