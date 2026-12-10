import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Columns3,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  X,
} from 'lucide-react';
import { PearlButton } from '@/components/ui/pearl-button';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type {
  ExpertiseExportColumnsMode,
  ExpertiseExportFormat,
  ExpertiseExportScope,
} from '../../lib/export-xls';

export interface ExpertiseExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialScope?: ExpertiseExportScope;
  initialFormat?: ExpertiseExportFormat;
  initialColumnsMode?: ExpertiseExportColumnsMode;
  filteredCount: number;
  selectedCount: number;
  totalCount: number;
  ownCount: number;
  mergedCount: number;
  importedCount: number;
  filterSummary?: string;
  onConfirmExport: (options: {
    scope: ExpertiseExportScope;
    format: ExpertiseExportFormat;
    columnsMode: ExpertiseExportColumnsMode;
  }) => void;
}

export const ExpertiseExportModal: React.FC<ExpertiseExportModalProps> = ({
  isOpen,
  onClose,
  initialScope = 'filtered',
  initialFormat = 'xlsx',
  initialColumnsMode = 'visible',
  filteredCount,
  selectedCount,
  totalCount,
  ownCount,
  mergedCount,
  importedCount,
  filterSummary,
  onConfirmExport,
}) => {
  const { containerRef } = useDialogA11y<HTMLDivElement>({ isOpen, onClose });

  const [scope, setScope] = useState<ExpertiseExportScope>(initialScope);
  const [format, setFormat] = useState<ExpertiseExportFormat>(initialFormat);
  const [columnsMode, setColumnsMode] = useState<ExpertiseExportColumnsMode>(initialColumnsMode);

  useEffect(() => {
    if (!isOpen) return;
    if (initialScope === 'selected' && selectedCount === 0) {
      setScope('filtered');
    } else {
      setScope(initialScope);
    }
    setFormat(initialFormat);
    setColumnsMode(initialColumnsMode);
  }, [isOpen, initialScope, initialFormat, initialColumnsMode, selectedCount]);

  if (!isOpen) return null;

  const targetCount =
    scope === 'selected'
      ? selectedCount
      : scope === 'all'
      ? totalCount
      : filteredCount;

  const canExport = targetCount > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canExport) return;
    onConfirmExport({ scope, format, columnsMode });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expertise-export-modal-title"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-xl overflow-hidden focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="expertise-export-modal-title"
                className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100 leading-tight"
              >
                Экспорт реестра экспертиз ПБ
              </h2>
              <p className="text-[12px] text-[#345064] dark:text-slate-400 mt-0.5">
                Выберите отфильтрованные, отмеченные или все записи, формат и столбцы
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно экспорта"
            className="p-1.5 rounded-md text-[#345064] hover:text-[#15324B] dark:text-slate-400 dark:hover:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* 1. Scope selection */}
          <fieldset className="space-y-2">
            <legend className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-200 mb-1">
              1. Выборка экспертиз
            </legend>

            <label
              className={`flex items-start justify-between gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                scope === 'filtered'
                  ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                  : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="radio"
                  name="expertise-export-scope"
                  value="filtered"
                  checked={scope === 'filtered'}
                  onChange={() => setScope('filtered')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#15324B] dark:text-slate-100">
                    <Filter className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    <span>Текущий отфильтрованный список</span>
                  </div>
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5 truncate">
                    {filterSummary || 'С учётом выбранной вкладки, статуса, поиска и сортировки'}
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 shrink-0">
                {filteredCount}
              </span>
            </label>

            <label
              className={`flex items-start justify-between gap-3 p-3 rounded-lg border transition-colors ${
                selectedCount === 0
                  ? 'opacity-55 cursor-not-allowed border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-900/40'
                  : scope === 'selected'
                  ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60 cursor-pointer'
                  : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40 cursor-pointer'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="radio"
                  name="expertise-export-scope"
                  value="selected"
                  disabled={selectedCount === 0}
                  checked={scope === 'selected'}
                  onChange={() => setScope('selected')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#15324B] dark:text-slate-100">
                    <CheckSquare className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    <span>Только выбранные строки</span>
                  </div>
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                    {selectedCount > 0
                      ? 'Отмеченные флажками экспертизы и выписки в таблице'
                      : 'Отметьте нужные строки чекбоксами в таблице, чтобы выгрузить только их'}
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 shrink-0">
                {selectedCount}
              </span>
            </label>

            <label
              className={`flex items-start justify-between gap-3 p-3 rounded-lg border transition-colors cursor-pointer ${
                scope === 'all'
                  ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                  : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="radio"
                  name="expertise-export-scope"
                  value="all"
                  checked={scope === 'all'}
                  onChange={() => setScope('all')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#15324B] dark:text-slate-100">
                    <Database className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400 shrink-0" />
                    <span>Весь реестр экспертиз</span>
                  </div>
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5 tabular-nums">
                    Своих: {ownCount} · Склеено: {mergedCount} · Импорт: {importedCount}
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 shrink-0">
                {totalCount}
              </span>
            </label>
          </fieldset>

          {/* 2. Format selection */}
          <fieldset className="space-y-2">
            <legend className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-200 mb-1">
              2. Формат файла
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                  format === 'xlsx'
                    ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                    : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="expertise-export-format"
                  value="xlsx"
                  checked={format === 'xlsx'}
                  onChange={() => setFormat('xlsx')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#15324B] dark:text-slate-100">
                    <FileSpreadsheet className="w-4 h-4 text-[#0E7354] shrink-0" />
                    <span>Excel (.xlsx)</span>
                  </div>
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                    Автофильтр, ширина и лист «Сводка»
                  </p>
                </div>
              </label>

              <label
                className={`p-3 rounded-lg border transition-colors cursor-pointer flex items-start gap-2.5 ${
                  format === 'csv'
                    ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                    : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="expertise-export-format"
                  value="csv"
                  checked={format === 'csv'}
                  onChange={() => setFormat('csv')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#15324B] dark:text-slate-100">
                    <FileText className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    <span>CSV (.csv)</span>
                  </div>
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                    UTF-8 BOM (разделитель «;»)
                  </p>
                </div>
              </label>
            </div>
          </fieldset>

          {/* 3. Columns mode */}
          <fieldset className="space-y-2">
            <legend className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-200 mb-1">
              3. Состав столбцов
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex items-start gap-2 ${
                  columnsMode === 'visible'
                    ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                    : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="expertise-export-columns"
                  value="visible"
                  checked={columnsMode === 'visible'}
                  onChange={() => setColumnsMode('visible')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[12.5px] font-medium text-[#15324B] dark:text-slate-100">
                    <Columns3 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    <span>Видимые столбцы</span>
                  </div>
                  <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                    Как настроено сейчас в таблице
                  </div>
                </div>
              </label>

              <label
                className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex items-start gap-2 ${
                  columnsMode === 'full'
                    ? 'border-[#0358A1] bg-[#E8EFF3]/50 dark:bg-sky-950/25 dark:border-sky-500/60'
                    : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  type="radio"
                  name="expertise-export-columns"
                  value="full"
                  checked={columnsMode === 'full'}
                  onChange={() => setColumnsMode('full')}
                  className="mt-0.5 w-4 h-4 text-[#0358A1] border-[#DFE6ED] focus:ring-[#0358A1] cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[#15324B] dark:text-slate-100">
                    Полные реквизиты
                  </div>
                  <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                    Все 25 полей CRM, ОПО и РТН
                  </div>
                </div>
              </label>
            </div>
          </fieldset>

          {/* Footer */}
          <div className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="text-[12px] text-[#345064] dark:text-slate-400 tabular-nums">
              {canExport ? (
                <>
                  К выгрузке:{' '}
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">
                    {targetCount}
                  </span>{' '}
                  зап. ({format === 'xlsx' ? '.xlsx' : '.csv'})
                </>
              ) : (
                <span className="text-[#BA2138] dark:text-rose-400 font-medium">
                  В выбранной области нет записей
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <PearlButton type="button" variant="secondary" size="sm" onClick={onClose}>
                Отмена
              </PearlButton>
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                disabled={!canExport}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                Скачать {format === 'xlsx' ? 'Excel' : 'CSV'}
              </PearlButton>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
