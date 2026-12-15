import { RotateCw } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router-dom';
import { paths } from '@/shared/config';
import { Button, Logo } from '@/shared/ui';

export function RouteError() {
  const error = useRouteError();
  const chunk = error instanceof TypeError && /dynamically imported module|Importing a module script/i.test(error.message);
  const title = isRouteErrorResponse(error) ? `Ошибка ${error.status}` : chunk ? 'Вышло обновление' : 'Что-то сломалось';
  const text = chunk
    ? 'Страница устарела после обновления. Перезагрузите её — ничего не потеряется.'
    : 'Мы уже знаем об ошибке. Попробуйте перезагрузить страницу или вернуться на главную.';

  return (
    <main style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column', padding: 'var(--space-4) var(--gutter)' }}>
      <Logo />
      <div style={{ margin: 'auto 0', maxWidth: 640, paddingBlock: 64 }}>
        <h1 style={{ fontSize: 'var(--text-4xl)', fontWeight: 700, letterSpacing: '-0.05em' }}>{title}</h1>
        <p style={{ marginTop: 16, fontSize: 'var(--text-lg)', color: 'var(--text-muted)' }}>{text}</p>
        <div style={{ display: 'flex', gap: 12, marginTop: 32, flexWrap: 'wrap' }}>
          <Button size="lg" leftIcon={<RotateCw />} onClick={() => window.location.reload()}>
            Перезагрузить
          </Button>
          <Button size="lg" variant="secondary" href={paths.home}>
            На главную
          </Button>
        </div>
      </div>
    </main>
  );
}
