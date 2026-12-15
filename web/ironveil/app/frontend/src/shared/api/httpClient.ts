import { env } from '@/shared/config';
import { ApiError, extractDetail } from './errors';
import { tokenStore } from './tokenStore';

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  json?: unknown;
  form?: Record<string, string>;
  signal?: AbortSignal;
  anonymous?: boolean;
}

const REFRESH_PATH = '/api/v1/auth/refresh';

let refreshInFlight: Promise<string | null> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

function buildUrl(path: string, query?: Query) {
  const rel = path.replace(/^\/api\/v1(?=\/|$)/, '');
  const url = new URL(env.apiBase + rel, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
  }
  return url.toString();
}

async function parseBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function rawRequest<T>(path: string, opts: RequestOptions): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;

  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(opts.form).toString();
  }

  const token = tokenStore.get();
  if (token && !opts.anonymous) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(buildUrl(path, opts.query), {
    method: opts.method ?? (body ? 'POST' : 'GET'),
    headers,
    body,
    signal: opts.signal,
    credentials: 'include',
  });

  const data = await parseBody(res);
  if (!res.ok) {
    throw new ApiError(res.status, extractDetail(data, res.statusText), data);
  }
  return data as T;
}

export function refreshAccessToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = rawRequest<{ access_token: string }>(REFRESH_PATH, {
      method: 'POST',
      anonymous: true,
    })
      .then((r) => {
        tokenStore.set(r.access_token);
        return r.access_token;
      })
      .catch(() => {
        tokenStore.set(null);
        return null;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, opts);
  } catch (error) {
    const canRetry =
      error instanceof ApiError && error.isUnauthorized && !opts.anonymous && tokenStore.get();
    if (!canRetry) throw error;

    const fresh = await refreshAccessToken();
    if (!fresh) {
      onSessionExpired?.();
      throw error;
    }
    return rawRequest<T>(path, opts);
  }
}

export const http = {
  get: <T>(path: string, opts?: Omit<RequestOptions, 'method' | 'json' | 'form'>) =>
    request<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, opts?: Omit<RequestOptions, 'method'>) =>
    request<T>(path, { ...opts, method: 'POST' }),
  patch: <T>(path: string, opts?: Omit<RequestOptions, 'method'>) =>
    request<T>(path, { ...opts, method: 'PATCH' }),
  delete: <T>(path: string, opts?: Omit<RequestOptions, 'method'>) =>
    request<T>(path, { ...opts, method: 'DELETE' }),
};
