import { AnimatedNumber, Reveal } from '@/shared/ui';
import s from './Stats.module.css';

const STATS = [
  { value: 1240, suffix: '', label: 'аудитов проведено с 2016 года' },
  { value: 72, suffix: ' ч', label: 'до первого отчёта по критическим находкам' },
  { value: 15, suffix: ' мин', label: 'время реакции SOC по SLA' },
  { value: 0, suffix: '', label: 'утечек у клиентов на мониторинге' },
];

export function Stats() {
  return (
    <section className={s.section} aria-labelledby="stats-title">
      <div className="frame">
        <h2 id="stats-title" className="visually-hidden">
          Ironveil в цифрах
        </h2>
        <div className={s.grid}>
          {STATS.map((stat, i) => (
            <Reveal key={stat.label} delay={i * 0.07} className={s.item}>
              <p className={s.value}>
                <AnimatedNumber value={stat.value} />
                <span className={s.suffix}>{stat.suffix}</span>
              </p>
              <p className={s.label}>{stat.label}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
