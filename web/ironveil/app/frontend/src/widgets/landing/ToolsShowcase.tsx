import { motion, useInView, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { SectionHeading } from '@/shared/ui';
import s from './ToolsShowcase.module.css';

const TOOLS = [
  { name: 'Анализ TLS', text: 'Протоколы, шифры, сертификаты, HSTS' },
  { name: 'Сканер портов', text: 'Открытые сервисы на периметре' },
  { name: 'Заголовки безопасности', text: 'CSP, cookies, CORS' },
  { name: 'SPF, DKIM, DMARC', text: 'Защита от подмены отправителя' },
  { name: 'Проверка утечек', text: 'Учётные данные в публичных дампах' },
  { name: 'Поиск CVE', text: 'Версии ПО против базы эксплойтов' },
];

type Line = { t: string; kind?: 'cmd' | 'ok' | 'warn' | 'fail' | 'muted' };

const SCRIPT: Line[] = [
  { t: 'ironveil scan tls lk.acme.ru', kind: 'cmd' },
  { t: 'Resolving lk.acme.ru → 203.0.113.24', kind: 'muted' },
  { t: '✓ TLS 1.3 supported', kind: 'ok' },
  { t: '! TLS 1.0 / 1.1 enabled', kind: 'warn' },
  { t: '✓ Certificate chain valid · expires in 74d', kind: 'ok' },
  { t: '✗ HSTS header missing', kind: 'fail' },
  { t: 'Grade: B  ·  2 issues  ·  6.4s', kind: 'cmd' },
];

function Terminal() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20% 0px' });
  const reduce = useReducedMotion();
  const [lines, setLines] = useState(reduce ? SCRIPT.length : 1);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!inView || reduce) return;
    const cmd = SCRIPT[0]!.t;
    let i = 0;
    let shower: ReturnType<typeof setInterval> | undefined;
    const typer = setInterval(() => {
      i++;
      setTyped(cmd.slice(0, i));
      if (i >= cmd.length) {
        clearInterval(typer);
        let n = 1;
        shower = setInterval(() => {
          n++;
          setLines(n);
          if (n >= SCRIPT.length) clearInterval(shower);
        }, 420);
      }
    }, 38);
    return () => {
      clearInterval(typer);
      clearInterval(shower);
    };
  }, [inView, reduce]);

  return (
    <div ref={ref} className={s.terminal} data-ui role="img" aria-label="Пример работы утилиты анализа TLS">
      <pre className={s.screen}>
        {SCRIPT.slice(0, lines).map((line, i) => (
          <code key={i} className={cn(s.line, line.kind && s[line.kind])}>
            {line.kind === 'cmd' && <span className={s.prompt}>$ </span>}
            {i === 0 && !reduce ? typed : line.t}
            {i === lines - 1 && <span className={s.caret} />}
            {'\n'}
          </code>
        ))}
      </pre>
    </div>
  );
}

export function ToolsShowcase() {
  return (
    <section id="tools" className={s.section} aria-labelledby="tools-title">
      <div className={`frame ${s.inner}`}>
        <div>
          <SectionHeading
            id="tools-title"
            title="Утилиты в один клик"
            description="Экспресс-проверки прямо из кабинета — когда ответ нужен сейчас, а не через неделю."
          />
          <ul className={s.list}>
            {TOOLS.map((tool, i) => (
              <motion.li
                key={tool.name}
                className={s.tool}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-10% 0px' }}
                transition={{ duration: 0.7, delay: i * 0.06, ease: ease.outExpo }}
              >
                <p className={s.toolName}>{tool.name}</p>
                <p className={s.toolText}>{tool.text}</p>
              </motion.li>
            ))}
          </ul>
        </div>
        <Terminal />
      </div>
    </section>
  );
}
