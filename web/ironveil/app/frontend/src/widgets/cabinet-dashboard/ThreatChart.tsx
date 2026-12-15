import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useThreatTimeline } from '@/entities/dashboard';
import type { TimeRange } from '@/shared/api';
import { formatCompact, formatNumber, formatShortDate } from '@/shared/lib';
import { Card, CardHeader, ChartTooltip, Segmented, Skeleton } from '@/shared/ui';
import { ShieldHalf } from 'lucide-react';
import s from './Dashboard.module.css';

const SERIES = [
  { key: 'detected', label: 'Обнаружено', color: 'var(--accent-2)' },
  { key: 'blocked', label: 'Заблокировано', color: 'var(--accent)' },
] as const;

export function ThreatChart() {
  const [range, setRange] = useState<TimeRange>('30d');
  const { data, isPending, isFetching } = useThreatTimeline(range);
  const totals = data?.reduce((a, p) => ({ detected: a.detected + p.detected, blocked: a.blocked + p.blocked }), { detected: 0, blocked: 0 });

  return (
    <Card className={s.chartCard}>
      <CardHeader
        icon={<ShieldHalf />}
        title="Активность угроз"
        description={totals ? `${formatNumber(totals.blocked)} из ${formatNumber(totals.detected)} атак заблокировано` : 'Загрузка…'}
        action={
          <Segmented
            ariaLabel="Период"
            value={range}
            onChange={setRange}
            items={[
              { value: '7d', label: '7 дн' },
              { value: '30d', label: '30 дн' },
              { value: '90d', label: '90 дн' },
            ]}
          />
        }
      />
      <div className={s.legend}>
        {SERIES.map((x) => (
          <span key={x.key}>
            <i style={{ background: x.color }} />
            {x.label}
          </span>
        ))}
      </div>
      <div className={s.chart} style={{ opacity: isFetching && !isPending ? 0.6 : 1 }} role="img" aria-label="График обнаруженных и заблокированных атак по дням">
        {isPending || !data ? (
          <Skeleton height="100%" radius={12} />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <defs>
                {SERIES.map((x) => (
                  <linearGradient key={x.key} id={`g-${x.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={x.color} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={x.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => formatShortDate(d)}
                tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                tickFormatter={(v: number) => formatCompact(v)}
                tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                cursor={{ stroke: 'var(--border-strong)', strokeDasharray: '4 4' }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <ChartTooltip
                      title={formatShortDate(String(label))}
                      rows={SERIES.map((x) => ({
                        label: x.label,
                        color: x.color,
                        value: formatNumber(Number(payload.find((p) => p.dataKey === x.key)?.value ?? 0)),
                      }))}
                    />
                  ) : null
                }
              />
              {SERIES.map((x) => (
                <Area
                  key={x.key}
                  type="monotone"
                  dataKey={x.key}
                  stroke={x.color}
                  strokeWidth={2}
                  fill={`url(#g-${x.key})`}
                  animationDuration={900}
                  animationEasing="ease-out"
                  activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--bg-elevated)' }}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
