import { AnimatePresence, motion } from 'framer-motion';
import { Suspense, useEffect, useRef } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { pageTransition } from '@/shared/motion';
import { PageFallback } from './PageFallback';

export function AnimatedOutlet() {
  const location = useLocation();
  const outlet = useOutlet();
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    ref.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        ref={ref}
        tabIndex={-1}
        style={{ outline: 'none' }}
        variants={pageTransition}
        initial="initial"
        animate="enter"
        exit="exit"
      >
        <Suspense fallback={<PageFallback />}>{outlet}</Suspense>
      </motion.div>
    </AnimatePresence>
  );
}
