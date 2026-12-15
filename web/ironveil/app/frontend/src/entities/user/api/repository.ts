import { http, toPage, type Page, type PageParams, type PaginatedDTO } from '@/shared/api';
import type { User } from '../model/types';
import type { UpdateUserDTO, UserDTO } from './dto';
import { mapUser } from './mapper';

export interface UsersQuery extends PageParams {
  search?: string;
  role?: User['role'];
}

export interface UserRepository {
  me(signal?: AbortSignal): Promise<User>;
  list(query: UsersQuery, signal?: AbortSignal): Promise<Page<User>>;
  update(id: string, patch: UpdateUserDTO): Promise<User>;
}

export const userRepository: UserRepository = {
  async me(signal) {
    return mapUser(await http.get<UserDTO>('/api/v1/users/me', { signal }));
  },
  async list(query, signal) {
    const dto = await http.get<PaginatedDTO<UserDTO>>('/api/v1/admin/users', {
      signal,
      query: { page: query.page, page_size: query.pageSize, search: query.search, role: query.role },
    });
    return toPage(dto, query, mapUser);
  },
  async update(id, patch) {
    return mapUser(await http.patch<UserDTO>(`/api/v1/admin/users/${id}`, { json: patch }));
  },
};
