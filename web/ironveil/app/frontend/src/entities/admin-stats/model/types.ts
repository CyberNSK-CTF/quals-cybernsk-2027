export interface PlatformOverview {
  activeClients: number;
  activeClientsDelta: number;
  activeAudits: number;
  mrr: number;
  mrrDelta: number;
  incidents24h: number;
  avgSecurityScore: number;
  pipeline: { scheduled: number; inProgress: number; review: number; completed: number };
}

export interface GrowthPoint {
  date: string;
  signups: number;
  activeUsers: number;
}
