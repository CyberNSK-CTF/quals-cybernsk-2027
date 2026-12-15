import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Menu as MenuIcon, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ThemeToggle } from '@/features/theme-toggle';
import { useAuth } from '@/entities/session';
import { paths } from '@/shared/config';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Button, IconButton, Logo } from '@/shared/ui';
import s from './SiteHeader.module.css';

const NAV = [
  { href: '#services', label: 'Услуги' },
  { href: '#process', label: 'Как работаем' },
  { href: '#tools', label: 'Инструменты' },
  { href: '#pricing', label: 'Тарифы' },
  { href: '#faq', label: 'Вопросы' },
];

export function SiteHeader() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { status, user } = useAuth();
  const cabinetPath = user?.role === 'admin' ? paths.admin.root : paths.cabinet.root;

  useMotionValueEvent(scrollY, 'change', (y) => setScrolled(y > 12));

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <header className={cn(s.header, (scrolled || open) && s.scrolled)}>
      <div className={s.inner}>
        <Logo />
        <nav className={s.nav} aria-label="Основная навигация">
          {NAV.map((item) => (
            <a key={item.href} href={item.href} className={s.link}>
              {item.label}
            </a>
          ))}
        </nav>
        <div className={s.actions}>
          <ThemeToggle />
          {status === 'authenticated' ? (
            <Button to={cabinetPath} size="sm">
              В кабинет
            </Button>
          ) : (
            <>
              <Button to={paths.login} variant="ghost" size="sm" className={s.hideSm}>
                Войти
              </Button>
              <Button to={paths.register} size="sm" className={s.hideSm}>
                Начать
              </Button>
            </>
          )}
          <IconButton
            className={s.burger}
            label={open ? 'Закрыть меню' : 'Открыть меню'}
            icon={open ? <X /> : <MenuIcon />}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          />
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            className={s.mobile}
            aria-label="Мобильная навигация"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: ease.outQuart } }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.14 } }}
          >
            {NAV.map((item, i) => (
              <motion.a
                key={item.href}
                href={item.href}
                className={s.mobileLink}
                onClick={() => setOpen(false)}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0, transition: { delay: 0.03 * i + 0.05 } }}
              >
                {item.label}
              </motion.a>
            ))}
            {status !== 'authenticated' && (
              <div className={s.mobileActions}>
                <Button to={paths.login} variant="secondary" fullWidth>
                  Войти
                </Button>
                <Button to={paths.register} fullWidth>
                  Начать
                </Button>
              </div>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
