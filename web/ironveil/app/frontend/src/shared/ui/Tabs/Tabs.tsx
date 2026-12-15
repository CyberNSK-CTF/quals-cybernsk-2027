import { LayoutGroup, motion } from 'framer-motion';
import { useId, type ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { spring } from '@/shared/motion';
import s from './Tabs.module.css';

export interface TabItem<T extends string> {
  value: T;
  label: ReactNode;
}

interface SegmentedProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  ariaLabel: string;
  className?: string;
}

export function Segmented<T extends string>({ items, value, onChange, size = 'sm', ariaLabel, className }: SegmentedProps<T>) {
  const id = useId();
  return (
    <LayoutGroup id={id}>
      <div role="tablist" aria-label={ariaLabel} className={cn(s.root, s[size], className)}>
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button
              key={item.value}
              role="tab"
              aria-selected={active}
              className={cn(s.tab, active && s.active)}
              onClick={() => onChange(item.value)}
            >
              {active && <motion.span layoutId="indicator" className={s.indicator} transition={spring.snappy} />}
              <span className={s.label}>{item.label}</span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
