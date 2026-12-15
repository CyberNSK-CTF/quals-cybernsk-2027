import type { UserRole } from '../model/types';

export interface UserDTO {
  id: string;
  username: string;
  role: UserRole;
  email?: string | null;
  company?: string | null;
  created_at?: string | null;
  last_login_at?: string | null;
  is_active?: boolean;
  totp_enabled?: boolean;
}

export interface UpdateUserDTO {
  role?: UserRole;
  is_active?: boolean;
}
