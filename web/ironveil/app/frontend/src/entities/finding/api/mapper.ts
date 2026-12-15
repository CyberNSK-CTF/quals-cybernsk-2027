import type { Finding } from '../model/types';
import type { FindingDTO } from './dto';

export const mapFinding = (d: FindingDTO): Finding => ({
  id: d.id,
  title: d.title,
  severity: d.severity,
  status: d.status,
  asset: d.asset,
  cvss: d.cvss,
  cwe: d.cwe,
  auditId: d.audit_id,
  auditTitle: d.audit_title,
  discoveredAt: d.discovered_at,
});
