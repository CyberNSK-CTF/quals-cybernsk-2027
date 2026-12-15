import { Bug, Database, Lock, Mail, Radar, ShieldCheck, type LucideProps } from 'lucide-react';
import type { ToolIcon as ToolIconKey } from '../model/types';

const ICONS = { lock: Lock, radar: Radar, shield: ShieldCheck, mail: Mail, database: Database, bug: Bug };

export function ToolIcon({ icon, ...props }: { icon: ToolIconKey } & LucideProps) {
  const Icon = ICONS[icon];
  return <Icon {...props} />;
}
