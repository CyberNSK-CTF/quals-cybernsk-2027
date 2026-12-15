import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Users } from 'lucide-react';
import { useServiceMetrics } from '@/entities/metrics';
import { paths } from '@/shared/config';
import { useDocumentTitle } from '@/shared/hooks';
import { formatRelative } from '@/shared/lib';
import { Badge, Button } from '@/shared/ui';
import { AuditStages, HealthStrip, PlatformLive, RecentUsers, SignupsChart } from '@/widgets/admin-dashboard';
import { AdminTitle } from './AdminTitle';
import s from './Admin.module.css';

export default function AdminOverviewPage() {
  useDocumentTitle('Админ · Платформа');
  const qc = useQueryClient();
  const { data, dataUpdatedAt, isError } = useServiceMetrics(15_000);
  const down = data?.services.filter((x) => x.status === 'down') ?? [];
  const status = isError ? { tone: 'danger' as const, label: 'Нет данных' } : down.length ? { tone: 'danger' as const, label: 'Сбой' } : { tone: 'success' as const, label: 'Работает' };

  return (
    <>
      <AdminTitle
        crumb="Администрирование"
        title="Платформа"
        status={data || isError ? <Badge tone={status.tone} dot>{status.label}</Badge> : null}
        meta={
          down.length
            ? `Недоступно: ${down.map((x) => x.displayName).join(', ')}`
            : dataUpdatedAt
              ? `Метрики обновлены ${formatRelative(new Date(dataUpdatedAt))} · опрос каждые 15 секунд`
              : 'Получаем метрики…'
        }
        actions={
          <>
            <Button variant="outline" size="sm" leftIcon={<RefreshCw />} onClick={() => void qc.invalidateQueries()}>
              Обновить
            </Button>
            <Button size="sm" to={paths.admin.users} leftIcon={<Users />}>
              Пользователи
            </Button>
          </>
        }
      />
      <div className={s.stack}>
        <PlatformLive />
        <HealthStrip />
        <div className={s.twoOne}>
          <SignupsChart />
          <AuditStages />
        </div>
        <RecentUsers />
      </div>
    </>
  );
}
