import { daysAgo, delay, seeded, type TimeRange } from '@/shared/api';
import type { SecuritySummaryDTO, ThreatTimelineDTO } from './dto';

export async function mockSummary(): Promise<SecuritySummaryDTO> {
  await delay();
  return {
    score: 82,
    score_delta: 6,
    open_findings: { critical: 2, high: 7, medium: 15, low: 23 },
    active_audits: 3,
    assets_monitored: 148,
    assets_delta: 12,
    mttr_hours: 31,
    mttr_delta: -18,
    last_scan_at: daysAgo(0, 2),
  };
}

const RANGE_DAYS: Record<TimeRange, number> = { '7d': 7, '30d': 30, '90d': 90 };

export async function mockTimeline(range: TimeRange): Promise<ThreatTimelineDTO> {
  await delay(300, 700);
  const days = RANGE_DAYS[range];
  const rnd = seeded(days * 13);
  const points = Array.from({ length: days }, (_, i) => {
    const day = days - 1 - i;
    const weekly = Math.sin((i / 7) * Math.PI * 2) * 140;
    const trend = i * (380 / days);
    const detected = Math.round(1400 + weekly + trend + rnd() * 320);
    return {
      date: daysAgo(day).slice(0, 10),
      detected,
      blocked: Math.round(detected * (0.93 + rnd() * 0.06)),
      incidents: Math.round(rnd() * 4 + (rnd() > 0.85 ? 4 : 0)),
    };
  });
  return { range, points };
}
