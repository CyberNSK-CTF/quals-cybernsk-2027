export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  username: string;
  role: UserRole;
  email: string | null;
  company: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  isActive: boolean;
  totpEnabled: boolean;
}

export const isAdmin = (u: Pick<User, 'role'> | null | undefined) => u?.role === 'admin';

export const roleLabel: Record<UserRole, string> = {
  user: 'Клиент',
  admin: 'Администратор',
};
