import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { TimeRange } from '@/shared/api';
import { dashboardRepository } from './api/repository';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: () => [...dashboardKeys.all, 'summary'] as const,
  threats: (range: TimeRange) => [...dashboardKeys.all, 'threats', range] as const,
};

export function useSecuritySummary() {
  return useQuery({
    queryKey: dashboardKeys.summary(),
    queryFn: ({ signal }) => dashboardRepository.summary(signal),
  });
}

export function useThreatTimeline(range: TimeRange) {
  return useQuery({
    queryKey: dashboardKeys.threats(range),
    queryFn: ({ signal }) => dashboardRepository.threats(range, signal),
    placeholderData: keepPreviousData,
  });
}
