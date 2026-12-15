import { Spinner } from '../Spinner/Spinner';

export function PageFallback() {
  return (
    <div style={{ display: 'grid', placeItems: 'center', minHeight: '40vh', color: 'var(--text-subtle)' }}>
      <Spinner size={22} />
    </div>
  );
}
