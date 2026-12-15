import type { Audit } from '../model/types';
import type { AuditDTO } from './dto';

export const mapAudit = (d: AuditDTO): Audit => ({
  id: d.id,
  title: d.title,
  type: d.type,
  status: d.status,
  progress: d.progress,
  scope: d.scope,
  lead: d.lead,
  startedAt: d.started_at,
  dueAt: d.due_at,
  findingsCount: d.findings_count,
  maxSeverity: d.max_severity,
  client: d.client ?? null,
});
