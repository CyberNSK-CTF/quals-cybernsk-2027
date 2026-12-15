import { useCountUp } from '@/shared/hooks';

interface AnimatedNumberProps {
  value: number;
  format?: (n: number) => string;
  decimals?: number;
  className?: string;
}

export function AnimatedNumber({ value, format, decimals = 0, className }: AnimatedNumberProps) {
  const { ref, value: current } = useCountUp<HTMLSpanElement>(value);
  const rounded = Number(current.toFixed(decimals));
  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {format ? format(rounded) : rounded.toLocaleString('ru-RU')}
    </span>
  );
}
