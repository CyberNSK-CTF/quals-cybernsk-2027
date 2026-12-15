import { motion, useReducedMotion } from 'framer-motion';
import s from './RadarVisual.module.css';

const BLIPS = [
  { x: 70, y: 28, d: 0.4, threat: true },
  { x: 26, y: 62, d: 1.9, threat: false },
  { x: 76, y: 72, d: 2.8, threat: false },
  { x: 36, y: 22, d: 3.6, threat: true },
  { x: 58, y: 84, d: 4.6, threat: false },
];

export function RadarVisual() {
  const reduce = useReducedMotion();
  return (
    <div className={s.root} aria-hidden>
      <svg className={s.rings} viewBox="0 0 100 100">
        {[49, 37, 25, 13].map((r) => (
          <circle key={r} cx="50" cy="50" r={r} />
        ))}
        <line x1="50" y1="1" x2="50" y2="99" />
        <line x1="1" y1="50" x2="99" y2="50" />
      </svg>
      {!reduce && <div className={s.sweep} />}
      {BLIPS.map((b, i) => (
        <motion.span
          key={i}
          className={b.threat ? s.blipThreat : s.blip}
          style={{ left: `${b.x}%`, top: `${b.y}%` }}
          initial={{ opacity: 0, scale: 0.4 }}
          animate={reduce ? { opacity: 1, scale: 1 } : { opacity: [0, 1, 1, 0.2], scale: [0.4, 1.25, 1, 1] }}
          transition={reduce ? undefined : { duration: 6, times: [0, 0.06, 0.3, 1], repeat: Infinity, delay: b.d, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
