import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { useSpotlight } from '@/shared/hooks';
import { cn } from '@/shared/lib';
import s from './Card.module.css';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  spotlight?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  glass?: boolean;
}

const PADDING = { none: 'padNone', sm: 'padSm', md: 'padMd', lg: 'padLg' } as const;

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { spotlight, padding = 'md', interactive, glass, className, onPointerMove, ...rest },
  ref,
) {
  const track = useSpotlight<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={cn(
        s.card,
        s[PADDING[padding]],
        (spotlight || interactive) && s.hoverable,
        spotlight && s.spotlight,
        interactive && s.interactive,
        glass && cn('glass', s.glass),
        className,
      )}
      onPointerMove={(e) => {
        if (spotlight) track(e);
        onPointerMove?.(e);
      }}
      {...rest}
    />
  );
});

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}

export function CardHeader({ title, description, action, icon }: CardHeaderProps) {
  return (
    <div className={s.header}>
      <div className={s.headerText}>
        {icon && <span className={s.headerIcon}>{icon}</span>}
        <div>
          <h3 className={s.title}>{title}</h3>
          {description && <p className={s.description}>{description}</p>}
        </div>
      </div>
      {action && <div className={s.action}>{action}</div>}
    </div>
  );
}
