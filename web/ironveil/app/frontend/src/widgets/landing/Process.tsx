import { motion } from 'framer-motion';
import { ease } from '@/shared/motion';
import { SectionHeading } from '@/shared/ui';
import s from './Process.module.css';

const STEPS = [
  { title: 'Брифинг и скоуп', text: 'Определяем цели, границы тестирования и критичные активы. Подписываем NDA и разрешение на работы.', time: '1–2 дня', days: 2 },
  { title: 'Разведка', text: 'OSINT, инвентаризация поверхности атаки, автоматизированное и ручное исследование.', time: '3–10 дней', days: 10 },
  { title: 'Эксплуатация', text: 'Подтверждаем уязвимости безопасными PoC. Критичное сообщаем сразу, не дожидаясь отчёта.', time: '5–15 дней', days: 15 },
  { title: 'Отчёт и ретест', text: 'Технический отчёт и резюме для руководства. Повторная проверка после исправлений — бесплатно.', time: '3–5 дней', days: 5 },
];
const MAX = Math.max(...STEPS.map((x) => x.days));

export function Process() {
  return (
    <section id="process" className={s.section} aria-labelledby="process-title">
      <div className="frame">
        <SectionHeading
          id="process-title"
          title="Как проходит аудит"
          description="Две-четыре недели от брифинга до отчёта. Прогресс виден в кабинете в реальном времени."
        />
        <ol className={s.list}>
          {STEPS.map((step, i) => (
            <motion.li
              key={step.title}
              className={`glass ${s.step}`}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-10% 0px' }}
              transition={{ duration: 0.8, delay: i * 0.08, ease: ease.outExpo }}
            >
              <h3 className={s.title}>{step.title}</h3>
              <p className={s.text}>{step.text}</p>
              <div className={s.duration}>
                <div className={s.bar} aria-hidden>
                  <motion.span
                    className={s.fill}
                    style={{ originX: 0 }}
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: step.days / MAX }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.9, delay: 0.25 + i * 0.12, ease: ease.inOutCubic }}
                  />
                </div>
                <span className={s.time}>{step.time}</span>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
