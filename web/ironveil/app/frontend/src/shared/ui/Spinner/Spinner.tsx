import s from './Spinner.module.css';

export function Spinner({ size = 18, label = 'Загрузка' }: { size?: number; label?: string }) {
  return (
    <svg className={s.spinner} width={size} height={size} viewBox="0 0 24 24" role="status" aria-label={label}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
