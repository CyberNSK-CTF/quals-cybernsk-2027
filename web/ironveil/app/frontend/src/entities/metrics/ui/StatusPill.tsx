import { cn, formatPercent } from '@/shared/lib';
import { StatusDot } from '@/shared/ui';
import { useServiceMetrics } from '../hooks';
import s from './Metrics.module.css';

export function StatusPill({ className }: { className?: string }) {
  const { data, isError, isPending } = useServiceMetrics();

  const state = isPending ? 'unknown' : isError || !data ? 'down' : data.allOperational ? 'up' : 'degraded';
  const label = isPending
    ? 'Проверяем статус…'
    : isError || !data
      ? 'Статус недоступен'
      : data.allOperational
        ? 'Все системы работают'
        : `Частичный сбой · ${formatPercent(data.availability, 0)}`;

  return (
    <span className={cn(s.pill, className)} role="status">
      <StatusDot status={state} />
      {label}
    </span>
  );
}
