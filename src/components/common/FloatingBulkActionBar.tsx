import React from 'react';
import { CheckSquare, X } from 'lucide-react';

export interface FloatingBulkActionBarProps {
  selectedCount: number;
  totalFilteredCount?: number;
  ariaLabel: string;
  summaryHint?: string;
  onSelectAllFiltered?: () => void;
  onClearSelection?: () => void;
  children: React.ReactNode;
}

export const FloatingBulkActionBar: React.FC<FloatingBulkActionBarProps> = ({
  selectedCount,
  totalFilteredCount,
  ariaLabel,
  summaryHint,
  onSelectAllFiltered,
  onClearSelection,
  children,
}) => {
  if (selectedCount <= 0) return null;

  const canSelectAllFiltered =
    typeof totalFilteredCount === 'number' &&
    totalFilteredCount > selectedCount &&
    Boolean(onSelectAllFiltered);

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      aria-live="polite"
      className="fixed bottom-4 sm:bottom-6 inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-40 sm:w-max sm:max-w-[calc(100vw-2rem)] transition-all duration-200 motion-reduce:transition-none"
    >
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-[#CBD5E1] dark:border-slate-700 rounded-2xl shadow-[0_18px_40px_-12px_rgba(15,23,42,0.25)] dark:shadow-[0_20px_44px_-12px_rgba(0,0,0,0.68)] px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
        {/* Selection counter & reset controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="inline-flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] dark:bg-sky-950/60 text-[#1D4ED8] dark:text-sky-300 inline-flex items-center justify-center shrink-0">
              <CheckSquare className="w-4 h-4" aria-hidden />
            </span>
            <span className="text-[13px] font-semibold text-[#0F172A] dark:text-slate-100 tabular-nums whitespace-nowrap">
              Выбрано: {selectedCount}
            </span>
          </div>

          {summaryHint && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {summaryHint}
            </span>
          )}

          {canSelectAllFiltered && (
            <button
              type="button"
              onClick={onSelectAllFiltered}
              className="min-h-[40px] px-2 rounded-lg text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#EFF6FF] dark:hover:bg-slate-800 cursor-pointer tabular-nums whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40"
            >
              Выбрать все ({totalFilteredCount})
            </button>
          )}

          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Сбросить выбор"
              title="Сбросить выбор"
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40"
            >
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden />
              <span>Сбросить</span>
            </button>
          )}
        </div>

        <div
          className="hidden sm:block h-6 w-px bg-[#E2E8F0] dark:bg-slate-700 shrink-0"
          aria-hidden="true"
        />

        {/* Bulk action buttons */}
        <div className="flex items-center gap-2 flex-wrap">{children}</div>
      </div>
    </div>
  );
};
