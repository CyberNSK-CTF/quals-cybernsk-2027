import { http } from '@/shared/api';
import type { Credentials, TotpEnrollment } from '../model/types';
import type { RegisterResponseDTO, TokenResponseDTO } from './dto';

export const sessionRepository = {
  async login({ username, password }: Credentials, code: string): Promise<string> {
    const res = await http.post<TokenResponseDTO>('/api/v1/auth/login', {
      anonymous: true,
      form: { username, password, code },
    });
    return res.access_token;
  },

  async register({ username, password }: Credentials): Promise<TotpEnrollment> {
    const res = await http.post<RegisterResponseDTO>('/api/v1/auth/register', {
      anonymous: true,
      form: { username, password },
    });
    return { secret: res.totp_secret, uri: res.totp_uri };
  },

  async logout(): Promise<void> {
    await http.post('/api/v1/auth/logout');
  },
};
