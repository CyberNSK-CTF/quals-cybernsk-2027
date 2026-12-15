export type ToolCategory = 'network' | 'web' | 'mail' | 'intel';
export type ToolIcon = 'lock' | 'radar' | 'shield' | 'mail' | 'database' | 'bug';

export interface SecurityTool {
  slug: string;
  name: string;
  description: string;
  category: ToolCategory;
  icon: ToolIcon;
  targetLabel: string;
  targetPlaceholder: string;
  runsThisMonth: number;
  avgDurationSec: number;
}

export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface ToolCheck {
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface ToolRun {
  id: string;
  toolSlug: string;
  target: string;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  checks: ToolCheck[];
  durationMs: number;
  finishedAt: string;
}

export const toolCategoryLabel: Record<ToolCategory, string> = {
  network: 'Сеть',
  web: 'Веб',
  mail: 'Почта',
  intel: 'Разведка',
};
