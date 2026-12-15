import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { findingRepository, type FindingsQuery } from './api/repository';

export const findingKeys = {
  all: ['findings'] as const,
  list: (q: FindingsQuery) => [...findingKeys.all, 'list', q] as const,
};

export function useFindings(q: FindingsQuery) {
  return useQuery({
    queryKey: findingKeys.list(q),
    queryFn: ({ signal }) => findingRepository.list(q, signal),
    placeholderData: keepPreviousData,
  });
}
