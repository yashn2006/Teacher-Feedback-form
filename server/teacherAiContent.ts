import { z } from 'zod';
import { TEACHER_AI_REPORT_LIMITS as limits } from '../shared/teacherAiReport';
import type { TeacherAiReportContent } from '../src/types';
import type { TeacherAiInput } from './teacherAiInput';

const text = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const evidence = text(limits.evidence).regex(/\d/u, 'Cite a number from the survey results.');
const strength = z.strictObject({ point: text(limits.point), evidence });

export const teacherAiReportContentSchema = z.strictObject({
  summary: text(limits.summary).refine((value) => {
    const segments = [...sentences.segment(value)];
    return segments.length >= 3 && segments.length <= 5 &&
      segments.every(({ segment }) => /[.!?][”"')\]]*$/u.test(segment.trimEnd()));
  }, 'Write a summary of 3 to 5 sentences.'),
  strengths: z.array(strength).max(limits.items),
  improvements: z.array(strength.extend({ suggestedAction: text(limits.suggestedAction) })).max(limits.items),
  trendNote: text(limits.trendNote),
  benchmarkNote: text(limits.benchmarkNote),
  caveats: text(limits.caveats),
});

function surveyNumbers({ metrics }: TeacherAiInput) {
  const values = new Set([
    metrics.overallAverage, metrics.responseCount,
    ...metrics.rows.flatMap((row) => [row.average, row.responseCount, row.eligibleCount, row.responseRate]),
    ...metrics.categories.map(({ average }) => average),
    ...[...metrics.strengths, ...metrics.improvements].flatMap(({ average, responseCount }) => [average, responseCount]),
    ...Object.values(metrics.benchmarks),
    ...metrics.trend.map(({ average }) => average),
  ]);
  const years = new Set(metrics.trend.map(({ academicYear }) => academicYear));

  function citedNumbers(value: string) {
    const claims = value.replace(/(?:\/\s*|\bout of\s+)5\b/giu, '')
      .replace(/\b\d{4}-\d{2}\b/gu, (year) => years.has(year) ? ' ' : year);
    return (claims.match(/-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/gu) ?? [])
      .map((number) => Number(number.replaceAll(',', '')));
  }

  return {
    citesEvidence(evidence: string) {
      const numbers = citedNumbers(evidence);
      return numbers.length > 0 && numbers.every((number) => values.has(number));
    },
    usesOnlySurveyNumbers(value: string) {
      return citedNumbers(value).every((number) => values.has(number));
    },
  };
}

export function generatedTeacherAiReportSchema(input: TeacherAiInput) {
  const { citesEvidence, usesOnlySurveyNumbers } = surveyNumbers(input);
  return teacherAiReportContentSchema.refine((report) => {
    const items = [...report.strengths, ...report.improvements];
    if (!items.every(({ evidence }) => citesEvidence(evidence))) return false;
    const fields = [report.summary, report.trendNote, report.benchmarkNote, report.caveats,
      ...items.flatMap(({ point, evidence }) => [point, evidence]),
      ...report.improvements.map(({ suggestedAction }) => suggestedAction)];
    return fields.every((field) => usesOnlySurveyNumbers(field) &&
      !/\b(?:hir(?:e|ing)|fir(?:e|ing)|dismiss(?:al)?|terminat(?:e|ion)|salar(?:y|ies)|compensation|pay cut|pay raise)\b/iu.test(field));
  }, 'Use numbers from the supplied survey results and avoid employment or pay recommendations.');
}

export function editedTeacherAiReportSchema(input: TeacherAiInput, previous: TeacherAiReportContent) {
  const { citesEvidence } = surveyNumbers(input);
  // Keep supporting an edit to a historical interpretation whose original numbers may have changed.
  const savedEvidence = new Set([...previous.strengths, ...previous.improvements].map(({ evidence }) => evidence));
  return teacherAiReportContentSchema.refine((report) => [...report.strengths, ...report.improvements]
    .every(({ evidence }) => savedEvidence.has(evidence) || citesEvidence(evidence)),
  'New or edited evidence must cite a number from the current survey report.');
}

/** Local interpretation for installations without a configured AI provider. */
export function mockTeacherAiReport({ metrics }: TeacherAiInput): TeacherAiReportContent {
  const score = (average: number) => `${average.toFixed(2)} / 5`;
  const evidenceFor = (average: number, responses: number) => `The item averaged ${score(average)} from ${responses} responses.`;
  const first = metrics.trend[0];
  const last = metrics.trend.at(-1);
  const benchmarks = Object.entries(metrics.benchmarks).flatMap(([group, average]) =>
    average === null ? [] : [`the ${group} benchmark was ${score(average)}`]
  );
  const averageNote = metrics.overallAverage === null
    ? 'No overall rating is available for these responses.'
    : `The teacher’s overall average was ${score(metrics.overallAverage)}.`;

  return {
    summary: `The visible report contains ${metrics.responseCount} responses. ${averageNote} The data does not show why any scores differ.`,
    strengths: metrics.strengths.map(({ item, category, average, responseCount }) => ({
      point: `Higher-rated item in ${category}: ${item}`.slice(0, limits.point),
      evidence: evidenceFor(average, responseCount),
    })),
    improvements: metrics.improvements.map(({ item, category, average, responseCount }) => ({
      point: `Lower-rated item in ${category}: ${item}`.slice(0, limits.point),
      evidence: evidenceFor(average, responseCount),
      suggestedAction: 'Try a focused change related to this item and ask for follow-up feedback in the next survey.',
    })),
    trendNote: first && last && first !== last
      ? `The earliest visible period averaged ${score(first.average)} and the latest averaged ${score(last.average)}.`
      : 'The data does not show a trend across multiple periods.',
    benchmarkNote: benchmarks.length > 0
      ? `For comparison, ${benchmarks.join('; ')}.`
      : 'The data does not show benchmarks for this report.',
    caveats: 'These are survey ratings. The data does not show causes or establish teaching effectiveness beyond this survey.',
  };
}
