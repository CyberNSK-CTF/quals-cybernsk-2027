import { ArrowLeft } from 'lucide-react';
import { motion } from 'framer-motion';
import { paths } from '@/shared/config';
import { useDocumentTitle } from '@/shared/hooks';
import { ease } from '@/shared/motion';
import { Button, Logo } from '@/shared/ui';

export default function NotFoundPage() {
  useDocumentTitle('Страница не найдена');
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
      <div style={{ position: 'absolute', top: 16, left: 24 }}>
        <Logo />
      </div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: ease.outExpo }}>
        <p style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(6rem, 20vw, 11rem)', fontWeight: 800, lineHeight: 1, letterSpacing: '-0.06em' }}>
          404
        </p>
        <h1 style={{ fontSize: 'var(--text-2xl)', marginTop: 8 }}>Здесь ничего нет</h1>
        <p style={{ color: 'var(--text-muted)', marginTop: 8, marginBottom: 28 }}>Страница удалена или никогда не существовала.</p>
        <Button to={paths.home} variant="secondary" leftIcon={<ArrowLeft />}>
          На главную
        </Button>
      </motion.div>
    </main>
  );
}
