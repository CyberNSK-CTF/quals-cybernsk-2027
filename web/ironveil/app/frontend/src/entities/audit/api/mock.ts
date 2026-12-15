import { daysAgo, delay, paginate, seeded } from '@/shared/api';
import type { Severity } from '@/entities/finding';
import type { AuditStatus, AuditType } from '../model/types';
import type { AuditDTO } from './dto';
import type { AuditsQuery } from './repository';

const TITLES: [string, AuditType, string][] = [
  ['Пентест внешнего периметра', 'pentest', '42 хоста, 6 подсетей'],
  ['Аудит веб-приложения ЛК', 'webapp', 'lk.acme.ru, мобильное API'],
  ['Анализ защищённости Active Directory', 'infra', 'ACME.LOCAL, 1 800 объектов'],
  ['Социотехническое тестирование', 'social', '320 сотрудников'],
  ['Соответствие 152-ФЗ и приказу ФСТЭК №21', 'compliance', 'ИСПДн, 3 подразделения'],
  ['Аудит конфигурации Kubernetes', 'cloud', 'k8s-prod, 14 namespace'],
  ['Red Team: компрометация домена', 'pentest', 'Без ограничений по векторам'],
  ['Аудит по ГОСТ Р 57580.1', 'compliance', 'Финансовые процессы'],
  ['Ревью кода платёжного модуля', 'webapp', '48 тыс. строк, Go'],
  ['Аудит Yandex Cloud', 'cloud', '3 облака, IAM, VPC'],
];
const LEADS = ['А. Соколов', 'М. Ершова', 'Д. Ким', 'Е. Лебедева', 'И. Морозов'];
const CLIENTS = ['ООО «Акме»', 'Банк «Северный»', 'ГК «Стройинвест»', 'Ритейл Групп', 'МедТех', 'Логистика 24', 'ФинПэй'];
const SEV: (Severity | null)[] = ['critical', 'high', 'medium', 'high', null, 'critical', 'low'];

const rnd = seeded(7);

function build(i: number, withClient: boolean): AuditDTO {
  const [title, type, scope] = TITLES[i % TITLES.length]!;
  const status: AuditStatus = i < 2 ? 'in_progress' : i < 3 ? 'review' : i < 4 ? 'scheduled' : i % 5 === 0 ? 'in_progress' : 'completed';
  const progress = status === 'completed' ? 100 : status === 'scheduled' ? 0 : status === 'review' ? 92 : Math.round(25 + rnd() * 55);
  const start = 4 + i * 9;
  return {
    id: `aud-${1042 - i}`,
    title,
    type,
    status,
    progress,
    scope,
    lead: LEADS[i % LEADS.length]!,
    started_at: status === 'scheduled' ? daysAgo(-6) : daysAgo(start),
    due_at: daysAgo(start - 21),
    findings_count: status === 'scheduled' ? 0 : Math.round(3 + rnd() * 28),
    max_severity: status === 'scheduled' ? null : SEV[i % SEV.length]!,
    client: withClient ? CLIENTS[i % CLIENTS.length]! : null,
  };
}

const CLIENT_AUDITS = Array.from({ length: 10 }, (_, i) => build(i, false));
const ALL_AUDITS = Array.from({ length: 38 }, (_, i) => build(i, true));

function filter(list: AuditDTO[], q: AuditsQuery) {
  return list.filter(
    (a) =>
      (!q.status || a.status === q.status) &&
      (!q.search || `${a.title} ${a.client ?? ''}`.toLowerCase().includes(q.search.toLowerCase())),
  );
}

export async function mockListAudits(q: AuditsQuery) {
  await delay();
  return paginate(filter(CLIENT_AUDITS, q), q.page, q.pageSize);
}

export async function mockListAllAudits(q: AuditsQuery) {
  await delay();
  return paginate(filter(ALL_AUDITS, q), q.page, q.pageSize);
}
