import { Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  FindingStatusBadge,
  SEVERITY_ORDER,
  SeverityBadge,
  findingStatusMeta,
  severityMeta,
  useFindings,
  type Finding,
  type FindingStatus,
  type Severity,
} from '@/entities/finding';
import { useDebounce, useDocumentTitle } from '@/shared/hooks';
import { cn, formatShortDate } from '@/shared/lib';
import { Card, EmptyState, Input, PageHeader, Pagination, Table, type Column, Select } from '@/shared/ui';
import s from './Pages.module.css';

const columns: Column<Finding>[] = [
  {
    key: 'cvss',
    header: 'CVSS',
    width: '72px',
    render: (f) => (
      <span className={s.cvss} style={{ ['--c' as string]: severityMeta[f.severity].color }}>
        {f.cvss.toFixed(1)}
      </span>
    ),
  },
  {
    key: 'title',
    header: 'Уязвимость',
    render: (f) => (
      <div>
        <p className={s.cellTitle}>{f.title}</p>
        <p className={s.cellSub}>
          <span className={s.mono}>{f.id}</span>
          {f.cwe && <> · {f.cwe}</>}
        </p>
      </div>
    ),
  },
  { key: 'sev', header: 'Критичность', render: (f) => <SeverityBadge severity={f.severity} /> },
  { key: 'asset', header: 'Актив', hideOnMobile: true, render: (f) => <span className={s.mono}>{f.asset}</span> },
  { key: 'status', header: 'Статус', hideOnMobile: true, render: (f) => <FindingStatusBadge status={f.status} /> },
  { key: 'date', header: 'Найдена', hideOnMobile: true, render: (f) => <span className={s.mono}>{formatShortDate(f.discoveredAt)}</span> },
];

export default function FindingsPage() {
  useDocumentTitle('Уязвимости');
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState<Severity | undefined>();
  const [status, setStatus] = useState<FindingStatus | undefined>();
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const { data, isFetching } = useFindings({ page, pageSize: 10, severity, status, search: debounced || undefined });

  return (
    <>
      <PageHeader title="Уязвимости" description="Находки всех аудитов и непрерывного мониторинга, отсортированные по дате обнаружения." />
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
          <div className={s.chips} role="group" aria-label="Фильтр по критичности">
            {[undefined, ...SEVERITY_ORDER].map((sev) => (
              <button
                key={sev ?? 'all'}
                className={cn(s.chip, severity === sev && s.chipActive)}
                aria-pressed={severity === sev}
                onClick={() => {
                  setSeverity(sev);
                  setPage(1);
                }}
              >
                {sev ? severityMeta[sev].label : 'Все'}
              </button>
            ))}
          </div>
          <Select
            label="Статус"
            align="end"
            value={status ?? 'any'}
            onChange={(v) => {
              setStatus(v === 'any' ? undefined : v);
              setPage(1);
            }}
            options={[
              { value: 'any' as const, label: 'Любой статус' },
              ...(Object.keys(findingStatusMeta) as FindingStatus[]).map((st) => ({ value: st, label: findingStatusMeta[st].label })),
            ]}
          />
        </div>
        <Table
          caption="Список уязвимостей"
          columns={columns}
          rows={data?.items}
          rowKey={(f) => f.id}
          loading={isFetching}
          empty={<EmptyState icon={<ShieldCheck />} title="Ничего не найдено" description="По выбранным фильтрам уязвимостей нет — и это хорошая новость." />}
        />
        {data && data.total > 0 && (
          <Pagination page={data.page} pageCount={data.pageCount} total={data.total} pageSize={data.pageSize} onChange={setPage} />
        )}
      </Card>
    </>
  );
}
