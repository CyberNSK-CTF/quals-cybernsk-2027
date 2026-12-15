import { Check } from 'lucide-react';
import { cn, PASSWORD_RULES } from '@/shared/lib';
import s from './AuthForm.module.css';

export function PasswordRules({ value }: { value: string }) {
  return (
    <ul className={s.rules} aria-label="Требования к паролю">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(value);
        return (
          <li key={rule.id} className={cn(s.rule, ok && s.ruleOk)}>
            <span className={s.ruleIcon}>{ok && <Check size={10} strokeWidth={3} />}</span>
            {rule.label}
            <span className="visually-hidden">{ok ? ' — выполнено' : ' — не выполнено'}</span>
          </li>
        );
      })}
    </ul>
  );
}
