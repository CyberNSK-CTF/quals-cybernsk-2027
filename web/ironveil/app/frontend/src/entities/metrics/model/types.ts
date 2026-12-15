export type ServiceState = 'up' | 'down';

export interface ServiceStatus {
  name: string;
  displayName: string;
  status: ServiceState;
  startedAt: Date | null;
  uptimeSeconds: number | null;
}

export interface PlatformMetrics {
  generatedAt: Date;
  services: ServiceStatus[];
  availability: number;
  allOperational: boolean;
}

const DISPLAY_NAMES: Record<string, string> = {
  user_service: 'Платформа и API',
  security_service: 'Сервис 2FA',
};

export const serviceDisplayName = (name: string) => DISPLAY_NAMES[name] ?? name;
