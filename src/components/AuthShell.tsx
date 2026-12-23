import React, { useRef } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'motion/react';
import { GraduationCap } from 'lucide-react';
import { EASE_SETTLE } from './ui';

interface RatingMark {
  id: number;
  x: number;
  y: number;
  filled: number;
  scale: number;
  rotate: number;
  depth: number;
}

const RATING_MARKS: RatingMark[] = [
  { id: 1, x: 6, y: 15, filled: 5, scale: 1.0, rotate: -6, depth: 1.0 },
  { id: 2, x: 66, y: 10, filled: 4, scale: 0.92, rotate: 4, depth: 0.75 },
  { id: 3, x: 74, y: 36, filled: 5, scale: 1.15, rotate: -3, depth: 1.3 },
  { id: 4, x: 10, y: 50, filled: 4, scale: 0.88, rotate: 7, depth: 0.85 },
  { id: 5, x: 56, y: 66, filled: 5, scale: 1.05, rotate: -5, depth: 1.1 },
  { id: 6, x: 14, y: 80, filled: 3, scale: 0.92, rotate: 5, depth: 0.7 },
  { id: 7, x: 76, y: 82, filled: 5, scale: 0.9, rotate: -7, depth: 0.95 },
  { id: 8, x: 40, y: 24, filled: 4, scale: 0.78, rotate: 3, depth: 0.55 },
];

function MarkCluster({
  mark,
  x,
  y,
}: {
  mark: RatingMark;
  x: ReturnType<typeof useSpring>;
  y: ReturnType<typeof useSpring>;
}) {
  const tx = useTransform(x, (v) => v * 22 * mark.depth);
  const ty = useTransform(y, (v) => v * 16 * mark.depth);

  return (
    <motion.div
      style={{
        left: `${mark.x}%`,
        top: `${mark.y}%`,
        x: tx,
        y: ty,
        rotate: mark.rotate,
        scale: mark.scale,
      }}
      className="pointer-events-none absolute hidden lg:flex items-center gap-1.5 rounded-full bg-white/[0.045] px-3 py-2 border border-white/[0.08]"
    >
      {[1, 2, 3, 4, 5].map((dot) => (
        <span
          key={dot}
          className={`w-2 h-2 rounded-full ${
            dot <= mark.filled ? 'bg-[#0E6E78]' : 'bg-white/[0.16]'
          }`}
        />
      ))}
    </motion.div>
  );
}

export function AuthShell({
  headline,
  summary,
  points,
  children,
}: {
  headline: string;
  summary: string;
  points: string[];
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 105, damping: 24, mass: 0.6 });
  const sy = useSpring(py, { stiffness: 105, damping: 24, mass: 0.6 });

  function handleMove(e: React.PointerEvent<HTMLDivElement>) {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    px.set(((e.clientX - rect.left) / rect.width - 0.5) * 2);
    py.set(((e.clientY - rect.top) / rect.height - 0.5) * 2);
  }

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={() => {
        px.set(0);
        py.set(0);
      }}
      className="min-h-screen flex flex-col lg:grid lg:grid-cols-12 bg-[#EDF1F6]"
    >
      {/* Left / Mobile-Top Immersive Ink Navy Panel */}
      <section className="relative lg:col-span-6 xl:col-span-7 bg-[#101A2E] text-white overflow-hidden px-6 pt-7 pb-14 sm:px-10 sm:pt-10 sm:pb-16 lg:px-14 lg:py-12 flex flex-col justify-between">
        {/* Subtle cursor-reactive rating mark pattern */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <svg className="absolute inset-0 w-full h-full opacity-[0.055]" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="sies-auth-grid" width="52" height="52" patternUnits="userSpaceOnUse">
                <path d="M 52 0 L 0 0 0 52" fill="none" stroke="white" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#sies-auth-grid)" />
          </svg>

          <div className="absolute -right-36 -bottom-36 w-[500px] h-[500px] rounded-full border border-white/[0.08]" />
          <div className="absolute -right-16 -bottom-16 w-[320px] h-[320px] rounded-full border border-[#0E6E78]/35" />

          {/* Subtle mobile top-right mark cluster */}
          <div className="lg:hidden absolute right-6 top-8 flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-1.5 border border-white/[0.08]">
            {[1, 2, 3, 4, 5].map((dot) => (
              <span
                key={dot}
                className={`w-1.5 h-1.5 rounded-full ${dot <= 4 ? 'bg-[#0E6E78]' : 'bg-white/20'}`}
              />
            ))}
          </div>

          {RATING_MARKS.map((mark) => (
            <MarkCluster key={mark.id} mark={mark} x={sx} y={sy} />
          ))}
        </div>

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-[12px] bg-[#0E6E78] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <GraduationCap className="w-5 h-5 text-white" />
          </span>
          <span className="font-heading text-[18px] font-bold tracking-[-0.015em] text-white">
            SIES Evaluation
          </span>
        </div>

        {/* Main display headline */}
        <div className="relative z-10 mt-8 lg:my-auto max-w-xl">
          <h1 className="font-heading text-[34px] sm:text-[42px] lg:text-[52px] xl:text-[58px] font-bold leading-[1.04] tracking-[-0.03em] text-white">
            {headline}
          </h1>
          <p className="mt-4 text-[15px] sm:text-[17px] text-white/75 leading-relaxed max-w-lg">
            {summary}
          </p>
        </div>

        {/* Quiet desktop-only guidelines list */}
        <ol className="relative z-10 hidden lg:grid grid-cols-2 gap-x-8 gap-y-3 pt-8 border-t border-white/[0.1] text-[13px] text-white/70 max-w-xl">
          {points.map((point, idx) => (
            <li key={point} className="flex items-start gap-2.5 leading-snug">
              <span className="font-heading font-bold text-[#66BAC2] tabular-nums shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span>{point}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Right / Mobile-Rising Sheet Form Area */}
      <main
        id="main-content"
        className="relative z-20 lg:col-span-6 xl:col-span-5 -mt-7 lg:mt-0 flex-1 flex flex-col justify-center bg-white lg:bg-[#EDF1F6] rounded-t-[28px] lg:rounded-none shadow-[0_-12px_40px_rgba(16,26,46,0.14)] lg:shadow-none px-6 py-8 sm:px-10 sm:py-10 lg:px-12"
      >
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE_SETTLE }}
          className="w-full max-w-[420px] mx-auto"
        >
          {children}

          {/* Mobile quiet notes below the form */}
          <div className="lg:hidden mt-8 pt-6 border-t border-[#101A2E]/[0.08]">
            <ol className="space-y-2 text-[13px] text-[#101A2E]/60">
              {points.map((point, idx) => (
                <li key={point} className="flex items-start gap-2.5 leading-snug">
                  <span className="font-heading font-semibold text-[#0E6E78] tabular-nums shrink-0">
                    {idx + 1}.
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ol>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
