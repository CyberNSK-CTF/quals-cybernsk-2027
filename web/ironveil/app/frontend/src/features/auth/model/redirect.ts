import type { User } from '@/entities/user';
import { paths } from '@/shared/config';

export function postLoginPath(user: User, from?: string | null) {
  const home = user.role === 'admin' ? paths.admin.root : paths.cabinet.root;
  if (!from || from === paths.login || from === paths.register) return home;
  if (from.startsWith(paths.admin.root) && user.role !== 'admin') return home;
  return from;
}
