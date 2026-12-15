import type { FindingStatus, Severity } from '../model/types';

export interface FindingDTO {
  id: string;
  title: string;
  severity: Severity;
  status: FindingStatus;
  asset: string;
  cvss: number;
  cwe: string | null;
  audit_id: string;
  audit_title: string;
  discovered_at: string;
}
