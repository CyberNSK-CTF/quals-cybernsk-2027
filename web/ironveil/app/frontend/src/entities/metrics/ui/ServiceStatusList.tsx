import { motion } from 'framer-motion';
import { RefreshCw } from 'lucide-react';
import { cn, formatDuration, formatRelative } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Badge, Skeleton, StatusDot } from '@/shared/ui';
import { useLiveUptime, usePollHistory, useServiceMetrics } from '../hooks';
import type { ServiceStatus } from '../model/types';
import s from './Metrics.module.css';

const BARS = 30;
const BAR_CLASS = { up: 'barUp', down: 'barDown', empty: 'barEmpty' } as const;

function PollBars({ name }: { name: string }) {
  const history = usePollHistory().slice(-BARS);
  const slots = Array.from({ length: BARS }, (_, i) => history[i - (BARS - history.length)]);
  return (
    <div className={s.bars} aria-label={`Последние ${history.length} проверок`} role="img">
      {slots.map((sample, i) => {
        const state: keyof typeof BAR_CLASS = !sample ? 'empty' : !sample.services ? 'down' : (sample.services[name] ?? 'down');
        return (
          <motion.span
            key={i}
            className={cn(s.bar, s[BAR_CLASS[state]])}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: i * 0.01, duration: 0.35, ease: ease.outQuart }}
          />
        );
      })}
    </div>
  );
}

function ServiceRow({ service, showBars }: { service: ServiceStatus; showBars: boolean }) {
  const uptime = useLiveUptime(service.startedAt);
  const up = service.status === 'up';
  return (
    <li className={s.row}>
      <div className={s.rowMain}>
        <StatusDot status={service.status} />
        <div className={s.rowText}>
          <span className={s.rowName}>{service.displayName}</span>
          <code className={s.rowMeta}>{service.name}</code>
        </div>
        <div className={s.rowRight}>
          <Badge tone={up ? 'success' : 'danger'}>{up ? 'Работает' : 'Недоступен'}</Badge>
          <span className={s.uptime}>{uptime !== null ? formatDuration(uptime) : '—'}</span>
        </div>
      </div>
      {showBars && <PollBars name={service.name} />}
    </li>
  );
}

export function ServiceStatusList({ showBars = false, compact = false }: { showBars?: boolean; compact?: boolean }) {
  const { data, isPending, isError, refetch, isFetching, dataUpdatedAt } = useServiceMetrics();

  return (
    <div className={cn(s.list, compact && s.compact)}>
      {isPending && (
        <ul className={s.rows}>
          {[0, 1].map((i) => (
            <li key={i} className={s.row}>
              <Skeleton height={36} />
            </li>
          ))}
        </ul>
      )}
      {isError && (
        <div className={s.errorBox}>
          <StatusDot status="down" />
          Не удалось получить статус сервисов
          <button className={s.retry} onClick={() => void refetch()}>
            Повторить
          </button>
        </div>
      )}
      {data && (
        <ul className={s.rows}>
          {data.services.map((svc) => (
            <ServiceRow key={svc.name} service={svc} showBars={showBars} />
          ))}
        </ul>
      )}
      {data && (
        <div className={s.footer}>
          <span>Обновлено {formatRelative(new Date(dataUpdatedAt))}</span>
          <button className={s.refresh} onClick={() => void refetch()} aria-label="Обновить статус" disabled={isFetching}>
            <RefreshCw size={13} className={cn(isFetching && s.spinning)} />
          </button>
        </div>
      )}
    </div>
  );
}
