import React from 'react';
import { TaskStatus, User } from '../../types';
import { TASK_STATUS_META, TASK_WORKFLOW_STATUSES } from '../../lib/checklist-templates';
import { FloatingBulkActionBar } from '../common/FloatingBulkActionBar';
import { ArrowRightLeft, Mail, Trash2, UserCheck } from 'lucide-react';

interface TaskBulkActionsBarProps {
  selectedCount: number;
  totalCount: number;
  users: User[];
  isReadOnly?: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onChangeStatus: (status: TaskStatus) => void;
  onChangeAssignee: (assigneeId: string) => void;
  onComposeEmail?: () => void;
  onDeleteSelected: () => void;
}

const BULK_STATUS_OPTIONS: TaskStatus[] = [...TASK_WORKFLOW_STATUSES, 'cancelled'];

export const TaskBulkActionsBar: React.FC<TaskBulkActionsBarProps> = ({
  selectedCount,
  totalCount,
  users,
  isReadOnly = false,
  onSelectAll,
  onClearSelection,
  onChangeStatus,
  onChangeAssignee,
  onComposeEmail,
  onDeleteSelected,
}) => {
  if (isReadOnly || selectedCount === 0) return null;

  return (
    <FloatingBulkActionBar
      selectedCount={selectedCount}
      totalFilteredCount={totalCount}
      ariaLabel="Массовые действия с выбранными задачами"
      onSelectAllFiltered={onSelectAll}
      onClearSelection={onClearSelection}
    >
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

      <label className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30 shrink-0">
        <ArrowRightLeft className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
        <select
          value=""
          aria-label="Пакетное изменение статуса"
          onChange={(e) => {
            const value = e.target.value as TaskStatus | '';
            if (value) onChangeStatus(value);
          }}
          className="text-xs font-medium text-[#0F172A] dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer pr-1"
        >
          <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
            Статус...
          </option>
          {BULK_STATUS_OPTIONS.map((status) => (
            <option
              key={status}
              value={status}
              className="text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-900"
            >
              {TASK_STATUS_META[status]?.label || status}
            </option>
          ))}
        </select>
      </label>

      <label className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30 shrink-0">
        <UserCheck className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
        <select
          value=""
          aria-label="Пакетное назначение исполнителя"
          onChange={(e) => {
            const value = e.target.value;
            if (value) onChangeAssignee(value);
          }}
          className="text-xs font-medium text-[#0F172A] dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer pr-1 max-w-[200px]"
        >
          <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
            Исполнитель...
          </option>
          {users.map((user) => (
            <option
              key={user.id}
              value={user.id}
              className="text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-900"
            >
              {user.fullName}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={onDeleteSelected}
        className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
        <span>Удалить</span>
      </button>
    </FloatingBulkActionBar>
  );
};
