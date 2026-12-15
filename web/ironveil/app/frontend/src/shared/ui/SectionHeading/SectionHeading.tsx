import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { Reveal } from '../Reveal/Reveal';
import s from './SectionHeading.module.css';

interface SectionHeadingProps {
  title: ReactNode;
  description?: ReactNode;
  align?: 'left' | 'center';
  id?: string;
}

export function SectionHeading({ title, description, align = 'left', id }: SectionHeadingProps) {
  return (
    <Reveal className={cn(s.root, s[align])}>
      <h2 id={id} className={s.title}>
        {title}
      </h2>
      {description && <p className={s.description}>{description}</p>}
    </Reveal>
  );
}
