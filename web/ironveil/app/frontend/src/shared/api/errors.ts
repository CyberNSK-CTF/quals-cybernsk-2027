export class ApiError extends Error {
  readonly status: number;
  readonly details: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isForbidden() {
    return this.status === 403;
  }

  get isRateLimited() {
    return this.status === 429;
  }
}

export function extractDetail(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const detail = (body as { detail?: unknown }).detail ?? (body as { error?: unknown }).error;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === 'string' ? d : (d as { msg?: string })?.msg ?? ''))
      .filter(Boolean)
      .join('. ');
  }
  return fallback;
}

export function getErrorMessage(error: unknown, fallback = 'Что-то пошло не так'): string {
  if (error instanceof ApiError) {
    if (error.isRateLimited) return 'Слишком много запросов. Подождите пару секунд.';
    if (error.status >= 500) return 'Сервис временно недоступен. Попробуйте позже.';
    return error.message || fallback;
  }
  if (error instanceof TypeError) return 'Нет соединения с сервером';
  return fallback;
}
