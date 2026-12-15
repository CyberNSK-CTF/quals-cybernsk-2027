import { motion } from 'framer-motion';
import { Clock, Play, Repeat } from 'lucide-react';
import { useState } from 'react';
import { RunToolModal } from '@/features/run-tool';
import { ToolIcon, toolCategoryLabel, useTools, type SecurityTool } from '@/entities/tool';
import { useDocumentTitle } from '@/shared/hooks';
import { fadeUp, stagger } from '@/shared/motion';
import { Badge, Button, Card, PageHeader, Skeleton } from '@/shared/ui';
import s from './Pages.module.css';

export default function ToolsPage() {
  useDocumentTitle('Инструменты');
  const { data, isPending } = useTools();
  const [active, setActive] = useState<SecurityTool | null>(null);

  return (
    <>
      <PageHeader title="Инструменты" description="Экспресс-проверки, которые можно запустить самостоятельно. Результат — за секунды." />
      {isPending ? (
        <div className={s.toolsGrid}>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={220} radius={16} />
          ))}
        </div>
      ) : (
        <motion.div className={s.toolsGrid} variants={stagger(0.05)} initial="hidden" animate="show">
          {data?.map((tool) => (
            <motion.div key={tool.slug} variants={fadeUp}>
              <Card spotlight className={s.tool}>
                <div className={s.toolHead}>
                  <span className={s.toolIcon}>
                    <ToolIcon icon={tool.icon} size={20} />
                  </span>
                  <Badge>{toolCategoryLabel[tool.category]}</Badge>
                </div>
                <h3 className={s.toolName}>{tool.name}</h3>
                <p className={s.toolText}>{tool.description}</p>
                <div className={s.toolMeta}>
                  <span>
                    <Repeat size={12} /> {tool.runsThisMonth} запусков
                  </span>
                  <span>
                    <Clock size={12} /> ~{tool.avgDurationSec} с
                  </span>
                </div>
                <Button variant="secondary" leftIcon={<Play />} onClick={() => setActive(tool)} fullWidth>
                  Запустить
                </Button>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}
      <RunToolModal tool={active} onClose={() => setActive(null)} />
    </>
  );
}
