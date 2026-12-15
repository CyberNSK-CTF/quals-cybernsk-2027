import { Badge } from '@/shared/ui';
import { auditStatusMeta, type AuditStatus } from '../model/types';

export function AuditStatusBadge({ status }: { status: AuditStatus }) {
  const meta = auditStatusMeta[status];
  return (
    <Badge tone={meta.tone} dot={status === 'in_progress'}>
      {meta.label}
    </Badge>
  );
}
