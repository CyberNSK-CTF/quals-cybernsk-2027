import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { ArrowRight, ShieldCheck, Timer } from 'lucide-react';
import { Fragment, useEffect, useState, type PointerEvent } from 'react';
import { StatusPill } from '@/entities/metrics';
import { paths } from '@/shared/config';
import { formatNumber } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { AnimatedNumber, Button } from '@/shared/ui';
import { HeroReport } from './HeroReport';
import { LivingBackdrop } from './LivingBackdrop';
import { RadarVisual } from './RadarVisual';
import s from './Hero.module.css';

const HEADLINE = ['Защищаем', 'бизнес', 'до атаки'];

function useBlockedCounter(start = 18420) {
  const reduce = useReducedMotion();
  const [n, setN] = useState(start);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setN((x) => x + 1 + Math.floor(Math.random() * 3)), 1400);
    return () => clearInterval(t);
  }, [reduce]);
  return n;
}

export function Hero() {
  const reduce = useReducedMotion();
  const blocked = useBlockedCounter();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 70, damping: 18 });
  const sy = useSpring(my, { stiffness: 70, damping: 18 });
  const near = { x: useTransform(sx, (v) => v * 22), y: useTransform(sy, (v) => v * 22) };
  const mid = { x: useTransform(sx, (v) => v * 8), y: useTransform(sy, (v) => v * 8) };
  const far = { x: useTransform(sx, (v) => v * -14), y: useTransform(sy, (v) => v * -14) };

  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };

  return (
    <section className={s.hero} onPointerMove={onMove} aria-labelledby="hero-title">
      <LivingBackdrop />
      <div className={`frame ${s.inner}`}>
        <h1 id="hero-title" className={s.title}>
          {HEADLINE.map((word, i) => (
            <Fragment key={i}>
              <span className={s.wordMask}>
                <motion.span
                  initial={{ y: '105%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 1, delay: 0.05 + i * 0.08, ease: ease.outExpo }}
                >
                  {word}
                </motion.span>
              </span>{' '}
            </Fragment>
          ))}
        </h1>

        <div className={s.copy}>
          <motion.p
            className={s.lead}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.35, ease: ease.outExpo }}
          >
            Ironveil — аудит, пентест и мониторинг безопасности для компаний. Находим уязвимости раньше злоумышленников
            и ведём каждую до закрытия в вашем кабинете.
          </motion.p>

          <motion.div
            className={s.ctas}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.45, ease: ease.outExpo }}
          >
            <Button to={paths.register} size="lg" rightIcon={<ArrowRight />}>
              Заказать аудит
            </Button>
            <Button href="#services" size="lg" variant="secondary" className="glass">
              Услуги
            </Button>
          </motion.div>

          <motion.dl
            className={s.facts}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.55, ease: ease.outExpo }}
          >
            <div>
              <dt>Лицензии</dt>
              <dd>ФСТЭК и ФСБ</dd>
            </div>
            <div>
              <dt>Реакция SOC</dt>
              <dd>до 15 мин</dd>
            </div>
            <div>
              <dt>Клиентов</dt>
              <dd>
                <AnimatedNumber value={340} />
              </dd>
            </div>
          </motion.dl>

          <motion.a
            href="#status"
            className={`glass ${s.status}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.7, ease: ease.outQuart }}
          >
            <StatusPill />
          </motion.a>
        </div>

        <div className={s.visual}>
          <motion.div
            className={s.radar}
            style={far}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.4, delay: 0.15, ease: ease.outExpo }}
          >
            <RadarVisual />
          </motion.div>

          <motion.div
            className={s.report}
            style={mid}
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.3, ease: ease.outExpo }}
          >
            <HeroReport />
          </motion.div>

          <motion.div
            className={`glass ${s.chip} ${s.chipTop}`}
            style={near}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.9, delay: 0.8, ease: ease.outExpo }}
          >
            <ShieldCheck size={18} className={s.chipIcon} />
            <div>
              <p className={s.chipLabel}>Атак отражено за 24 ч</p>
              <p className={s.chipValue}>{formatNumber(blocked)}</p>
            </div>
          </motion.div>

          <motion.div
            className={`glass ${s.chip} ${s.chipBottom}`}
            style={near}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.95, ease: ease.outExpo }}
          >
            <Timer size={18} className={s.chipIcon} />
            <div>
              <p className={s.chipLabel}>Критическая закрыта</p>
              <p className={s.chipValue}>за 3 ч 12 мин</p>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
