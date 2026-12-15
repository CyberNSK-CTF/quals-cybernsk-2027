import { motion } from 'framer-motion';
import { ClipboardCheck, Gauge, LayoutGrid, Users } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { ThemeToggle } from '@/features/theme-toggle';
import { paths } from '@/shared/config';
import { spring } from '@/shared/motion';
import { AnimatedOutlet, LogoMark } from '@/shared/ui';
import { UserMenu } from '@/widgets/user-menu';
import s from './AdminLayout.module.css';

const NAV = [
  { to: paths.admin.root, label: 'Обзор', icon: Gauge, end: true },
  { to: paths.admin.users, label: 'Пользователи', icon: Users },
  { to: paths.admin.audits, label: 'Аудиты', icon: ClipboardCheck },
];

export default function AdminLayout() {
  return (
    <div className={s.root} data-scope="admin">
      <a href="#admin-main" className="skip-link">
        К содержимому
      </a>
      <nav className={s.rail} aria-label="Администрирование">
        <Link to={paths.admin.root} className={s.mark} aria-label="Ironveil — администрирование">
          <LogoMark size={26} />
        </Link>
        <div className={s.items}>
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={s.item} aria-label={item.label}>
              {({ isActive }) => (
                <>
                  <item.icon size={18} strokeWidth={1.75} />
                  <span className={s.itemLabel}>{item.label}</span>
                  <span className={s.tooltip} aria-hidden>
                    {item.label}
                  </span>
                  {isActive && <motion.span layoutId="admin-rail" className={s.line} transition={spring.snappy} />}
                </>
              )}
            </NavLink>
          ))}
        </div>
        <div className={s.utilities}>
          <Link to={paths.cabinet.root} className={s.item} aria-label="Кабинет клиента">
            <LayoutGrid size={18} strokeWidth={1.75} />
            <span className={s.tooltip} aria-hidden>
              Кабинет клиента
            </span>
          </Link>
          <ThemeToggle />
          <UserMenu context="admin" compact />
        </div>
      </nav>
      <main id="admin-main" className={s.content}>
        <AnimatedOutlet />
      </main>
    </div>
  );
}
