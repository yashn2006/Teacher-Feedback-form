import {
  AcademicClass,
  AdminUser,
  EvaluationForm,
  EvaluationQuestion,
  StoredResponseRecord,
  StudentRecord,
  Subject,
  Teacher,
  TeachingAssignment,
} from '../types';

export interface MockDatabase {
  classes: AcademicClass[];
  subjects: Subject[];
  teachers: Teacher[];
  assignments: TeachingAssignment[];
  students: StudentRecord[];
  forms: Omit<EvaluationForm, 'availability'>[];
  responses: StoredResponseRecord[];
  admins: AdminUser[];
}

export const DEFAULT_QUESTIONS: EvaluationQuestion[] = [
  {
    id: 'q1',
    category: 'Subject Mastery & Preparation',
    text: 'The teacher demonstrates thorough knowledge and preparation in every lecture.',
    order: 1,
  },
  {
    id: 'q2',
    category: 'Subject Mastery & Preparation',
    text: 'Syllabus topics are covered systematically and connected to practical applications.',
    order: 2,
  },
  {
    id: 'q3',
    category: 'Clarity & Communication',
    text: 'Concepts are explained clearly with structured steps and relevant examples.',
    order: 3,
  },
  {
    id: 'q4',
    category: 'Clarity & Communication',
    text: 'The pace of teaching allows students to understand and take notes comfortably.',
    order: 4,
  },
  {
    id: 'q5',
    category: 'Classroom Engagement',
    text: 'The teacher encourages questions, dialogue, and active classroom participation.',
    order: 5,
  },
  {
    id: 'q6',
    category: 'Classroom Engagement',
    text: 'Study materials, notes, or lab references shared support effective learning.',
    order: 6,
  },
  {
    id: 'q7',
    category: 'Assessment & Availability',
    text: 'Internal assessments and assignments are evaluated fairly with helpful feedback.',
    order: 7,
  },
  {
    id: 'q8',
    category: 'Assessment & Availability',
    text: 'The teacher is approachable outside class hours for resolving academic doubts.',
    order: 8,
  },
];

function makeRatings(scores: [number, number, number, number, number, number, number, number]) {
  return DEFAULT_QUESTIONS.map((q, idx) => ({
    category: q.category,
    score: scores[idx],
  }));
}

function generateMockResponses(): StoredResponseRecord[] {
  const records: StoredResponseRecord[] = [];
  const addBatch = (
    count: number,
    meta: Omit<StoredResponseRecord, 'id' | 'submittedAt' | 'ratings' | 'comment'>,
    baseScores: [number, number, number, number, number, number, number, number],
    sampleComments: string[]
  ) => {
    for (let i = 0; i < count; i++) {
      const varied = baseScores.map((s, idx) => {
        const offset = ((i + idx) % 3 === 0 ? 0 : (i + idx) % 4 === 0 ? -1 : 1);
        const raw = s + (s === 5 && offset > 0 ? 0 : offset === 1 && s >= 4 ? 0 : offset);
        return Math.max(1, Math.min(5, raw));
      }) as [number, number, number, number, number, number, number, number];

      records.push({
        id: `resp-${meta.formId}-${meta.subjectId}-${i + 1}`,
        ...meta,
        submittedAt: `2026-11-${String(10 + (i % 3)).padStart(2, '0')}T10:${String(12 + i).padStart(2, '0')}:00Z`,
        ratings: makeRatings(varied),
        comment: i < sampleComments.length ? sampleComments[i] : undefined,
      });
    }
  };

  // SY B.Sc. Computer Science (Sem III) - 42 responses for 4 teachers, plus 3 responses (<5 hidden!) for 1 visiting faculty
  addBatch(
    42,
    {
      formId: 'form-sycs-sem3',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      academicYear: '2026-27',
      subjectId: 'sub-cs301',
      subjectCode: 'CS301',
      subjectName: 'Data Structures & Algorithms',
      teacherId: 'tch-1',
      teacherName: 'Dr. Meera Krishnan',
      department: 'Computer Science',
    },
    [5, 5, 4, 4, 5, 4, 5, 5],
    [
      'Step-by-step dry runs of tree and graph traversals made complex topics very clear.',
      'Consistently shares well-annotated lab problem sheets before practicals.',
      'Always stays back after class to help debug pointer and recursion doubts.',
    ]
  );

  addBatch(
    42,
    {
      formId: 'form-sycs-sem3',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      academicYear: '2026-27',
      subjectId: 'sub-cs302',
      subjectCode: 'CS302',
      subjectName: 'Database Management Systems',
      teacherId: 'tch-2',
      teacherName: 'Prof. Rajeshwari Menon',
      department: 'Computer Science',
    },
    [4, 5, 4, 4, 4, 4, 4, 4],
    [
      'Normalization and SQL query tuning sessions were practical and engaging.',
      'More real-world transaction deadlock case studies would be great.',
    ]
  );

  addBatch(
    42,
    {
      formId: 'form-sycs-sem3',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      academicYear: '2026-27',
      subjectId: 'sub-cs303',
      subjectCode: 'CS303',
      subjectName: 'Operating Systems',
      teacherId: 'tch-3',
      teacherName: 'Prof. Arvind Joshi',
      department: 'Computer Science',
    },
    [4, 4, 3, 4, 4, 3, 4, 4],
    [
      'Process scheduling diagrams are helpful, though pace in memory management was brisk.',
      'Helpful guidance during shell scripting lab assignments.',
    ]
  );

  addBatch(
    42,
    {
      formId: 'form-sycs-sem3',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      academicYear: '2026-27',
      subjectId: 'sub-cs304',
      subjectCode: 'CS304',
      subjectName: 'Web Technologies',
      teacherId: 'tch-4',
      teacherName: 'Prof. Siddharth Kulkarni',
      department: 'Computer Science',
    },
    [5, 4, 5, 4, 5, 5, 4, 4],
    [
      'Live coding demonstrations in TypeScript and REST APIs helped bridge theory and projects.',
    ]
  );

  // FY B.Sc. Computer Science (Sem I) - 36 responses
  addBatch(
    36,
    {
      formId: 'form-fycs-sem1',
      classId: 'cls-fycs',
      className: 'FY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'FY',
      semester: 'Semester I',
      academicYear: '2026-27',
      subjectId: 'sub-cs101',
      subjectCode: 'CS101',
      subjectName: 'Programming Fundamentals in C',
      teacherId: 'tch-5',
      teacherName: 'Prof. Ananya Deshpande',
      department: 'Computer Science',
    },
    [5, 4, 5, 5, 4, 4, 5, 5],
    ['Very patient with first-year students learning programming from scratch.']
  );

  // TY B.Sc. Computer Science (Sem V) - 31 responses + 3 responses for elective teacher (< 5 hidden rule!)
  addBatch(
    31,
    {
      formId: 'form-tycs-sem5',
      classId: 'cls-tycs',
      className: 'TY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      subjectId: 'sub-cs501',
      subjectCode: 'CS501',
      subjectName: 'Artificial Intelligence & Search',
      teacherId: 'tch-1',
      teacherName: 'Dr. Meera Krishnan',
      department: 'Computer Science',
    },
    [5, 5, 5, 4, 5, 5, 4, 5],
    ['Excellent heuristic search walkthroughs and seminar mentoring.']
  );

  addBatch(
    3, // Intentionally < 5 responses to demonstrate anonymity threshold filtering
    {
      formId: 'form-tycs-sem5',
      classId: 'cls-tycs',
      className: 'TY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      subjectId: 'sub-cs502',
      subjectCode: 'CS502',
      subjectName: 'Cloud Architecture (Honors Elective)',
      teacherId: 'tch-9',
      teacherName: 'Prof. Vivek Gokhale',
      department: 'Computer Science',
    },
    [4, 4, 4, 4, 4, 4, 4, 4],
    ['Small elective batch; insightful container orchestration walkthroughs.']
  );

  // TY B.Sc. IT (Sem V) - 48 responses (Closed form)
  addBatch(
    48,
    {
      formId: 'form-tyit-sem5',
      classId: 'cls-tyit',
      className: 'TY B.Sc. Information Technology',
      course: 'B.Sc. Information Technology',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      subjectId: 'sub-it501',
      subjectCode: 'IT501',
      subjectName: 'Enterprise Java & Microservices',
      teacherId: 'tch-6',
      teacherName: 'Dr. Nikhil Bhatia',
      department: 'Information Technology',
    },
    [5, 4, 4, 4, 4, 5, 4, 4],
    ['Clear Spring Boot architecture explanations and prompt lab reviews.']
  );

  addBatch(
    48,
    {
      formId: 'form-tyit-sem5',
      classId: 'cls-tyit',
      className: 'TY B.Sc. Information Technology',
      course: 'B.Sc. Information Technology',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      subjectId: 'sub-it502',
      subjectCode: 'IT502',
      subjectName: 'Information Security & Audit',
      teacherId: 'tch-7',
      teacherName: 'Prof. Kavita Sawant',
      department: 'Information Technology',
    },
    [4, 4, 4, 3, 4, 4, 4, 4],
    ['Well-curated OWASP case studies during tutorial sessions.']
  );

  // PG-I & PG-II M.Sc. Computer Science
  addBatch(
    22,
    {
      formId: 'form-pg1cs-sem1',
      classId: 'cls-pg1cs',
      className: 'PG-I M.Sc. Computer Science',
      course: 'M.Sc. Computer Science',
      level: 'PG-I',
      semester: 'Semester I',
      academicYear: '2026-27',
      subjectId: 'sub-pg101',
      subjectCode: 'MSC101',
      subjectName: 'Advanced Algorithms & Complexity',
      teacherId: 'tch-8',
      teacherName: 'Dr. Hemant Parikh',
      department: 'Computer Science',
    },
    [5, 5, 4, 4, 5, 4, 5, 5],
    ['Rigorous proof-oriented lectures with research paper discussions.']
  );

  addBatch(
    4, // Intentionally < 5 responses for PG-II seminar to verify privacy hide rule
    {
      formId: 'form-pg2cs-sem3',
      classId: 'cls-pg2cs',
      className: 'PG-II M.Sc. Computer Science',
      course: 'M.Sc. Computer Science',
      level: 'PG-II',
      semester: 'Semester III',
      academicYear: '2026-27',
      subjectId: 'sub-pg301',
      subjectCode: 'MSC301',
      subjectName: 'Distributed Systems Research Seminar',
      teacherId: 'tch-10',
      teacherName: 'Dr. Shalini Rao',
      department: 'Computer Science',
    },
    [5, 4, 5, 4, 5, 4, 5, 4],
    []
  );

  return records;
}

export const INITIAL_MOCK_DB: MockDatabase = {
  classes: [
    {
      id: 'cls-fycs',
      name: 'FY B.Sc. Computer Science',
      level: 'FY',
      course: 'B.Sc. Computer Science',
      division: 'A',
      semesters: ['Semester I', 'Semester II'],
    },
    {
      id: 'cls-sycs',
      name: 'SY B.Sc. Computer Science',
      level: 'SY',
      course: 'B.Sc. Computer Science',
      division: 'A',
      semesters: ['Semester III', 'Semester IV'],
    },
    {
      id: 'cls-tycs',
      name: 'TY B.Sc. Computer Science',
      level: 'TY',
      course: 'B.Sc. Computer Science',
      division: 'A',
      semesters: ['Semester V', 'Semester VI'],
    },
    {
      id: 'cls-tyit',
      name: 'TY B.Sc. Information Technology',
      level: 'TY',
      course: 'B.Sc. Information Technology',
      division: 'A',
      semesters: ['Semester V', 'Semester VI'],
    },
    {
      id: 'cls-pg1cs',
      name: 'PG-I M.Sc. Computer Science',
      level: 'PG-I',
      course: 'M.Sc. Computer Science',
      division: 'A',
      semesters: ['Semester I', 'Semester II'],
    },
    {
      id: 'cls-pg2cs',
      name: 'PG-II M.Sc. Computer Science',
      level: 'PG-II',
      course: 'M.Sc. Computer Science',
      division: 'A',
      semesters: ['Semester III', 'Semester IV'],
    },
  ],
  subjects: [
    { id: 'sub-cs101', code: 'CS101', name: 'Programming Fundamentals in C', classId: 'cls-fycs', semester: 'Semester I', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs102', code: 'CS102', name: 'Discrete Mathematics', classId: 'cls-fycs', semester: 'Semester I', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs301', code: 'CS301', name: 'Data Structures & Algorithms', classId: 'cls-sycs', semester: 'Semester III', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs302', code: 'CS302', name: 'Database Management Systems', classId: 'cls-sycs', semester: 'Semester III', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs303', code: 'CS303', name: 'Operating Systems', classId: 'cls-sycs', semester: 'Semester III', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs304', code: 'CS304', name: 'Web Technologies', classId: 'cls-sycs', semester: 'Semester III', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs305', code: 'CS305', name: 'Linear Algebra & Statistics', classId: 'cls-sycs', semester: 'Semester III', credits: 3, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs501', code: 'CS501', name: 'Artificial Intelligence & Search', classId: 'cls-tycs', semester: 'Semester V', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-cs502', code: 'CS502', name: 'Cloud Architecture (Honors Elective)', classId: 'cls-tycs', semester: 'Semester V', credits: 3, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-it501', code: 'IT501', name: 'Enterprise Java & Microservices', classId: 'cls-tyit', semester: 'Semester V', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-it502', code: 'IT502', name: 'Information Security & Audit', classId: 'cls-tyit', semester: 'Semester V', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-pg101', code: 'MSC101', name: 'Advanced Algorithms & Complexity', classId: 'cls-pg1cs', semester: 'Semester I', credits: 4, subjectType: 'Core', electiveGroup: null },
    { id: 'sub-pg301', code: 'MSC301', name: 'Distributed Systems Research Seminar', classId: 'cls-pg2cs', semester: 'Semester III', credits: 4, subjectType: 'Core', electiveGroup: null },
  ],
  teachers: [
    { id: 'tch-1', employeeCode: 'SIES-F104', name: 'Dr. Meera Krishnan', department: 'Computer Science', designation: 'Associate Professor', email: 'meera.krishnan@sies.edu.in', active: true },
    { id: 'tch-2', employeeCode: 'SIES-F112', name: 'Prof. Rajeshwari Menon', department: 'Computer Science', designation: 'Assistant Professor', email: 'rajeshwari.m@sies.edu.in', active: true },
    { id: 'tch-3', employeeCode: 'SIES-F118', name: 'Prof. Arvind Joshi', department: 'Computer Science', designation: 'Assistant Professor', email: 'arvind.joshi@sies.edu.in', active: true },
    { id: 'tch-4', employeeCode: 'SIES-F126', name: 'Prof. Siddharth Kulkarni', department: 'Computer Science', designation: 'Assistant Professor', email: 'siddharth.k@sies.edu.in', active: true },
    { id: 'tch-5', employeeCode: 'SIES-F131', name: 'Prof. Ananya Deshpande', department: 'Computer Science', designation: 'Assistant Professor', email: 'ananya.d@sies.edu.in', active: true },
    { id: 'tch-6', employeeCode: 'SIES-F204', name: 'Dr. Nikhil Bhatia', department: 'Information Technology', designation: 'Professor & HOD', email: 'nikhil.bhatia@sies.edu.in', active: true },
    { id: 'tch-7', employeeCode: 'SIES-F211', name: 'Prof. Kavita Sawant', department: 'Information Technology', designation: 'Assistant Professor', email: 'kavita.sawant@sies.edu.in', active: true },
    { id: 'tch-8', employeeCode: 'SIES-F101', name: 'Dr. Hemant Parikh', department: 'Computer Science', designation: 'Professor & HOD', email: 'hemant.parikh@sies.edu.in', active: true },
    { id: 'tch-9', employeeCode: 'SIES-F142', name: 'Prof. Vivek Gokhale', department: 'Computer Science', designation: 'Visiting Faculty', email: 'vivek.gokhale@sies.edu.in', active: true },
    { id: 'tch-10', employeeCode: 'SIES-F149', name: 'Dr. Shalini Rao', department: 'Computer Science', designation: 'Adjunct Professor', email: 'shalini.rao@sies.edu.in', active: true },
  ],
  assignments: [
    { id: 'asg-1', classId: 'cls-sycs', semester: 'Semester III', subjectId: 'sub-cs301', teacherId: 'tch-1', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-2', classId: 'cls-sycs', semester: 'Semester III', subjectId: 'sub-cs302', teacherId: 'tch-2', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-3', classId: 'cls-sycs', semester: 'Semester III', subjectId: 'sub-cs303', teacherId: 'tch-3', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-4', classId: 'cls-sycs', semester: 'Semester III', subjectId: 'sub-cs304', teacherId: 'tch-4', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-5', classId: 'cls-sycs', semester: 'Semester III', subjectId: 'sub-cs305', teacherId: 'tch-5', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-6', classId: 'cls-fycs', semester: 'Semester I', subjectId: 'sub-cs101', teacherId: 'tch-5', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-7', classId: 'cls-fycs', semester: 'Semester I', subjectId: 'sub-cs102', teacherId: 'tch-8', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-8', classId: 'cls-tycs', semester: 'Semester V', subjectId: 'sub-cs501', teacherId: 'tch-1', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-9', classId: 'cls-tycs', semester: 'Semester V', subjectId: 'sub-cs502', teacherId: 'tch-9', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-10', classId: 'cls-tyit', semester: 'Semester V', subjectId: 'sub-it501', teacherId: 'tch-6', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-11', classId: 'cls-tyit', semester: 'Semester V', subjectId: 'sub-it502', teacherId: 'tch-7', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-12', classId: 'cls-pg1cs', semester: 'Semester I', subjectId: 'sub-pg101', teacherId: 'tch-8', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
    { id: 'asg-13', classId: 'cls-pg2cs', semester: 'Semester III', subjectId: 'sub-pg301', teacherId: 'tch-10', academicYear: '2026-27', batch: null, teachingMode: 'Lecture + Practical' },
  ],
  students: [
    {
      id: 'stu-1',
      rollNumber: '24CS001',
      name: 'Aarav Kulkarni',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      batch: null,
      attendancePercent: 86,
      attendedClasses: 129,
      totalClasses: 150,
      mustChangePassword: true,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-2',
      rollNumber: '24CS002',
      name: 'Sneha Nair',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      batch: null,
      attendancePercent: 91,
      attendedClasses: 137,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-3',
      rollNumber: '24CS003',
      name: 'Rohan Deshmukh',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      batch: null,
      attendancePercent: 68,
      attendedClasses: 102,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-4',
      rollNumber: '24CS004',
      name: 'Priya Iyer',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      batch: null,
      attendancePercent: 84,
      attendedClasses: 126,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: ['form-sycs-sem3'],
      submissionRecords: {
        'form-sycs-sem3': {
          submittedAt: '2026-11-11T14:22:00Z',
          referenceId: 'SIES-EV-2611-8402',
        },
      },
    },
    {
      id: 'stu-5',
      rollNumber: '24IT001',
      name: 'Kabir Shah',
      classId: 'cls-tyit',
      className: 'TY B.Sc. Information Technology',
      course: 'B.Sc. Information Technology',
      level: 'TY',
      semester: 'Semester V',
      batch: null,
      attendancePercent: 88,
      attendedClasses: 132,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-6',
      rollNumber: '25CS012',
      name: 'Tanvi Patwardhan',
      classId: 'cls-fycs',
      className: 'FY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'FY',
      semester: 'Semester I',
      batch: null,
      attendancePercent: 79,
      attendedClasses: 118,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-7',
      rollNumber: '23CS019',
      name: 'Aditya Verma',
      classId: 'cls-tycs',
      className: 'TY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'TY',
      semester: 'Semester V',
      batch: null,
      attendancePercent: 82,
      attendedClasses: 123,
      totalClasses: 150,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
    {
      id: 'stu-8',
      rollNumber: '26PG004',
      name: 'Neha Chawla',
      classId: 'cls-pg1cs',
      className: 'PG-I M.Sc. Computer Science',
      course: 'M.Sc. Computer Science',
      level: 'PG-I',
      semester: 'Semester I',
      batch: null,
      attendancePercent: 93,
      attendedClasses: 112,
      totalClasses: 120,
      mustChangePassword: false,
      password: 'Password@123',
      submittedFormIds: [],
    },
  ],
  forms: [
    {
      id: 'form-sycs-sem3',
      title: 'End-Semester Faculty Feedback · SY B.Sc. CS (Sem III)',
      classId: 'cls-sycs',
      className: 'SY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'SY',
      semester: 'Semester III',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-11-05',
      closeDate: '2026-11-25',
      status: 'open',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 58,
      submittedCount: 42,
    },
    {
      id: 'form-fycs-sem1',
      title: 'End-Semester Faculty Feedback · FY B.Sc. CS (Sem I)',
      classId: 'cls-fycs',
      className: 'FY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'FY',
      semester: 'Semester I',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-11-05',
      closeDate: '2026-11-25',
      status: 'open',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 60,
      submittedCount: 36,
    },
    {
      id: 'form-tycs-sem5',
      title: 'End-Semester Faculty Feedback · TY B.Sc. CS (Sem V)',
      classId: 'cls-tycs',
      className: 'TY B.Sc. Computer Science',
      course: 'B.Sc. Computer Science',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-11-05',
      closeDate: '2026-11-25',
      status: 'open',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 45,
      submittedCount: 31,
    },
    {
      id: 'form-tyit-sem5',
      title: 'End-Semester Faculty Feedback · TY B.Sc. IT (Sem V)',
      classId: 'cls-tyit',
      className: 'TY B.Sc. Information Technology',
      course: 'B.Sc. Information Technology',
      level: 'TY',
      semester: 'Semester V',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-10-15',
      closeDate: '2026-11-02',
      status: 'closed',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 54,
      submittedCount: 48,
    },
    {
      id: 'form-pg1cs-sem1',
      title: 'Postgraduate Faculty Evaluation · PG-I M.Sc. CS (Sem I)',
      classId: 'cls-pg1cs',
      className: 'PG-I M.Sc. Computer Science',
      course: 'M.Sc. Computer Science',
      level: 'PG-I',
      semester: 'Semester I',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-11-01',
      closeDate: '2026-11-22',
      status: 'open',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 28,
      submittedCount: 22,
    },
    {
      id: 'form-pg2cs-sem3',
      title: 'Postgraduate Faculty Evaluation · PG-II M.Sc. CS (Sem III)',
      classId: 'cls-pg2cs',
      className: 'PG-II M.Sc. Computer Science',
      course: 'M.Sc. Computer Science',
      level: 'PG-II',
      semester: 'Semester III',
      academicYear: '2026-27',
      minAttendance: 75,
      openDate: '2026-11-18',
      closeDate: '2026-12-05',
      status: 'draft',
      questions: DEFAULT_QUESTIONS,
      eligibleCount: 24,
      submittedCount: 4,
    },
  ],
  responses: generateMockResponses(),
  admins: [
    {
      id: 'adm-1',
      email: 'admin@sies.edu.in',
      name: 'Dr. Sunita Sawant',
      role: 'admin',
      designation: 'IQAC Coordinator & System Admin',
      password: 'Admin@2026',
    },
    {
      id: 'adm-2',
      email: 'hod.cs@sies.edu.in',
      name: 'Dr. Hemant Parikh',
      role: 'hod',
      course: 'B.Sc. Computer Science',
      designation: 'Head of Department · Computer Science',
      password: 'Hod@2026',
    },
    {
      id: 'adm-3',
      email: 'hod.it@sies.edu.in',
      name: 'Dr. Nikhil Bhatia',
      role: 'hod',
      course: 'B.Sc. Information Technology',
      designation: 'Head of Department · Information Technology',
      password: 'Hod@2026',
    },
  ],
};
