import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { PearlButton } from '@/components/ui/pearl-button';

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
  zIndexClass?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Подтвердить',
  cancelText = 'Отмена',
  isDestructive = false,
  zIndexClass = 'z-50',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in`}>
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl animate-in zoom-in-95 duration-150"
        role="dialog"
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`p-2.5 rounded-xl ${
                isDestructive
                  ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                  : 'bg-amber-100 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">{message}</p>

        <div className="flex items-center justify-end gap-2.5">
          <PearlButton variant="secondary" size="md" onClick={onCancel}>
            {cancelText}
          </PearlButton>
          <PearlButton
            variant={isDestructive ? 'danger' : 'primary'}
            size="md"
            onClick={onConfirm}
          >
            {confirmText}
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
