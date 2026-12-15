import { AnimatePresence, motion } from 'framer-motion';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { SectionHeading } from '@/shared/ui';
import s from './Faq.module.css';

const ITEMS = [
  { q: 'Не сломаете ли вы наши системы во время пентеста?', a: 'Мы согласуем окна тестирования и используем безопасные PoC. Деструктивные проверки — только с отдельного письменного разрешения. За всё время работы не было ни одного простоя по нашей вине.' },
  { q: 'Есть ли у вас лицензии ФСТЭК и ФСБ?', a: 'Да: лицензия ФСТЭК России на ТЗКИ и ФСБ России на работы с СКЗИ. Копии предоставляем по запросу вместе с коммерческим предложением.' },
  { q: 'Как быстро вы сообщаете о критических уязвимостях?', a: 'Сразу. Критичные находки появляются в кабинете и дублируются ответственному лицу в течение часа с момента подтверждения — не дожидаясь финального отчёта.' },
  { q: 'Как защищён вход в кабинет?', a: 'Пароль и одноразовый код (TOTP). Токен доступа живёт 15 минут и хранится только в памяти браузера, сессия продлевается через защищённую httpOnly-cookie.' },
  { q: 'Можно ли провести аудит без доступа к исходному коду?', a: 'Да, по модели black box. Но gray и white box находят больше: при той же стоимости вы получите более глубокий результат.' },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  const baseId = useId();

  return (
    <section id="faq" className={s.section} aria-labelledby="faq-title">
      <div className={`frame ${s.inner}`}>
        <SectionHeading id="faq-title" title="Частые вопросы" description="Не нашли ответ — напишите на security@ironveil.ru, отвечаем в течение рабочего дня." />
        <div className={s.list}>
          {ITEMS.map((item, i) => {
            const isOpen = open === i;
            const panelId = `${baseId}-${i}`;
            return (
              <div key={item.q} className={cn(s.item, isOpen && s.open)}>
                <h3>
                  <button className={s.question} aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : i)}>
                    {item.q}
                    <Plus className={s.icon} size={22} aria-hidden />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      role="region"
                      className={s.panel}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1, transition: { duration: 0.3, ease: ease.inOutCubic } }}
                      exit={{ height: 0, opacity: 0, transition: { duration: 0.22, ease: ease.inOutCubic } }}
                    >
                      <p>{item.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
