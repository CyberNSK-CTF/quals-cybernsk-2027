import { serviceDisplayName, type PlatformMetrics, type ServiceStatus } from '../model/types';
import type { MetricsDTO, ServiceStatusDTO } from './dto';

const mapService = (dto: ServiceStatusDTO): ServiceStatus => ({
  name: dto.name,
  displayName: serviceDisplayName(dto.name),
  status: dto.status,
  startedAt: dto.started_at ? new Date(dto.started_at) : null,
  uptimeSeconds: dto.uptime_seconds ?? null,
});

export const mapMetrics = (dto: MetricsDTO): PlatformMetrics => {
  const services = dto.services.map(mapService);
  const up = services.filter((s) => s.status === 'up').length;
  return {
    generatedAt: new Date(dto.generated_at),
    services,
    availability: services.length ? (up / services.length) * 100 : 0,
    allOperational: services.length > 0 && up === services.length,
  };
};
