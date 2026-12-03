export type RatingBand = 'Outstanding' | 'Very Good' | 'Good' | 'Needs Improvement' | 'Concern';

export function bandFor(score: number): RatingBand {
  if (score >= 4.5) return 'Outstanding';
  if (score >= 4.0) return 'Very Good';
  if (score >= 3.5) return 'Good';
  if (score >= 3.0) return 'Needs Improvement';
  return 'Concern';
}
