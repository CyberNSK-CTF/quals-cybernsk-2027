import type { Severity } from '@/entities/finding';

export type ActivityKind = 'finding' | 'audit' | 'login' | 'tool' | 'report';

export interface ActivityEvent {
  id: string;
  kind: ActivityKind;
  title: string;
  description: string | null;
  severity: Severity | null;
  actor: string | null;
  at: string;
}
