import { motion } from 'framer-motion';
import { Fingerprint, KeySquare, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/features/theme-toggle';
import { ServiceStatusList } from '@/entities/metrics';
import { ease } from '@/shared/motion';
import { Logo } from '@/shared/ui';
import s from './AuthLayout.module.css';

const POINTS = [
  { icon: ShieldCheck, text: 'Двухфакторная аутентификация по TOTP' },
  { icon: KeySquare, text: 'Токены в памяти, refresh — в httpOnly-cookie' },
  { icon: Fingerprint, text: 'Журнал входов и уведомления о новых устройствах' },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={s.root}>
      <main className={s.formSide}>
        <header className={s.header}>
          <Logo />
          <ThemeToggle />
        </header>
        <motion.div
          className={s.formWrap}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: ease.outExpo }}
        >
          {children}
        </motion.div>
        <p className={s.legal}>Защищено Ironveil · Данные хранятся в РФ</p>
      </main>

      <aside className={s.brandSide} aria-label="О безопасности входа">
        <motion.div
          className={s.brandInner}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 1, delay: 0.15, ease: ease.outExpo }}
        >
          <h2 className={s.brandTitle}>
            Безопасность начинается со входа
          </h2>
          <ul className={s.points}>
            {POINTS.map((p, i) => (
              <motion.li
                key={p.text}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.08, duration: 0.6, ease: ease.outExpo }}
              >
                <p.icon size={18} className={s.pointIcon} />
                {p.text}
              </motion.li>
            ))}
          </ul>
          <div className={s.statusCard}>
            <p className={s.statusTitle}>Статус платформы</p>
            <ServiceStatusList compact />
          </div>
        </motion.div>
      </aside>
    </div>
  );
}
