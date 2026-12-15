import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import s from './Menu.module.css';

export interface MenuItem {
  key: string;
  label: ReactNode;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface MenuProps {
  trigger: (props: { open: boolean; toggle: () => void; id: string }) => ReactNode;
  items: MenuItem[];
  header?: ReactNode;
  align?: 'start' | 'end';
  side?: 'bottom' | 'top';
}

export function Menu({ trigger, items, header, align = 'end', side = 'bottom' }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={s.root}>
      {trigger({ open, toggle: () => setOpen((v) => !v), id })}
      <AnimatePresence>
        {open && (
          <motion.div
            id={id}
            role="menu"
            className={cn(s.panel, s[align], side === 'top' && s.up)}
            initial={{ opacity: 0, scale: 0.96, y: side === 'top' ? 6 : -6 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: ease.outQuart } }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12 } }}
          >
            {header && <div className={s.header}>{header}</div>}
            {items.map((item) => (
              <div key={item.key}>
                {item.separatorBefore && <div className={s.separator} role="separator" />}
                <button
                  role="menuitem"
                  className={cn(s.item, item.danger && s.danger)}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                >
                  {item.icon}
                  {item.label}
                </button>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
