import { ClipboardList, Search } from 'lucide-react';
import { useState } from 'react';
import { AuditStatusBadge, auditStatusMeta, auditTypeLabel, useAllAudits, type Audit, type AuditStatus } from '@/entities/audit';
import { SeverityBadge } from '@/entities/finding';
import { useDebounce, useDocumentTitle } from '@/shared/hooks';
import { formatShortDate } from '@/shared/lib';
import { EmptyState, Input, Pagination, ProgressBar, Table, UnderlineTabs, type Column } from '@/shared/ui';
import { AdminTitle } from './AdminTitle';
import s from './Admin.module.css';

type StatusTab = 'all' | AuditStatus;

const columns: Column<Audit>[] = [
  {
    key: 'client',
    header: 'Клиент и аудит',
    render: (a) => (
      <div>
        <p className={s.cellTitle}>{a.client}</p>
        <p className={s.mono}>
          {a.id} · {a.title}
        </p>
      </div>
    ),
  },
  { key: 'type', header: 'Тип', hideOnMobile: true, render: (a) => auditTypeLabel[a.type] },
  { key: 'status', header: 'Стадия', render: (a) => <AuditStatusBadge status={a.status} /> },
  {
    key: 'progress',
    header: 'Готовность',
    hideOnMobile: true,
    render: (a) => (
      <div className={s.progressCell}>
        <ProgressBar value={a.progress} label={`Готовность ${a.id}`} height={4} />
        <span className={s.figure}>{a.progress}%</span>
      </div>
    ),
  },
  { key: 'findings', header: 'Находки', align: 'right', hideOnMobile: true, render: (a) => <span className={s.figure}>{a.findingsCount}</span> },
  { key: 'sev', header: 'Худшая', hideOnMobile: true, render: (a) => (a.maxSeverity ? <SeverityBadge severity={a.maxSeverity} /> : <span className={s.dash}>—</span>) },
  { key: 'lead', header: 'Ведёт', hideOnMobile: true, render: (a) => a.lead },
  { key: 'due', header: 'Срок', align: 'right', render: (a) => <span className={s.figure}>{formatShortDate(a.dueAt)}</span> },
];

const TABS: StatusTab[] = ['all', 'in_progress', 'review', 'scheduled', 'completed'];

export default function AdminAuditsPage() {
  useDocumentTitle('Админ · Аудиты');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusTab>('all');
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const { data, isFetching } = useAllAudits({ page, pageSize: 12, status: status === 'all' ? undefined : status, search: debounced || undefined });

  return (
    <>
      <AdminTitle crumb="Администрирование" title="Аудиты" meta={data ? `${data.total} аудитов по всем клиентам` : 'Загрузка…'} />
      <section className={s.panel}>
        <UnderlineTabs
          ariaLabel="Стадия"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          items={TABS.map((t) => ({ value: t, label: t === 'all' ? 'Все' : auditStatusMeta[t].label }))}
          className={s.tabs}
        />
        <div className={s.toolbar}>
          <Input
            label="Поиск"
            hideLabel
            placeholder="Клиент или название"
            leftIcon={<Search />}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={s.search}
          />
          {data && (
            <p className={s.count}>
              Найдено <b>{data.total}</b>
            </p>
          )}
        </div>
        <Table
          caption="Аудиты"
          columns={columns}
          rows={data?.items}
          rowKey={(a) => a.id}
          loading={isFetching}
          empty={<EmptyState icon={<ClipboardList />} title="На этой стадии аудитов нет" />}
        />
        {data && data.total > data.pageSize && (
          <Pagination page={data.page} pageCount={data.pageCount} total={data.total} pageSize={data.pageSize} onChange={setPage} />
        )}
      </section>
    </>
  );
}
