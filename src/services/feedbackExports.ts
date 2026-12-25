import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { MIN_RESPONSES_TO_SHOW, publishCount } from '../../shared/analysisPrivacy';
import { TEACHER_AI_REPORT_DISCLAIMER } from '../../shared/teacherAiReport';
import type { AnalysisReportPayload, RatingDistributionItem, TeacherAiReport, TeacherReportPayload, TeacherReportQuestion } from '../types';

type ReportCell = string | number;

interface ReportTable {
  name: string;
  headers: string[];
  rows: ReportCell[][];
}

const hidden = `Hidden (<${MIN_RESPONSES_TO_SHOW})`;
const unavailable = 'Not available';
const noResults = `Not enough responses to export (minimum ${MIN_RESPONSES_TO_SHOW}).`;
const privacyNote = `Groups with fewer than ${MIN_RESPONSES_TO_SHOW} responses are hidden.`;
const navy: [number, number, number] = [15, 27, 45];
const teal: [number, number, number] = [11, 110, 121];

function exportFilename(...parts: string[]) {
  const label = parts.join('_').replace(/[\x00-\x1f<>:"/\\|?*]+/g, ' ').replace(/\s+/g, '_');
  return `SIES_${label.slice(0, 140).replace(/[_.]+$/, '')}`;
}

function periodLabels(scope: TeacherReportPayload['scope']) {
  return {
    year: scope.academicYear === 'ALL' ? 'All academic years' : scope.academicYear,
    semester: scope.semester === 'ALL' ? 'All semesters' : scope.semester,
    course: scope.course ?? 'All courses',
  };
}

function participationRate(rate: number | null, responses: number | null, eligible: number | null) {
  if (publishCount(responses) === null || publishCount(eligible) === null) return hidden;
  return rate ?? unavailable;
}

function distributionTable(items: RatingDistributionItem[]): ReportTable {
  return {
    name: 'Rating Distribution',
    headers: ['Rating', 'Label', 'Ratings', 'Share (%)'],
    rows: items.map(({ rating, label, count, percent }) => {
      const visible = publishCount(count);
      return [rating, label, visible ?? hidden, visible === null ? hidden : percent ?? unavailable];
    }),
  };
}

function questionTable(name: string, questions: TeacherReportQuestion[]): ReportTable {
  return {
    name,
    headers: ['Question', 'Category', 'Source classes', 'Responses', 'Average (/5)'],
    rows: questions.filter((question) => publishCount(question.responseCount) !== null).map((question) => [
      question.text,
      question.category,
      question.classes.map((cls) => cls.className).join(', '),
      question.responseCount,
      question.average,
    ]),
  };
}

function savePdf(title: string, filename: string, tables: ReportTable[]) {
  const doc = new jsPDF({ format: 'a4', orientation: 'landscape', compress: true });
  doc.setProperties({ title, author: 'SIES Teacher Evaluation System' });
  const margin = { top: 31, bottom: 16, left: 13, right: 13 };
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  let nextY = margin.top;

  for (const table of tables) {
    autoTable(doc, {
      startY: nextY,
      margin,
      head: [
        [{ content: table.name, colSpan: table.headers.length, styles: { fillColor: teal } }],
        table.headers,
      ],
      body: table.rows.length > 0 ? table.rows : [
        [{ content: 'No qualifying data for this section.', colSpan: table.headers.length }],
      ],
      theme: 'striped',
      styles: { fontSize: 9, cellPadding: 2, textColor: navy, overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: navy, textColor: [255, 255, 255] },
      pageBreak: 'avoid',
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
    });
    nextY = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFillColor(...navy);
    doc.rect(0, 0, width, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('SIES Teacher Evaluation System', margin.left, 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(title, margin.left, 19);

    doc.setTextColor(...navy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(privacyNote, margin.left, height - 8);
    doc.text(`Page ${page} of ${pageCount}`, width - margin.right, height - 8, { align: 'right' });
  }
  doc.save(`${filename}.pdf`);
}

function interpretationTable(report: TeacherAiReport): ReportTable {
  const { content } = report;
  const period = periodLabels({ academicYear: report.academicYear, semester: report.semester ?? 'ALL', course: report.scopeCourse });
  return {
    name: 'AI Interpretation',
    headers: ['Section', 'Interpretation'],
    rows: [
      ['Disclaimer', TEACHER_AI_REPORT_DISCLAIMER],
      ['Period and scope', `${period.year} / ${period.semester} / ${period.course}`],
      ['Summary', content.summary],
      ...content.strengths.map(({ point, evidence }) => ['Strength', `${point}\nEvidence: ${evidence}`]),
      ...content.improvements.map(({ point, evidence, suggestedAction }) => [
        'Area to improve', `${point}\nEvidence: ${evidence}\nSuggested action: ${suggestedAction}`,
      ]),
      ['Trend', content.trendNote], ['Benchmarks', content.benchmarkNote], ['Caveats', content.caveats],
    ],
  };
}

function teacherReportDocument(report: TeacherReportPayload, includeComments = false, interpretation?: TeacherAiReport | null) {
  const responses = publishCount(report.responseCount);
  if (report.overallAverage === null || responses === null) throw new Error(noResults);

  const isTeacherView = report.filterOptions !== undefined;
  const includeTotal = !isTeacherView && Object.prototype.hasOwnProperty.call(report, 'totalMarksOutOf20');
  const totalValue: ReportCell = report.totalMarksOutOf20 ?? unavailable;
  const period = periodLabels(report.scope);
  const benchmarks: ReportCell[][] = [
    ['Teacher', report.overallAverage],
    ['Same class', report.benchmarks.class ?? unavailable],
    ['Same course', report.benchmarks.course ?? unavailable],
  ];
  if (report.scope.course === null) benchmarks.push(['Whole college', report.benchmarks.college ?? unavailable]);

  const tables: ReportTable[] = [
    {
      name: 'Summary',
      headers: ['Measure', 'Value'],
      rows: [
        ['Teacher', report.name], ['Department', report.department],
        ['Academic year', period.year], ['Semester', period.semester], ['Course scope', period.course],
        ['Overall average (/5)', report.overallAverage],
        ...(includeTotal ? [['Total marks (/20)', totalValue] as ReportCell[]] : []),
        ['Rating band', report.band ?? unavailable],
        ['Visible responses', responses],
      ],
    },
    {
      name: 'Class-wise Results',
      headers: ['Class', 'Course', 'Subject', 'Type', 'Year / semester', 'Mode / batch', 'Average (/5)', 'Responses', 'Eligible', 'Rate (%)'],
      rows: report.rows.map((row) => {
        const metrics = row.hidden || publishCount(row.responseCount) === null
          ? [hidden, '-', '-', '-']
          : [row.average ?? unavailable, row.responseCount, publishCount(row.eligibleCount) ?? hidden,
              participationRate(row.responseRate, row.responseCount, row.eligibleCount)];
        const typeLabel = row.electiveGroup ? `${row.subjectType} (${row.electiveGroup})` : row.subjectType;
        return [
          row.className, row.course, `${row.subjectCode} - ${row.subjectName}`, typeLabel, `${row.academicYear} / ${row.semester}`,
          `${row.teachingMode} / ${row.batch ?? 'All batches'}`, ...metrics,
        ];
      }),
    },
    {
      name: 'Category Averages', headers: ['Category', 'Average (/5)'],
      rows: [
        ...report.categories.map(({ category, average }) => [category, average]),
        ...(includeTotal ? [['Total marks (/20)', totalValue] as ReportCell[]] : []),
      ],
    },
    ...(isTeacherView ? [questionTable('Question Results', report.questions)] : [
      { name: 'Benchmark Comparison', headers: ['Group', 'Average (/5)'], rows: benchmarks },
      questionTable('Strengths', report.strengths),
      questionTable('Areas for Improvement', report.improvements),
    ]),
    distributionTable(report.distribution),
    {
      name: 'Rating Trend', headers: ['Academic year', 'Semester', 'Average (/5)'],
      rows: report.trend.map(({ academicYear, semester, average }) => [academicYear, semester, average]),
    },
  ];

  if (interpretation?.status === 'released' && interpretation.teacherId === report.id) {
    tables.splice(1, 0, interpretationTable(interpretation));
  }

  if (includeComments && report.scope.course === null) {
    // The server supplies comment IDs to admins only. Export the text alone.
    const comments = report.comments.filter((comment) => comment.id).map((comment) => [comment.text]);
    if (comments.length > 0) {
      tables.push({ name: 'Anonymous Student Comments', headers: ['Comment'], rows: comments });
    }
  }

  return {
    title: 'Teacher Feedback Report',
    filename: exportFilename('Teacher_Feedback', report.name, period.year, period.semester, period.course),
    tables,
  };
}

function saveExcel(filename: string, tables: ReportTable[]) {
  const workbook = XLSX.utils.book_new();
  for (const table of tables) {
    const sheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows]);
    sheet['!cols'] = table.headers.map((header, index) => ({
      wch: Math.min(52, table.rows.reduce((width, row) => Math.max(width, String(row[index]).length + 2), header.length + 2)),
    }));
    XLSX.utils.book_append_sheet(workbook, sheet, table.name);
  }
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function downloadTeacherReportPdf(report: TeacherReportPayload, includeComments = false, interpretation?: TeacherAiReport | null) {
  const { title, filename, tables } = teacherReportDocument(report, includeComments, interpretation);
  savePdf(title, filename, tables);
}

export function downloadTeacherReportExcel(report: TeacherReportPayload, includeComments = false, interpretation?: TeacherAiReport | null) {
  const { filename, tables } = teacherReportDocument(report, includeComments, interpretation);
  saveExcel(filename, tables);
}

function analysisDocument(report: AnalysisReportPayload) {
  const { scope, summary } = report;
  const period = periodLabels(scope);
  const level = scope.level === 'ALL' ? 'All levels' : scope.level;
  let title = 'Institution Feedback Report';
  if (scope.level !== 'ALL') title = 'Class Feedback Report';
  else if (scope.course !== null) title = 'Course Feedback Report';

  const teachers = report.teacherRankings.filter((row) => publishCount(row.responseCount) !== null).sort((a, b) =>
    a.teacherName.localeCompare(b.teacherName) || a.className.localeCompare(b.className) ||
    a.academicYear.localeCompare(b.academicYear) || a.semester.localeCompare(b.semester) ||
    a.subjectCode.localeCompare(b.subjectCode) || (a.batch ?? '').localeCompare(b.batch ?? '')
  );
  if (teachers.length === 0) throw new Error(noResults);

  const tables: ReportTable[] = [
    {
      name: 'Summary',
      headers: ['Measure', 'Value'],
      rows: [
        ['Report', title], ['Academic year', period.year], ['Semester', period.semester],
        ['Course scope', period.course], ['Class level', level],
        ['Overall average (/5)', summary.overallAverage ?? unavailable],
        ['Submitted evaluations', publishCount(summary.totalResponses) ?? hidden],
        ['Eligible students', publishCount(summary.totalEligible) ?? hidden],
        ['Response rate (%)', participationRate(summary.responseRate, summary.totalResponses, summary.totalEligible)],
        ['Published teaching assignments', teachers.length], ['Publication rule', privacyNote],
      ],
    },
    {
      name: 'Teachers',
      headers: ['Teacher', 'Department', 'Class', 'Course', 'Subject code', 'Subject', 'Type', 'Choice group', 'Year', 'Semester',
        'Teaching mode', 'Batch', 'Responses', 'Average (/5)'],
      rows: teachers.map((row) => [
        row.teacherName, row.department, row.className, row.course, row.subjectCode, row.subjectName,
        row.subjectType, row.electiveGroup ?? '', row.academicYear, row.semester, row.teachingMode,
        row.batch ?? 'All batches', row.responseCount, row.averageScore,
      ]),
    },
    {
      name: 'Class Response Rates',
      headers: ['Class', 'Course', 'Academic year', 'Semester', 'Submitted', 'Eligible', 'Rate (%)'],
      rows: report.classResponseRates.filter((row) => publishCount(row.submitted) !== null).map((row) => [
        row.className, row.course, row.academicYear, row.semester, row.submitted, publishCount(row.eligible) ?? hidden,
        participationRate(row.rate, row.submitted, row.eligible),
      ]),
    },
    {
      name: 'Category Averages', headers: ['Category', 'Average (/5)'],
      rows: report.categoryAverages.map(({ category, average }) => [category, average]),
    },
    distributionTable(report.ratingDistribution),
  ];
  return { title, filename: exportFilename(title, level, period.course, period.year, period.semester), tables };
}

export function downloadAnalysisPdf(report: AnalysisReportPayload) {
  const { title, filename, tables } = analysisDocument(report);
  savePdf(title, filename, tables);
}

export function downloadAnalysisExcel(report: AnalysisReportPayload) {
  const { filename, tables } = analysisDocument(report);
  saveExcel(filename, tables);
}
