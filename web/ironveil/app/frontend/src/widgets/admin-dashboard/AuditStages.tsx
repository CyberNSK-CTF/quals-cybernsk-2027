import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { usePlatformOverview } from '@/entities/admin-stats';
import { useAllAudits } from '@/entities/audit';
import { paths } from '@/shared/config';
import { formatShortDate } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Skeleton } from '@/shared/ui';
import s from './AdminDashboard.module.css';

export function AuditStages() {
  const { data } = usePlatformOverview();
  const review = useAllAudits({ page: 1, pageSize: 3, status: 'review' });
  const stages = data
    ? [
        { label: 'Запланированы', n: data.pipeline.scheduled },
        { label: 'В работе', n: data.pipeline.inProgress },
        { label: 'Пишем отчёт', n: data.pipeline.review, focus: true },
      ]
    : [];
  const max = Math.max(1, ...stages.map((x) => x.n));

  return (
    <section className={s.panel} aria-labelledby="stages-title">
      <header className={s.panelHead}>
        <div>
          <h2 id="stages-title" className={s.panelTitle}>
            Аудиты по стадиям
          </h2>
          <p className={s.panelSub}>{data ? `Завершено всего: ${data.pipeline.completed}` : 'Загрузка…'}</p>
        </div>
        <Link to={paths.admin.audits} className={s.viewAll}>
          Все аудиты
        </Link>
      </header>
      {!data ? (
        <Skeleton height={100} />
      ) : (
        <ul className={s.stages}>
          {stages.map((st, i) => (
            <li key={st.label} className={s.stage}>
              <span className={s.stageLabel}>{st.label}</span>
              <span className={s.stageTrack}>
                <motion.span
                  className={st.focus ? s.stageFillFocus : s.stageFill}
                  style={{ originX: 0 }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: st.n / max }}
                  transition={{ duration: 0.5, delay: i * 0.06, ease: ease.outQuart }}
                />
              </span>
              <span className={s.stageValue}>{st.n}</span>
            </li>
          ))}
        </ul>
      )}

      <p className={s.subhead}>Ждут отчёта</p>
      <ul className={s.owed}>
        {review.isPending && <Skeleton height={60} />}
        {review.data?.items.map((a) => (
          <li key={a.id} className={s.owedRow}>
            <div className={s.owedText}>
              <p>{a.client}</p>
              <p className={s.code}>
                {a.id} · {a.title}
              </p>
            </div>
            <span className={s.owedDue}>до {formatShortDate(a.dueAt)}</span>
          </li>
        ))}
        {review.data && review.data.items.length === 0 && <li className={s.muted}>Все отчёты сданы</li>}
      </ul>
    </section>
  );
}
