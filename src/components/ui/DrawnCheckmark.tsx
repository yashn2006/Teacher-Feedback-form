import React from 'react';
import { motion } from 'motion/react';
import { EASE_SETTLE } from './motion';

export function DrawnCheckmark({
  size = 64,
  strokeColor = '#0E6E78',
  bgColor = '#E6F2F3',
}: {
  size?: number;
  strokeColor?: string;
  bgColor?: string;
}) {
  return (
    <motion.div
      initial={{ scale: 0.78, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.28, ease: EASE_SETTLE }}
      style={{ width: size, height: size, backgroundColor: bgColor }}
      className="rounded-full inline-flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 52 52"
        width={Math.round(size * 0.58)}
        height={Math.round(size * 0.58)}
        fill="none"
      >
        <motion.path
          d="M12 27.5L22 37.5L40 16"
          stroke={strokeColor}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.42, delay: 0.1, ease: EASE_SETTLE }}
        />
      </svg>
    </motion.div>
  );
}
