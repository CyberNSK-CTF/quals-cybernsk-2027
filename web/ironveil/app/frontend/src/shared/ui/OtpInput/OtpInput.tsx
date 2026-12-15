import { motion, useAnimationControls } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib';
import s from './OtpInput.module.css';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  disabled?: boolean;
  errorSignal?: number;
  autoFocus?: boolean;
  label?: string;
}

export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled,
  errorSignal = 0,
  autoFocus,
  label = 'Код подтверждения',
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const controls = useAnimationControls();
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (errorSignal === 0) return;
    void controls.start({ x: [0, -10, 9, -7, 5, -2, 0], transition: { duration: 0.45, ease: 'easeOut' } });
    inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorSignal]);

  const handle = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const activeIndex = Math.min(value.length, length - 1);

  return (
    <motion.div className={s.root} animate={controls}>
      <input
        ref={inputRef}
        className={s.input}
        value={value}
        onChange={(e) => handle(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d*"
        maxLength={length}
        disabled={disabled}
        aria-label={label}
        spellCheck={false}
      />
      <div className={s.cells} aria-hidden>
        {Array.from({ length }, (_, i) => {
          const d = value[i] ?? '';
          return (
            <span key={i} className={cn(s.cell, d && s.filled, focused && i === activeIndex && s.active, i === length / 2 && s.gap)}>
              {d}
              {focused && i === activeIndex && !d && <span className={s.caret} />}
            </span>
          );
        })}
      </div>
    </motion.div>
  );
}
