import type { RatingBand } from '../../shared/ratingBand';
import { StatusPill, type StatusTone } from './ui';

const bandTones: Record<RatingBand, StatusTone> = {
  Outstanding: 'teal',
  'Very Good': 'green',
  Good: 'neutral',
  'Needs Improvement': 'purple',
  Concern: 'red',
};

const bandLabels: Record<RatingBand, string> = {
  Outstanding: 'Outstanding',
  'Very Good': 'Very good',
  Good: 'Good',
  'Needs Improvement': 'Needs improvement',
  Concern: 'Concern',
};

export function RatingBandBadge({ band }: { band: RatingBand }) {
  return <StatusPill tone={bandTones[band]}>{bandLabels[band]}</StatusPill>;
}
