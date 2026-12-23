import React from 'react';
import { motion, useScroll, useTransform } from 'motion/react';

export function LargePageHeader({
  title,
  subtitle,
  actions,
  leading,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
}) {
  const { scrollY } = useScroll();
  const compactOpacity = useTransform(scrollY, [36, 92], [0, 1]);
  const compactY = useTransform(scrollY, [36, 92], [6, 0]);
  const largeOpacity = useTransform(scrollY, [0, 76], [1, 0]);
  const largeY = useTransform(scrollY, [0, 76], [0, -8]);

  return (
    <>
      {/* Sticky slim frosted bar that receives the shrinking page title on scroll */}
      <motion.div
        style={{ opacity: compactOpacity }}
        className="pointer-events-none fixed top-0 inset-x-0 z-20 hidden lg:flex items-center h-14 px-8 frosted-bar border-b border-[#101A2E]/[0.06] lg:pl-[296px]"
        aria-hidden="true"
      >
        <motion.span
          style={{ y: compactY }}
          className="font-heading text-[16px] font-bold text-[#101A2E] truncate"
        >
          {title}
        </motion.span>
      </motion.div>

      <header className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <motion.div style={{ opacity: largeOpacity, y: largeY }} className="min-w-0">
          {leading && <div className="mb-2">{leading}</div>}
          <h1 className="font-heading text-[32px] sm:text-[38px] font-bold text-[#101A2E] leading-[1.08] tracking-[-0.025em]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[15px] text-[#101A2E]/65 mt-2 max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </motion.div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
        )}
      </header>
    </>
  );
}
