import { daysAgo, delay, paginate, seeded } from '@/shared/api';
import type { FindingStatus, Severity } from '../model/types';
import type { FindingDTO } from './dto';
import type { FindingsQuery } from './repository';

const TEMPLATES: [string, Severity, number, string | null][] = [
  ['SQL-инъекция в параметре сортировки /api/orders', 'critical', 9.8, 'CWE-89'],
  ['Удалённое выполнение кода через десериализацию', 'critical', 9.6, 'CWE-502'],
  ['SSRF в сервисе генерации превью', 'high', 8.6, 'CWE-918'],
  ['Обход аутентификации через подмену JWT alg', 'critical', 9.1, 'CWE-347'],
  ['IDOR: доступ к чужим счетам по идентификатору', 'high', 8.1, 'CWE-639'],
  ['Хранимый XSS в комментариях к заявке', 'high', 7.4, 'CWE-79'],
  ['Отсутствует rate limit на сброс пароля', 'medium', 6.5, 'CWE-307'],
  ['TLS 1.0/1.1 включены на балансировщике', 'medium', 5.9, 'CWE-326'],
  ['Слабая политика паролей в AD', 'medium', 6.1, 'CWE-521'],
  ['Раскрытие версий ПО в заголовках', 'low', 3.7, 'CWE-200'],
  ['Отсутствует заголовок Content-Security-Policy', 'low', 4.3, 'CWE-1021'],
  ['Открытый бакет S3 с резервными копиями', 'critical', 9.3, 'CWE-284'],
  ['Устаревший OpenSSH с известными CVE', 'high', 7.5, null],
  ['SPF-запись допускает подмену отправителя', 'medium', 5.3, null],
  ['Cookie сессии без флага Secure', 'low', 3.1, 'CWE-614'],
  ['Публичный доступ к панели Grafana', 'high', 7.7, 'CWE-306'],
  ['DNS zone transfer разрешён', 'medium', 5.0, 'CWE-200'],
  ['Сотрудники перешли по фишинговой ссылке (12%)', 'high', 7.0, null],
  ['Неограниченная загрузка файлов', 'high', 8.0, 'CWE-434'],
  ['Информационное: robots.txt раскрывает пути', 'info', 0, null],
];

const ASSETS = ['api.acme.ru', 'lk.acme.ru', '10.0.12.0/24', 'crm.acme.ru', 'vpn.acme.ru', 'AD: ACME.LOCAL', 'mail.acme.ru', 'k8s-prod'];
const AUDITS: [string, string][] = [
  ['aud-1042', 'Пентест внешнего периметра'],
  ['aud-1039', 'Аудит веб-приложения ЛК'],
  ['aud-1031', 'Анализ защищённости Active Directory'],
  ['aud-1027', 'Социотехническое тестирование'],
];
const STATUSES: FindingStatus[] = ['open', 'open', 'in_progress', 'resolved', 'accepted', 'open', 'in_progress'];

const rnd = seeded(42);
const ALL: FindingDTO[] = Array.from({ length: 64 }, (_, i) => {
  const [title, severity, cvss, cwe] = TEMPLATES[i % TEMPLATES.length]!;
  const audit = AUDITS[Math.floor(rnd() * AUDITS.length)]!;
  return {
    id: `fnd-${String(2400 - i).padStart(4, '0')}`,
    title,
    severity,
    status: STATUSES[Math.floor(rnd() * STATUSES.length)]!,
    asset: ASSETS[Math.floor(rnd() * ASSETS.length)]!,
    cvss,
    cwe,
    audit_id: audit[0],
    audit_title: audit[1],
    discovered_at: daysAgo(Math.floor(i * 1.3), Math.floor(rnd() * 20)),
  };
});

export async function mockListFindings(q: FindingsQuery) {
  await delay();
  const filtered = ALL.filter(
    (f) =>
      (!q.severity || f.severity === q.severity) &&
      (!q.status || f.status === q.status) &&
      (!q.search || f.title.toLowerCase().includes(q.search.toLowerCase())),
  );
  return paginate(filtered, q.page, q.pageSize);
}
