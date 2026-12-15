export const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

export function validateUsername(v: string): string | null {
  if (!v) return 'Введите имя пользователя';
  if (v.length < 3) return 'Минимум 3 символа';
  if (v.length > 32) return 'Максимум 32 символа';
  if (!USERNAME_RE.test(v)) return 'Только латиница, цифры и подчёркивание';
  return null;
}

export interface PasswordRule {
  id: string;
  label: string;
  test: (v: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'len', label: 'От 8 символов', test: (v) => v.length >= 8 && v.length <= 128 },
  { id: 'upper', label: 'Заглавная буква', test: (v) => /[A-Z]/.test(v) },
  { id: 'lower', label: 'Строчная буква', test: (v) => /[a-z]/.test(v) },
  { id: 'digit', label: 'Цифра', test: (v) => /\d/.test(v) },
];

export function validatePassword(v: string): string | null {
  if (!v) return 'Введите пароль';
  const failed = PASSWORD_RULES.find((r) => !r.test(v));
  return failed ? `Пароль: ${failed.label.toLowerCase()}` : null;
}

export const isTotpCode = (v: string) => /^\d{6}$/.test(v);
