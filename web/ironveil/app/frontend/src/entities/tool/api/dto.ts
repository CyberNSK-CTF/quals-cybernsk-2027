import type { CheckStatus, ToolCategory, ToolIcon, ToolRun } from '../model/types';

export interface SecurityToolDTO {
  slug: string;
  name: string;
  description: string;
  category: ToolCategory;
  icon: ToolIcon;
  target_label: string;
  target_placeholder: string;
  runs_this_month: number;
  avg_duration_sec: number;
}

export interface ToolRunRequestDTO {
  target: string;
}

export interface ToolRunDTO {
  id: string;
  tool_slug: string;
  target: string;
  grade: ToolRun['grade'];
  checks: { label: string; status: CheckStatus; detail: string }[];
  duration_ms: number;
  finished_at: string;
}
