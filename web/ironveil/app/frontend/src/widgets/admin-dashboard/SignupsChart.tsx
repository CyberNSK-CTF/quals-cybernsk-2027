import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useGrowth } from '@/entities/admin-stats';
import type { TimeRange } from '@/shared/api';
import { formatShortDate } from '@/shared/lib';
import { ChartTooltip, Skeleton, UnderlineTabs } from '@/shared/ui';
import s from './AdminDashboard.module.css';

export function SignupsChart() {
  const [range, setRange] = useState<TimeRange>('30d');
  const { data, isPending } = useGrowth(range);
  const total = data?.reduce((a, p) => a + p.signups, 0) ?? 0;
  const peak = data?.reduce((m, p) => (p.signups > m.signups ? p : m), data[0]!);

  return (
    <section className={s.panel} aria-labelledby="signups-title">
      <header className={s.panelHead}>
        <div>
          <h2 id="signups-title" className={s.panelTitle}>
            Регистрации
          </h2>
          <p className={s.panelSub}>
            {data ? (
              <>
                <span className={s.mono}>{total}</span> новых аккаунтов, сегодня <span className={s.mono}>{data[data.length - 1]?.signups ?? 0}</span>, пик —{' '}
                {peak && formatShortDate(peak.date)} (<span className={s.mono}>{peak?.signups}</span>)
              </>
            ) : (
              'Загрузка…'
            )}
          </p>
        </div>
        <UnderlineTabs
          ariaLabel="Период"
          value={range}
          onChange={setRange}
          items={[
            { value: '7d', label: '7 дней' },
            { value: '30d', label: '30 дней' },
            { value: '90d', label: '90 дней' },
          ]}
          className={s.rangeTabs}
        />
      </header>
      <div className={s.chart} role="img" aria-label="Регистрации по дням">
        {isPending || !data ? (
          <Skeleton height="100%" />
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => formatShortDate(d)}
                tick={{ fill: 'var(--text-subtle)', fontSize: 11 }}
                axisLine={{ stroke: 'var(--border-strong)' }}
                tickLine={false}
                minTickGap={32}
              />
              <YAxis allowDecimals={false} tick={{ fill: 'var(--text-subtle)', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <ChartTooltip title={formatShortDate(String(label))} rows={[{ label: 'Регистрации', color: 'var(--accent)', value: String(payload[0]?.value ?? 0) }]} />
                  ) : null
                }
              />
              <Bar dataKey="signups" radius={0} maxBarSize={12} animationDuration={500} animationEasing="ease-out">
                {data.map((p, i) => (
                  <Cell key={p.date} fill={i === data.length - 1 ? 'var(--accent)' : 'var(--surface-3)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
