import { AlertCircle, ArrowLeft, ArrowRight, Lock, User as UserIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/entities/session';
import { ApiError, getErrorMessage } from '@/shared/api';
import { paths } from '@/shared/config';
import { isTotpCode, validateUsername } from '@/shared/lib';
import { Button, Input, OtpInput } from '@/shared/ui';
import { postLoginPath } from '../model/redirect';
import { StepTransition } from './StepTransition';
import s from './AuthForm.module.css';

type Step = 'credentials' | 'totp';

export function LoginForm() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [step, setStep] = useState<Step>('credentials');
  const [direction, setDirection] = useState<1 | -1>(1);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ username?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [errorSignal, setErrorSignal] = useState(0);
  const [loading, setLoading] = useState(false);

  const goTo = (next: Step) => {
    setDirection(next === 'totp' ? 1 : -1);
    setFormError(null);
    setStep(next);
  };

  const submitCredentials = (e: FormEvent) => {
    e.preventDefault();
    const errors = {
      username: validateUsername(username.trim()),
      password: password ? null : 'Введите пароль',
    };
    setFieldErrors(errors);
    if (errors.username || errors.password) return;
    goTo('totp');
  };

  const submitCode = async (value = code) => {
    if (!isTotpCode(value) || loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const user = await login({ username: username.trim(), password }, value);
      navigate(postLoginPath(user, from), { replace: true });
    } catch (err) {
      const msg =
        err instanceof ApiError && err.isUnauthorized
          ? 'Неверный логин, пароль или код. Проверьте данные и попробуйте снова.'
          : getErrorMessage(err);
      setFormError(msg);
      setCode('');
      setErrorSignal((n) => n + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <StepTransition stepKey={step} direction={direction}>
      {step === 'credentials' ? (
        <form className={s.form} onSubmit={submitCredentials} noValidate>
          <div className={s.head}>
            <h1 className={s.title}>С возвращением</h1>
            <p className={s.subtitle}>Войдите в кабинет, чтобы увидеть состояние защиты вашей компании.</p>
          </div>
          <Input
            label="Имя пользователя"
            name="username"
            autoComplete="username"
            autoFocus
            leftIcon={<UserIcon />}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onBlur={() => username && setFieldErrors((f) => ({ ...f, username: validateUsername(username.trim()) }))}
            error={fieldErrors.username}
            required
          />
          <Input
            label="Пароль"
            name="password"
            autoComplete="current-password"
            leftIcon={<Lock />}
            revealable
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />
          <Button type="submit" size="lg" fullWidth rightIcon={<ArrowRight />}>
            Продолжить
          </Button>
          <p className={s.footer}>
            Нет аккаунта?{' '}
            <Link to={paths.register} className={s.link}>
              Зарегистрироваться
            </Link>
          </p>
        </form>
      ) : (
        <form
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault();
            void submitCode();
          }}
        >
          <button type="button" className={s.back} onClick={() => goTo('credentials')}>
            <ArrowLeft size={16} /> Назад
          </button>
          <div className={s.head}>
            <h1 className={s.title}>Двухфакторная проверка</h1>
            <p className={s.subtitle}>
              Введите 6-значный код из приложения-аутентификатора для <strong>{username}</strong>.
            </p>
          </div>
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (formError) setFormError(null);
            }}
            onComplete={(v) => void submitCode(v)}
            disabled={loading}
            errorSignal={errorSignal}
            autoFocus
          />
          {formError && (
            <div className={s.formError} role="alert">
              <AlertCircle size={16} />
              {formError}
            </div>
          )}
          <Button type="submit" size="lg" fullWidth loading={loading} disabled={!isTotpCode(code)}>
            Войти
          </Button>
          <p className={s.totpHint}>Код обновляется каждые 30 секунд</p>
        </form>
      )}
    </StepTransition>
  );
}
