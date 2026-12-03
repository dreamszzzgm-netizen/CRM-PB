import React, { useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus } from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
} from '../../lib/checklist-templates';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { getTaskComments } from '../../lib/storage';
import { SubTaskChecklist } from './SubTaskChecklist';
import { PearlButton } from '../ui/pearl-button';
import {
  X,
  Building2,
  User as UserIcon,
  Calendar,
  Shield,
  Flag,
  Pencil,
  Printer,
  AlertTriangle,
  Clock,
  Paperclip,
  MessageSquare,
  FileText,
} from 'lucide-react';

interface TaskDetailPanelProps {
  task: Task;
  onClose: () => void;
  onOpenFullEdit: (taskId: string) => void;
}

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string }
> = {
  high: {
    label: 'Высокий',
    badgeClass:
      'bg-rose-50 text-[#BA2138] border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
  },
  medium: {
    label: 'Средний',
    badgeClass:
      'bg-amber-50 text-[#965510] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
  },
  low: {
    label: 'Низкий',
    badgeClass:
      'bg-emerald-50 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
  },
};

export const TaskDetailPanel: React.FC<TaskDetailPanelProps> = ({
  task,
  onClose,
  onOpenFullEdit,
}) => {
  const {
    organizations,
    users,
    currentUser,
    createOrUpdateTask,
    toggleChecklist,
    setAllTaskSubtasks,
    addTaskSubtask,
    updateTaskSubtask,
    deleteTaskSubtask,
    reorderTaskSubtask,
    appendTaskTemplateSubtasks,
    clearCompletedTaskSubtasks,
    addToast,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';
  const org = organizations.find((o) => o.id === task.organizationId);
  const assignee = users.find((u) => u.id === task.assigneeId);
  const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
  const commentsCount = getTaskComments(task.id).length;
  const attachmentsCount = task.attachments?.length || 0;
  const opoLabel = task.opoLinks?.[0]?.opoName || task.opoLinks?.[0]?.manualText;
  const priorityMeta = PRIORITY_META[task.priority] || PRIORITY_META.medium;
  const statusMeta = TASK_STATUS_META[task.status] || TASK_STATUS_META.new;

  const handleStatusChange = (nextStatus: TaskStatus) => {
    if (isReadOnly || task.status === nextStatus) return;
    createOrUpdateTask({
      ...task,
      status: nextStatus,
    });
  };

  const handlePriorityChange = (nextPriority: TaskPriority) => {
    if (isReadOnly || task.priority === nextPriority) return;
    createOrUpdateTask({
      ...task,
      priority: nextPriority,
    });
  };

  const runSubtaskAction = (fn: () => void) => {
    try {
      fn();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Не удалось обновить подзадачи',
        message: err instanceof Error ? err.message : 'Ошибка при сохранении',
      });
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4 bg-slate-950/55 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Top Header */}
        <div className="px-4 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-900 flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 border border-blue-200/80 dark:border-blue-800/50">
                {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
              </span>
              {task.expertiseNumber && (
                <span className="font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-200 border border-[#DFE6ED] dark:border-slate-700">
                  № {task.expertiseNumber}
                </span>
              )}
            </div>
            <h2
              id="task-detail-title"
              className="text-[15px] font-semibold leading-snug text-[#15324B] dark:text-slate-100 break-words"
            >
              {task.title}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => exportTaskPassportPDF(task, org)}
              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
              title="Печать карточки задачи"
              aria-label="Печать карточки задачи"
            >
              <Printer className="w-3.5 h-3.5 relative z-10" />
            </button>
            <button
              type="button"
              onClick={() => onOpenFullEdit(task.id)}
              className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px] gap-1"
              title="Открыть полную карточку задачи"
            >
              <Pencil className="w-3 h-3 relative z-10" />
              <span className="relative z-10 hidden sm:inline">Карточка</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
              title="Закрыть карточку задачи"
              aria-label="Закрыть карточку задачи"
            >
              <X className="w-3.5 h-3.5 relative z-10" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Status & Priority Quick Controls */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Статус
              </span>
              {task.status === 'cancelled' || isReadOnly ? (
                <div
                  className={`h-8 px-2.5 rounded-md border inline-flex items-center gap-1.5 text-xs font-medium w-full ${statusMeta.pillClass}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                  <span className="truncate">{statusMeta.label}</span>
                </div>
              ) : (
                <div
                  className={`h-8 px-2.5 rounded-md border flex items-center gap-1.5 ${statusMeta.pillClass}`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${statusMeta.dotClass}`} />
                  <select
                    value={task.status}
                    onChange={(e) => handleStatusChange(e.target.value as TaskStatus)}
                    aria-label="Статус задачи"
                    className="w-full h-full text-xs font-medium bg-transparent focus:outline-none cursor-pointer"
                  >
                    {TASK_WORKFLOW_STATUSES.map((st) => (
                      <option key={st} value={st} className="text-slate-900 bg-white">
                        {TASK_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <span className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Приоритет
              </span>
              {isReadOnly ? (
                <div
                  className={`h-8 px-2.5 rounded-md border inline-flex items-center gap-1.5 text-xs font-semibold w-full ${priorityMeta.badgeClass}`}
                >
                  <Flag className="w-3 h-3 shrink-0" />
                  <span>{priorityMeta.label}</span>
                </div>
              ) : (
                <div
                  className={`h-8 px-2.5 rounded-md border flex items-center gap-1.5 ${priorityMeta.badgeClass}`}
                >
                  <Flag className="w-3 h-3 shrink-0" />
                  <select
                    value={task.priority || 'medium'}
                    onChange={(e) => handlePriorityChange(e.target.value as TaskPriority)}
                    aria-label="Приоритет задачи"
                    className="w-full h-full text-xs font-semibold bg-transparent focus:outline-none cursor-pointer"
                  >
                    <option value="high" className="text-slate-900 bg-white">
                      Высокий
                    </option>
                    <option value="medium" className="text-slate-900 bg-white">
                      Средний
                    </option>
                    <option value="low" className="text-slate-900 bg-white">
                      Низкий
                    </option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Core Metadata */}
          <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900/50 p-3 space-y-2 text-xs">
            <div className="flex items-start gap-2">
              <Building2 className="w-3.5 h-3.5 text-[#345064]/70 dark:text-slate-400 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <span className="text-[#345064] dark:text-slate-400">Организация: </span>
                <span className="font-medium text-[#15324B] dark:text-slate-100">
                  {org?.name || '—'}
                </span>
              </div>
            </div>

            {opoLabel && (
              <div className="flex items-start gap-2">
                <Shield className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <span className="text-[#345064] dark:text-slate-400">ОПО: </span>
                  <span className="font-medium text-[#15324B] dark:text-slate-100">
                    {opoLabel}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#DFE6ED]/60 dark:border-slate-800">
              <div className="flex items-center gap-1.5 text-[#345064] dark:text-slate-300">
                <UserIcon className="w-3.5 h-3.5 text-[#345064]/70 shrink-0" />
                <span>{assignee?.fullName || 'Не назначен'}</span>
              </div>

              {task.deadline && (
                <div
                  title={urgency.tooltip || undefined}
                  className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                    urgency.state === 'overdue'
                      ? 'px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      : urgency.state === 'approaching'
                      ? 'px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                      : 'text-[#345064] dark:text-slate-300'
                  }`}
                >
                  {urgency.state === 'overdue' ? (
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                  ) : urgency.state === 'approaching' ? (
                    <Clock className="w-3 h-3 shrink-0" />
                  ) : (
                    <Calendar className="w-3 h-3 shrink-0" />
                  )}
                  <span>{new Date(task.deadline).toLocaleDateString('ru-RU')}</span>
                  {urgency.badgeText && (
                    <span className="text-[10px] font-bold">{urgency.badgeText}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sub-task & Checklist Management System */}
          <SubTaskChecklist
            items={task.checklist || []}
            taskType={task.taskType}
            users={users}
            isReadOnly={isReadOnly}
            compact
            onAdd={(input) => runSubtaskAction(() => addTaskSubtask(task.id, input))}
            onToggle={(itemId) => runSubtaskAction(() => toggleChecklist(task.id, itemId))}
            onUpdate={(itemId, patch) =>
              runSubtaskAction(() => updateTaskSubtask(task.id, itemId, patch))
            }
            onDelete={(itemId) => runSubtaskAction(() => deleteTaskSubtask(task.id, itemId))}
            onReorder={(itemId, dir) =>
              runSubtaskAction(() => reorderTaskSubtask(task.id, itemId, dir))
            }
            onToggleAll={(targetChecked) =>
              runSubtaskAction(() => setAllTaskSubtasks(task.id, targetChecked))
            }
            onAppendTemplate={() =>
              runSubtaskAction(() => appendTaskTemplateSubtasks(task.id))
            }
            onClearCompleted={() =>
              runSubtaskAction(() => clearCompletedTaskSubtasks(task.id))
            }
          />

          {/* Description */}
          {task.description && (
            <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-800/30 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#345064] dark:text-slate-300">
                <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
                <span>Описание</span>
              </div>
              <p className="text-xs leading-relaxed text-[#15324B] dark:text-slate-300 whitespace-pre-wrap">
                {task.description}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11.5px] text-[#345064] dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Paperclip className="w-3.5 h-3.5" />
              <span>{attachmentsCount}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{commentsCount}</span>
            </span>
          </div>

          <PearlButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onOpenFullEdit(task.id)}
            icon={<Pencil className="w-3.5 h-3.5" />}
          >
            {isReadOnly ? 'Открыть карточку' : 'Редактировать задачу'}
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
