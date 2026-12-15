import { ServiceStatusList } from '@/entities/metrics';
import { Reveal, SectionHeading } from '@/shared/ui';
import { LivingBackdrop } from './LivingBackdrop';
import s from './StatusSection.module.css';

const POINTS = [
  { title: 'Публичный статус', text: 'Состояние сервисов открыто всем — мы не прячем инциденты.' },
  { title: 'SLA 99,95%', text: 'Компенсация в счёте, если доступность ниже договорной.' },
  { title: 'Данные в РФ', text: 'Инфраструктура в аттестованных ЦОД, соответствие 152-ФЗ.' },
];

export function StatusSection() {
  return (
    <section id="status" className={s.section} aria-labelledby="status-title">
      <LivingBackdrop variant="side" />
      <div className={`frame ${s.inner}`}>
        <div>
          <SectionHeading
            id="status-title"
            title="Работаем, пока вы спите"
            description="Это живые данные платформы. Страница опрашивает их каждые 30 секунд."
          />
          <ul className={s.points}>
            {POINTS.map((p, i) => (
              <Reveal as="li" key={p.title} delay={i * 0.06} className={s.point}>
                <p className={s.pointTitle}>{p.title}</p>
                <p className={s.pointText}>{p.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
        <Reveal delay={0.1} className={`glass ${s.panel}`}>
          <div className={s.panelHead}>
            <p className={s.panelTitle}>Статус платформы</p>
            <code className={s.endpoint}>GET /api/v1/metrics</code>
          </div>
          <ServiceStatusList showBars />
        </Reveal>
      </div>
    </section>
  );
}
