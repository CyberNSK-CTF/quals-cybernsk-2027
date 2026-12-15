export interface PlatformOverviewDTO {
  active_clients: number;
  active_clients_delta: number;
  active_audits: number;
  mrr: number;
  mrr_delta: number;
  incidents_24h: number;
  avg_security_score: number;
  pipeline: { scheduled: number; in_progress: number; review: number; completed: number };
}

export interface GrowthDTO {
  range: '7d' | '30d' | '90d';
  points: { date: string; signups: number; active_users: number }[];
}
