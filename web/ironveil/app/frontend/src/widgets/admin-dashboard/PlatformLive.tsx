import { motion } from 'framer-motion';
import { useLiveUptime, usePollHistory, useServiceMetrics, type PollSample, type ServiceStatus } from '@/entities/metrics';
import { cn, formatDuration, formatPercent } from '@/shared/lib';
import { Skeleton, StatusDot } from '@/shared/ui';
import s from './AdminDashboard.module.css';

const SLOTS = 60;

function timeOf(d: Date | null) {
  return d ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '—';
}

function PollStrip({ name, history }: { name: string; history: PollSample[] }) {
  const recent = history.slice(-SLOTS);
  const empty = SLOTS - recent.length;
  return (
    <div className={s.strip} role="img" aria-label={`${name}: последние ${recent.length} проверок`}>
      {Array.from({ length: empty }, (_, i) => (
        <span key={`e${i}`} className={cn(s.tick, s.tickEmpty)} />
      ))}
      {recent.map((sample, i) => {
        const state = !sample.services ? 'down' : (sample.services[name] ?? 'down');
        const last = i === recent.length - 1;
        return (
          <motion.span
            key={sample.at}
            className={cn(s.tick, state === 'down' ? s.tickDown : s.tickUp, last && state === 'up' && s.tickNow)}
            initial={last ? { scaleY: 0 } : false}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.24, ease: [0.165, 0.84, 0.44, 1] }}
            title={new Date(sample.at).toLocaleTimeString('ru-RU')}
          />
        );
      })}
    </div>
  );
}

function ServiceLine({ svc, history }: { svc: ServiceStatus; history: PollSample[] }) {
  const uptime = useLiveUptime(svc.startedAt);
  const up = svc.status === 'up';
  return (
    <div className={s.serviceLine}>
      <div className={s.serviceId}>
        <StatusDot status={svc.status} pulse={up} />
        <div>
          <p className={s.serviceName}>{svc.displayName}</p>
          <code className={s.serviceCode}>{svc.name}</code>
        </div>
      </div>
      <PollStrip name={svc.name} history={history} />
      <dl className={s.serviceFacts}>
        <div>
          <dt>Запущен</dt>
          <dd>{timeOf(svc.startedAt)}</dd>
        </div>
        <div>
          <dt>Аптайм</dt>
          <dd className={cn(!up && s.negative)}>{up && uptime !== null ? formatDuration(uptime) : 'недоступен'}</dd>
        </div>
      </dl>
    </div>
  );
}

export function PlatformLive() {
  const { data, isPending, isError } = useServiceMetrics(15_000);
  const history = usePollHistory();
  const ok = history.filter((h) => h.services && Object.values(h.services).every((x) => x === 'up')).length;
  const availability = history.length ? (ok / history.length) * 100 : null;

  return (
    <section className={s.panel} aria-labelledby="live-title">
      <header className={s.panelHead}>
        <div>
          <h2 id="live-title" className={s.panelTitle}>
            Сервисы
          </h2>
          <p className={s.panelSub}>Каждая черта — одна проверка /api/v1/metrics в этой сессии, раз в 15 секунд</p>
        </div>
        <dl className={s.headFacts}>
          <div>
            <dt>Доступность за сессию</dt>
            <dd>{availability === null ? '—' : formatPercent(availability, availability === 100 ? 0 : 1)}</dd>
          </div>
          <div>
            <dt>Проверок</dt>
            <dd>{history.length}</dd>
          </div>
        </dl>
      </header>
      {isPending && <Skeleton height={96} />}
      {isError && !data && <p className={s.negative}>Метрики недоступны: последний опрос завершился ошибкой</p>}
      {data && (
        <div className={s.services}>
          {data.services.map((svc) => (
            <ServiceLine key={svc.name} svc={svc} history={history} />
          ))}
        </div>
      )}
    </section>
  );
}
