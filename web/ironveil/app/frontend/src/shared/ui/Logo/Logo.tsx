import { Link } from 'react-router-dom';
import { cn } from '@/shared/lib';
import s from './Logo.module.css';

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={s.mark}>
      <path
        d="M16 3.5l10 3.9v7.6c0 6.2-4.3 11.2-10 13.4-5.7-2.2-10-7.2-10-13.4V7.4L16 3.5z"
        fill="var(--accent)"
      />
      <path d="M16 10v10M11.5 14.5h9" stroke="var(--accent-ink)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ to = '/', suffix, className }: { to?: string; suffix?: string; className?: string }) {
  return (
    <Link to={to} className={cn(s.logo, className)} aria-label="Ironveil — на главную">
      <LogoMark />
      <span className={s.word}>Ironveil</span>
      {suffix && <span className={s.suffix}>{suffix}</span>}
    </Link>
  );
}
