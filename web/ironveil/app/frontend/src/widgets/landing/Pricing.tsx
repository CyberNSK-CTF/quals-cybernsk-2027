import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { paths } from '@/shared/config';
import { cn, formatNumber } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Button, Segmented, SectionHeading } from '@/shared/ui';
import s from './Pricing.module.css';

type Billing = 'month' | 'year';

const PLANS = [
  {
    name: 'Старт',
    price: 49000,
    text: 'Первый шаг для небольшой компании.',
    features: ['Экспресс-аудит периметра', 'Утилиты безопасности без лимитов', 'Ежемесячный отчёт', 'Поддержка в рабочие часы'],
  },
  {
    name: 'Бизнес',
    price: 189000,
    featured: true,
    text: 'Регулярный пентест и мониторинг. Выбирают чаще всего.',
    features: ['Всё из «Старт»', 'Пентест 2 раза в год', 'Мониторинг уязвимостей 24/7', 'Выделенный аналитик', 'Бесплатный ретест'],
  },
  {
    name: 'Enterprise',
    price: null,
    text: 'SOC, Red Team и соответствие требованиям регуляторов.',
    features: ['Всё из «Бизнес»', 'SOC 24/7 и реагирование', 'Red Team операции', 'Подготовка к проверкам ФСТЭК и ЦБ', 'SLA 15 минут'],
  },
];

export function Pricing() {
  const [billing, setBilling] = useState<Billing>('month');

  return (
    <section id="pricing" className={s.section} aria-labelledby="pricing-title">
      <div className="frame">
        <div className={s.head}>
          <SectionHeading
            id="pricing-title"
            title="Тарифы"
            description="Без скрытых платежей. Точную смету по аудиту готовим за один рабочий день."
          />
          <Segmented
            ariaLabel="Период оплаты"
            size="md"
            value={billing}
            onChange={setBilling}
            items={[
              { value: 'month', label: 'Помесячно' },
              { value: 'year', label: 'За год −15%' },
            ]}
          />
        </div>
        <div className={s.grid}>
          {PLANS.map((plan, i) => {
            const price = plan.price && (billing === 'year' ? Math.round(plan.price * 0.85) : plan.price);
            return (
              <motion.article
                key={plan.name}
                className={cn(s.plan, plan.featured && s.featured)}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-10% 0px' }}
                transition={{ duration: 0.8, delay: i * 0.08, ease: ease.outExpo }}
              >
                <h3 className={s.name}>{plan.name}</h3>
                <p className={s.text}>{plan.text}</p>
                <p className={s.price}>
                  {price ? (
                    <>
                      <motion.span key={price} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className={s.amount}>
                        {formatNumber(price)} ₽
                      </motion.span>
                      <span className={s.per}>в месяц</span>
                    </>
                  ) : (
                    <span className={s.amount}>По запросу</span>
                  )}
                </p>
                <ul className={s.features}>
                  {plan.features.map((f) => (
                    <li key={f}>
                      <Check size={16} className={s.check} />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button to={paths.register} variant={plan.featured ? 'primary' : 'secondary'} size="lg" fullWidth>
                  {plan.price ? 'Выбрать тариф' : 'Связаться с нами'}
                </Button>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
