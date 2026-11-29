import React from 'react';
import { X, SlidersHorizontal } from 'lucide-react';
import { ConfigScope, SectionColumnsManager } from './SectionColumnsManager';
import { PearlButton } from '@/components/ui/pearl-button';

interface TableColumnsConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  scope: ConfigScope;
  title?: string;
}

export const TableColumnsConfigModal: React.FC<TableColumnsConfigModalProps> = ({
  isOpen,
  onClose,
  scope,
  title = 'Настройка столбцов и видимости по ролям',
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h2>
              <p className="text-[11px] text-slate-400">
                Изменения применяются мгновенно и сохраняются в настройках системы
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть окно настройки столбцов"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 bg-slate-50/50 dark:bg-slate-950/40">
          <SectionColumnsManager lockedScope={scope} compact />
        </div>

        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex justify-end bg-white dark:bg-slate-900">
          <PearlButton variant="dark" size="sm" onClick={onClose}>
            Готово
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
