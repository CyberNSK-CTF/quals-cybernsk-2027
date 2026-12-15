import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UpdateUserDTO } from './api/dto';
import { userRepository, type UsersQuery } from './api/repository';

export const userKeys = {
  all: ['users'] as const,
  me: () => [...userKeys.all, 'me'] as const,
  list: (q: UsersQuery) => [...userKeys.all, 'list', q] as const,
};

export function useAdminUsers(query: UsersQuery) {
  return useQuery({
    queryKey: userKeys.list(query),
    queryFn: ({ signal }) => userRepository.list(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateUserDTO }) => userRepository.update(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: userKeys.all }),
  });
}
