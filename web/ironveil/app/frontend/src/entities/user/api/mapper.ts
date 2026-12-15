import type { User } from '../model/types';
import type { UserDTO } from './dto';

export const mapUser = (dto: UserDTO): User => ({
  id: dto.id,
  username: dto.username,
  role: dto.role,
  email: dto.email ?? null,
  company: dto.company ?? null,
  createdAt: dto.created_at ?? null,
  lastLoginAt: dto.last_login_at ?? null,
  isActive: dto.is_active ?? true,
  totpEnabled: dto.totp_enabled ?? true,
});
