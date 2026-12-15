import { useMutation, useQuery } from '@tanstack/react-query';
import { toolRepository } from './api/repository';

export const toolKeys = { all: ['tools'] as const };

export function useTools() {
  return useQuery({
    queryKey: toolKeys.all,
    queryFn: ({ signal }) => toolRepository.list(signal),
    staleTime: 5 * 60_000,
  });
}

export function useRunTool() {
  return useMutation({
    mutationFn: ({ slug, target }: { slug: string; target: string }) => toolRepository.run(slug, target),
  });
}
