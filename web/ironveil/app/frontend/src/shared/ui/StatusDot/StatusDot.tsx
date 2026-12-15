import { cn } from '@/shared/lib';
import s from './StatusDot.module.css';

export function StatusDot({
  status,
  pulse = true,
}: {
  status: 'up' | 'down' | 'degraded' | 'unknown';
  pulse?: boolean;
}) {
  return <span className={cn(s.dot, s[status], pulse && status === 'up' && s.pulse)} aria-hidden />;
}
