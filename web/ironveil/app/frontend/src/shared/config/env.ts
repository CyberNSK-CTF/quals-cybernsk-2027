export type DataDomain =
  | 'dashboard'
  | 'audits'
  | 'findings'
  | 'tools'
  | 'activity'
  | 'adminStats'
  | 'adminAudits';

const DEFAULT_MOCKS = 'dashboard,audits,findings,tools,activity,adminStats,adminAudits';

const mocked = new Set(
  (import.meta.env.VITE_MOCK_DOMAINS ?? DEFAULT_MOCKS)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);

const DEFAULT_API_BASE = 'http://localhost:8080/api/v1';

export const env = {
  apiBase: (import.meta.env.VITE_API_BASE ?? DEFAULT_API_BASE).replace(/\/$/, ''),
  isDev: import.meta.env.DEV,
  isMocked: (domain: DataDomain) => mocked.has(domain),
} as const;
