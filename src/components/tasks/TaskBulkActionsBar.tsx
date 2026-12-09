import React from 'react';
import { TaskStatus, User } from '../../types';
import { TASK_STATUS_META, TASK_WORKFLOW_STATUSES } from '../../lib/checklist-templates';
import { ArrowRightLeft, CheckSquare, Trash2, UserCheck } from 'lucide-react';

interface TaskBulkActionsBarProps {
  selectedCount: number;
  totalCount: number;
  users: User[];
  isReadOnly?: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onChangeStatus: (status: TaskStatus) => void;
  onChangeAssignee: (assigneeId: string) => void;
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
  onDeleteSelected,
}) => {
  if (isReadOnly || selectedCount === 0) return null;

  const canSelectAll = totalCount > selectedCount;

  return (
    <div
      role="region"
      aria-label="Массовые действия с выбранными задачами"
      className="bg-[#E8EFF3] dark:bg-slate-800/90 border border-[#0358A1]/25 dark:border-slate-700 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#15324B] dark:text-slate-100 tabular-nums">
          <CheckSquare className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <span>Выбрано: {selectedCount}</span>
        </span>

        {canSelectAll && (
          <button
            type="button"
            onClick={onSelectAll}
            className="text-[12.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40 rounded"
          >
            Выбрать все ({totalCount})
          </button>
        )}

        <button
          type="button"
          onClick={onClearSelection}
          className="text-[12.5px] font-medium text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40 rounded"
        >
          Снять выделение
        </button>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30">
          <ArrowRightLeft className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <select
            value=""
            aria-label="Пакетное изменение статуса"
            onChange={(e) => {
              const value = e.target.value as TaskStatus | '';
              if (value) onChangeStatus(value);
            }}
            className="text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 bg-transparent focus:outline-none cursor-pointer pr-1"
          >
            <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
              Изменить статус...
            </option>
            {BULK_STATUS_OPTIONS.map((status) => (
              <option
                key={status}
                value={status}
                className="text-[#15324B] dark:text-slate-100 bg-white dark:bg-slate-900"
              >
                {TASK_STATUS_META[status]?.label || status}
              </option>
            ))}
          </select>
        </label>

        <label className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 focus-within:ring-2 focus-within:ring-[#0358A1]/30">
          <UserCheck className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <select
            value=""
            aria-label="Пакетное назначение исполнителя"
            onChange={(e) => {
              const value = e.target.value;
              if (value) onChangeAssignee(value);
            }}
            className="text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 bg-transparent focus:outline-none cursor-pointer pr-1 max-w-[210px]"
          >
            <option value="" disabled className="text-slate-500 bg-white dark:bg-slate-900">
              Назначить исполнителя...
            </option>
            {users.map((user) => (
              <option
                key={user.id}
                value={user.id}
                className="text-[#15324B] dark:text-slate-100 bg-white dark:bg-slate-900"
              >
                {user.fullName}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onDeleteSelected}
          className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 text-[12.5px] font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#BA2138]/40"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>Удалить</span>
        </button>
      </div>
    </div>
  );
};
