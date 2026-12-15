import { usePlatformOverview } from '@/entities/admin-stats';
import { useAdminUsers } from '@/entities/user';
import { cn, formatCompact, formatNumber } from '@/shared/lib';
import { AnimatedNumber, Skeleton } from '@/shared/ui';
import s from './AdminDashboard.module.css';

export function HealthStrip() {
  const users = useAdminUsers({ page: 1, pageSize: 1 });
  const { data: o } = usePlatformOverview();

  const cells = [
    {
      label: 'Пользователи',
      value: users.data ? <AnimatedNumber value={users.data.total} format={formatNumber} /> : users.isError ? '—' : null,
      note: users.isError ? 'нет доступа к /admin/users' : 'всего в user_service',
    },
    {
      label: 'Активные клиенты',
      value: o ? <AnimatedNumber value={o.activeClients} /> : null,
      note: o ? `+${o.activeClientsDelta} за 30 дней` : '',
    },
    {
      label: 'Аудиты в работе',
      value: o ? <AnimatedNumber value={o.pipeline.inProgress} /> : null,
      note: o ? `${o.pipeline.review} ждут отчёта` : '',
    },
    {
      label: 'Инциденты за 24 ч',
      value: o ? <AnimatedNumber value={o.incidents24h} /> : null,
      note: o ? (o.incidents24h > 0 ? 'требуют разбора' : 'нет') : '',
      bad: !!o && o.incidents24h > 0,
    },
    {
      label: 'MRR',
      value: o ? `${formatCompact(o.mrr)} ₽` : null,
      note: o ? `+${o.mrrDelta.toString().replace('.', ',')}% к сентябрю` : '',
    },
  ];

  return (
    <section className={cn(s.panel, s.kpis)} aria-label="Показатели платформы">
      {cells.map((c) => (
        <div key={c.label} className={s.kpi}>
          <p className={s.kpiLabel}>{c.label}</p>
          <p className={cn(s.kpiValue, c.bad && s.negative)}>{c.value ?? <Skeleton width={72} height={28} />}</p>
          <p className={cn(s.kpiNote, c.bad && s.negative)}>{c.note}</p>
        </div>
      ))}
    </section>
  );
}
