import { http } from '@/shared/api';
import { env } from '@/shared/config';
import type { SecurityTool, ToolRun } from '../model/types';
import type { SecurityToolDTO, ToolRunDTO, ToolRunRequestDTO } from './dto';
import { mockListTools, mockRunTool } from './mock';

const mapTool = (d: SecurityToolDTO): SecurityTool => ({
  slug: d.slug,
  name: d.name,
  description: d.description,
  category: d.category,
  icon: d.icon,
  targetLabel: d.target_label,
  targetPlaceholder: d.target_placeholder,
  runsThisMonth: d.runs_this_month,
  avgDurationSec: d.avg_duration_sec,
});

const mapRun = (d: ToolRunDTO): ToolRun => ({
  id: d.id,
  toolSlug: d.tool_slug,
  target: d.target,
  grade: d.grade,
  checks: d.checks,
  durationMs: d.duration_ms,
  finishedAt: d.finished_at,
});

export interface ToolRepository {
  list(signal?: AbortSignal): Promise<SecurityTool[]>;
  run(slug: string, target: string): Promise<ToolRun>;
}

const httpRepo: ToolRepository = {
  list: async (signal) => (await http.get<SecurityToolDTO[]>('/api/v1/tools', { signal })).map(mapTool),
  run: async (slug, target) =>
    mapRun(await http.post<ToolRunDTO>(`/api/v1/tools/${slug}/runs`, { json: { target } satisfies ToolRunRequestDTO })),
};

const mockRepo: ToolRepository = {
  list: async () => (await mockListTools()).map(mapTool),
  run: async (slug, target) => mapRun(await mockRunTool(slug, target)),
};

export const toolRepository = env.isMocked('tools') ? mockRepo : httpRepo;
