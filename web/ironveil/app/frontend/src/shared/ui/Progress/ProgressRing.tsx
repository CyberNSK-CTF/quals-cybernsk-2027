import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import s from './Progress.module.css';

interface ProgressRingProps {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: ReactNode;
  label: string;
}

export function ProgressRing({ value, size = 120, stroke = 10, color = 'var(--accent)', children, label }: ProgressRingProps) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div
      className={s.ring}
      style={{ width: size, height: size }}
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - clamped / 100) }}
          transition={{ duration: reduce ? 0 : 1.4, ease: [0.19, 1, 0.22, 1], delay: 0.15 }}
          style={{ rotate: -90, transformOrigin: '50% 50%' }}
        />
      </svg>
      <div className={s.ringContent}>{children}</div>
    </div>
  );
}
