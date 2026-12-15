import type { CSSProperties } from 'react';
import { cn } from '@/shared/lib';
import s from './Skeleton.module.css';

interface SkeletonProps {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  radius?: CSSProperties['borderRadius'];
  className?: string;
}

export function Skeleton({ width = '100%', height = 16, radius, className }: SkeletonProps) {
  return <span className={cn(s.skeleton, className)} style={{ width, height, borderRadius: radius }} aria-hidden />;
}
