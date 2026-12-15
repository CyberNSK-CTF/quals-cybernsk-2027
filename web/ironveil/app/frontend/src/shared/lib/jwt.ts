export interface AccessTokenClaims {
  sub: string;
  username: string;
  role: 'user' | 'admin';
  exp: number;
}

export function decodeJwt<T = AccessTokenClaims>(token: string): T | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(decodeURIComponent(escape(json))) as T;
  } catch {
    return null;
  }
}
