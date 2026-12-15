import { animate, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

export function useCountUp<T extends HTMLElement>(target: number, duration = 1.4) {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { once: true, margin: '-10% 0px' });
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? target : 0);

  useEffect(() => {
    if (!inView) return;
    if (reduce) {
      setValue(target);
      return;
    }
    const controls = animate(0, target, {
      duration,
      ease: [0.19, 1, 0.22, 1],
      onUpdate: setValue,
    });
    return () => controls.stop();
  }, [inView, target, duration, reduce]);

  return { ref, value };
}
