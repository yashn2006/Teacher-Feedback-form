import { Router } from 'express';
import { z } from 'zod';
import type { AnalysisReportPayload, ClassLevel, TeacherSummaryItem } from '../../src/types';
import {
  MIN_RESPONSES_TO_SHOW,
  addRatings,
  averageRating,
  emptyRatings,
  loadAnalysisComments,
  loadAnalysisRows,
  periodFilterSql,
  publishCount,
  ratingDistribution,
  responseRate,
  rowFilter,
  scoreAnalysisRows,
  type ScoredRow,
} from '../analysisData';
import { requireAnalysisStaff, requireStaff } from '../auth';
import { db } from '../db';
import { asyncHandler, idParam } from '../errors';
import { round2 } from '../queries';
import { assertCanViewTeacher, getTeacherReport, listTeacherAnalysis } from '../teacherAnalysis';
import { staffTeacherAiReportRouter } from './teacherAiReports';

export { MIN_RESPONSES_TO_SHOW } from '../analysisData';

export const analysisRouter = Router();

const teacherFilterSchema = z.object({
  academicYear: z.string().max(20).default('ALL'),
  semester: z.string().max(30).default('ALL'),
});

const filterSchema = teacherFilterSchema.extend({
  level: z.string().max(10).default('ALL'),
  course: z.string().max(100).default('ALL'),
});

interface ClassParticipation {
  class_id: string;
  class_name: string;
  level: ClassLevel;
  course: string;
  academic_year: string;
  semester: string;
  eligible: number;
  submitted: number;
}

function teacherSummaries(visible: ScoredRow[]): TeacherSummaryItem[] {
  const byTeacher = new Map<string, ScoredRow[]>();
  for (const row of visible) {
    const entry = byTeacher.get(row.teacher_id) ?? [];
    entry.push(row);
    byTeacher.set(row.teacher_id, entry);
  }

  return [...byTeacher.values()].map((rows) => {
    const first = rows[0];
    const distribution = emptyRatings();
    const byClass = new Map<string, { row: ScoredRow; distribution: ReturnType<typeof emptyRatings>; responses: number }>();
    for (const row of rows) {
      addRatings(distribution, row.distribution);
      const entry = byClass.get(row.class_id) ?? { row, distribution: emptyRatings(), responses: 0 };
      addRatings(entry.distribution, row.distribution);
      entry.responses += row.response_count;
      byClass.set(row.class_id, entry);
    }
    return {
      teacherId: first.teacher_id,
      teacherName: first.teacher_name,
      department: first.department,
      overallAverage: round2(averageRating(distribution)!),
      responseCount: rows.reduce((total, row) => total + row.response_count, 0),
      classes: [...byClass.values()].map((entry) => ({
        classId: entry.row.class_id,
        className: entry.row.class_name,
        level: entry.row.level,
        course: entry.row.course,
        averageScore: round2(averageRating(entry.distribution)!),
        responseCount: entry.responses,
      })),
    };
  }).sort((a, b) => b.overallAverage - a.overallAverage);
}

analysisRouter.get(
  '/teachers/:teacherId',
  requireStaff,
  asyncHandler(async (req, res) => {
    const user = req.admin!;
    const teacherId = (user.role === 'teacher' ? req.params.teacherId : idParam(req.params.teacherId)).toLowerCase();
    // Other report IDs must return the same 404 even when the period filters are invalid.
    if (user.role === 'teacher') await assertCanViewTeacher(user, teacherId);
    const filters = teacherFilterSchema.parse(req.query);
    res.json(await getTeacherReport(user, teacherId, filters));
  })
);

// The individual report above is the only analysis endpoint available to a teacher.
analysisRouter.use(requireAnalysisStaff);
analysisRouter.use('/teachers/:teacherId/ai-report', staffTeacherAiReportRouter);

analysisRouter.get(
  '/teachers',
  asyncHandler(async (req, res) => {
    const filters = teacherFilterSchema.parse(req.query);
    res.json(await listTeacherAnalysis(req.admin!, filters));
  })
);

analysisRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const filters = filterSchema.parse(req.body);
    const admin = req.admin!;
    const scope = rowFilter(admin);
    const effectiveFilters = { ...filters, course: admin.role === 'admin' ? filters.course : 'ALL' };
    const reportCourse = admin.role === 'hod' ? admin.course : filters.course === 'ALL' ? null : filters.course;
    const [forms, rows] = await Promise.all([
      db.query<ClassParticipation>(
        `select c.id as class_id, c.name as class_name, c.level, c.course, f.academic_year, f.semester,
                (
                  (select count(*) from students s
                    where s.class_id = f.class_id
                      and s.semester = f.semester
                      and coalesce(s.academic_year, f.academic_year) = f.academic_year
                      and s.attendance_percent >= f.min_attendance
                      and not exists (
                        select 1 from student_enrollments e
                         where e.student_id = s.id
                           and e.academic_year = f.academic_year
                           and e.class_id = f.class_id
                           and e.semester = f.semester
                           and e.status = 'promoted'
                      ))
                  +
                  (select count(*) from student_enrollments e
                    where e.academic_year = f.academic_year
                      and e.class_id = f.class_id
                      and e.semester = f.semester
                      and e.status = 'promoted'
                      and e.attendance_percent >= f.min_attendance)
                )::int as eligible,
                (select count(*) from submissions sub where sub.form_id = f.id)::int as submitted
           from forms f join classes c on c.id = f.class_id
          where f.status <> 'draft' and ${scope.sql} and ${periodFilterSql}
            and ($5 = 'ALL' or c.level = $5) and ($6 = 'ALL' or c.course = $6)
          order by c.level, c.name`,
        [...scope.params, filters.academicYear, filters.semester, filters.level, effectiveFilters.course]
      ),
      loadAnalysisRows(admin, effectiveFilters),
    ]);

    const visible = scoreAnalysisRows(rows).rows.filter((row) => row.average !== null);
    const teacherRankings = visible.map((row) => ({
      assignmentId: row.assignment_id,
      teacherId: row.teacher_id,
      teacherName: row.teacher_name,
      department: row.department,
      subjectCode: row.subject_code,
      subjectName: row.subject_name,
      subjectType: row.subject_type,
      electiveGroup: row.elective_group,
      teachingMode: row.teaching_mode,
      className: row.class_name,
      level: row.level,
      course: row.course,
      academicYear: row.academic_year,
      semester: row.semester,
      batch: row.batch,
      responseCount: row.response_count,
      averageScore: round2(row.average!),
      categoryAverages: Object.fromEntries([...row.categories].map(([category, counts]) =>
        [category, round2(averageRating(counts)!)])
      ),
      distribution: row.distribution.map(publishCount),
    })).sort((a, b) => b.averageScore - a.averageScore);

    const overallDist = emptyRatings();
    const overallCats = new Map<string, ReturnType<typeof emptyRatings>>();
    for (const row of visible) {
      addRatings(overallDist, row.distribution);
      for (const [category, ratings] of row.categories) {
        const counts = overallCats.get(category) ?? emptyRatings();
        addRatings(counts, ratings);
        overallCats.set(category, counts);
      }
    }
    const average = averageRating(overallDist);
    const visibleForms = forms.rows.filter((f) => f.submitted >= MIN_RESPONSES_TO_SHOW);
    const totalEligible = publishCount(visibleForms.reduce((n, f) => n + f.eligible, 0));
    const totalResponses = publishCount(visibleForms.reduce((n, f) => n + f.submitted, 0));

    const payload: AnalysisReportPayload = {
      scope: { ...filters, course: reportCourse },
      summary: {
        totalResponses,
        totalEligible,
        responseRate: responseRate(totalResponses, totalEligible),
        overallAverage: average === null ? null : round2(average),
        visibleTeachersCount: visible.length,
        hiddenTeachersCount: rows.filter((row) => row.response_count > 0 && row.response_count < MIN_RESPONSES_TO_SHOW).length,
      },
      teacherRankings,
      teacherComments: await loadAnalysisComments(visible, admin, 5000),
      categoryAverages: [...overallCats].map(([category, counts]) => ({
        category,
        average: round2(averageRating(counts)!),
      })),
      ratingDistribution: ratingDistribution(overallDist),
      classResponseRates: visibleForms.map((f) => {
        const eligible = publishCount(f.eligible);
        return {
          classId: f.class_id, className: f.class_name, level: f.level, course: f.course,
          academicYear: f.academic_year, semester: f.semester,
          eligible, submitted: f.submitted, rate: responseRate(f.submitted, eligible),
        };
      }),
      teacherSummaries: teacherSummaries(visible),
    };

    res.json(payload);
  })
);

/** Values for the filter drop-downs. An HOD only gets their own course. */
analysisRouter.get(
  '/filters',
  asyncHandler(async (req, res) => {
    const scope = rowFilter(req.admin!);

    const years = await db.query(
      `select distinct f.academic_year
         from forms f join classes c on c.id = f.class_id
        where ${scope.sql}
        order by f.academic_year desc`,
      scope.params
    );
    const courses = await db.query(
      `select distinct c.course from classes c where ${scope.sql} order by c.course`,
      scope.params
    );
    res.json({
      academicYears: years.rows.map((r) => r.academic_year),
      courses: courses.rows.map((r) => r.course),
      semesters: ['Semester I', 'Semester II', 'Semester III', 'Semester IV', 'Semester V', 'Semester VI'],
      levels: ['FY', 'SY', 'TY', 'PG-I', 'PG-II'],
    });
  })
);
