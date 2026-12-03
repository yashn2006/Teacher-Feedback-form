import type { RatingBand } from '../../shared/ratingBand';

const bandStyles: Record<RatingBand, string> = {
  Outstanding: 'border-teal bg-teal text-white',
  'Very Good': 'border-teal bg-teal-tint text-teal-dark',
  Good: 'border-slate-300 bg-canvas text-navy',
  'Needs Improvement': 'border-amber-300 bg-amber-50 text-amber-900',
  Concern: 'border-red-300 bg-red-50 text-red-900',
};

export function RatingBandBadge({ band }: { band: RatingBand }) {
  return (
    <span className={`inline-flex whitespace-nowrap border px-2.5 py-1 text-xs font-semibold ${bandStyles[band]}`}>
      {band}
    </span>
  );
}
