import { MoreHorizontal, Search, ShieldMinus, ShieldPlus, UserX, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { roleLabel, useAdminUsers, useUpdateUser, type User, type UserRole } from '@/entities/user';
import { ApiError, getErrorMessage } from '@/shared/api';
import { useDebounce, useDocumentTitle } from '@/shared/hooks';
import { formatDate, formatRelative, useToast } from '@/shared/lib';
import { Avatar, Badge, EmptyState, IconButton, Input, Menu, Pagination, Table, UnderlineTabs, type Column } from '@/shared/ui';
import { AdminTitle } from './AdminTitle';
import s from './Admin.module.css';

const PAGE_SIZE = 12;
type RoleTab = 'all' | UserRole;

function RowActions({ user }: { user: User }) {
  const update = useUpdateUser();
  const toast = useToast();

  const run = (patch: Parameters<typeof update.mutate>[0]['patch'], done: string) =>
    update.mutate(
      { id: user.id, patch },
      {
        onSuccess: () => toast.success(done),
        onError: (e) =>
          toast.error(
            'Не удалось обновить пользователя',
            e instanceof ApiError && (e.status === 404 || e.status === 405) ? 'PATCH /admin/users/{id} ещё не реализован на бэкенде' : getErrorMessage(e),
          ),
      },
    );

  return (
    <Menu
      items={[
        user.role === 'admin'
          ? { key: 'demote', label: 'Снять права администратора', icon: <ShieldMinus />, onSelect: () => run({ role: 'user' }, 'Права администратора сняты') }
          : { key: 'promote', label: 'Сделать администратором', icon: <ShieldPlus />, onSelect: () => run({ role: 'admin' }, 'Пользователь назначен администратором') },
        {
          key: 'block',
          label: user.isActive ? 'Заблокировать' : 'Разблокировать',
          icon: <UserX />,
          danger: user.isActive,
          separatorBefore: true,
          onSelect: () => run({ is_active: !user.isActive }, user.isActive ? 'Пользователь заблокирован' : 'Пользователь разблокирован'),
        },
      ]}
      trigger={({ toggle, open, id }) => (
        <IconButton label={`Действия: ${user.username}`} size="sm" icon={<MoreHorizontal />} onClick={toggle} aria-expanded={open} aria-controls={id} />
      )}
    />
  );
}

const OPTIONAL: Partial<Record<string, (u: User) => unknown>> = {
  company: (u) => u.company,
  created: (u) => u.createdAt,
  last: (u) => u.lastLoginAt,
};

const columns: Column<User>[] = [
  {
    key: 'user',
    header: 'Пользователь',
    render: (u) => (
      <div className={s.userCell}>
        <Avatar name={u.username} size={28} />
        <div>
          <p className={s.cellTitle}>{u.username}</p>
          <p className={s.mono}>{u.email ?? u.id}</p>
        </div>
      </div>
    ),
  },
  { key: 'role', header: 'Роль', render: (u) => (u.role === 'admin' ? <Badge tone="accent">{roleLabel.admin}</Badge> : <span className={s.dash}>{roleLabel.user}</span>) },
  {
    key: 'status',
    header: 'Доступ',
    hideOnMobile: true,
    render: (u) => (u.isActive ? <span>Активен</span> : <Badge tone="danger">Заблокирован</Badge>),
  },
  { key: '2fa', header: '2FA', hideOnMobile: true, render: (u) => (u.totpEnabled ? 'TOTP' : <Badge tone="warning">Нет</Badge>) },
  { key: 'company', header: 'Компания', hideOnMobile: true, render: (u) => u.company ?? <span className={s.dash}>—</span> },
  { key: 'created', header: 'Создан', align: 'right', hideOnMobile: true, render: (u) => (u.createdAt ? <span className={s.figure}>{formatDate(u.createdAt)}</span> : <span className={s.dash}>—</span>) },
  { key: 'last', header: 'Последний вход', align: 'right', hideOnMobile: true, render: (u) => (u.lastLoginAt ? formatRelative(u.lastLoginAt) : <span className={s.dash}>—</span>) },
  { key: 'actions', header: <span className="visually-hidden">Действия</span>, width: '56px', align: 'right', render: (u) => <RowActions user={u} /> },
];

export default function AdminUsersPage() {
  useDocumentTitle('Админ · Пользователи');
  const [page, setPage] = useState(1);
  const [role, setRole] = useState<RoleTab>('all');
  const [search, setSearch] = useState('');
  const debounced = useDebounce(search);
  const { data, isFetching, isError, error } = useAdminUsers({ page, pageSize: PAGE_SIZE, search: debounced || undefined, role: role === 'all' ? undefined : role });

  const rows = useMemo(
    () => data?.items.filter((u) => (role === 'all' || u.role === role) && (!debounced || u.username.toLowerCase().includes(debounced.toLowerCase()))),
    [data, role, debounced],
  );

  const visibleColumns = useMemo(
    () => columns.filter((c) => !OPTIONAL[c.key] || (rows ?? []).some((u) => OPTIONAL[c.key]!(u) != null)),
    [rows],
  );

  return (
    <>
      <AdminTitle crumb="Администрирование" title="Пользователи" meta={data ? `В user_service ${data.total} аккаунтов` : 'GET /api/v1/admin/users'} />
      <section className={s.panel}>
        <UnderlineTabs
          ariaLabel="Роль"
          value={role}
          onChange={(v) => {
            setRole(v);
            setPage(1);
          }}
          items={[
            { value: 'all', label: 'Все' },
            { value: 'user', label: 'Клиенты' },
            { value: 'admin', label: 'Администраторы' },
          ]}
          className={s.tabs}
        />
        <div className={s.toolbar}>
          <Input
            label="Поиск"
            hideLabel
            placeholder="Имя пользователя"
            leftIcon={<Search />}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className={s.search}
          />
          {rows && (
            <p className={s.count}>
              На странице <b>{rows.length}</b>
            </p>
          )}
        </div>
        <Table
          caption="Пользователи платформы"
          columns={visibleColumns}
          rows={isError ? [] : rows}
          rowKey={(u) => u.id}
          loading={isFetching}
          empty={
            <EmptyState
              icon={<Users />}
              title={isError ? 'Не удалось загрузить' : 'Никого не нашли'}
              description={isError ? getErrorMessage(error) : 'Проверьте написание имени или смените вкладку'}
            />
          }
        />
        {data && data.total > PAGE_SIZE && !isError && (
          <Pagination page={data.page} pageCount={data.pageCount} total={data.total} pageSize={data.pageSize} onChange={setPage} />
        )}
      </section>
    </>
  );
}
