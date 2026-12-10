import React from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TableSkeletonStatus = 'loading' | 'error';

export interface TableSkeletonRowsProps {
  rows?: number;
  columns: number;
  status?: TableSkeletonStatus;
  className?: string;
  cellClassName?: string;
}

const SKELETON_WIDTHS = ['92%', '74%', '58%', '86%', '48%', '68%', '82%', '54%'];

export const TableSkeletonRows: React.FC<TableSkeletonRowsProps> = ({
  rows = 5,
  columns,
  status = 'loading',
  className,
  cellClassName,
}) => (
  <>
    {Array.from({ length: rows }).map((_, rowIndex) => (
      <tr
        key={rowIndex}
        aria-hidden="true"
        className={cn(
          'table-skeleton-row',
          status === 'error' && 'table-skeleton-row--error',
          className
        )}
      >
        {Array.from({ length: columns }).map((__, columnIndex) => (
          <td key={columnIndex} className={cn('px-3 py-3 align-middle', cellClassName)}>
            <span
              className="table-skeleton-bar"
              style={{
                width: SKELETON_WIDTHS[(rowIndex + columnIndex) % SKELETON_WIDTHS.length],
              }}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export interface TableSkeletonProps {
  columns?: number;
  rows?: number;
  status?: TableSkeletonStatus;
  title?: string;
  description?: string;
  errorMessage?: string;
  onRetry?: () => void;
  className?: string;
}

export const TableSkeleton: React.FC<TableSkeletonProps> = ({
  columns = 4,
  rows = 6,
  status = 'loading',
  title,
  description,
  errorMessage,
  onRetry,
  className,
}) => {
  const isError = status === 'error';
  const resolvedTitle = title ?? (isError ? 'Не удалось загрузить данные' : 'Загрузка данных');
  const resolvedDescription =
    errorMessage ??
    description ??
    (isError ? 'Повторите запрос или обновите страницу.' : 'Подготавливаем строки таблицы…');

  return (
    <div
      className={cn(
        'table-skeleton bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden',
        isError && 'table-skeleton--error border-rose-200 dark:border-rose-900',
        className
      )}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      aria-busy={!isError}
    >
      <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className={cn(
              'mt-1.5 w-2 h-2 rounded-full shrink-0',
              isError ? 'bg-[#BA2138] dark:bg-rose-400' : 'bg-[#0358A1] dark:bg-sky-400 animate-pulse'
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100">
              {resolvedTitle}
            </div>
            <div className="mt-0.5 text-[11.5px] text-[#345064] dark:text-slate-400">
              {resolvedDescription}
            </div>
          </div>
        </div>
        {isError && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 shrink-0 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Повторить
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse" aria-hidden="true">
          <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
            <TableSkeletonRows rows={rows} columns={columns} status={status} />
          </tbody>
        </table>
      </div>
      {isError && (
        <span className="sr-only">
          <AlertCircle className="w-3 h-3" aria-hidden="true" /> Ошибка загрузки данных
        </span>
      )}
    </div>
  );
};
