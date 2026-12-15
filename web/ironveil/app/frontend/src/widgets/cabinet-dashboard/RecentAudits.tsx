import { ClipboardCheck } from 'lucide-react';
import { AuditStatusBadge, auditTypeLabel, useAudits } from '@/entities/audit';
import { paths } from '@/shared/config';
import { formatShortDate } from '@/shared/lib';
import { Button, Card, CardHeader, ProgressBar, Skeleton } from '@/shared/ui';
import s from './Dashboard.module.css';

export function RecentAudits() {
  const { data, isPending } = useAudits({ page: 1, pageSize: 4 });
  return (
    <Card>
      <CardHeader
        icon={<ClipboardCheck />}
        title="Текущие аудиты"
        action={
          <Button to={paths.cabinet.audits} variant="ghost" size="sm">
            Все
          </Button>
        }
      />
      <ul className={s.auditList}>
        {isPending &&
          [0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton height={52} />
            </li>
          ))}
        {data?.items.map((a) => (
          <li key={a.id} className={s.auditItem}>
            <div className={s.auditTop}>
              <div className={s.auditText}>
                <p className={s.auditTitle}>{a.title}</p>
                <p className={s.auditMeta}>
                  {auditTypeLabel[a.type]} · до {formatShortDate(a.dueAt)}
                </p>
              </div>
              <AuditStatusBadge status={a.status} />
            </div>
            <div className={s.auditProgress}>
              <ProgressBar value={a.progress} label={`Прогресс: ${a.title}`} />
              <span className="tabular">{a.progress}%</span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
