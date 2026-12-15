import { motion } from 'framer-motion';
import s from './Progress.module.css';

interface ProgressBarProps {
  value: number;
  color?: string;
  label: string;
  height?: number;
}

export function ProgressBar({ value, color = 'var(--accent)', label, height = 6 }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      className={s.bar}
      style={{ height }}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={s.fill}
        style={{ background: color, originX: 0 }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{ duration: 0.9, ease: [0.19, 1, 0.22, 1] }}
      />
    </div>
  );
}
