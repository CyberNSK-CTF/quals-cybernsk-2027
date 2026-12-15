import { ChevronDown, LayoutDashboard, LogOut, Settings, ShieldHalf } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/entities/session';
import { roleLabel } from '@/entities/user';
import { paths } from '@/shared/config';
import { useToast } from '@/shared/lib';
import { Avatar, Menu, type MenuItem } from '@/shared/ui';
import s from './UserMenu.module.css';

export function UserMenu({ context, compact }: { context: 'cabinet' | 'admin'; compact?: boolean }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  if (!user) return null;

  const items: MenuItem[] = [
    { key: 'settings', label: 'Настройки', icon: <Settings />, onSelect: () => navigate(paths.cabinet.settings) },
  ];
  if (isAdmin) {
    items.push(
      context === 'cabinet'
        ? { key: 'admin', label: 'Панель администратора', icon: <ShieldHalf />, onSelect: () => navigate(paths.admin.root) }
        : { key: 'cabinet', label: 'Кабинет клиента', icon: <LayoutDashboard />, onSelect: () => navigate(paths.cabinet.root) },
    );
  }
  items.push({
    key: 'logout',
    label: 'Выйти',
    icon: <LogOut />,
    danger: true,
    separatorBefore: true,
    onSelect: async () => {
      await logout().catch(() => undefined);
      toast.notify({ tone: 'info', title: 'Вы вышли из аккаунта' });
      navigate(paths.login, { replace: true });
    },
  });

  return (
    <Menu
      items={items}
      side={compact ? 'top' : 'bottom'}
      align={compact ? 'start' : 'end'}
      header={
        <div className={s.header}>
          <p className={s.name}>{user.username}</p>
          <p className={s.role}>{roleLabel[user.role]}</p>
        </div>
      }
      trigger={({ open, toggle, id }) => (
        <button
          className={compact ? s.compactTrigger : s.trigger}
          onClick={toggle}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={id}
          aria-label={compact ? `Аккаунт: ${user.username}` : undefined}
        >
          <Avatar name={user.username} size={32} />
          {!compact && (
            <>
              <span className={s.triggerName}>{user.username}</span>
              <ChevronDown size={14} className={s.chevron} data-open={open} />
            </>
          )}
        </button>
      )}
    />
  );
}
