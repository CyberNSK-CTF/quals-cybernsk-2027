import { useReducedMotion } from 'framer-motion';
import { cn } from '@/shared/lib';
import s from './LivingBackdrop.module.css';

export function LivingBackdrop({ className, variant = 'hero' }: { className?: string; variant?: 'hero' | 'side' }) {
  const reduce = useReducedMotion();
  return (
    <div className={cn(s.root, s[variant], reduce && s.still, className)} aria-hidden>
      <span className={s.lightA} />
      <span className={s.lightB} />
    </div>
  );
}
