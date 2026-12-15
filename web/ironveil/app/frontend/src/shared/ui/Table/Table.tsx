import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib';
import { ease } from '@/shared/motion';
import { Skeleton } from '../Skeleton/Skeleton';
import s from './Table.module.css';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  width?: string;
  align?: 'left' | 'right' | 'center';
  hideOnMobile?: boolean;
}

interface TableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  skeletonRows?: number;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  caption?: string;
  dense?: boolean;
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  loading,
  skeletonRows = 6,
  empty,
  onRowClick,
  caption,
  dense,
}: TableProps<T>) {
  const showSkeleton = loading && !rows?.length;

  return (
    <div className={s.wrap}>
      <table className={cn(s.table, dense && s.dense)}>
        {caption && <caption className="visually-hidden">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                style={{ width: c.width, textAlign: c.align }}
                className={cn(c.hideOnMobile && s.hideMobile)}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn(loading && rows?.length && s.refetching)}>
          {showSkeleton &&
            Array.from({ length: skeletonRows }, (_, i) => (
              <tr key={`sk-${i}`}>
                {columns.map((c) => (
                  <td key={c.key} className={cn(c.hideOnMobile && s.hideMobile)}>
                    <Skeleton height={14} width={`${50 + ((i * 17 + c.key.length * 7) % 45)}%`} />
                  </td>
                ))}
              </tr>
            ))}
          {!showSkeleton &&
            rows?.map((row, i) => (
              <motion.tr
                key={rowKey(row)}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(i * 0.03, 0.3), ease: ease.outQuart }}
                className={cn(onRowClick && s.clickable)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                tabIndex={onRowClick ? 0 : undefined}
                onKeyDown={
                  onRowClick
                    ? (e) => {
                        if (e.key === 'Enter') onRowClick(row);
                      }
                    : undefined
                }
              >
                {columns.map((c) => (
                  <td key={c.key} style={{ textAlign: c.align }} className={cn(c.hideOnMobile && s.hideMobile)}>
                    {c.render(row)}
                  </td>
                ))}
              </motion.tr>
            ))}
        </tbody>
      </table>
      {!loading && rows && rows.length === 0 && <div className={s.empty}>{empty}</div>}
    </div>
  );
}
