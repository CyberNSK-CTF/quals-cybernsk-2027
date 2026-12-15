import type { SecuritySummary, ThreatPoint } from '../model/types';
import type { SecuritySummaryDTO, ThreatTimelineDTO } from './dto';

export const mapSummary = (d: SecuritySummaryDTO): SecuritySummary => ({
  score: d.score,
  scoreDelta: d.score_delta,
  openFindings: d.open_findings,
  openFindingsTotal: Object.values(d.open_findings).reduce((a, b) => a + b, 0),
  activeAudits: d.active_audits,
  assetsMonitored: d.assets_monitored,
  assetsDelta: d.assets_delta,
  mttrHours: d.mttr_hours,
  mttrDelta: d.mttr_delta,
  lastScanAt: d.last_scan_at,
});

export const mapTimeline = (d: ThreatTimelineDTO): ThreatPoint[] => d.points.map((p) => ({ ...p }));
