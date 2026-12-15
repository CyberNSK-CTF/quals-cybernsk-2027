import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { cn } from '@/shared/lib';
import s from './Input.module.css';

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  leftIcon?: ReactNode;
  revealable?: boolean;
  hideLabel?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, leftIcon, revealable, hideLabel, type = 'text', className, id, required, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const [revealed, setRevealed] = useState(false);
  const effectiveType = revealable ? (revealed ? 'text' : 'password') : type;

  return (
    <div className={cn(s.field, className)}>
      <label htmlFor={inputId} className={cn(s.label, hideLabel && 'visually-hidden')}>
        {label}
        {required && (
          <span className={s.required} aria-hidden>
            *
          </span>
        )}
      </label>
      <div className={cn(s.control, error && s.invalid)}>
        {leftIcon && <span className={s.leftIcon}>{leftIcon}</span>}
        <input
          ref={ref}
          id={inputId}
          type={effectiveType}
          required={required}
          aria-invalid={!!error || undefined}
          aria-describedby={cn(hint && hintId, error && errorId) || undefined}
          className={cn(s.input, leftIcon && s.withLeft, revealable && s.withRight)}
          {...rest}
        />
        {revealable && (
          <button
            type="button"
            className={s.reveal}
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? 'Скрыть пароль' : 'Показать пароль'}
            aria-pressed={revealed}
          >
            {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      <AnimatePresence initial={false} mode="popLayout">
        {error ? (
          <motion.p
            key="error"
            id={errorId}
            role="alert"
            className={s.error}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.18, ease: [0.165, 0.84, 0.44, 1] }}
          >
            {error}
          </motion.p>
        ) : hint ? (
          <p key="hint" id={hintId} className={s.hint}>
            {hint}
          </p>
        ) : null}
      </AnimatePresence>
    </div>
  );
});
