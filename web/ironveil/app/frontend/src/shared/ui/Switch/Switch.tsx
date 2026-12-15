import { motion } from 'framer-motion';
import { useId } from 'react';
import { cn } from '@/shared/lib';
import { spring } from '@/shared/motion';
import s from './Switch.module.css';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, description, disabled }: SwitchProps) {
  const id = useId();
  return (
    <div className={s.row}>
      <div>
        <label htmlFor={id} className={s.label}>
          {label}
        </label>
        {description && <p className={s.description}>{description}</p>}
      </div>
      <button
        id={id}
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        className={cn(s.track, checked && s.on)}
        onClick={() => onChange(!checked)}
      >
        <motion.span className={s.thumb} layout transition={spring.snappy} />
      </button>
    </div>
  );
}
