import { useQuery } from '@tanstack/react-query';
import { activityRepository } from './api/repository';

export const activityKeys = { list: (limit: number) => ['activity', limit] as const };

export function useActivity(limit = 8) {
  return useQuery({
    queryKey: activityKeys.list(limit),
    queryFn: ({ signal }) => activityRepository.list(limit, signal),
    refetchInterval: 60_000,
  });
}
