import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Bug, ClipboardCheck, LayoutGrid, Menu as MenuIcon, Settings, Wrench, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ThemeToggle } from '@/features/theme-toggle';
import { StatusPill } from '@/entities/metrics';
import { paths } from '@/shared/config';
import { cn } from '@/shared/lib';
import { ease, spring } from '@/shared/motion';
import { AnimatedOutlet, IconButton, Logo } from '@/shared/ui';
import { UserMenu } from '@/widgets/user-menu';
import s from './CabinetLayout.module.css';

const NAV = [
  { to: paths.cabinet.root, label: 'Обзор', icon: LayoutGrid, end: true },
  { to: paths.cabinet.audits, label: 'Аудиты', icon: ClipboardCheck },
  { to: paths.cabinet.findings, label: 'Уязвимости', icon: Bug, badge: 9 },
  { to: paths.cabinet.tools, label: 'Инструменты', icon: Wrench },
  { to: paths.cabinet.settings, label: 'Настройки', icon: Settings },
];

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className={s.nav} aria-label="Разделы кабинета">
      {NAV.map((item) => (
        <NavLink key={item.to} to={item.to} end={item.end} className={s.navLink} onClick={onNavigate}>
          {({ isActive }) => (
            <>
              {isActive && <motion.span layoutId="cabinet-nav" className={s.navActive} transition={spring.snappy} />}
              <item.icon size={18} className={s.navIcon} />
              <span className={s.navLabel}>{item.label}</span>
              {item.badge && <span className={s.navBadge}>{item.badge}</span>}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function PlanCard() {
  return (
    <div className={s.plan}>
      <p className={s.planLabel}>Тариф</p>
      <p className={s.planName}>Бизнес</p>
      <p className={s.planMeta}>Следующий пентест — через 47 дней</p>
    </div>
  );
}

export default function CabinetLayout() {
  const [drawer, setDrawer] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawer(false), [location.pathname]);

  return (
    <div className={s.root}>
      <a href="#cabinet-main" className="skip-link">
        К содержимому
      </a>
      <aside className={s.sidebar}>
        <div className={s.sidebarTop}>
          <Logo to={paths.cabinet.root} />
        </div>
        <SidebarNav />
        <PlanCard />
      </aside>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div
              className={s.scrim}
              onClick={() => setDrawer(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
            <motion.aside
              className={s.drawer}
              initial={{ x: '-100%' }}
              animate={{ x: 0, transition: { duration: 0.3, ease: ease.outQuart } }}
              exit={{ x: '-100%', transition: { duration: 0.2, ease: ease.outQuart } }}
            >
              <div className={s.sidebarTop}>
                <Logo to={paths.cabinet.root} />
                <IconButton label="Закрыть меню" icon={<X />} onClick={() => setDrawer(false)} />
              </div>
              <SidebarNav onNavigate={() => setDrawer(false)} />
              <PlanCard />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className={s.main}>
        <header className={s.topbar}>
          <IconButton className={s.burger} label="Открыть меню" icon={<MenuIcon />} onClick={() => setDrawer(true)} />
          <StatusPill className={s.status} />
          <div className={s.topActions}>
            <IconButton label="Уведомления" icon={<Bell />} badge />
            <ThemeToggle />
            <UserMenu context="cabinet" />
          </div>
        </header>
        <main id="cabinet-main" className={cn(s.content)}>
          <AnimatedOutlet />
        </main>
      </div>
    </div>
  );
}
