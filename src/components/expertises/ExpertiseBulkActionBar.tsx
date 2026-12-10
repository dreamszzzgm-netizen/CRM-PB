import React, { useState } from 'react';
import type { ExpertiseStatusVerdict } from '../../types';
import { EXPERTISE_STATUS_OPTIONS } from '../../lib/expertise-draft';
import { FloatingBulkActionBar } from '../common/FloatingBulkActionBar';
import {
  ArrowRightLeft,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  Mail,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from 'lucide-react';

export interface ExpertiseBulkActionBarProps {
  selectedCount: number;
  totalFilteredCount?: number;
  ownExpertiseCount: number;
  importedRecordCount: number;
  isReadOnly: boolean;
  onExportSelected: (format: 'xlsx' | 'csv') => void;
  onOpenExportModal?: () => void;
  onChangeStatus?: (status: ExpertiseStatusVerdict) => void;
  onComposeEmail?: () => void;
  onSyncOrganizations?: () => void;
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
  onOpenExportModal,
  onChangeStatus,
  onComposeEmail,
  onSyncOrganizations,
  onDeleteSelected,
  onSelectAllFiltered,
  onClearSelection,
}) => {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  if (selectedCount === 0) return null;

  const canChangeStatus = !isReadOnly && Boolean(onChangeStatus) && ownExpertiseCount > 0;
  const canSyncOrgs = !isReadOnly && Boolean(onSyncOrganizations) && importedRecordCount > 0;
  const canDelete = !isReadOnly && Boolean(onDeleteSelected);
  const summaryHint =
    ownExpertiseCount > 0 && importedRecordCount > 0
      ? `Своих: ${ownExpertiseCount} · Импорт: ${importedRecordCount}`
      : undefined;

  return (
    <FloatingBulkActionBar
      selectedCount={selectedCount}
      totalFilteredCount={totalFilteredCount}
      ariaLabel="Массовые действия с выбранными экспертизами"
      summaryHint={summaryHint}
      onSelectAllFiltered={onSelectAllFiltered}
      onClearSelection={onClearSelection}
    >
      {/* Export dropdown (opens upward) */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsExportMenuOpen((prev) => !prev)}
          aria-expanded={isExportMenuOpen}
          aria-haspopup="menu"
          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40"
        >
          <Download className="w-3.5 h-3.5 text-[#0E7354] dark:text-emerald-400 shrink-0" aria-hidden />
          <span>Экспорт</span>
          <ChevronUp
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              isExportMenuOpen ? 'rotate-180' : ''
            }`}
            aria-hidden
          />
        </button>

        {isExportMenuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setIsExportMenuOpen(false)} />
            <div
              role="menu"
              aria-label="Формат экспорта выбранных экспертиз"
              className="absolute bottom-full left-0 mb-2 w-56 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30 text-left"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  onExportSelected('xlsx');
                }}
                className="w-full px-3.5 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" aria-hidden />
                <span>Excel (.xlsx) — {selectedCount}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  onExportSelected('csv');
                }}
                className="w-full px-3.5 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
                <span>CSV (.csv) — {selectedCount}</span>
              </button>
              {onOpenExportModal && (
                <>
                  <div className="my-1 border-t border-[#E2E8F0] dark:border-slate-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      onOpenExportModal();
                    }}
                    className="w-full px-3.5 py-2 text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    <span>Настроить экспорт...</span>
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* Send emails */}
      {onComposeEmail && (
        <button
          type="button"
          onClick={onComposeEmail}
          className="h-10 px-3.5 rounded-xl bg-[#0358A1] hover:bg-[#024785] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/50"
        >
          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>{selectedCount > 1 ? 'Отправить письма' : 'Отправить письмо'}</span>
        </button>
      )}

      {/* Status bulk update */}
      {canChangeStatus && (
        <label className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30 shrink-0">
          <ArrowRightLeft className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <select
            value=""
            aria-label="Пакетное изменение статуса экспертиз"
            onChange={(e) => {
              const value = e.target.value as ExpertiseStatusVerdict | '';
              if (value) onChangeStatus?.(value);
            }}
            className="text-xs font-medium text-[#0F172A] dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer pr-1"
          >
            <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
              Статус...
            </option>
            {EXPERTISE_STATUS_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
                className="text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-900"
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Fill organizations from imported ZEPB */}
      {canSyncOrgs && (
        <button
          type="button"
          onClick={onSyncOrganizations}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-[#0358A1]/30 dark:border-sky-800/70 text-xs font-medium text-[#0358A1] dark:text-sky-300 hover:bg-[#E8EFF3]/70 dark:hover:bg-sky-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40"
        >
          <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>Заполнить организации</span>
        </button>
      )}

      {/* Delete selected */}
      {canDelete && (
        <button
          type="button"
          onClick={onDeleteSelected}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>Удалить</span>
        </button>
      )}
    </FloatingBulkActionBar>
  );
};
