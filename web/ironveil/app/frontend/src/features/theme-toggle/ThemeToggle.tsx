import { AnimatePresence, motion } from 'framer-motion';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/shared/lib';
import { IconButton } from '@/shared/ui';

export function ThemeToggle({ variant = 'ghost' }: { variant?: 'ghost' | 'surface' }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === 'dark';
  return (
    <IconButton
      label={isDark ? 'Включить светлую тему' : 'Включить тёмную тему'}
      variant={variant}
      onClick={toggle}
      icon={
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={theme}
            style={{ display: 'flex' }}
            initial={{ rotate: -90, scale: 0.6, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.6, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.165, 0.84, 0.44, 1] }}
          >
            {isDark ? <Sun /> : <Moon />}
          </motion.span>
        </AnimatePresence>
      }
    />
  );
}
