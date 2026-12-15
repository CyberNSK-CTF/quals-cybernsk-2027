import { Server } from 'lucide-react';
import { ServiceStatusList } from '@/entities/metrics';
import { Card, CardHeader } from '@/shared/ui';

export function ServiceHealth() {
  return (
    <Card>
      <CardHeader icon={<Server />} title="Состояние платформы" description="Обновляется каждые 30 секунд" />
      <ServiceStatusList compact />
    </Card>
  );
}
