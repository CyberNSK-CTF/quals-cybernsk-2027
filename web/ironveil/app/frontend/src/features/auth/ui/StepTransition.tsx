import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { ease } from '@/shared/motion';

export function StepTransition({ stepKey, direction, children }: { stepKey: string; direction: 1 | -1; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false} custom={direction}>
      <motion.div
        key={stepKey}
        custom={direction}
        variants={{
          enter: (d: number) => ({ opacity: 0, x: d * 28 }),
          center: { opacity: 1, x: 0, transition: { duration: 0.32, ease: ease.outQuart } },
          exit: (d: number) => ({ opacity: 0, x: d * -20, transition: { duration: 0.16, ease: ease.outQuart } }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
