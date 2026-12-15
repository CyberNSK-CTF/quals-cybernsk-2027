import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/shared/lib';
import s from './Badge.module.css';

export type BadgeTone =
  | 'neutral'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'critical'
  | 'high'
  | 'medium'
  | 'low';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  icon?: ReactNode;
  dot?: boolean;
  size?: 'sm' | 'md';
}

export function Badge({ tone = 'neutral', icon, dot, size = 'sm', className, children, ...rest }: BadgeProps) {
  return (
    <span className={cn(s.badge, s[tone], s[size], className)} {...rest}>
      {dot && <span className={s.dot} aria-hidden />}
      {icon}
      {children}
    </span>
  );
}
