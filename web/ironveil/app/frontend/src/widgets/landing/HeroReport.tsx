import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useLiveUptime, useServiceMetrics } from '@/entities/metrics';
import { formatDuration } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { ProgressBar, StatusDot } from '@/shared/ui';
import s from './HeroReport.module.css';

type Sev = 'critical' | 'high' | 'medium' | 'low';
interface Row {
  id: number;
  sev: Sev;
  cvss: string;
  title: string;
  asset: string;
}

const LABEL: Record<Sev, string> = { critical: 'Критическая', high: 'Высокая', medium: 'Средняя', low: 'Низкая' };

const POOL: Omit<Row, 'id'>[] = [
  { sev: 'critical', cvss: '9.8', title: 'SQL-инъекция в параметре сортировки', asset: 'api.acme.ru' },
  { sev: 'high', cvss: '8.6', title: 'SSRF в сервисе генерации превью', asset: 'lk.acme.ru' },
  { sev: 'medium', cvss: '5.9', title: 'TLS 1.0 и 1.1 на балансировщике', asset: 'vpn.acme.ru' },
  { sev: 'high', cvss: '8.1', title: 'IDOR: чужие счета по идентификатору', asset: 'lk.acme.ru' },
  { sev: 'low', cvss: '3.7', title: 'Версии ПО в заголовках ответа', asset: 'mail.acme.ru' },
  { sev: 'critical', cvss: '9.3', title: 'Открытый бакет с резервными копиями', asset: 's3.acme.ru' },
  { sev: 'high', cvss: '7.7', title: 'Панель Grafana без авторизации', asset: 'mon.acme.ru' },
  { sev: 'medium', cvss: '6.5', title: 'Нет rate limit на сброс пароля', asset: 'id.acme.ru' },
];

const VISIBLE = 4;
const EVERY_MS = 3200;

export function HeroReport() {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref);
  const reduce = useReducedMotion();
  const [count, setCount] = useState(VISIBLE);
  const rows: Row[] = Array.from({ length: VISIBLE }, (_, i) => {
    const n = count - 1 - i;
    return { id: n, ...POOL[n % POOL.length]! };
  });
  const found = 14 + count;
  const progress = Math.min(96, 52 + count * 2);

  useEffect(() => {
    if (!inView || reduce) return;
    const t = setInterval(() => setCount((c) => (c >= 26 ? VISIBLE : c + 1)), EVERY_MS);
    return () => clearInterval(t);
  }, [inView, reduce]);

  const { data } = useServiceMetrics();
  const platform = data?.services.find((x) => x.name === 'user_service') ?? data?.services[0];
  const uptime = useLiveUptime(platform?.startedAt ?? null);

  return (
    <figure ref={ref} className={`glass ${s.root}`} data-ui aria-label="Фрагмент кабинета: отчёт по пентесту">
      <header className={s.head}>
        <div>
          <p className={s.title}>Пентест внешнего периметра</p>
          <p className={s.meta}>
            acme.ru · <span className={s.scanning}>идёт сканирование</span>
          </p>
        </div>
        <div className={s.counter}>
          <motion.span key={found} className={s.counterValue} initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.3, ease: ease.outQuart }}>
            {found}
          </motion.span>
          <span className={s.counterLabel}>находок</span>
        </div>
      </header>
      <ProgressBar value={progress} label="Прогресс аудита" height={4} />

      <ul className={s.rows} aria-live="off">
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map((r) => (
            <motion.li
              key={r.id}
              layout
              className={s.row}
              data-sev={r.sev}
              initial={{ opacity: 0, y: -14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.3, ease: ease.outQuart } }}
              exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.18, ease: ease.outQuart } }}
              transition={{ layout: { duration: 0.24, ease: ease.inOutCubic } }}
            >
              <span className={s.cvss}>{r.cvss}</span>
              <span className={s.rowText}>
                <span className={s.rowTitle}>{r.title}</span>
                <span className={s.rowAsset}>
                  {LABEL[r.sev]} · {r.asset}
                </span>
              </span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <footer className={s.foot}>
        <StatusDot status={platform?.status ?? 'unknown'} />
        <span>Платформа работает {uptime !== null ? formatDuration(uptime) : '—'}</span>
      </footer>
    </figure>
  );
}
