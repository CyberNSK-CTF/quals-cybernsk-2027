import { StatusPill } from '@/entities/metrics';
import { paths } from '@/shared/config';
import s from './SiteFooter.module.css';

const COLUMNS = [
  { title: 'Услуги', links: [['Пентест', '#services'], ['Аудит и соответствие', '#services'], ['SOC 24/7', '#services'], ['Инструменты', '#tools']] },
  { title: 'Компания', links: [['Как работаем', '#process'], ['Тарифы', '#pricing'], ['Статус', '#status'], ['Вопросы', '#faq']] },
  { title: 'Кабинет', links: [['Войти', paths.login], ['Регистрация', paths.register]] },
];

export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={`frame ${s.top}`}>
        <div className={s.brand}>
          <p>Информационная безопасность для бизнеса. Лицензии ФСТЭК и ФСБ России.</p>
          <a href="#status">
            <StatusPill />
          </a>
        </div>
        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title} className={s.col}>
            <p className={s.colTitle}>{col.title}</p>
            {col.links.map(([label, href]) => (
              <a key={label} href={href}>
                {label}
              </a>
            ))}
          </nav>
        ))}
      </div>
      <div className="frame">
        <p className={s.wordmark} aria-hidden>
          Ironveil
        </p>
        <div className={s.bottom}>
          <span>© {new Date().getFullYear()} Ironveil</span>
          <span>security@ironveil.ru</span>
        </div>
      </div>
    </footer>
  );
}
