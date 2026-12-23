import React from 'react';
import { GraduationCap } from 'lucide-react';

const RATING_SCALE = [
  { label: 'Clarity of concepts', filled: 5 },
  { label: 'Class engagement', filled: 4 },
  { label: 'Fair evaluation', filled: 5 },
  { label: 'Feedback timeliness', filled: 4 },
];

export function LoginShowcasePanel({
  headline,
  summary,
  points,
  portalLabel,
}: {
  headline: string;
  summary: string;
  points: string[];
  portalLabel: string;
}) {
  return (
    <section
      aria-label="SIES Teacher Evaluation overview"
      className="relative bg-[#101A2E] text-white px-6 pt-8 pb-12 lg:px-14 lg:py-14 flex flex-col justify-between overflow-hidden"
    >
      {/* Subtle flat tint band at the base — no gradients, no grids, no glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2 bg-[#0E6E78]"
      />

      {/* Brand badge */}
      <div className="flex items-center gap-3">
        <span
          className="w-10 h-10 rounded-[12px] bg-[#0E6E78] text-white flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <GraduationCap className="w-5 h-5" />
        </span>
        <div>
          <p className="font-heading text-[16px] font-bold text-white leading-tight">
            SIES Evaluation
          </p>
          <p className="text-[12px] text-white/60 leading-tight mt-0.5">{portalLabel}</p>
        </div>
      </div>

      {/* Main editorial copy + quiet flat 1-5 dot matrix in normal flow */}
      <div className="mt-10 lg:mt-0 max-w-md space-y-7">
        <div>
          <h1 className="font-heading text-[30px] sm:text-[36px] lg:text-[42px] font-bold text-white leading-[1.08] tracking-[-0.025em]">
            {headline}
          </h1>
          <p className="text-[15px] text-white/70 mt-4 leading-relaxed">{summary}</p>
        </div>

        {/* Quiet flat 1-5 rating dots */}
        <div
          aria-hidden="true"
          className="hidden lg:block rounded-[20px] bg-[#182744] p-5 space-y-3"
        >
          <div className="flex items-center justify-between text-[12px] text-white/55 pb-1">
            <span>Evaluation criteria</span>
            <span>Scale 1–5</span>
          </div>
          {RATING_SCALE.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4">
              <span className="text-[13px] font-medium text-white/85 truncate">{row.label}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {[1, 2, 3, 4, 5].map((dot) => (
                  <span
                    key={dot}
                    className={`w-2.5 h-2.5 rounded-full ${
                      dot <= row.filled ? 'bg-[#0E6E78]' : 'bg-white/16'
                    }`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <ul className="hidden lg:block space-y-2.5 text-[13px] text-white/68">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 leading-snug">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#0E6E78] mt-1.5 shrink-0"
                aria-hidden="true"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Footer note */}
      <p className="hidden lg:block text-[12px] text-white/45 mt-8">
        SIES College institutional evaluation portal
      </p>
    </section>
  );
}
