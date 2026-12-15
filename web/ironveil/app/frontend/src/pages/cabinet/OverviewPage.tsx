import { Download } from 'lucide-react';
import { useAuth } from '@/entities/session';
import { useDocumentTitle } from '@/shared/hooks';
import { cn, useToast } from '@/shared/lib';
import { Button, PageHeader } from '@/shared/ui';
import { ActivityFeed, KpiGrid, RecentAudits, ServiceHealth, SeverityBreakdown, ThreatChart } from '@/widgets/cabinet-dashboard';
import s from './Pages.module.css';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return 'Доброй ночи';
  if (h < 12) return 'Доброе утро';
  if (h < 18) return 'Добрый день';
  return 'Добрый вечер';
}

export default function OverviewPage() {
  useDocumentTitle('Обзор');
  const { user } = useAuth();
  const toast = useToast();

  return (
    <>
      <PageHeader
        eyebrow={new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}
        title={`${greeting()}, ${user?.username ?? ''}`}
        description="Сводка по безопасности вашей инфраструктуры за последние 30 дней."
        actions={
          <Button variant="secondary" leftIcon={<Download />} onClick={() => toast.success('Отчёт формируется', 'Пришлём PDF на почту в течение пары минут')}>
            Экспорт отчёта
          </Button>
        }
      />
      <KpiGrid />
      <div className={cn(s.grid, s.main)}>
        <ThreatChart />
        <SeverityBreakdown />
      </div>
      <div className={cn(s.grid, s.split)}>
        <RecentAudits />
        <ActivityFeed />
        <ServiceHealth />
      </div>
    </>
  );
}
