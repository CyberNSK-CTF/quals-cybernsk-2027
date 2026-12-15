import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { paths } from '@/shared/config';
import { useSpotlight } from '@/shared/hooks';
import { ease } from '@/shared/motion';
import { SectionHeading } from '@/shared/ui';
import { Link } from 'react-router-dom';
import s from './Services.module.css';

const SERVICES = [
  {
    title: 'Тестирование на проникновение',
    text: 'Внешний и внутренний пентест, Red Team, атаки на Active Directory. Действуем как реальный злоумышленник, но с договором и отчётом.',
    tags: ['Black, gray, white box', 'OWASP', 'MITRE ATT&CK'],
    price: 'от 390 000 ₽',
  },
  {
    title: 'Аудит и соответствие',
    text: 'Готовим к проверке регулятора: 152-ФЗ, КИИ, ГОСТ Р 57580, PCI DSS, ISO 27001. Пакет документов и план устранения.',
    tags: ['ФСТЭК', 'ЦБ РФ', 'PCI DSS'],
    price: 'от 280 000 ₽',
  },
  {
    title: 'Анализ веб-приложений',
    text: 'Ручной разбор бизнес-логики, SAST и DAST, ревью кода критичных модулей и мобильного API.',
    tags: ['API', 'Mobile', 'Code review'],
    price: 'от 240 000 ₽',
  },
  {
    title: 'SOC 24/7',
    text: 'Мониторинг событий, threat hunting и реагирование на инциденты круглосуточно, с SLA 15 минут.',
    tags: ['SIEM', 'EDR', 'IR'],
    price: 'от 450 000 ₽ / мес',
  },
  {
    title: 'Облака и Kubernetes',
    text: 'Аудит IAM, сетевых политик и конфигураций контейнерных платформ в Yandex Cloud, VK Cloud и on-prem.',
    tags: ['Yandex Cloud', 'VK Cloud', 'K8s'],
    price: 'от 210 000 ₽',
  },
  {
    title: 'Социальная инженерия',
    text: 'Фишинговые кампании, проверка физического доступа и обучение сотрудников по итогам.',
    tags: ['Phishing', 'Awareness'],
    price: 'от 150 000 ₽',
  },
];

export function Services() {
  const track = useSpotlight<HTMLAnchorElement>();
  return (
    <section id="services" className={s.section} aria-labelledby="services-title">
      <div className="frame">
        <SectionHeading
          id="services-title"
          title="Полный цикл защиты"
          description="Одна команда находит слабые места, помогает их закрыть и следит, чтобы они не появились снова."
        />
        <ul className={s.list}>
          {SERVICES.map((svc, i) => (
            <motion.li
              key={svc.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-8% 0px' }}
              transition={{ duration: 0.8, delay: (i % 3) * 0.06, ease: ease.outExpo }}
            >
              <Link to={paths.register} className={s.item} onPointerMove={track}>
                <h3 className={s.title}>{svc.title}</h3>
                <div className={s.body}>
                  <p className={s.text}>{svc.text}</p>
                  <p className={s.tags}>{svc.tags.join(' · ')}</p>
                </div>
                <span className={s.price}>
                  {svc.price}
                  <ArrowRight size={18} className={s.arrow} aria-hidden />
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}
