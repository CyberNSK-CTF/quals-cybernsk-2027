import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { auditRepository, type AuditsQuery } from './api/repository';

export const auditKeys = {
  all: ['audits'] as const,
  list: (q: AuditsQuery) => [...auditKeys.all, 'list', q] as const,
  listAll: (q: AuditsQuery) => [...auditKeys.all, 'all', q] as const,
};

export function useAudits(q: AuditsQuery) {
  return useQuery({
    queryKey: auditKeys.list(q),
    queryFn: ({ signal }) => auditRepository.list(q, signal),
    placeholderData: keepPreviousData,
  });
}

export function useAllAudits(q: AuditsQuery) {
  return useQuery({
    queryKey: auditKeys.listAll(q),
    queryFn: ({ signal }) => auditRepository.listAll(q, signal),
    placeholderData: keepPreviousData,
  });
}
