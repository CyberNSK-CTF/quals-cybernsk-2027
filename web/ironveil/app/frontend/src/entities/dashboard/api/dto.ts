export interface SecuritySummaryDTO {
  score: number;
  score_delta: number;
  open_findings: { critical: number; high: number; medium: number; low: number };
  active_audits: number;
  assets_monitored: number;
  assets_delta: number;
  mttr_hours: number;
  mttr_delta: number;
  last_scan_at: string;
}

export interface ThreatTimelineDTO {
  range: '7d' | '30d' | '90d';
  points: { date: string; detected: number; blocked: number; incidents: number }[];
}
