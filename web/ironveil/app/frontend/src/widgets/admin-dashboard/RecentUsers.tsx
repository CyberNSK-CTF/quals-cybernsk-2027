import { Link } from 'react-router-dom';
import { roleLabel, useAdminUsers } from '@/entities/user';
import { getErrorMessage } from '@/shared/api';
import { paths } from '@/shared/config';
import { cn, formatRelative } from '@/shared/lib';
import { Avatar, Badge, Skeleton } from '@/shared/ui';
import s from './AdminDashboard.module.css';

export function RecentUsers() {
  const { data, isPending, isError, error } = useAdminUsers({ page: 1, pageSize: 6 });
  return (
    <section className={s.panel} aria-labelledby="users-title">
      <header className={s.panelHead}>
        <div>
          <h2 id="users-title" className={s.panelTitle}>
            Пользователи
          </h2>
          <p className={s.panelSub}>{data ? `Показаны ${data.items.length} из ${data.total}` : 'GET /api/v1/admin/users'}</p>
        </div>
        <Link to={paths.admin.users} className={s.viewAll}>
          Все пользователи
        </Link>
      </header>
      {isError && <p className={s.negative}>{getErrorMessage(error)}</p>}
      <table className={s.table}>
        <thead>
          <tr>
            <th scope="col">Имя</th>
            <th scope="col">Роль</th>
            <th scope="col" className={s.hideSm}>
              ID
            </th>
            <th scope="col" className={cn(s.num, s.hideSm)}>
              Последний вход
            </th>
          </tr>
        </thead>
        <tbody>
          {isPending &&
            [0, 1, 2, 3].map((i) => (
              <tr key={i}>
                <td colSpan={4}>
                  <Skeleton height={20} />
                </td>
              </tr>
            ))}
          {data?.items.map((u) => (
            <tr key={u.id}>
              <td>
                <span className={s.person}>
                  <Avatar name={u.username} size={26} />
                  {u.username}
                </span>
              </td>
              <td>{u.role === 'admin' ? <Badge tone="accent">{roleLabel.admin}</Badge> : <span className={s.muted}>{roleLabel.user}</span>}</td>
              <td className={s.hideSm}>
                <code className={s.code}>{u.id.slice(0, 8)}</code>
              </td>
              <td className={cn(s.num, s.hideSm, s.muted)}>{u.lastLoginAt ? formatRelative(u.lastLoginAt) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
