import type { Transition, Variants } from 'framer-motion';

export const ease = {
  outQuart: [0.165, 0.84, 0.44, 1],
  outExpo: [0.19, 1, 0.22, 1],
  inOutCubic: [0.645, 0.045, 0.355, 1],
} as const;

export const dur = {
  1: 0.12,
  2: 0.18,
  3: 0.24,
  4: 0.3,
  5: 0.5,
  illustrative: 0.9,
} as const;

export const spring = {
  snappy: { type: 'spring', stiffness: 520, damping: 38, mass: 0.8 } satisfies Transition,
  soft: { type: 'spring', stiffness: 260, damping: 30 } satisfies Transition,
};

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: ease.outExpo } },
};

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: dur[4], ease: ease.outQuart } },
};

export const stagger = (step = 0.05, delayChildren = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: step, delayChildren } },
});

export const pageTransition: Variants = {
  initial: { opacity: 0, y: 8 },
  enter: { opacity: 1, y: 0, transition: { duration: dur[3], ease: ease.outQuart } },
  exit: { opacity: 0, y: -4, transition: { duration: dur[2] * 0.7, ease: ease.outQuart } },
};
