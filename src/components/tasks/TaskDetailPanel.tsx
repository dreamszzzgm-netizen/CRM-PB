import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus, User } from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
} from '../../lib/checklist-templates';
import { getChecklistProgress } from '../../lib/task-progress';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { getTaskComments } from '../../lib/storage';
import { SubTaskChecklist } from './SubTaskChecklist';
import { PearlButton } from '../ui/pearl-button';
import {
  X,
  Building2,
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
  Check,
  ChevronDown,
  ClipboardCheck,
  Users,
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

interface PillOption<T extends string> {
  value: T;
  label: string;
  className: string;
}

function PillSelect<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
}: {
  value: T;
  options: PillOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selected = options.find((option) => option.value === value) ?? options[0];

  if (disabled) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${selected.className}`}
      >
        {selected.label}
      </span>
    );
  }

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={() => {
          if (!open) {
            const rect = ref.current?.getBoundingClientRect();
            setOpenUp(Boolean(rect && rect.bottom > window.innerHeight - 240));
          }
          setOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${selected.className}`}
      >
        {selected.label}
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: openUp ? 4 : -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: openUp ? 4 : -4, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className={`absolute left-0 z-30 min-w-[160px] rounded-xl border border-[#DFE6ED] bg-white p-1 shadow-lg shadow-[#15324B]/10 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40 ${
              openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            }`}
          >
            {options.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[#345064] hover:bg-[#F5F7FA] dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span
                    className={`rounded-md border px-2 py-0.5 font-medium ${option.className}`}
                  >
                    {option.label}
                  </span>
                  {option.value === value && (
                    <Check className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                  )}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

const MemberChip: React.FC<{ user: User; isLead?: boolean }> = ({ user, isLead }) => {
  const initials = user.fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFE6ED] bg-white py-0.5 pl-0.5 pr-3 text-xs text-[#345064] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      {user.avatar ? (
        <img
          src={user.avatar}
          alt={user.fullName}
          className="h-6 w-6 rounded-full object-cover"
        />
      ) : (
        <span className="grid h-6 w-6 place-items-center rounded-full bg-[#E8EFF3] text-[10px] font-semibold text-[#0358A1] dark:bg-slate-800 dark:text-sky-300">
          {initials}
        </span>
      )}
      <span className="max-w-[160px] truncate">{user.fullName}</span>
      {isLead && (
        <span className="text-[9.5px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
          лид
        </span>
      )}
    </span>
  );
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
  const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
  const commentsCount = getTaskComments(task.id).length;
  const attachmentsCount = task.attachments?.length || 0;
  const opoLabel = task.opoLinks?.[0]?.opoName || task.opoLinks?.[0]?.manualText;
  const statusMeta = TASK_STATUS_META[task.status] || TASK_STATUS_META.new;
  const checklistProgress = getChecklistProgress(task.checklist);

  const memberIds = Array.from(
    new Set(
      [task.headExecutorId, ...(task.assigneeIds || []), task.assigneeId].filter(
        (id): id is string => Boolean(id)
      )
    )
  );
  const members = memberIds
    .map((id) => users.find((user) => user.id === id))
    .filter((user): user is User => Boolean(user));

  const priorityOptions: PillOption<TaskPriority>[] = (
    ['high', 'medium', 'low'] as TaskPriority[]
  ).map((priority) => ({
    value: priority,
    label: PRIORITY_META[priority].label,
    className: PRIORITY_META[priority].badgeClass,
  }));

  const statusOptions: PillOption<TaskStatus>[] = TASK_WORKFLOW_STATUSES.map((status) => ({
    value: status,
    label: TASK_STATUS_META[status].label,
    className: TASK_STATUS_META[status].pillClass,
  }));
  if (task.status === 'cancelled') {
    statusOptions.push({
      value: 'cancelled',
      label: statusMeta.label,
      className: statusMeta.pillClass,
    });
  }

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
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-2 backdrop-blur-xs animate-in fade-in sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-title"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[min(92vh,760px)] max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#DFE6ED] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_24px_64px_-32px_rgba(21,50,75,0.45)] animate-in zoom-in-95 duration-150 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/50"
      >
        <div className="border-b border-[#DFE6ED] bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-5">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] dark:border-slate-700 dark:bg-slate-800">
              <ClipboardCheck className="h-5 w-5 text-[#0358A1] dark:text-sky-400" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded border border-blue-200/80 bg-blue-50 px-2 py-0.5 text-[10.5px] font-medium text-[#0358A1] dark:border-blue-800/50 dark:bg-blue-950/60 dark:text-sky-300">
                  {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
                </span>
                {task.expertiseNumber && (
                  <span className="rounded border border-[#DFE6ED] bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#15324B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    № {task.expertiseNumber}
                  </span>
                )}
                {checklistProgress.total > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#DFE6ED] bg-[#F5F7FA] px-2 py-0.5 text-[10.5px] font-medium tabular-nums text-[#345064] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <Check className="h-3 w-3 text-[#0E7354]" />
                    {checklistProgress.completed}/{checklistProgress.total}
                  </span>
                )}
              </div>

              <h2
                id="task-detail-title"
                className="break-words text-[16px] font-semibold leading-snug text-[#15324B] dark:text-slate-100"
              >
                {task.title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => exportTaskPassportPDF(task, org)}
                className="pearl-btn pearl-btn-secondary h-7 w-7 rounded-md p-0"
                title="Печать карточки задачи"
                aria-label="Печать карточки задачи"
              >
                <Printer className="relative z-10 h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenFullEdit(task.id)}
                className="pearl-btn pearl-btn-secondary h-7 gap-1 rounded-md px-2 text-[11px]"
                title="Открыть полную карточку задачи"
              >
                <Pencil className="relative z-10 h-3 w-3" />
                <span className="relative z-10 hidden sm:inline">Карточка</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="pearl-btn pearl-btn-secondary h-7 w-7 rounded-md p-0"
                title="Закрыть карточку задачи"
                aria-label="Закрыть карточку задачи"
              >
                <X className="relative z-10 h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-[#F5F7FA]/50 p-4 dark:bg-slate-950/20 sm:p-5">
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#DFE6ED] bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-400">
                <Flag className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                Приоритет
              </div>
              <PillSelect
                value={task.priority || 'medium'}
                options={priorityOptions}
                onChange={handlePriorityChange}
                disabled={isReadOnly}
                ariaLabel="Приоритет задачи"
              />
            </div>

            <div className="rounded-xl border border-[#DFE6ED] bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-400">
                <Check className="h-3.5 w-3.5 text-[#0E7354]" />
                Статус
              </div>
              <PillSelect
                value={task.status}
                options={statusOptions}
                onChange={handleStatusChange}
                disabled={isReadOnly || task.status === 'cancelled'}
                ariaLabel="Статус задачи"
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#DFE6ED] bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-400">
              <Users className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
              Команда
            </div>
            {members.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {members.map((member) => (
                  <MemberChip
                    key={member.id}
                    user={member}
                    isLead={member.id === task.headExecutorId}
                  />
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#345064]/75 dark:text-slate-400">
                Исполнители не назначены
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-[#DFE6ED] bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#345064]/70 dark:text-slate-400" />
              <div className="min-w-0">
                <span className="text-[#345064] dark:text-slate-400">Организация: </span>
                <span className="font-medium text-[#15324B] dark:text-slate-100">
                  {org?.name || '—'}
                </span>
              </div>
            </div>

            {opoLabel && (
              <div className="flex items-start gap-2">
                <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0358A1] dark:text-sky-400" />
                <div className="min-w-0">
                  <span className="text-[#345064] dark:text-slate-400">ОПО: </span>
                  <span className="font-medium text-[#15324B] dark:text-slate-100">
                    {opoLabel}
                  </span>
                </div>
              </div>
            )}

            {task.deadline && (
              <div className="flex items-start gap-2">
                <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#345064]/70 dark:text-slate-400" />
                <div className="min-w-0">
                  <span className="text-[#345064] dark:text-slate-400">Срок: </span>
                  <span
                    title={urgency.tooltip || undefined}
                    className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                      urgency.state === 'overdue'
                        ? 'rounded bg-rose-100 px-1.5 py-0.5 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        : urgency.state === 'approaching'
                        ? 'rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'text-[#15324B] dark:text-slate-200'
                    }`}
                  >
                    {urgency.state === 'overdue' ? (
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                    ) : urgency.state === 'approaching' ? (
                      <Clock className="h-3 w-3 shrink-0" />
                    ) : (
                      <Calendar className="h-3 w-3 shrink-0" />
                    )}
                    <span>{new Date(task.deadline).toLocaleDateString('ru-RU')}</span>
                    {urgency.badgeText && (
                      <span className="text-[10px] font-bold">{urgency.badgeText}</span>
                    )}
                  </span>
                </div>
              </div>
            )}
          </div>

          {task.description && (
            <div className="space-y-1 rounded-xl border border-[#DFE6ED] bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#345064] dark:text-slate-300">
                <FileText className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                <span>Описание</span>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#15324B] dark:text-slate-300">
                {task.description}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#DFE6ED] bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-5">
          <div className="flex items-center gap-3 text-[11.5px] text-[#345064] dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" />
              <span>{attachmentsCount}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{commentsCount}</span>
            </span>
          </div>

          <PearlButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onOpenFullEdit(task.id)}
            icon={<Pencil className="h-3.5 w-3.5" />}
          >
            {isReadOnly ? 'Открыть карточку' : 'Редактировать задачу'}
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
