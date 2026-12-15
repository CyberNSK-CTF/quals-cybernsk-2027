import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { metricsRepository } from './api/repository';
import type { PlatformMetrics, ServiceState } from './model/types';

export const metricsKeys = { all: ['metrics'] as const };

export interface PollSample {
  at: number;
  services: Record<string, ServiceState> | null;
}

const MAX_SAMPLES = 120;
let samples: PollSample[] = [];
const listeners = new Set<() => void>();
const pushSample = (sample: PollSample) => {
  samples = [...samples.slice(-(MAX_SAMPLES - 1)), sample];
  listeners.forEach((l) => l());
};

async function fetchAndRecord(signal: AbortSignal): Promise<PlatformMetrics> {
  try {
    const data = await metricsRepository.get(signal);
    pushSample({ at: Date.now(), services: Object.fromEntries(data.services.map((sv) => [sv.name, sv.status])) });
    return data;
  } catch (err) {
    if (!signal.aborted) pushSample({ at: Date.now(), services: null });
    throw err;
  }
}

export function useServiceMetrics(refetchInterval = 30_000) {
  return useQuery({
    queryKey: metricsKeys.all,
    queryFn: ({ signal }) => fetchAndRecord(signal),
    refetchInterval,
    staleTime: 10_000,
    retry: 1,
  });
}

export function usePollHistory() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => samples,
  );
}

export function useLiveUptime(startedAt: Date | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  return startedAt ? Math.max(0, Math.floor((now - startedAt.getTime()) / 1000)) : null;
}
