import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  durationMs = 520,
  className = '',
}: {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState<number>(prefersReduced ? safeTarget : safeTarget);
  const prevRef = useRef<number>(safeTarget);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (prefersReduced) {
      prevRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    const from = mountedRef.current ? prevRef.current : 0;
    mountedRef.current = true;
    const to = safeTarget;

    if (from === to) {
      setDisplay(to);
      return;
    }

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [safeTarget, durationMs, prefersReduced]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString();

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
