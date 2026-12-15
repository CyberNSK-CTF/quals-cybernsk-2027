import { daysAgo, delay, http, seeded, type TimeRange } from '@/shared/api';
import { env } from '@/shared/config';
import type { GrowthPoint, PlatformOverview } from '../model/types';
import type { GrowthDTO, PlatformOverviewDTO } from './dto';

const mapOverview = (d: PlatformOverviewDTO): PlatformOverview => ({
  activeClients: d.active_clients,
  activeClientsDelta: d.active_clients_delta,
  activeAudits: d.active_audits,
  mrr: d.mrr,
  mrrDelta: d.mrr_delta,
  incidents24h: d.incidents_24h,
  avgSecurityScore: d.avg_security_score,
  pipeline: {
    scheduled: d.pipeline.scheduled,
    inProgress: d.pipeline.in_progress,
    review: d.pipeline.review,
    completed: d.pipeline.completed,
  },
});

const mapGrowth = (d: GrowthDTO): GrowthPoint[] =>
  d.points.map((p) => ({ date: p.date, signups: p.signups, activeUsers: p.active_users }));

const DAYS: Record<TimeRange, number> = { '7d': 7, '30d': 30, '90d': 90 };

const mock = {
  async overview(): Promise<PlatformOverviewDTO> {
    await delay();
    return {
      active_clients: 127,
      active_clients_delta: 9,
      active_audits: 18,
      mrr: 14_860_000,
      mrr_delta: 12.4,
      incidents_24h: 3,
      avg_security_score: 74,
      pipeline: { scheduled: 6, in_progress: 12, review: 4, completed: 211 },
    };
  },
  async growth(range: TimeRange): Promise<GrowthDTO> {
    await delay();
    const days = DAYS[range];
    const rnd = seeded(days + 99);
    let active = 320;
    return {
      range,
      points: Array.from({ length: days }, (_, i) => {
        const signups = Math.round(4 + rnd() * 9 + (i % 7 < 5 ? 3 : 0));
        active += Math.round(signups * 0.7 - rnd() * 3);
        return { date: daysAgo(days - 1 - i).slice(0, 10), signups, active_users: active };
      }),
    };
  },
};

export const adminStatsRepository = {
  async overview(signal?: AbortSignal) {
    const dto = env.isMocked('adminStats')
      ? await mock.overview()
      : await http.get<PlatformOverviewDTO>('/api/v1/admin/stats/overview', { signal });
    return mapOverview(dto);
  },
  async growth(range: TimeRange, signal?: AbortSignal) {
    const dto = env.isMocked('adminStats')
      ? await mock.growth(range)
      : await http.get<GrowthDTO>('/api/v1/admin/stats/growth', { signal, query: { range } });
    return mapGrowth(dto);
  },
};
