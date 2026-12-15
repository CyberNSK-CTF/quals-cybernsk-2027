import type { Severity } from '@/entities/finding';
import type { ActivityKind } from '../model/types';

export interface ActivityEventDTO {
  id: string;
  kind: ActivityKind;
  title: string;
  description: string | null;
  severity: Severity | null;
  actor: string | null;
  created_at: string;
}
