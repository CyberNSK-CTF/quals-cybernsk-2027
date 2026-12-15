import type { Severity } from '@/entities/finding';

export interface SecuritySummary {
  score: number;
  scoreDelta: number;
  openFindings: Record<Exclude<Severity, 'info'>, number>;
  openFindingsTotal: number;
  activeAudits: number;
  assetsMonitored: number;
  assetsDelta: number;
  mttrHours: number;
  mttrDelta: number;
  lastScanAt: string;
}

export interface ThreatPoint {
  date: string;
  detected: number;
  blocked: number;
  incidents: number;
}
