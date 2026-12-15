import type { ReactNode } from 'react';
import s from './Admin.module.css';

interface AdminTitleProps {
  crumb: string;
  title: string;
  status?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

export function AdminTitle({ crumb, title, status, meta, actions }: AdminTitleProps) {
  return (
    <header className={s.title}>
      <div className={s.titleText}>
        <p className={s.crumb}>
          Ironveil <span aria-hidden>/</span> {crumb}
        </p>
        <div className={s.titleLine}>
          <h1>{title}</h1>
          {status}
        </div>
        {meta && <p className={s.meta}>{meta}</p>}
      </div>
      {actions && <div className={s.titleActions}>{actions}</div>}
    </header>
  );
}
