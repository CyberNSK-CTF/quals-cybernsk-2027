import { motion } from 'framer-motion';
import { Activity, Bug, ClipboardCheck, FileText, LogIn, Wrench } from 'lucide-react';
import { useActivity, type ActivityKind } from '@/entities/activity';
import { severityMeta } from '@/entities/finding';
import { formatRelative } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Card, CardHeader, Skeleton } from '@/shared/ui';
import s from './Dashboard.module.css';

const ICONS: Record<ActivityKind, typeof Bug> = {
  finding: Bug,
  audit: ClipboardCheck,
  login: LogIn,
  tool: Wrench,
  report: FileText,
};

export function ActivityFeed() {
  const { data, isPending } = useActivity(6);
  return (
    <Card>
      <CardHeader icon={<Activity />} title="Лента событий" />
      <ol className={s.feed}>
        {isPending &&
          [0, 1, 2, 3].map((i) => (
            <li key={i}>
              <Skeleton height={40} />
            </li>
          ))}
        {data?.map((ev, i) => {
          const Icon = ICONS[ev.kind];
          const color = ev.severity ? severityMeta[ev.severity].color : 'var(--text-muted)';
          return (
            <motion.li
              key={ev.id}
              className={s.feedItem}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05, duration: 0.4, ease: ease.outQuart }}
            >
              <span className={s.feedIcon} style={{ color }}>
                <Icon size={14} />
              </span>
              <div className={s.feedText}>
                <p className={s.feedTitle}>{ev.title}</p>
                {ev.description && <p className={s.feedDesc}>{ev.description}</p>}
              </div>
              <time className={s.feedTime} dateTime={ev.at}>
                {formatRelative(ev.at)}
              </time>
            </motion.li>
          );
        })}
      </ol>
    </Card>
  );
}
