import type { ReactNode } from 'react';
import s from './PageHeader.module.css';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}

export function PageHeader({ title, description, actions, eyebrow }: PageHeaderProps) {
  return (
    <header className={s.root}>
      <div className={s.text}>
        {eyebrow && <p className={s.eyebrow}>{typeof eyebrow === 'string' ? eyebrow[0]?.toUpperCase() + eyebrow.slice(1) : eyebrow}</p>}
        <h1 className={s.title}>{title}</h1>
        {description && <p className={s.description}>{description}</p>}
      </div>
      {actions && <div className={s.actions}>{actions}</div>}
    </header>
  );
}
