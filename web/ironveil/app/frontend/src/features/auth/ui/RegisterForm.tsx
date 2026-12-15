import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Check, Copy, Lock, User as UserIcon } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth, type TotpEnrollment } from '@/entities/session';
import { ApiError, getErrorMessage } from '@/shared/api';
import { paths } from '@/shared/config';
import { useClipboard } from '@/shared/hooks';
import { isTotpCode, validatePassword, validateUsername } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Button, IconButton, Input, OtpInput } from '@/shared/ui';
import { postLoginPath } from '../model/redirect';
import { PasswordRules } from './PasswordRules';
import { StepTransition } from './StepTransition';
import s from './AuthForm.module.css';

type Step = 'account' | 'enroll' | 'verify';
const STEPS: Step[] = ['account', 'enroll', 'verify'];

function Steps({ current }: { current: Step }) {
  const idx = STEPS.indexOf(current);
  return (
    <div className={s.steps} aria-label={`Шаг ${idx + 1} из ${STEPS.length}`}>
      {STEPS.map((step, i) => (
        <div key={step} className={s.step}>
          <motion.div
            className={s.stepFill}
            initial={false}
            animate={{ scaleX: i <= idx ? 1 : 0 }}
            transition={{ duration: 0.5, ease: ease.outExpo }}
          />
        </div>
      ))}
    </div>
  );
}

export function RegisterForm() {
  const { register, login } = useAuth();
  const navigate = useNavigate();
  const { copied, copy } = useClipboard();

  const [step, setStep] = useState<Step>('account');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [errorSignal, setErrorSignal] = useState(0);
  const [loading, setLoading] = useState(false);

  const submitAccount = async (e: FormEvent) => {
    e.preventDefault();
    const next = {
      username: validateUsername(username.trim()),
      password: validatePassword(password),
      confirm: confirm === password ? null : 'Пароли не совпадают',
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setLoading(true);
    setFormError(null);
    try {
      setEnrollment(await register({ username: username.trim(), password }));
      setStep('enroll');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setErrors((x) => ({ ...x, username: 'Это имя уже занято' }));
      } else {
        setFormError(getErrorMessage(err, 'Не удалось создать аккаунт'));
      }
    } finally {
      setLoading(false);
    }
  };

  const verify = async (value = code) => {
    if (!isTotpCode(value) || loading) return;
    setLoading(true);
    setFormError(null);
    try {
      const user = await login({ username: username.trim(), password }, value);
      navigate(postLoginPath(user), { replace: true });
    } catch (err) {
      setFormError(
        err instanceof ApiError && err.isUnauthorized
          ? 'Код не подошёл. Проверьте время на телефоне и введите новый код.'
          : getErrorMessage(err),
      );
      setCode('');
      setErrorSignal((n) => n + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Steps current={step} />
      <StepTransition stepKey={step} direction={1}>
        {step === 'account' && (
          <form className={s.form} onSubmit={submitAccount} noValidate>
            <div className={s.head}>
              <h1 className={s.title}>Создайте аккаунт</h1>
              <p className={s.subtitle}>Доступ к кабинету защищён паролем и одноразовым кодом — так же, как ваши данные у нас.</p>
            </div>
            <Input
              label="Имя пользователя"
              autoComplete="username"
              autoFocus
              leftIcon={<UserIcon />}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onBlur={() => username && setErrors((x) => ({ ...x, username: validateUsername(username.trim()) }))}
              error={errors.username}
              hint="Латиница, цифры и _, от 3 до 32 символов"
              required
            />
            <Input
              label="Пароль"
              autoComplete="new-password"
              leftIcon={<Lock />}
              revealable
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              required
            />
            <PasswordRules value={password} />
            <Input
              label="Повторите пароль"
              autoComplete="new-password"
              leftIcon={<Lock />}
              revealable
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={errors.confirm}
              required
            />
            {formError && (
              <div className={s.formError} role="alert">
                <AlertCircle size={16} />
                {formError}
              </div>
            )}
            <Button type="submit" size="lg" fullWidth loading={loading} rightIcon={<ArrowRight />}>
              Продолжить
            </Button>
            <p className={s.footer}>
              Уже есть аккаунт?{' '}
              <Link to={paths.login} className={s.link}>
                Войти
              </Link>
            </p>
          </form>
        )}

        {step === 'enroll' && enrollment && (
          <div className={s.form}>
            <div className={s.head}>
              <h1 className={s.title}>Подключите 2FA</h1>
              <p className={s.subtitle}>Отсканируйте код в Google Authenticator, Яндекс Ключе, 1Password или любом TOTP-приложении.</p>
            </div>
            <div className={s.qrWrap}>
              <div className={s.qr}>
                <QRCodeSVG value={enrollment.uri} size={148} level="M" marginSize={0} />
              </div>
              <ol className={s.qrSteps}>
                <li>Откройте приложение-аутентификатор</li>
                <li>Нажмите «Добавить» и отсканируйте QR</li>
                <li>Введите код на следующем шаге</li>
              </ol>
            </div>
            <div>
              <p className={s.subtitle} style={{ marginBottom: 8 }}>
                Не сканируется? Введите ключ вручную:
              </p>
              <div className={s.secret}>
                <code>{enrollment.secret}</code>
                <IconButton
                  label={copied ? 'Скопировано' : 'Скопировать ключ'}
                  size="sm"
                  icon={copied ? <Check /> : <Copy />}
                  onClick={() => void copy(enrollment.secret)}
                />
              </div>
            </div>
            <Button size="lg" fullWidth rightIcon={<ArrowRight />} onClick={() => setStep('verify')}>
              Я добавил ключ
            </Button>
          </div>
        )}

        {step === 'verify' && (
          <form
            className={s.form}
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <button type="button" className={s.back} onClick={() => setStep('enroll')}>
              ← Показать QR-код
            </button>
            <div className={s.head}>
              <h1 className={s.title}>Подтвердите код</h1>
              <p className={s.subtitle}>Введите 6 цифр из приложения — после этого вы сразу попадёте в кабинет.</p>
            </div>
            <OtpInput
              value={code}
              onChange={setCode}
              onComplete={(v) => void verify(v)}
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
              Подтвердить и войти
            </Button>
          </form>
        )}
      </StepTransition>
    </div>
  );
}
