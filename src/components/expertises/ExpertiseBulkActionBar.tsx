import React, { useState } from 'react';
import type { ExpertiseStatusVerdict } from '../../types';
import { EXPERTISE_STATUS_OPTIONS } from '../../lib/expertise-draft';
import {
  ArrowRightLeft,
  ChevronDown,
  FileSpreadsheet,
  FileText,
  Mail,
  Trash2,
} from 'lucide-react';

export interface ExpertiseBulkActionBarProps {
  selectedCount: number;
  totalFilteredCount?: number;
  ownExpertiseCount: number;
  importedRecordCount: number;
  isReadOnly: boolean;
  onExportSelected: (format: 'xlsx' | 'csv') => void;
  onChangeStatus?: (status: ExpertiseStatusVerdict) => void;
  onComposeEmailForSingle?: () => void;
  onDeleteSelected?: () => void;
  onSelectAllFiltered?: () => void;
  onClearSelection?: () => void;
}

export const ExpertiseBulkActionBar: React.FC<ExpertiseBulkActionBarProps> = ({
  selectedCount,
  totalFilteredCount,
  ownExpertiseCount,
  importedRecordCount,
  isReadOnly,
  onExportSelected,
  onChangeStatus,
  onComposeEmailForSingle,
  onDeleteSelected,
  onSelectAllFiltered,
  onClearSelection,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  if (selectedCount === 0) return null;

  const canSelectAllFiltered =
    typeof totalFilteredCount === 'number' &&
    totalFilteredCount > selectedCount &&
    Boolean(onSelectAllFiltered);

  const canChangeStatus = !isReadOnly && Boolean(onChangeStatus) && ownExpertiseCount > 0;
  const canDelete = !isReadOnly && Boolean(onDeleteSelected);

  return (
    <div
      role="region"
      aria-label="Массовые действия с выбранными экспертизами"
      className="bg-[#E8EFF3] dark:bg-slate-800/90 border-b border-[#0358A1]/25 dark:border-slate-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 tabular-nums">
          Выбрано: {selectedCount}
        </span>

        {ownExpertiseCount > 0 && importedRecordCount > 0 && (
          <span className="text-[11.5px] text-[#345064] dark:text-slate-300 tabular-nums">
            Своих: {ownExpertiseCount} · Импорт: {importedRecordCount}
          </span>
        )}

        {canSelectAllFiltered && (
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="text-[12.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0"
          >
            Выбрать все ({totalFilteredCount})
          </button>
        )}

        {onClearSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-[12.5px] font-medium text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            Снять выделение
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => onExportSelected('xlsx')}
          className="h-8 px-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Экспортировать выбранные в Excel (.xlsx)"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" aria-hidden />
          <span>Excel</span>
        </button>

        <button
          type="button"
          onClick={() => onExportSelected('csv')}
          className="h-8 px-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Экспортировать выбранные в CSV (.csv)"
        >
          <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <span>CSV</span>
        </button>

        {canChangeStatus && (
          <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30">
            <ArrowRightLeft className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
            <select
              value=""
              aria-label="Пакетное изменение статуса экспертиз"
              onChange={(e) => {
                const value = e.target.value as ExpertiseStatusVerdict | '';
                if (value) onChangeStatus?.(value);
              }}
              className="text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 bg-transparent focus:outline-none cursor-pointer pr-1"
            >
              <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
                Изменить статус...
              </option>
              {EXPERTISE_STATUS_OPTIONS.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  className="text-[#15324B] dark:text-slate-100 bg-white dark:bg-slate-900"
                >
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {canDelete && (
          <button
            type="button"
            onClick={onDeleteSelected}
            className="h-8 px-3 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 text-[12.5px] font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
            <span>Удалить</span>
          </button>
        )}

        {/* Unified Bulk Action Menu Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            className="h-8 px-2.5 rounded-md bg-[#0358A1] hover:bg-[#024785] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Действия</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`}
              aria-hidden
            />
          </button>

          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setIsMenuOpen(false)} />
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-64 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-lg py-1 z-30 text-left"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onExportSelected('xlsx');
                  }}
                  className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" aria-hidden />
                  <span>Экспорт в Excel (.xlsx) — {selectedCount}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onExportSelected('csv');
                  }}
                  className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
                  <span>Экспорт в CSV (.csv) — {selectedCount}</span>
                </button>

                {ownExpertiseCount === 1 && onComposeEmailForSingle && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onComposeEmailForSingle();
                    }}
                    className="w-full px-3 py-2 text-xs text-[#0358A1] dark:text-sky-400 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    <span>Подготовить письмо клиенту</span>
                  </button>
                )}

                {canChangeStatus && (
                  <>
                    <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                    <div className="px-3 py-1 text-[11px] font-medium text-[#345064] dark:text-slate-400">
                      Статус экспертизы ({ownExpertiseCount})
                    </div>
                    {EXPERTISE_STATUS_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMenuOpen(false);
                          onChangeStatus?.(option.value);
                        }}
                        className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <ArrowRightLeft className="w-3 h-3 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
                        <span>{option.label}</span>
                      </button>
                    ))}
                  </>
                )}

                {canDelete && (
                  <>
                    <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onDeleteSelected?.();
                      }}
                      className="w-full px-3 py-2 text-xs text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
                      <span>Удалить выбранные ({selectedCount})</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
