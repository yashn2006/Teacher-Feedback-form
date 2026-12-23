import React from 'react';
import { motion } from 'motion/react';
import { EASE_SETTLE } from './motion';

export function DrawnCheckmark({
  size = 64,
  strokeColor = '#0E6E78',
  bgColor = '#E4F1F2',
}: {
  size?: number;
  strokeColor?: string;
  bgColor?: string;
}) {
  return (
    <motion.div
      initial={{ scale: 0.82, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: EASE_SETTLE }}
      style={{ width: size, height: size, backgroundColor: bgColor }}
      className="rounded-full inline-flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 52 52"
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        fill="none"
      >
        <motion.circle
          cx="26"
          cy="26"
          r="22"
          stroke={strokeColor}
          strokeWidth={2.5}
          strokeOpacity={0.28}
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.4, ease: EASE_SETTLE }}
        />
        <motion.path
          d="M15 27L22.5 34.5L37.5 18"
          stroke={strokeColor}
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.42, delay: 0.16, ease: EASE_SETTLE }}
        />
      </svg>
    </motion.div>
  );
}
