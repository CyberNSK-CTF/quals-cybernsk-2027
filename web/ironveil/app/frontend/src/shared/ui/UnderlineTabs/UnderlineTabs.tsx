import { LayoutGroup, motion } from 'framer-motion';
import { useId, type ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { spring } from '@/shared/motion';
import s from './UnderlineTabs.module.css';

export interface UnderlineTab<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

interface UnderlineTabsProps<T extends string> {
  items: UnderlineTab<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
}

export function UnderlineTabs<T extends string>({ items, value, onChange, ariaLabel, className }: UnderlineTabsProps<T>) {
  const id = useId();
  return (
    <LayoutGroup id={id}>
      <div role="tablist" aria-label={ariaLabel} className={cn(s.root, className)}>
        {items.map((item) => {
          const active = item.value === value;
          return (
            <button key={item.value} role="tab" aria-selected={active} className={cn(s.tab, active && s.active)} onClick={() => onChange(item.value)}>
              <span className={s.label}>
                {item.label}
                {item.count !== undefined && <span className={s.count}>{item.count}</span>}
                {active && <motion.span layoutId="underline" className={s.line} transition={spring.snappy} />}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
