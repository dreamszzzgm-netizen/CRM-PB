import React, { useEffect, useState } from 'react';
import type { ProjectStatus } from '../../types';
import { PROJECT_STATUS_META } from '../../lib/project-management';
import { PearlButton } from '@/components/ui/pearl-button';
import { AlertTriangle, X } from 'lucide-react';

interface ProjectStatusDialogProps {
  isOpen: boolean;
  status: Extract<ProjectStatus, 'paused' | 'cancelled'> | null;
  projectName?: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

export const ProjectStatusDialog: React.FC<ProjectStatusDialogProps> = ({
  isOpen,
  status,
  projectName,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setError('');
    }
  }, [isOpen, status]);

  if (!isOpen || !status) return null;

  const meta = PROJECT_STATUS_META[status];

  const handleConfirm = () => {
    if (!reason.trim()) {
      setError('Укажите причину — она сохранится в истории проекта');
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100">
                {status === 'paused' ? 'Приостановить проект' : 'Отменить проект'}
              </h3>
              <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                {projectName || 'Проект'} · {meta.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <label
            htmlFor="project-status-reason"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400"
          >
            Причина *
          </label>
          <textarea
            id="project-status-reason"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setError('');
            }}
            rows={4}
            autoFocus
            className="w-full px-3 py-2 text-[13px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 focus:border-[#0358A1] resize-y"
            placeholder={
              status === 'paused'
                ? 'Например: ожидание исходной документации от заказчика'
                : 'Например: заказчик расторг договор'
            }
          />
          {error && <div className="text-[11.5px] text-[#BA2138] dark:text-rose-400">{error}</div>}
          <p className="text-[11px] text-[#345064] dark:text-slate-500">
            Задачи и документы проекта сохраняются. Изменение статуса попадёт в журнал аудита.
          </p>
        </div>

        <div className="px-5 py-4 border-t border-[#DFE6ED] dark:border-slate-800 flex items-center justify-end gap-2">
          <PearlButton variant="secondary" size="md" onClick={onClose}>
            Отмена
          </PearlButton>
          <PearlButton
            variant={status === 'cancelled' ? 'danger' : 'amber'}
            size="md"
            onClick={handleConfirm}
          >
            {status === 'paused' ? 'Приостановить' : 'Отменить проект'}
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
