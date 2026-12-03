/** The minimum number of anonymous responses before a group can be published. */
export const MIN_RESPONSES_TO_SHOW = 5;

/** Suppress counts of responses, eligible students, and individual rating buckets. */
export function publishCount(count: number | null) {
  return count !== null && count >= MIN_RESPONSES_TO_SHOW ? count : null;
}
