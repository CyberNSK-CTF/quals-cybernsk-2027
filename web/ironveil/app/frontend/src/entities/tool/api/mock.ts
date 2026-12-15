import { delay } from '@/shared/api';
import type { SecurityToolDTO, ToolRunDTO } from './dto';

export const MOCK_TOOLS: SecurityToolDTO[] = [
  { slug: 'tls', name: 'Анализ TLS', description: 'Протоколы, шифронаборы, цепочка сертификатов, HSTS и срок действия.', category: 'web', icon: 'lock', target_label: 'Домен', target_placeholder: 'example.ru', runs_this_month: 42, avg_duration_sec: 8 },
  { slug: 'ports', name: 'Сканер портов', description: 'Поиск открытых сервисов и баннеров на внешнем периметре.', category: 'network', icon: 'radar', target_label: 'IP или домен', target_placeholder: '203.0.113.10', runs_this_month: 18, avg_duration_sec: 24 },
  { slug: 'headers', name: 'Заголовки безопасности', description: 'CSP, X-Frame-Options, Referrer-Policy, cookies и CORS.', category: 'web', icon: 'shield', target_label: 'URL', target_placeholder: 'https://example.ru', runs_this_month: 57, avg_duration_sec: 3 },
  { slug: 'mail', name: 'SPF · DKIM · DMARC', description: 'Защита домена от подмены отправителя и фишинга.', category: 'mail', icon: 'mail', target_label: 'Почтовый домен', target_placeholder: 'example.ru', runs_this_month: 11, avg_duration_sec: 4 },
  { slug: 'leaks', name: 'Проверка утечек', description: 'Поиск учётных данных сотрудников в публичных дампах.', category: 'intel', icon: 'database', target_label: 'Корпоративный домен', target_placeholder: 'example.ru', runs_this_month: 9, avg_duration_sec: 12 },
  { slug: 'cve', name: 'Поиск CVE', description: 'Сопоставление версий ПО с базой уязвимостей и эксплойтов.', category: 'intel', icon: 'bug', target_label: 'Продукт и версия', target_placeholder: 'nginx 1.18.0', runs_this_month: 23, avg_duration_sec: 2 },
];

const CHECKS: Record<string, ToolRunDTO['checks']> = {
  tls: [
    { label: 'TLS 1.3', status: 'pass', detail: 'Поддерживается' },
    { label: 'TLS 1.0 / 1.1', status: 'warn', detail: 'Устаревшие протоколы включены' },
    { label: 'Цепочка сертификатов', status: 'pass', detail: 'Доверенная, 2 промежуточных' },
    { label: 'Срок действия', status: 'pass', detail: 'Истекает через 74 дня' },
    { label: 'HSTS', status: 'fail', detail: 'Заголовок отсутствует' },
  ],
  ports: [
    { label: '443/tcp', status: 'pass', detail: 'nginx — ожидаемо' },
    { label: '22/tcp', status: 'warn', detail: 'OpenSSH 8.2 — доступен из интернета' },
    { label: '5432/tcp', status: 'fail', detail: 'PostgreSQL открыт наружу' },
    { label: '3389/tcp', status: 'pass', detail: 'Закрыт' },
  ],
  headers: [
    { label: 'Content-Security-Policy', status: 'fail', detail: 'Отсутствует' },
    { label: 'X-Frame-Options', status: 'pass', detail: 'DENY' },
    { label: 'Referrer-Policy', status: 'pass', detail: 'strict-origin-when-cross-origin' },
    { label: 'Cookies', status: 'warn', detail: 'session без SameSite' },
  ],
  mail: [
    { label: 'SPF', status: 'warn', detail: '~all — мягкий отказ' },
    { label: 'DKIM', status: 'pass', detail: 'Селектор mail найден, 2048 бит' },
    { label: 'DMARC', status: 'fail', detail: 'p=none — отчёты без блокировки' },
  ],
  leaks: [
    { label: 'Найдено записей', status: 'warn', detail: '14 учётных записей в 3 дампах' },
    { label: 'Пароли в открытом виде', status: 'fail', detail: '3 записи' },
    { label: 'Свежие утечки (<90 дней)', status: 'pass', detail: 'Не обнаружено' },
  ],
  cve: [
    { label: 'CVE-2021-23017', status: 'fail', detail: 'CVSS 7.7 — off-by-one в резолвере' },
    { label: 'CVE-2022-41741', status: 'warn', detail: 'CVSS 7.8 — только при mp4-модуле' },
    { label: 'Публичные эксплойты', status: 'warn', detail: '1 PoC на GitHub' },
  ],
};

const GRADE: Record<string, ToolRunDTO['grade']> = { tls: 'B', ports: 'C', headers: 'C', mail: 'D', leaks: 'C', cve: 'D' };

export async function mockListTools() {
  await delay();
  return MOCK_TOOLS;
}

export async function mockRunTool(slug: string, target: string): Promise<ToolRunDTO> {
  const started = performance.now();
  await delay(1400, 2600);
  return {
    id: crypto.randomUUID(),
    tool_slug: slug,
    target,
    grade: GRADE[slug] ?? 'B',
    checks: CHECKS[slug] ?? [],
    duration_ms: Math.round(performance.now() - started),
    finished_at: new Date().toISOString(),
  };
}
