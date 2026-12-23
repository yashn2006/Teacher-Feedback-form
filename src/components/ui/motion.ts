import type { Transition } from 'motion/react';

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 300,
  damping: 30,
  mass: 0.9,
};

export const SPRING_GLIDE: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 32,
  mass: 0.85,
};

export const SPRING_SHEET: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 32,
  mass: 0.9,
};

export const EASE_SETTLE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const TAP_SCALE = 0.97;
export const PRESS_TAP = { scale: TAP_SCALE };
