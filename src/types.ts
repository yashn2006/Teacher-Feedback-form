import type { RatingBand } from '../shared/ratingBand';

export type ClassLevel = 'FY' | 'SY' | 'TY' | 'PG-I' | 'PG-II';

export type FormStatus = 'draft' | 'open' | 'closed';
export type FormAvailability = FormStatus | 'scheduled' | 'expired';

export type FeedbackState = 'open' | 'not_eligible' | 'submitted' | 'closed' | 'none';

export type AdminRole = 'admin' | 'hod' | 'teacher';

export const TEACHING_MODES = ['Lecture', 'Practical', 'Lecture + Practical'] as const;
export type TeachingMode = (typeof TEACHING_MODES)[number];

export const SUBJECT_TYPES = ['Core', 'OE', 'Elective'] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];

export interface StudentElectiveChoice {
  electiveGroup: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectType: SubjectType;
}

export interface ActiveElectiveGroup {
  classId: string;
  semester: string;
  electiveGroup: string;
  subjectType: SubjectType;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    subjectType: SubjectType;
  }>;
}

export interface AcademicClass {
  id: string;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
  active?: boolean;
  minAttendance?: number;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  classId: string;
  semester: string;
  credits: number;
  subjectType: SubjectType;
  electiveGroup: string | null;
}

export interface Teacher {
  id: string;
  employeeCode: string;
  name: string;
  department: string;
  designation: string;
  email: string;
  active: boolean;
}

export interface TeacherWithLogin extends Teacher {
  login: { email: string; active: boolean } | null;
}

export interface TeachingAssignment {
  id: string;
  classId: string;
  semester: string;
  subjectId: string;
  teacherId: string;
  academicYear: string;
  batch: string | null;
  teachingMode: TeachingMode;
}

export interface StudentEnrollmentHistoryItem {
  academicYear: string;
  classId: string;
  className: string;
  semester: string;
  batch: string | null;
  attendancePercent: number;
  attendedClasses: number;
  totalClasses: number;
  status: 'active' | 'promoted';
  promotedAt: string | null;
  promotedToClassName: string | null;
  promotedToSemester: string | null;
  promotedToAcademicYear: string | null;
}

export interface StudentRecord {
  id: string;
  rollNumber: string;
  name: string;
  classId: string;
  className: string;
  course: string;
  level: ClassLevel;
  semester: string;
  academicYear?: string | null;
  batch: string | null;
  attendancePercent: number;
  attendedClasses: number;
  totalClasses: number;
  mustChangePassword: boolean;
  password: string;
  submittedFormIds: string[];
  submissionRecords?: Record<string, { submittedAt: string; referenceId: string }>;
  electiveChoices?: StudentElectiveChoice[];
  missingElectiveGroups?: string[];
  choicesLocked?: boolean;
  pastEnrollments?: StudentEnrollmentHistoryItem[];
}

export interface EvaluationQuestion {
  id: string;
  category: string;
  text: string;
  order: number;
}

export const AI_QUESTION_LIMITS = {
  minCount: 5,
  maxCount: 15,
  defaultCount: 8,
  maxInstructionsLength: 500,
  maxPreviousQuestions: 30,
  maxPreviousQuestionLength: 255,
} as const;

export interface GenerateQuestionsRequest {
  className?: string;
  semester?: string;
  course?: string;
  academicYear?: string;
  instructions?: string;
  count?: number;
  previousQuestions?: string[];
}

export interface EvaluationForm {
  id: string;
  title: string;
  classId: string;
  className: string;
  course: string;
  level: ClassLevel;
  semester: string;
  academicYear: string;
  minAttendance: number;
  openDate: string;
  closeDate: string;
  status: FormStatus;
  availability: FormAvailability;
  questionsLocked?: boolean;
  questions: EvaluationQuestion[];
  eligibleCount: number;
  submittedCount: number;
}

export interface SubjectTeacherPair {
  /** One row per teacher. A subject with two teachers appears twice, with different assignmentIds. */
  assignmentId: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectType: SubjectType;
  electiveGroup: string | null;
  teacherId: string;
  teacherName: string;
  teacherDesignation: string;
  teacherDepartment: string;
  batch: string | null;
  teachingMode: TeachingMode;
}

export interface StudentDashboardPayload {
  student: Omit<StudentRecord, 'password'>;
  form: EvaluationForm | null;
  feedbackState: FeedbackState;
  subjects: SubjectTeacherPair[];
  missingElectiveGroups: string[];
  submissionRecord?: { submittedAt: string; referenceId: string };
}

export interface FeedbackDraft {
  formId: string;
  rollNumber: string;
  // answers[assignmentId][questionId] = 1..5
  answers: Record<string, Record<string, number>>;
  // comments[assignmentId] = string
  comments: Record<string, string>;
  updatedAt: string;
}

export interface SubmittedFeedbackEntry {
  subjectId: string;
  teacherId: string;
  ratings: Record<string, number>;
  comment?: string;
}

export interface StoredResponseRecord {
  id: string;
  formId: string;
  classId: string;
  className: string;
  course: string;
  level: ClassLevel;
  semester: string;
  academicYear: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  teacherId: string;
  teacherName: string;
  department: string;
  submittedAt: string;
  ratings: Array<{ category: string; score: number }>;
  comment?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  course?: string; // Set only for HODs.
  designation: string;
  password: string;
}

export interface StaffSession extends Omit<AdminUser, 'password'> {
  teacherId?: string;
  mustChangePassword: boolean;
}

export interface AnalysisFilters {
  academicYear: string;
  level: ClassLevel | 'ALL';
  semester: string;
  course: string;
}

export type TeacherAnalysisFilters = Pick<AnalysisFilters, 'academicYear' | 'semester'>;

interface FeedbackReportScope extends TeacherAnalysisFilters {
  /** The server-applied course filter; null means all courses. */
  course: string | null;
}

export interface TeacherAnalysisListItem {
  id: string;
  name: string;
  department: string;
  overallAverage: number | null;
  band: RatingBand | null;
  responseCount: number;
  hiddenRowCount: number;
}

interface TeacherReportRowDetails {
  /** Included in admin and HOD reports. */
  assignmentId?: string;
  classId: string;
  className: string;
  level: ClassLevel;
  course: string;
  subjectCode: string;
  subjectName: string;
  subjectType: SubjectType;
  electiveGroup: string | null;
  academicYear: string;
  semester: string;
  batch: string | null;
  teachingMode: TeachingMode;
}

export type TeacherReportRow = TeacherReportRowDetails & (
  | { hidden: true }
  | {
      hidden: false;
      average: number | null;
      responseCount: number;
      eligibleCount: number | null;
      responseRate: number | null;
    }
);

export interface TeacherReportQuestion {
  text: string;
  category: string;
  average: number;
  responseCount: number;
  classes: Array<{ classId: string; className: string }>;
}

export interface AnalysisComment {
  text: string;
  /** Only administrators receive the anonymous response ID for moderation. */
  id?: string;
}

export interface RatingDistributionItem {
  rating: number;
  label: string;
  /** Ratings in buckets below the privacy threshold are suppressed. */
  count: number | null;
  percent: number | null;
}

export interface TeacherReportPayload extends Omit<TeacherAnalysisListItem, 'responseCount'> {
  scope: FeedbackReportScope;
  responseCount: number | null;
  rows: TeacherReportRow[];
  categories: Array<{ category: string; average: number }>;
  /** Sum of the 4 category averages (/20), or null if any category lacks a score. Omitted server-side for teachers. */
  totalMarksOutOf20?: number | null;
  questions: TeacherReportQuestion[];
  strengths: TeacherReportQuestion[];
  improvements: TeacherReportQuestion[];
  benchmarks: { class: number | null; course: number | null; college: number | null };
  distribution: RatingDistributionItem[];
  trend: Array<{ academicYear: string; semester: string; average: number }>;
  comments: AnalysisComment[];
  /** Available periods from a teacher's own report history. */
  filterOptions?: { academicYears: string[]; semesters: string[] };
}

export interface TeacherAiReportContent {
  summary: string;
  strengths: Array<{ point: string; evidence: string }>;
  improvements: Array<{ point: string; evidence: string; suggestedAction: string }>;
  trendNote: string;
  benchmarkNote: string;
  caveats: string;
}

export interface TeacherAiReport {
  id: string;
  teacherId: string;
  academicYear: string;
  semester: string | null;
  scopeCourse: string | null;
  content: TeacherAiReportContent;
  status: 'draft' | 'released';
  releasedAt: string | null;
}

export interface StaffTeacherAiReport extends TeacherAiReport {
  includeComments: boolean;
  dataHash: string;
  dataChanged: boolean;
  updatedAt: string;
}

export interface TeacherAnalysisItem {
  assignmentId: string;
  teacherId: string;
  teacherName: string;
  department: string;
  subjectCode: string;
  subjectName: string;
  subjectType: SubjectType;
  electiveGroup: string | null;
  teachingMode: TeachingMode;
  className: string;
  level: ClassLevel;
  course: string;
  academicYear: string;
  semester: string;
  batch: string | null;
  responseCount: number;
  averageScore: number;
  categoryAverages: Record<string, number>;
  distribution: Array<number | null>;
}

/** Notebook view: one teacher, the average in each class they teach, then one overall average. */
export interface TeacherSummaryItem {
  teacherId: string;
  teacherName: string;
  department: string;
  overallAverage: number;
  responseCount: number;
  classes: Array<{
    classId: string;
    className: string;
    level: ClassLevel;
    course: string;
    averageScore: number;
    responseCount: number;
  }>;
}

export interface AnalysisReportPayload {
  scope: FeedbackReportScope & { level: string };
  teacherSummaries?: TeacherSummaryItem[];
  summary: {
    totalResponses: number | null;
    totalEligible: number | null;
    responseRate: number | null;
    overallAverage: number | null;
    visibleTeachersCount: number;
    hiddenTeachersCount: number;
  };
  teacherRankings: TeacherAnalysisItem[];
  teacherComments: Record<string, AnalysisComment[]>;
  categoryAverages: Array<{ category: string; average: number }>;
  ratingDistribution: RatingDistributionItem[];
  classResponseRates: Array<{
    classId: string;
    className: string;
    level: ClassLevel;
    course: string;
    academicYear: string;
    semester: string;
    eligible: number | null;
    submitted: number;
    rate: number | null;
  }>;
}

export interface StudentImportRow {
  rowNumber: number;
  rollNumber: string;
  name: string;
  className: string;
  semester: string;
  batch: string | null;
  attendancePercent: number;
  attendedClasses?: number;
  totalClasses?: number;
  oeSubject?: string;
  electiveSubject?: string;
  valid: boolean;
  errors: string[];
}

export interface StudentChoiceImportRowInput {
  rowNumber: number;
  rollNumber: string;
  groupName: string;
  subjectName: string;
}

export type StudentChoiceImportRowStatus = 'ready' | 'unchanged' | 'locked' | 'error';

export interface StudentChoiceImportRowResult {
  rowNumber: number;
  rollNumber: string;
  studentName: string | null;
  className: string | null;
  semester: string | null;
  groupName: string;
  subjectName: string;
  resolvedSubjectCode: string | null;
  resolvedSubjectName: string | null;
  status: StudentChoiceImportRowStatus;
  errors: string[];
}

export interface StudentChoiceImportPreviewPayload {
  summary: {
    totalRows: number;
    readyRows: number;
    unchangedRows: number;
    lockedRows: number;
    errorRows: number;
  };
  rows: StudentChoiceImportRowResult[];
}

export interface StudentChoiceImportCommitPayload extends StudentChoiceImportPreviewPayload {
  updatedCount: number;
  skippedCount: number;
}

export interface BulkFormPreviewRow {
  classId: string;
  className: string;
  level: ClassLevel;
  course: string;
  semester: string;
  minAttendance: number;
  minAttendanceSource: 'class' | 'latest_form' | 'default';
  hasActiveTeacher: boolean;
  action: 'create' | 'skip';
  reason: string | null;
}

export interface BulkFormPreviewPayload {
  academicYear: string;
  openDate: string;
  closeDate: string;
  status: FormStatus;
  summary: {
    totalTargets: number;
    createCount: number;
    skipCount: number;
  };
  rows: BulkFormPreviewRow[];
}

export interface BulkFormCommitPayload {
  createdCount: number;
  skippedCount: number;
  createdForms: EvaluationForm[];
  skipped: Array<{ className: string; semester: string; reason: string }>;
}

export interface StudentPromotionPreviewRow {
  id: string;
  rollNumber: string;
  name: string;
  batch: string | null;
  attendancePercent: number;
  academicYear: string;
  choicesCount: number;
  submissionsCount: number;
  eligible: boolean;
  flags: string[];
  defaultSelected: boolean;
}

export interface StudentPromotionPreviewPayload {
  promotionType: 'semester' | 'year';
  sourceClassId: string;
  sourceClassName: string;
  sourceLevel: ClassLevel;
  sourceSemester: string;
  sourceAcademicYear: string;
  targetClassId: string;
  targetClassName: string;
  targetLevel: ClassLevel;
  targetSemester: string;
  targetAcademicYear: string;
  keepBatchDefault: boolean;
  isFinalYear: boolean;
  blockedReason: string | null;
  warnings: string[];
  targetChoiceGroups: string[];
  students: StudentPromotionPreviewRow[];
}

export interface StudentPromotionCommitPayload {
  promotionId: string;
  promotionType: 'semester' | 'year';
  promotedCount: number;
  sourceClassName: string;
  sourceSemester: string;
  sourceAcademicYear: string;
  targetClassName: string;
  targetSemester: string;
  targetAcademicYear: string;
  targetChoiceGroups: string[];
}

export interface TeacherImportRowInput {
  rowNumber: number;
  teacherName: string;
  teacherDepartment: string;
  className: string;
  semester: string;
  subjectName: string;
  subjectType?: string;
  electiveGroup?: string;
  teachingMode: string;
  batch: string;
  academicYear: string;
}

export type TeacherImportEntityStatus = 'create' | 'existing' | 'duplicate_in_file' | 'error';

export interface TeacherImportRowResult {
  rowNumber: number;
  teacherName: string;
  teacherDepartment: string;
  email: string;
  className: string;
  semester: string;
  subjectName: string;
  subjectType: string;
  electiveGroup: string | null;
  teachingMode: string;
  batch: string | null;
  academicYear: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  teacherStatus: TeacherImportEntityStatus;
  classStatus: TeacherImportEntityStatus;
  subjectStatus: TeacherImportEntityStatus;
  assignmentStatus: TeacherImportEntityStatus;
}

export interface TeacherImportSummary {
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningCount: number;
  teachers: { create: number; existing: number };
  classes: { create: number; existing: number };
  subjects: { create: number; existing: number };
  assignments: { create: number; existing: number; skippedDuplicates: number };
}

export interface TeacherImportPreviewPayload {
  summary: TeacherImportSummary;
  rows: TeacherImportRowResult[];
}

export interface TeacherImportCommitPayload extends TeacherImportPreviewPayload {
  created: {
    teachers: number;
    classes: number;
    subjects: number;
    assignments: number;
  };
  skippedAssignments: number;
  rejected: TeacherImportRowResult[];
}

export const RATING_SCALE: Array<{ value: 1 | 2 | 3 | 4 | 5; label: string }> = [
  { value: 1, label: 'Poor' },
  { value: 2, label: 'Fair' },
  { value: 3, label: 'Good' },
  { value: 4, label: 'Very good' },
  { value: 5, label: 'Excellent' },
];

export const QUESTION_CATEGORIES = [
  'Subject Mastery & Preparation',
  'Clarity & Communication',
  'Classroom Engagement',
  'Assessment & Availability',
] as const;

export const CLASS_LEVELS: ClassLevel[] = ['FY', 'SY', 'TY', 'PG-I', 'PG-II'];
