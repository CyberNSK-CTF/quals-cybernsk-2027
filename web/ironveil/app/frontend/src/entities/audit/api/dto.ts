import type { Severity } from '@/entities/finding';
import type { AuditStatus, AuditType } from '../model/types';

export interface AuditDTO {
  id: string;
  title: string;
  type: AuditType;
  status: AuditStatus;
  progress: number;
  scope: string;
  lead: string;
  started_at: string;
  due_at: string;
  findings_count: number;
  max_severity: Severity | null;
  client?: string | null;
}
