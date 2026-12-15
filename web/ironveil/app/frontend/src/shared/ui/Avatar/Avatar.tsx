import { cn } from '@/shared/lib';
import s from './Avatar.module.css';

function hue(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export function Avatar({ name, size = 36, className }: { name: string; size?: number; className?: string }) {
  const initials = name
    .split(/[\s_]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <span
      className={cn(s.avatar, className)}
      style={{ width: size, height: size, fontSize: size * 0.4, ['--h' as string]: hue(name) }}
      aria-hidden
    >
      {initials || '?'}
    </span>
  );
}
