import { motion } from 'framer-motion';
import { LogoMark } from '@/shared/ui';

export function BootScreen() {
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }} role="status" aria-label="Загрузка">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: [0.4, 1, 0.4], scale: 1 }}
        transition={{ opacity: { duration: 1.6, repeat: Infinity, ease: 'easeInOut' }, scale: { duration: 0.4 } }}
      >
        <LogoMark size={44} />
      </motion.div>
    </div>
  );
}
