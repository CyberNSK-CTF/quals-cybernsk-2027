import type { BadgeTone } from '@/shared/ui';
import type { Severity } from '@/entities/finding';

export type AuditType = 'pentest' | 'webapp' | 'infra' | 'compliance' | 'cloud' | 'social';
export type AuditStatus = 'scheduled' | 'in_progress' | 'review' | 'completed';

export interface Audit {
  id: string;
  title: string;
  type: AuditType;
  status: AuditStatus;
  progress: number;
  scope: string;
  lead: string;
  startedAt: string;
  dueAt: string;
  findingsCount: number;
  maxSeverity: Severity | null;
  client: string | null;
}

export const auditTypeLabel: Record<AuditType, string> = {
  pentest: 'Пентест',
  webapp: 'Веб-приложение',
  infra: 'Инфраструктура',
  compliance: 'Соответствие',
  cloud: 'Облако',
  social: 'Социнженерия',
};

export const auditStatusMeta: Record<AuditStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Запланирован', tone: 'neutral' },
  in_progress: { label: 'В работе', tone: 'info' },
  review: { label: 'Отчёт готовится', tone: 'warning' },
  completed: { label: 'Завершён', tone: 'success' },
};
