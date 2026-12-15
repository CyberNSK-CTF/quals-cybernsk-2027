import s from './ChartTooltip.module.css';

export interface TooltipRow {
  label: string;
  value: string;
  color: string;
}

export function ChartTooltip({ title, rows }: { title: string; rows: TooltipRow[] }) {
  return (
    <div className={s.root}>
      <p className={s.title}>{title}</p>
      {rows.map((r) => (
        <div key={r.label} className={s.row}>
          <span className={s.swatch} style={{ background: r.color }} />
          <span className={s.label}>{r.label}</span>
          <span className={s.value}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}
