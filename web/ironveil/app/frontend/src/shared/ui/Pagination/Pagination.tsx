import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '@/shared/lib';
import { IconButton } from '../Button/IconButton';
import s from './Pagination.module.css';

interface PaginationProps {
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, pageCount, total, pageSize, onChange }: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav className={s.root} aria-label="Пагинация">
      <span className={s.info}>
        <span className="tabular">
          {formatNumber(from)}–{formatNumber(to)}
        </span>{' '}
        из <span className="tabular">{formatNumber(total)}</span>
      </span>
      <div className={s.controls}>
        <IconButton
          label="Предыдущая страница"
          icon={<ChevronLeft />}
          size="sm"
          variant="surface"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        />
        <span className={s.page}>
          <span className="tabular">{page}</span> / <span className="tabular">{pageCount}</span>
        </span>
        <IconButton
          label="Следующая страница"
          icon={<ChevronRight />}
          size="sm"
          variant="surface"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
        />
      </div>
    </nav>
  );
}
