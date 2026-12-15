import { Badge } from '@/shared/ui';
import { findingStatusMeta, severityMeta, type FindingStatus, type Severity } from '../model/types';

export function SeverityBadge({ severity }: { severity: Severity }) {
  const meta = severityMeta[severity];
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  );
}

export function FindingStatusBadge({ status }: { status: FindingStatus }) {
  const meta = findingStatusMeta[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}
