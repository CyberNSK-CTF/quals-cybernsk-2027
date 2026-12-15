import { PieChart as PieIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useSecuritySummary } from '@/entities/dashboard';
import { severityMeta } from '@/entities/finding';
import { paths } from '@/shared/config';
import { Button, Card, CardHeader, Skeleton } from '@/shared/ui';
import s from './Dashboard.module.css';

const KEYS = ['critical', 'high', 'medium', 'low'] as const;

export function SeverityBreakdown() {
  const { data } = useSecuritySummary();
  const rows = data ? KEYS.map((k) => ({ key: k, value: data.openFindings[k], ...severityMeta[k] })) : [];

  return (
    <Card className={s.sevCard}>
      <CardHeader icon={<PieIcon />} title="По критичности" description="Открытые уязвимости" />
      {!data ? (
        <Skeleton height={220} radius={12} />
      ) : (
        <div className={s.donutWrap}>
          <div className={s.donut}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="value"
                  nameKey="label"
                  innerRadius="72%"
                  outerRadius="100%"
                  paddingAngle={3}
                  cornerRadius={4}
                  stroke="none"
                  animationDuration={1000}
                  startAngle={90}
                  endAngle={-270}
                >
                  {rows.map((r) => (
                    <Cell key={r.key} fill={r.color} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className={s.donutCenter}>
              <span className={s.donutValue}>{data.openFindingsTotal}</span>
              <span className={s.donutLabel}>открыто</span>
            </div>
          </div>
          <ul className={s.sevList}>
            {rows.map((r) => (
              <li key={r.key}>
                <i style={{ background: r.color }} />
                <span>{r.label}</span>
                <b className="tabular">{r.value}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Button to={paths.cabinet.findings} variant="secondary" size="sm" fullWidth className={s.cardCta}>
        Все уязвимости
      </Button>
    </Card>
  );
}
