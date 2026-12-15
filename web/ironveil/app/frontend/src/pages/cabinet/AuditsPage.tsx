import { ClipboardList, Plus, Search } from 'lucide-react';
import { useState } from 'react';
import { AuditStatusBadge, auditStatusMeta, auditTypeLabel, useAudits, type Audit, type AuditStatus } from '@/entities/audit';
import { SeverityBadge } from '@/entities/finding';
import { useDebounce, useDocumentTitle } from '@/shared/hooks';
import { cn, formatShortDate, useToast } from '@/shared/lib';
import { Button, Card, EmptyState, Input, PageHeader, Pagination, ProgressBar, Table, type Column } from '@/shared/ui';
import s from './Pages.module.css';

const STATUSES: (AuditStatus | undefined)[] = [undefined, 'in_progress', 'review', 'scheduled', 'completed'];

const columns: Column<Audit>[] = [
  {
    key: 'title',
    header: 'Аудит',
    render: (a) => (
      <div>
        <p className={s.cellTitle}>{a.title}</p>
        <p className={s.cellSub}>
          {auditTypeLabel[a.type]} · {a.scope}
        </p>
      </div>
    ),
  },
  { key: 'status', header: 'Статус', render: (a) => <AuditStatusBadge status={a.status} /> },
  {
    key: 'progress',
    header: 'Прогресс',
    hideOnMobile: true,
    render: (a) => (
      <div className={s.progressCell}>
        <ProgressBar value={a.progress} label={`Прогресс ${a.title}`} />
        <span className="tabular">{a.progress}%</span>
      </div>
    ),
  },
  { key: 'findings', header: 'Находки', align: 'right', hideOnMobile: true, render: (a) => <span className="tabular">{a.findingsCount}</span> },
  { key: 'sev', header: 'Макс.', hideOnMobile: true, render: (a) => (a.maxSeverity ? <SeverityBadge severity={a.maxSeverity} /> : '—') },
  { key: 'lead', header: 'Руководитель', hideOnMobile: true, render: (a) => a.lead },
  { key: 'due', header: 'Срок', render: (a) => <span className={s.mono}>{formatShortDate(a.dueAt)}</span> },
];

export default function AuditsPage() {
  useDocumentTitle('Аудиты');
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<AuditStatus | undefined>();
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const { data, isFetching } = useAudits({ page, pageSize: 8, status, search: debounced || undefined });

  return (
    <>
      <PageHeader
        title="Аудиты"
        description="Все проверки безопасности: текущие, запланированные и завершённые."
        actions={
          <Button leftIcon={<Plus />} onClick={() => toast.success('Заявка отправлена', 'Менеджер свяжется с вами в течение часа')}>
            Заказать аудит
          </Button>
        }
      />
      <Card padding="none">
        <div className={s.toolbar}>
          <Input
            label="Поиск"
            hideLabel
            placeholder="Поиск по названию"
            leftIcon={<Search />}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={s.search}
          />
          <div className={s.chips} role="group" aria-label="Фильтр по статусу">
            {STATUSES.map((st) => (
              <button
                key={st ?? 'all'}
                className={cn(s.chip, status === st && s.chipActive)}
                aria-pressed={status === st}
                onClick={() => {
                  setStatus(st);
                  setPage(1);
                }}
              >
                {st ? auditStatusMeta[st].label : 'Все'}
              </button>
            ))}
          </div>
        </div>
        <Table
          caption="Список аудитов"
          columns={columns}
          rows={data?.items}
          rowKey={(a) => a.id}
          loading={isFetching}
          empty={<EmptyState icon={<ClipboardList />} title="Аудиты не найдены" description="Попробуйте изменить фильтры или закажите новую проверку." />}
        />
        {data && data.total > 0 && (
          <Pagination page={data.page} pageCount={data.pageCount} total={data.total} pageSize={data.pageSize} onChange={setPage} />
        )}
      </Card>
    </>
  );
}
