export interface ServiceStatusDTO {
  name: string;
  status: 'up' | 'down';
  started_at: string | null;
  uptime_seconds: number | null;
}

export interface MetricsDTO {
  generated_at: string;
  services: ServiceStatusDTO[];
}
