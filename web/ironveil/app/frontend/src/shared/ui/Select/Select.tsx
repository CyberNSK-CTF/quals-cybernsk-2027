import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import s from './Select.module.css';

export interface SelectOption<T extends string> {
  value: T;
  label: ReactNode;
}

interface SelectProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SelectOption<T>[];
  label: string;
  size?: 'sm' | 'md';
  align?: 'start' | 'end';
  mono?: boolean;
  className?: string;
}

export function Select<T extends string>({ value, onChange, options, label, size = 'md', align = 'start', mono, className }: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    setActive(selectedIndex);
    requestAnimationFrame(() => listRef.current?.focus());
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open, selectedIndex]);

  const choose = (i: number) => {
    const opt = options[i];
    if (opt) onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onTriggerKey = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault();
      setOpen(true);
    }
  };

  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (e.key === 'ArrowDown') setActive((i) => Math.min(last, i + 1));
    else if (e.key === 'ArrowUp') setActive((i) => Math.max(0, i - 1));
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(last);
    else if (e.key === 'Enter' || e.key === ' ') choose(active);
    else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false);
      if (e.key === 'Escape') triggerRef.current?.focus();
      return;
    } else return;
    e.preventDefault();
  };

  return (
    <div ref={rootRef} className={cn(s.root, className)}>
      <button
        ref={triggerRef}
        type="button"
        className={cn(s.trigger, s[size], mono && s.mono, open && s.triggerOpen)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onTriggerKey}
      >
        <span className={s.value}>{selected?.label}</span>
        <ChevronDown size={16} className={s.chevron} aria-hidden />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={listRef}
            id={id}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            className={cn('glass', s.list, s[align])}
            onKeyDown={onListKey}
            initial={{ opacity: 0, scale: 0.96, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.18, ease: ease.outQuart } }}
            exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.12, ease: ease.outQuart } }}
          >
            {options.map((opt, i) => {
              const isSelected = i === selectedIndex;
              return (
                <li
                  key={opt.value}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={isSelected}
                  className={cn(s.option, i === active && s.optionActive, isSelected && s.optionSelected, mono && s.mono)}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check size={15} className={s.check} aria-hidden />}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
