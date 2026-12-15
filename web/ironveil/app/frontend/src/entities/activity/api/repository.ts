import { daysAgo, delay, http } from '@/shared/api';
import { env } from '@/shared/config';
import type { ActivityEvent } from '../model/types';
import type { ActivityEventDTO } from './dto';

const map = (d: ActivityEventDTO): ActivityEvent => ({
  id: d.id,
  kind: d.kind,
  title: d.title,
  description: d.description,
  severity: d.severity,
  actor: d.actor,
  at: d.created_at,
});

const MOCK: ActivityEventDTO[] = [
  { id: 'ev1', kind: 'finding', title: 'Новая критическая уязвимость', description: 'SQL-инъекция в /api/orders', severity: 'critical', actor: 'Д. Ким', created_at: daysAgo(0, 0.4) },
  { id: 'ev2', kind: 'tool', title: 'Сканирование TLS завершено', description: 'lk.acme.ru — оценка A', severity: null, actor: null, created_at: daysAgo(0, 2) },
  { id: 'ev3', kind: 'audit', title: 'Аудит AD перешёл в стадию отчёта', description: 'Готовность 92%', severity: null, actor: 'М. Ершова', created_at: daysAgo(0, 5) },
  { id: 'ev4', kind: 'finding', title: 'Уязвимость устранена', description: 'Хранимый XSS в комментариях', severity: 'high', actor: 'Вы', created_at: daysAgo(0, 9) },
  { id: 'ev5', kind: 'login', title: 'Вход с нового устройства', description: 'macOS · Москва', severity: null, actor: null, created_at: daysAgo(1, 1) },
  { id: 'ev6', kind: 'report', title: 'Отчёт опубликован', description: 'Пентест внешнего периметра, 48 стр.', severity: null, actor: 'А. Соколов', created_at: daysAgo(2) },
  { id: 'ev7', kind: 'finding', title: 'Новая уязвимость средней критичности', description: 'TLS 1.0 на балансировщике', severity: 'medium', actor: 'Д. Ким', created_at: daysAgo(3) },
];

export const activityRepository = {
  async list(limit = 8, signal?: AbortSignal): Promise<ActivityEvent[]> {
    if (env.isMocked('activity')) {
      await delay();
      return MOCK.slice(0, limit).map(map);
    }
    return (await http.get<ActivityEventDTO[]>('/api/v1/activity', { signal, query: { limit } })).map(map);
  },
};
