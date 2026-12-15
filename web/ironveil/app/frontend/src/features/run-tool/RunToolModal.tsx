import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CircleAlert, Play, RotateCcw, XCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ToolIcon, useRunTool, type CheckStatus, type SecurityTool } from '@/entities/tool';
import { getErrorMessage } from '@/shared/api';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Button, Input, Modal } from '@/shared/ui';
import s from './RunToolModal.module.css';

const CHECK_ICON: Record<CheckStatus, typeof CheckCircle2> = { pass: CheckCircle2, warn: CircleAlert, fail: XCircle };

const SCAN_LINES = ['Резолвинг цели…', 'Установка соединения…', 'Сбор данных…', 'Сопоставление с базой правил…', 'Формирование отчёта…'];

function ScanProgress() {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setLine((l) => Math.min(l + 1, SCAN_LINES.length - 1)), 450);
    return () => clearInterval(t);
  }, []);
  return (
    <div className={s.scan} role="status">
      <div className={s.scanBar}>
        <span />
      </div>
      <ul className={s.scanLog}>
        {SCAN_LINES.slice(0, line + 1).map((l, i) => (
          <motion.li key={l} initial={{ opacity: 0, x: -6 }} animate={{ opacity: i === line ? 1 : 0.45, x: 0 }}>
            <span className={s.prompt}>›</span> {l}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

export function RunToolModal({ tool, onClose }: { tool: SecurityTool | null; onClose: () => void }) {
  const [target, setTarget] = useState('');
  const [error, setError] = useState<string | null>(null);
  const run = useRunTool();

  useEffect(() => {
    if (tool) {
      setTarget('');
      setError(null);
      run.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool?.slug]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!tool) return;
    if (!target.trim()) {
      setError(`Укажите: ${tool.targetLabel.toLowerCase()}`);
      return;
    }
    setError(null);
    run.mutate({ slug: tool.slug, target: target.trim() });
  };

  const result = run.data;

  return (
    <Modal
      open={!!tool}
      onClose={onClose}
      size="md"
      title={
        tool && (
          <span className={s.title}>
            <span className={s.titleIcon}>
              <ToolIcon icon={tool.icon} size={18} />
            </span>
            {tool.name}
          </span>
        )
      }
      description={tool?.description}
    >
      {tool && (
        <form className={s.form} onSubmit={submit}>
          <div className={s.inputRow}>
            <Input
              label={tool.targetLabel}
              placeholder={tool.targetPlaceholder}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              error={error}
              disabled={run.isPending}
              autoFocus
              className={s.grow}
            />
            <Button type="submit" loading={run.isPending} leftIcon={result ? <RotateCcw /> : <Play />} className={s.runBtn}>
              {result ? 'Повторить' : 'Запустить'}
            </Button>
          </div>

          <AnimatePresence mode="wait">
            {run.isPending && (
              <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ScanProgress />
              </motion.div>
            )}
            {run.isError && (
              <motion.p key="err" className={s.error} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {getErrorMessage(run.error, 'Не удалось выполнить проверку')}
              </motion.p>
            )}
            {result && !run.isPending && (
              <motion.div
                key="result"
                className={s.result}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: ease.outQuart } }}
              >
                <div className={s.resultHead}>
                  <motion.div
                    className={cn(s.grade, s[`grade${result.grade.replace('+', 'plus')}`])}
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 22, delay: 0.1 }}
                  >
                    {result.grade}
                  </motion.div>
                  <div>
                    <p className={s.resultTarget}>{result.target}</p>
                    <p className={s.resultMeta}>
                      {result.checks.filter((c) => c.status === 'fail').length} проблем ·{' '}
                      {result.checks.filter((c) => c.status === 'warn').length} предупреждений · {(result.durationMs / 1000).toFixed(1)} с
                    </p>
                  </div>
                </div>
                <ul className={s.checks}>
                  {result.checks.map((c, i) => {
                    const Icon = CHECK_ICON[c.status];
                    return (
                      <motion.li
                        key={c.label}
                        className={s.check}
                        data-status={c.status}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.15 + i * 0.05, duration: 0.3, ease: ease.outQuart }}
                      >
                        <Icon size={16} className={s.checkIcon} />
                        <span className={s.checkLabel}>{c.label}</span>
                        <span className={s.checkDetail}>{c.detail}</span>
                      </motion.li>
                    );
                  })}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      )}
    </Modal>
  );
}
