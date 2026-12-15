import { http } from '@/shared/api';
import type { PlatformMetrics } from '../model/types';
import type { MetricsDTO } from './dto';
import { mapMetrics } from './mapper';

export const metricsRepository = {
  async get(signal?: AbortSignal): Promise<PlatformMetrics> {
    return mapMetrics(await http.get<MetricsDTO>('/api/v1/metrics', { signal, anonymous: true }));
  },
};
