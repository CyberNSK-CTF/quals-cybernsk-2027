import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TimeRange } from '@/shared/api';
import { adminStatsRepository } from './api/repository';

export const adminStatsKeys = {
  overview: ['admin-stats', 'overview'] as const,
  growth: (range: TimeRange) => ['admin-stats', 'growth', range] as const,
};

export function usePlatformOverview() {
  return useQuery({
    queryKey: adminStatsKeys.overview,
    queryFn: ({ signal }) => adminStatsRepository.overview(signal),
  });
}

export function useGrowth(range: TimeRange) {
  return useQuery({
    queryKey: adminStatsKeys.growth(range),
    queryFn: ({ signal }) => adminStatsRepository.growth(range, signal),
    placeholderData: keepPreviousData,
  });
}
