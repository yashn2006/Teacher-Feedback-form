import { createHash } from 'node:crypto';
import { publishCount } from '../shared/analysisPrivacy';
import { TEACHER_AI_REPORT_LIMITS } from '../shared/teacherAiReport';
import { QUESTION_CATEGORIES } from '../src/types';
import type { TeacherReportPayload, TeacherReportQuestion } from '../src/types';

// Forward only ordinary survey vocabulary from free text. Unknown words (including names),
// identifier-shaped tokens, and contact details are never passed through as written.
const surveyWords = new Set(`
  a about across activities activity additional after all also an and answer answered answers appropriate are as
  ask asked assessment assignments at available average be been before better both by can category checks class
  classes classroom clear clearer clearly college come comment comments communication concept concepts concise
  constructive content course covered covers discussion discussions does during easy effective effectively
  engage engaged engagement enough encourages engaging example examples explains explained explain explanations
  fair feedback focus follow for from gives give good group had has have help helpful how improvement improve
  in includes instructions is it item its keep lab learning lecture lectures less lesson lessons like made make
  makes making many materials meaning methods more most needs new next notes of on one open opportunities or
  order organized other out pace practice practical preparation prepared prepares present previous provides
  questions question quick rating ratings reasonable relevant respond response results review revise run
  same say score scores session sessions should simple skill skills slow slower some statements steps strengths
  student students subject subjects summary support survey teaching teacher teachers tests text than that the
  their them there these they this time timely to topics topic try understand understanding uses use useful
  very visible was well were what when which while why with work would write
`.trim().split(/\s+/u));

function words(text: string) {
  return text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

function feedbackExcerpt(text: string, privateWords: ReadonlySet<string>, maxLength: number) {
  const normalized = text.normalize('NFKC').toLowerCase()
    .replace(/\S*[@/]\S*|(?:https?:|www\.)\S*/gu, ' … ');
  const tokens = normalized.match(/[\p{L}\p{M}\p{N}]+(?:['_.-][\p{L}\p{M}\p{N}]+)*|[.,!?;:]|…/gu) ?? [];
  const safe = (token: string) => surveyWords.has(token) && !privateWords.has(token);
  if (!tokens.some(safe)) return '';
  const excerpt = tokens.map((token) => safe(token) || /^[.,!?;:]$/u.test(token) ? token : '…')
    .join(' ').replace(/(?:…\s*)+/gu, '… ').replace(/ +([.,!?;:])/gu, '$1');
  return excerpt.trim().slice(0, maxLength).trimEnd();
}

/** Allowlist the metrics the report publishes. This projection is also the freshness snapshot. */
export function buildTeacherAiInput(report: TeacherReportPayload, includeComments: boolean) {
  const privateWords = new Set(words(report.name));
  const categoryLabel = (category: string) =>
    QUESTION_CATEGORIES.find((label) => label === category) ?? (feedbackExcerpt(category, privateWords, 90) || 'Survey category');
  const questions = (items: TeacherReportQuestion[]) => items.flatMap(({ text, category, average, responseCount }) =>
    publishCount(responseCount) === null ? [] : [{
      item: feedbackExcerpt(text, privateWords, 140) || 'Survey item',
      category: categoryLabel(category),
      average,
      responseCount,
    }]
  );
  const rows = report.rows.flatMap((row) => {
    if (row.hidden || publishCount(row.responseCount) === null) return [];
    const eligibleCount = publishCount(row.eligibleCount);
    return [{
      average: row.average,
      responseCount: row.responseCount,
      eligibleCount,
      responseRate: eligibleCount === null ? null : row.responseRate,
    }];
  });

  return {
    metrics: {
      overallAverage: report.overallAverage,
      responseCount: publishCount(report.responseCount),
      rows,
      categories: report.categories.map(({ category, average }) => ({ category: categoryLabel(category), average })),
      strengths: questions(report.strengths),
      improvements: questions(report.improvements),
      benchmarks: { class: report.benchmarks.class, course: report.benchmarks.course, college: report.benchmarks.college },
      trend: report.trend.map(({ academicYear, semester, average }) => ({
        academicYear: /^\d{4}-\d{2}$/u.test(academicYear) ? academicYear : null,
        semester: /^Semester (?:I|II|III|IV|V|VI|VII|VIII|IX|X)$/u.test(semester) ? semester : null,
        average,
      })),
    },
    // Report comments are shuffled. Sort the sanitized text so the hash tracks changes, not order.
    ...(includeComments ? {
      comments: report.comments.map(({ text }) => feedbackExcerpt(text, privateWords, TEACHER_AI_REPORT_LIMITS.comment))
        .filter(Boolean).sort().slice(0, TEACHER_AI_REPORT_LIMITS.commentCount),
    } : {}),
  };
}

export type TeacherAiInput = ReturnType<typeof buildTeacherAiInput>;

export function hashTeacherAiInput(input: TeacherAiInput) {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}
