import { http, type TimeRange } from '@/shared/api';
import { env } from '@/shared/config';
import type { SecuritySummary, ThreatPoint } from '../model/types';
import type { SecuritySummaryDTO, ThreatTimelineDTO } from './dto';
import { mapSummary, mapTimeline } from './mapper';
import { mockSummary, mockTimeline } from './mock';

export interface DashboardRepository {
  summary(signal?: AbortSignal): Promise<SecuritySummary>;
  threats(range: TimeRange, signal?: AbortSignal): Promise<ThreatPoint[]>;
}

const httpRepo: DashboardRepository = {
  summary: async (signal) => mapSummary(await http.get<SecuritySummaryDTO>('/api/v1/dashboard/summary', { signal })),
  threats: async (range, signal) =>
    mapTimeline(await http.get<ThreatTimelineDTO>('/api/v1/dashboard/threats', { signal, query: { range } })),
};

const mockRepo: DashboardRepository = {
  summary: async () => mapSummary(await mockSummary()),
  threats: async (range) => mapTimeline(await mockTimeline(range)),
};

export const dashboardRepository = env.isMocked('dashboard') ? mockRepo : httpRepo;
