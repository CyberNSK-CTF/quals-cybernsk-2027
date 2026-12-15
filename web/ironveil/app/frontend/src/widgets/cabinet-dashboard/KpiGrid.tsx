import { motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, Clock3, ClipboardCheck, Server } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSecuritySummary, type SecuritySummary } from '@/entities/dashboard';
import { severityMeta } from '@/entities/finding';
import { cn, formatRelative } from '@/shared/lib';
import { fadeUp, stagger } from '@/shared/motion';
import { AnimatedNumber, Card, ProgressRing, Skeleton } from '@/shared/ui';
import s from './Dashboard.module.css';

function Delta({ value, suffix = '', invert = false }: { value: number; suffix?: string; invert?: boolean }) {
  const good = invert ? value < 0 : value > 0;
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn(s.delta, good ? s.deltaGood : s.deltaBad)}>
      <Icon size={13} />
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

function Kpi({ icon, label, value, footer }: { icon: ReactNode; label: string; value: ReactNode; footer: ReactNode }) {
  return (
    <Card className={s.kpi}>
      <div className={s.kpiHead}>
        <span className={s.kpiIcon}>{icon}</span>
        <span className={s.kpiLabel}>{label}</span>
      </div>
      <p className={s.kpiValue}>{value}</p>
      <div className={s.kpiFooter}>{footer}</div>
    </Card>
  );
}

function scoreTone(score: number) {
  if (score >= 80) return { color: 'var(--success)', label: 'Хорошо' };
  if (score >= 60) return { color: 'var(--warning)', label: 'Удовлетворительно' };
  return { color: 'var(--danger)', label: 'Требует внимания' };
}

function Loaded({ d }: { d: SecuritySummary }) {
  const tone = scoreTone(d.score);
  const sevs = (['critical', 'high', 'medium', 'low'] as const).map((k) => ({ k, n: d.openFindings[k] }));
  return (
    <motion.div className={s.kpiGrid} variants={stagger(0.06)} initial="hidden" animate="show">
      <motion.div variants={fadeUp} className={s.scoreCell}>
        <Card className={s.scoreCard}>
          <ProgressRing value={d.score} size={132} stroke={11} color={tone.color} label="Индекс защищённости">
            <span className={s.scoreValue}>
              <AnimatedNumber value={d.score} />
            </span>
            <span className={s.scoreMax}>из 100</span>
          </ProgressRing>
          <div>
            <p className={s.kpiLabel}>Индекс защищённости</p>
            <p className={s.scoreTone} style={{ color: tone.color }}>
              {tone.label}
            </p>
            <p className={s.scoreNote}>
              <Delta value={d.scoreDelta} /> за 30 дней
            </p>
            <p className={s.scoreNote}>Последнее сканирование {formatRelative(d.lastScanAt)}</p>
          </div>
        </Card>
      </motion.div>

      <motion.div variants={fadeUp}>
        <Kpi
          icon={<span className={s.dotCritical} />}
          label="Открытые уязвимости"
          value={<AnimatedNumber value={d.openFindingsTotal} />}
          footer={
            <div className={s.sevStack}>
              <div className={s.sevBar} aria-hidden>
                {sevs.map(({ k, n }) => (
                  <span key={k} style={{ flex: n, background: severityMeta[k].color }} />
                ))}
              </div>
              <div className={s.sevLegend}>
                {sevs.map(({ k, n }) => (
                  <span key={k}>
                    <i style={{ background: severityMeta[k].color }} />
                    {n}
                  </span>
                ))}
              </div>
            </div>
          }
        />
      </motion.div>

      <motion.div variants={fadeUp}>
        <Kpi
          icon={<ClipboardCheck size={16} />}
          label="Активные аудиты"
          value={<AnimatedNumber value={d.activeAudits} />}
          footer={<span className={s.muted}>1 отчёт готовится к публикации</span>}
        />
      </motion.div>

      <motion.div variants={fadeUp}>
        <Kpi
          icon={<Server size={16} />}
          label="Активов на мониторинге"
          value={<AnimatedNumber value={d.assetsMonitored} />}
          footer={
            <span className={s.muted}>
              <Delta value={d.assetsDelta} /> за месяц
            </span>
          }
        />
      </motion.div>

      <motion.div variants={fadeUp}>
        <Kpi
          icon={<Clock3 size={16} />}
          label="Среднее время устранения"
          value={
            <>
              <AnimatedNumber value={d.mttrHours} />
              <span className={s.unit}> ч</span>
            </>
          }
          footer={
            <span className={s.muted}>
              <Delta value={d.mttrDelta} suffix="%" invert /> к прошлому месяцу
            </span>
          }
        />
      </motion.div>
    </motion.div>
  );
}

export function KpiGrid() {
  const { data, isPending } = useSecuritySummary();
  if (isPending || !data) {
    return (
      <div className={s.kpiGrid}>
        <div className={s.scoreCell}>
          <Skeleton height={190} radius={16} />
        </div>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={190} radius={16} />
        ))}
      </div>
    );
  }
  return <Loaded d={data} />;
}
