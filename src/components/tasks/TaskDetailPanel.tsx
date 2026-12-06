import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus, User } from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
  WAITING_REASON_PRESETS,
} from '../../lib/checklist-templates';
import { getChecklistProgress } from '../../lib/task-progress';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { getTaskComments } from '../../lib/storage';
import { TaskChecklistsManager } from './TaskChecklistsManager';
import { AddReceivedDocumentModal } from './AddReceivedDocumentModal';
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
  MoreVertical,
  Copy,
  Hourglass,
  Archive,
  ArchiveRestore,
  Ban,
  RotateCcw,
  CheckCircle2,
  FolderKanban,
  UserCheck,
  FileCheck2,
  Database,
  Download,
  ExternalLink,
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
    projects,
    documents,
    hazardObjects,
    currentUser,
    createOrUpdateTask,
    cloneTask,
    setTaskArchived,
    setTaskWaiting,
    unlinkDocumentFromTask,
    openOrganizationDetail,
    openProjectDetail,
    toggleChecklist,
    setAllTaskSubtasks,
    addTaskChecklistGroup,
    renameTaskChecklistGroup,
    deleteTaskChecklistGroup,
    addTaskSubtask,
    updateTaskSubtask,
    deleteTaskSubtask,
    reorderTaskSubtask,
    appendTaskTemplateSubtasks,
    clearCompletedTaskSubtasks,
    addToast,
  } = useApp();

  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [isAddReceivedDocOpen, setIsAddReceivedDocOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const [inlineAction, setInlineAction] = useState<'none' | 'waiting' | 'deadline' | 'assignee'>('none');
  const [waitingDraftReason, setWaitingDraftReason] = useState(task.waitingReason || WAITING_REASON_PRESETS[1]);
  const [deadlineDraft, setDeadlineDraft] = useState(
    task.deadline ? task.deadline.split('T')[0] : ''
  );
  const [assigneeDraft, setAssigneeDraft] = useState(task.assigneeId || '');

  useEffect(() => {
    setWaitingDraftReason(task.waitingReason || WAITING_REASON_PRESETS[1]);
    setDeadlineDraft(task.deadline ? task.deadline.split('T')[0] : '');
    setAssigneeDraft(task.assigneeId || '');
    setInlineAction('none');
  }, [task.id, task.waitingReason, task.deadline, task.assigneeId]);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!actionsMenuRef.current?.contains(event.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [actionsMenuOpen]);

  const isReadOnly = currentUser.role === 'viewer';
  const org = organizations.find((o) => o.id === task.organizationId);
  const project = task.projectId ? projects.find((p) => p.id === task.projectId) : undefined;
  const author = users.find((u) => u.id === task.authorId);
  const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
  const commentsCount = getTaskComments(task.id).length;
  const linkedDocs = documents.filter((d) => (task.linkedDocumentIds || []).includes(d.id));
  const attachmentsCount = (task.attachments?.length || 0) + linkedDocs.length;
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
                {urgency.state === 'overdue' && (
                  <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-[#BA2138] dark:border-rose-800/60 dark:bg-rose-950/60 dark:text-rose-300">
                    <AlertTriangle className="h-3 w-3" />
                    <span>{urgency.badgeText || 'Просрочена'}</span>
                  </span>
                )}
                {task.isWaiting && (
                  <span className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10.5px] font-medium text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300">
                    <Hourglass className="h-3 w-3" />
                    <span>{task.waitingReason || 'Ожидаем документы от заказчика'}</span>
                  </span>
                )}
                {task.archived && (
                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <Archive className="h-3 w-3" />
                    <span>В архиве</span>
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
              {!isReadOnly && (
                <div ref={actionsMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setActionsMenuOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={actionsMenuOpen}
                    aria-label="Дополнительные действия"
                    title="Дополнительные действия"
                    className="pearl-btn pearl-btn-secondary h-7 w-7 rounded-md p-0"
                  >
                    <MoreVertical className="relative z-10 h-3.5 w-3.5" />
                  </button>

                  {actionsMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-[#DFE6ED] bg-white p-1.5 shadow-lg shadow-[#15324B]/15 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/50"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          const cloned = cloneTask(task.id);
                          if (cloned) {
                            onOpenFullEdit(cloned.id);
                          }
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Copy className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                        <span>Создать копию задачи</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          if (task.isWaiting) {
                            setTaskWaiting(task.id, false);
                          } else {
                            setInlineAction('waiting');
                          }
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Hourglass className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                        <span>{task.isWaiting ? 'Снять отметку ожидания' : 'Отметить ожидание'}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setInlineAction('deadline');
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Calendar className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                        <span>Перенести срок</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setInlineAction('assignee');
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                        <span>Изменить ответственного</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setIsAddReceivedDocOpen(true);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <FileCheck2 className="h-3.5 w-3.5 text-[#0E7354] dark:text-emerald-400" />
                        <span>Добавить полученный документ</span>
                      </button>

                      <div className="my-1 h-px bg-[#DFE6ED] dark:bg-slate-800" />

                      {task.status !== 'done' && task.status !== 'cancelled' ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            createOrUpdateTask({ ...task, status: 'done' });
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#0E7354] hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Завершить задачу</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            createOrUpdateTask({ ...task, status: 'in_progress' });
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#0358A1] hover:bg-[#F5F7FA] dark:text-sky-300 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Повторно открыть</span>
                        </button>
                      )}

                      {task.status !== 'cancelled' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            createOrUpdateTask({ ...task, status: 'cancelled' });
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#965510] hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>Отменить задачу</span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setTaskArchived(task.id, !task.archived);
                        }}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#345064] hover:bg-[#F5F7FA] dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {task.archived ? (
                          <>
                            <ArchiveRestore className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                            <span>Восстановить из архива</span>
                          </>
                        ) : (
                          <>
                            <Archive className="h-3.5 w-3.5 text-slate-500" />
                            <span>Архивировать задачу</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}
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

          {!isReadOnly && inlineAction !== 'none' && (
            <div className="mt-3 rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
              {inlineAction === 'waiting' && (
                <div className="space-y-2">
                  <div className="font-semibold text-[#15324B] dark:text-slate-100">
                    Причина ожидания от заказчика / согласования
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {WAITING_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setWaitingDraftReason(preset)}
                        className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] transition-colors ${
                          waitingDraftReason === preset
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-[#DFE6ED] bg-white text-[#345064] hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={waitingDraftReason}
                      onChange={(e) => setWaitingDraftReason(e.target.value)}
                      placeholder="Укажите причину ожидания..."
                      className="h-8 flex-1 min-w-[200px] rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => setInlineAction('none')}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton
                      type="button"
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        setTaskWaiting(task.id, true, waitingDraftReason);
                        setInlineAction('none');
                      }}
                    >
                      Сохранить
                    </PearlButton>
                  </div>
                </div>
              )}

              {inlineAction === 'deadline' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">Новый срок:</span>
                  <input
                    type="date"
                    value={deadlineDraft}
                    onChange={(e) => setDeadlineDraft(e.target.value)}
                    className="h-8 rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="ml-auto flex items-center gap-1.5">
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => setInlineAction('none')}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton
                      type="button"
                      variant="primary"
                      size="xs"
                      disabled={!deadlineDraft}
                      onClick={() => {
                        createOrUpdateTask({
                          ...task,
                          deadline: new Date(deadlineDraft).toISOString(),
                        });
                        setInlineAction('none');
                      }}
                    >
                      Перенести
                    </PearlButton>
                  </div>
                </div>
              )}

              {inlineAction === 'assignee' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">Ответственный:</span>
                  <select
                    value={assigneeDraft}
                    onChange={(e) => setAssigneeDraft(e.target.value)}
                    className="h-8 flex-1 min-w-[200px] rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                  <div className="ml-auto flex items-center gap-1.5">
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={() => setInlineAction('none')}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton
                      type="button"
                      variant="primary"
                      size="xs"
                      disabled={!assigneeDraft}
                      onClick={() => {
                        createOrUpdateTask({
                          ...task,
                          assigneeId: assigneeDraft,
                          headExecutorId: assigneeDraft,
                          assigneeIds: Array.from(new Set([assigneeDraft, ...(task.assigneeIds || [])])),
                        });
                        setInlineAction('none');
                      }}
                    >
                      Назначить
                    </PearlButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-[#F5F7FA]/50 p-4 dark:bg-slate-950/20 sm:p-5">
          <TaskChecklistsManager
            checklists={task.checklists}
            items={task.checklist || []}
            taskType={task.taskType}
            users={users}
            isReadOnly={isReadOnly}
            compact
            onAddChecklist={(input) =>
              runSubtaskAction(() => addTaskChecklistGroup(task.id, input))
            }
            onRenameChecklist={(groupId, title) =>
              runSubtaskAction(() => renameTaskChecklistGroup(task.id, groupId, title))
            }
            onDeleteChecklist={(groupId) =>
              runSubtaskAction(() => deleteTaskChecklistGroup(task.id, groupId))
            }
            onAddItem={(checklistId, input) =>
              runSubtaskAction(() => addTaskSubtask(task.id, { ...input, checklistId }))
            }
            onToggleItem={(itemId) => runSubtaskAction(() => toggleChecklist(task.id, itemId))}
            onUpdateItem={(itemId, patch) =>
              runSubtaskAction(() => updateTaskSubtask(task.id, itemId, patch))
            }
            onDeleteItem={(itemId) => runSubtaskAction(() => deleteTaskSubtask(task.id, itemId))}
            onReorderItem={(itemId, dir) =>
              runSubtaskAction(() => reorderTaskSubtask(task.id, itemId, dir))
            }
            onToggleAllItems={(targetChecked, checklistId) =>
              runSubtaskAction(() => setAllTaskSubtasks(task.id, targetChecked, checklistId))
            }
            onAppendTemplate={(checklistId) =>
              runSubtaskAction(() => appendTaskTemplateSubtasks(task.id, checklistId))
            }
            onClearCompleted={(checklistId) =>
              runSubtaskAction(() => clearCompletedTaskSubtasks(task.id, checklistId))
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

            {project && (
              <div className="flex items-start gap-2">
                <FolderKanban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0358A1] dark:text-sky-400" />
                <div className="min-w-0">
                  <span className="text-[#345064] dark:text-slate-400">Проект: </span>
                  <button
                    type="button"
                    onClick={() => {
                      openProjectDetail(project.id);
                      onClose();
                    }}
                    className="cursor-pointer font-medium text-[#0358A1] hover:underline dark:text-sky-400"
                  >
                    {project.number} · {project.name}
                  </button>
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

            <div className="grid grid-cols-1 gap-1.5 border-t border-[#DFE6ED]/70 pt-2 text-[11px] text-[#345064] dark:border-slate-800 dark:text-slate-400 sm:grid-cols-2">
              <div>
                <span>Постановщик: </span>
                <span className="font-medium text-[#15324B] dark:text-slate-200">
                  {author?.fullName || 'Система'}
                </span>
              </div>
              <div>
                <span>Создана: </span>
                <span className="font-medium tabular-nums text-[#15324B] dark:text-slate-200">
                  {new Date(task.createdAt).toLocaleDateString('ru-RU')}
                </span>
              </div>
              {task.status === 'done' && task.completedAt && (
                <div className="sm:col-span-2 text-[#0E7354] dark:text-emerald-300">
                  <span>Завершена: </span>
                  <span className="font-medium tabular-nums">
                    {new Date(task.completedAt).toLocaleString('ru-RU')}
                  </span>
                  {task.completedByName && <span> · {task.completedByName}</span>}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#DFE6ED] bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-400">
                <Database className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                <span>Полученные документы ({linkedDocs.length})</span>
              </div>
              {!isReadOnly && (
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => setIsAddReceivedDocOpen(true)}
                  icon={<FileCheck2 className="h-3.5 w-3.5 text-[#0E7354] dark:text-emerald-400" />}
                >
                  Добавить полученный документ
                </PearlButton>
              )}
            </div>

            {linkedDocs.length === 0 ? (
              <p className="text-xs text-[#345064]/80 dark:text-slate-400">
                Документы из централизованного реестра пока не связаны с задачей.
              </p>
            ) : (
              <div className="space-y-1.5">
                {linkedDocs.map((doc) => {
                  const docOpo = doc.hazardObjectId
                    ? hazardObjects.find((o) => o.id === doc.hazardObjectId)
                    : undefined;
                  return (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#DFE6ED]/80 bg-[#F5F7FA]/60 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#15324B] dark:text-slate-100">
                          {doc.docType}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#345064] dark:text-slate-400">
                          <span className="truncate">{doc.fileName}</span>
                          {docOpo && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-[#0358A1] dark:bg-blue-950/60 dark:text-sky-300">
                              ОПО: {docOpo.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {doc.fileDataUrl && (
                          <a
                            href={doc.fileDataUrl}
                            download={doc.fileName}
                            className="rounded p-1 text-[#345064] hover:bg-white hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                            title="Скачать файл"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            openOrganizationDetail(task.organizationId, 'documents');
                            onClose();
                          }}
                          className="cursor-pointer rounded p-1 text-[#345064] hover:bg-white hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                          title="Открыть в реестре документов организации"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => unlinkDocumentFromTask(task.id, doc.id)}
                            className="cursor-pointer rounded p-1 text-[#345064] hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40"
                            title="Отвязать от задачи (запись останется в реестре)"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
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

      <AddReceivedDocumentModal
        isOpen={isAddReceivedDocOpen}
        onClose={() => setIsAddReceivedDocOpen(false)}
        taskId={task.id}
        organizationId={task.organizationId}
        defaultOpoId={task.opoLinks?.find((l) => Boolean(l.opoId))?.opoId || ''}
        alreadyLinkedDocIds={task.linkedDocumentIds || []}
      />
    </div>
  );
};
