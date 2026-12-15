import type { BadgeTone } from '@/shared/ui';

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type FindingStatus = 'open' | 'in_progress' | 'resolved' | 'accepted';

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  status: FindingStatus;
  asset: string;
  cvss: number;
  cwe: string | null;
  auditId: string;
  auditTitle: string;
  discoveredAt: string;
}

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

export const severityMeta: Record<Severity, { label: string; tone: BadgeTone; color: string }> = {
  critical: { label: 'Критическая', tone: 'critical', color: 'var(--sev-critical)' },
  high: { label: 'Высокая', tone: 'high', color: 'var(--sev-high)' },
  medium: { label: 'Средняя', tone: 'medium', color: 'var(--sev-medium)' },
  low: { label: 'Низкая', tone: 'low', color: 'var(--sev-low)' },
  info: { label: 'Инфо', tone: 'neutral', color: 'var(--sev-info)' },
};

export const findingStatusMeta: Record<FindingStatus, { label: string; tone: BadgeTone }> = {
  open: { label: 'Открыта', tone: 'danger' },
  in_progress: { label: 'В работе', tone: 'warning' },
  resolved: { label: 'Устранена', tone: 'success' },
  accepted: { label: 'Риск принят', tone: 'neutral' },
};
