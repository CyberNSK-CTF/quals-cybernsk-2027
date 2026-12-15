import { Laptop, Monitor, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/entities/session';
import { roleLabel } from '@/entities/user';
import { useDocumentTitle } from '@/shared/hooks';
import { cn, formatDate, useTheme, useToast, type ThemePreference } from '@/shared/lib';
import { Avatar, Badge, Button, Card, CardHeader, PageHeader, Switch } from '@/shared/ui';
import s from './Pages.module.css';

const THEMES: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Светлая', icon: Sun },
  { value: 'dark', label: 'Тёмная', icon: Moon },
  { value: 'system', label: 'Системная', icon: Monitor },
];

export default function SettingsPage() {
  useDocumentTitle('Настройки');
  const { user } = useAuth();
  const { preference, setPreference } = useTheme();
  const toast = useToast();
  const [notify, setNotify] = useState({ critical: true, reports: true, digest: false });

  if (!user) return null;

  return (
    <>
      <PageHeader title="Настройки" description="Профиль, безопасность аккаунта и внешний вид." />
      <div className={s.settings}>
        <Card padding="lg">
          <div className={s.profile}>
            <Avatar name={user.username} size={56} />
            <div>
              <p className={s.profileName}>{user.username}</p>
              <Badge tone={user.role === 'admin' ? 'warning' : 'accent'}>{roleLabel[user.role]}</Badge>
            </div>
          </div>
          <dl className={s.dl}>
            <dt>ID</dt>
            <dd className={s.mono}>{user.id}</dd>
            <dt>Email</dt>
            <dd>{user.email ?? '—'}</dd>
            <dt>Компания</dt>
            <dd>{user.company ?? '—'}</dd>
            <dt>Аккаунт создан</dt>
            <dd>{user.createdAt ? formatDate(user.createdAt) : '—'}</dd>
          </dl>
        </Card>

        <Card padding="lg">
          <CardHeader icon={<ShieldCheck />} title="Безопасность" description="Двухфакторная аутентификация и сессии" />
          <div className={s.sessionRow}>
            <span className={s.sessionIcon}>
              <Smartphone size={16} />
            </span>
            <div className={s.sessionText}>
              <p>TOTP-аутентификатор</p>
              <p className={s.cellSub}>Код из приложения при каждом входе</p>
            </div>
            <Badge tone={user.totpEnabled ? 'success' : 'danger'} dot>
              {user.totpEnabled ? 'Включена' : 'Выключена'}
            </Badge>
          </div>
          <div className={s.sessionRow}>
            <span className={s.sessionIcon}>
              <Laptop size={16} />
            </span>
            <div className={s.sessionText}>
              <p>Текущая сессия</p>
              <p className={s.cellSub}>{navigator.platform || 'Браузер'} · активна сейчас</p>
            </div>
            <Badge tone="accent">Это устройство</Badge>
          </div>
        </Card>

        <Card padding="lg">
          <CardHeader icon={<Monitor />} title="Внешний вид" />
          <div className={s.themeOptions} role="radiogroup" aria-label="Тема оформления">
            {THEMES.map((t) => (
              <button
                key={t.value}
                role="radio"
                aria-checked={preference === t.value}
                className={cn(s.themeOption, preference === t.value && s.themeOptionActive)}
                onClick={() => setPreference(t.value)}
              >
                <t.icon size={20} />
                {t.label}
              </button>
            ))}
          </div>
        </Card>

        <Card padding="lg">
          <CardHeader title="Уведомления" description="Что присылать на почту" />
          <Switch label="Критические уязвимости" description="Сразу после подтверждения" checked={notify.critical} onChange={(v) => setNotify((n) => ({ ...n, critical: v }))} />
          <div className={s.divider} />
          <Switch label="Готовые отчёты" checked={notify.reports} onChange={(v) => setNotify((n) => ({ ...n, reports: v }))} />
          <div className={s.divider} />
          <Switch label="Еженедельный дайджест" checked={notify.digest} onChange={(v) => setNotify((n) => ({ ...n, digest: v }))} />
          <Button style={{ marginTop: 16 }} onClick={() => toast.success('Настройки сохранены')}>
            Сохранить
          </Button>
        </Card>
      </div>
    </>
  );
}
