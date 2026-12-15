import { ArrowRight } from 'lucide-react';
import { paths } from '@/shared/config';
import { Button, Reveal } from '@/shared/ui';
import { LivingBackdrop } from './LivingBackdrop';
import s from './CtaBand.module.css';

export function CtaBand() {
  return (
    <section className={s.section} aria-labelledby="cta-title">
      <LivingBackdrop variant="side" />
      <div className="frame">
        <Reveal className={`glass ${s.band}`}>
          <h2 id="cta-title" className={s.title}>
            Узнайте, как вас видит атакующий
          </h2>
          <div className={s.side}>
            <p className={s.text}>Бесплатный экспресс-аудит внешнего периметра за 48 часов. Без обязательств.</p>
            <Button to={paths.register} size="lg" rightIcon={<ArrowRight />}>
              Получить аудит
            </Button>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
