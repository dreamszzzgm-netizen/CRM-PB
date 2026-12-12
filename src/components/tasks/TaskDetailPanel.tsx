import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskAttachment, TaskComment, TaskPriority, TaskStatus, User } from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
  WAITING_REASON_PRESETS,
  getDisplayTaskDescription,
  shouldShowTaskTypeKicker,
} from '../../lib/checklist-templates';
import { getChecklistProgress } from '../../lib/task-progress';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { getTaskNotificationRecipients } from '../../lib/task-comments';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import {
  getTaskComments,
  addTaskComment,
  updateTaskComment,
  deleteTaskComment,
} from '../../lib/storage';
import { TaskChecklistsManager } from './TaskChecklistsManager';
import { AddReceivedDocumentModal } from './AddReceivedDocumentModal';
import { TaskCommentsSection } from './TaskCommentsSection';
import { PearlButton } from '../ui/pearl-button';
import {
  X,
  Calendar,
  Flag,
  Pencil,
  Printer,
  AlertTriangle,
  Clock,
  Check,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Copy,
  Hourglass,
  Archive,
  ArchiveRestore,
  Ban,
  RotateCcw,
  CheckCircle2,
  UserCheck,
  FileCheck2,
  Download,
  ExternalLink,
  Plus,
} from 'lucide-react';

interface TaskDetailPanelProps {
  task: Task;
  onClose: () => void;
  onOpenFullEdit: (taskId: string) => void;
}

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; toneClass: string }
> = {
  high: {
    label: 'Высокий',
    toneClass:
      'border-rose-200/90 bg-rose-50/70 text-[#BA2138] hover:bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/35 dark:text-rose-300',
  },
  medium: {
    label: 'Средний',
    toneClass:
      'border-amber-200/90 bg-amber-50/70 text-[#965510] hover:bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-300',
  },
  low: {
    label: 'Низкий',
    toneClass:
      'border-emerald-200/90 bg-emerald-50/70 text-[#0E7354] hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:text-emerald-300',
  },
};

interface InlineSelectOption<T extends string> {
  value: T;
  label: string;
  className: string;
}

function InlineSelect<T extends string>({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  prefixIcon,
}: {
  value: T;
  options: InlineSelectOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  ariaLabel: string;
  prefixIcon?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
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
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium ${selected.className}`}
      >
        {prefixIcon}
        <span>{selected.label}</span>
      </span>
    );
  }

  return (
    <div ref={ref} className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${selected.className}`}
      >
        {prefixIcon}
        <span>{selected.label}</span>
        <ChevronDown className={`h-3 w-3 opacity-75 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={ariaLabel}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute left-0 top-full z-40 mt-1.5 min-w-[172px] rounded-xl border border-[#DFE6ED] bg-white p-1 shadow-lg shadow-[#15324B]/12 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/50"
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
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span className="font-medium">{option.label}</span>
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

const MemberRow: React.FC<{ user: User; isLead?: boolean }> = ({ user, isLead }) => {
  const initials = user.fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

  return (
    <div className="flex items-center justify-between gap-2 py-1 text-[13px]">
      <div className="flex min-w-0 items-center gap-2.5">
        {user.avatar ? (
          <img
            src={user.avatar}
            alt={user.fullName}
            className="h-7 w-7 shrink-0 rounded-full object-cover"
          />
        ) : (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#E8EFF3] text-[11px] font-semibold text-[#0358A1] dark:bg-slate-800 dark:text-sky-300">
            {initials}
          </span>
        )}
        <span className="truncate font-medium text-[#15324B] dark:text-slate-200">
          {user.fullName}
        </span>
      </div>
      {isLead && (
        <span className="shrink-0 text-xs font-medium text-[#0358A1] dark:text-sky-400">
          лид
        </span>
      )}
    </div>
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

  const prefersReducedMotion = useReducedMotion();
  const isReadOnly = currentUser.role === 'viewer';
  const org = organizations.find((o) => o.id === task.organizationId);
  const project = task.projectId ? projects.find((p) => p.id === task.projectId) : undefined;
  const author = users.find((u) => u.id === task.authorId);
  const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
  const linkedDocs = documents.filter((d) => (task.linkedDocumentIds || []).includes(d.id));
  const opoLabel = task.opoLinks?.[0]?.opoName || task.opoLinks?.[0]?.manualText;
  const statusMeta = TASK_STATUS_META[task.status] || TASK_STATUS_META.new;
  const checklistProgress = getChecklistProgress(task.checklist);
  const checklistGroupsCount =
    task.checklists && task.checklists.length > 0
      ? task.checklists.length
      : checklistProgress.total > 0
      ? 1
      : 0;

  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [isAddReceivedDocOpen, setIsAddReceivedDocOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement>(null);
  const [inlineAction, setInlineAction] = useState<'none' | 'waiting' | 'deadline' | 'assignee'>('none');
  const [waitingDraftReason, setWaitingDraftReason] = useState(
    task.waitingReason || WAITING_REASON_PRESETS[1]
  );
  const [deadlineDraft, setDeadlineDraft] = useState(
    task.deadline ? task.deadline.split('T')[0] : ''
  );
  const [assigneeDraft, setAssigneeDraft] = useState(task.assigneeId || '');

  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [showChecklists, setShowChecklists] = useState(false);
  const [showDocuments, setShowDocuments] = useState(
    () => linkedDocs.length >= 1 && linkedDocs.length <= 3
  );
  const [showMetaDetails, setShowMetaDetails] = useState(false);

  const [comments, setComments] = useState<TaskComment[]>(() => getTaskComments(task.id));

  useEffect(() => {
    setWaitingDraftReason(task.waitingReason || WAITING_REASON_PRESETS[1]);
    setDeadlineDraft(task.deadline ? task.deadline.split('T')[0] : '');
    setAssigneeDraft(task.assigneeId || '');
    setInlineAction('none');
  }, [task.waitingReason, task.deadline, task.assigneeId]);

  useEffect(() => {
    setIsDescriptionExpanded(false);
    setShowChecklists(false);
    setShowMetaDetails(false);
    setComments(getTaskComments(task.id));
    const docsCount = (task.linkedDocumentIds || []).length;
    setShowDocuments(docsCount >= 1 && docsCount <= 3);
  }, [task.id]);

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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

  const priorityOptions: InlineSelectOption<TaskPriority>[] = (
    ['high', 'medium', 'low'] as TaskPriority[]
  ).map((priority) => ({
    value: priority,
    label: PRIORITY_META[priority].label,
    className: PRIORITY_META[priority].toneClass,
  }));

  const statusOptions: InlineSelectOption<TaskStatus>[] = TASK_WORKFLOW_STATUSES.map((status) => ({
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

  const handleAddComment = (
    text: string,
    mentions: string[],
    options: { attachments: TaskAttachment[]; notifyUsers: boolean }
  ) => {
    if ((!text.trim() && options.attachments.length === 0) || isReadOnly) return;
    try {
      const comm = addTaskComment(task.id, text.trim(), mentions, options);
      setComments((prev) => [...prev, comm]);

      const { mentionIds, participantIds } = getTaskNotificationRecipients(
        task,
        currentUser.id,
        mentions,
        options.notifyUsers
      );
      const notifiedIds = [...mentionIds, ...participantIds];
      if (notifiedIds.length > 0) {
        const names = notifiedIds
          .map((id) => users.find((u) => u.id === id)?.fullName)
          .filter(Boolean)
          .join(', ');
        addToast({
          type: 'info',
          title: 'Уведомления направлены',
          message: names || `Отправлено сотрудникам: ${notifiedIds.length}`,
        });
      } else if (options.notifyUsers) {
        addToast({
          type: 'warning',
          title: 'Уведомления не отправлены',
          message: 'Нет других участников задачи — отметьте сотрудника через @.',
        });
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Не удалось добавить комментарий',
        message: err instanceof Error ? err.message : 'Ошибка сохранения',
      });
    }
  };

  const handleSaveEditComment = (
    commentId: string,
    text: string,
    mentions: string[],
    attachments: TaskAttachment[]
  ) => {
    if ((!text.trim() && attachments.length === 0) || isReadOnly) return;
    try {
      const prevComment = comments.find((c) => c.id === commentId);
      const prevMentions = new Set(prevComment?.mentions || []);
      const updated = updateTaskComment(commentId, text.trim(), mentions, { attachments });
      if (updated) {
        setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
        const addedMentionIds = (updated.mentions || []).filter(
          (id) => id !== currentUser.id && !prevMentions.has(id)
        );
        if (addedMentionIds.length > 0) {
          const names = addedMentionIds
            .map((id) => users.find((u) => u.id === id)?.fullName)
            .filter(Boolean)
            .join(', ');
          addToast({
            type: 'info',
            title: 'Уведомление об упоминании направлено',
            message: names || `Отправлено сотрудникам: ${addedMentionIds.length}`,
          });
        }
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Не удалось обновить комментарий',
        message: err instanceof Error ? err.message : 'Ошибка сохранения',
      });
    }
  };

  const handleDeleteComment = (commentId: string) => {
    try {
      if (deleteTaskComment(commentId)) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      }
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Не удалось удалить комментарий',
        message: err instanceof Error ? err.message : 'Ошибка удаления',
      });
    }
  };

  const descriptionText = getDisplayTaskDescription(task);
  const showTypeKicker = shouldShowTaskTypeKicker(task);
  const isLongDescription =
    descriptionText.length > 260 || descriptionText.split('\n').length > 4;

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
        className="flex h-full sm:h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-none sm:rounded-2xl border border-[#DFE6ED] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_24px_64px_-32px_rgba(21,50,75,0.45)] animate-in zoom-in-95 duration-150 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/50"
      >
        {/* Top Header + Single-Line Control Strip */}
        <div className="shrink-0 border-b border-[#DFE6ED] bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1 space-y-1">
              {(showTypeKicker || task.expertiseNumber || task.archived) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#345064] dark:text-slate-400">
                  {showTypeKicker && (
                    <span className="font-medium text-[#0358A1] dark:text-sky-400">
                      {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
                    </span>
                  )}
                  {task.expertiseNumber && (
                    <>
                      {showTypeKicker && (
                        <span aria-hidden="true" className="text-[#DFE6ED] dark:text-slate-700">·</span>
                      )}
                      <span className="font-mono font-medium tabular-nums text-[#15324B] dark:text-slate-200">
                        № {task.expertiseNumber}
                      </span>
                    </>
                  )}
                  {task.archived && (
                    <>
                      {(showTypeKicker || task.expertiseNumber) && (
                        <span aria-hidden="true" className="text-[#DFE6ED] dark:text-slate-700">·</span>
                      )}
                      <span className="font-medium text-slate-600 dark:text-slate-300">
                        В архиве
                      </span>
                    </>
                  )}
                </div>
              )}

              <h2
                id="task-detail-title"
                style={{ textWrap: 'balance' }}
                className="break-words text-[20px] font-semibold leading-snug text-[#15324B] dark:text-slate-100"
              >
                {task.title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <PearlButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => onOpenFullEdit(task.id)}
                icon={<Pencil className="h-3.5 w-3.5" />}
                title="Открыть полную карточку задачи"
              >
                <span className="hidden sm:inline">
                  {isReadOnly ? 'Полная карточка' : 'Редактировать'}
                </span>
              </PearlButton>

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
                        exportTaskPassportPDF(task, org);
                      }}
                      className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
                      <span>Печать карточки (PDF)</span>
                    </button>

                    {!isReadOnly && (
                      <>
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
                          <span>
                            {task.isWaiting ? 'Снять отметку ожидания' : 'Отметить ожидание'}
                          </span>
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
                      </>
                    )}
                  </div>
                )}
              </div>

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

          {/* Single-Line Overview Strip: Status, Priority, Deadline */}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[#DFE6ED]/75 pt-3 dark:border-slate-800">
            <InlineSelect
              value={task.status}
              options={statusOptions}
              onChange={handleStatusChange}
              disabled={isReadOnly || task.status === 'cancelled'}
              ariaLabel="Статус задачи"
            />

            <InlineSelect
              value={task.priority || 'medium'}
              options={priorityOptions}
              onChange={handlePriorityChange}
              disabled={isReadOnly}
              ariaLabel="Приоритет задачи"
              prefixIcon={<Flag className="h-3 w-3 shrink-0" />}
            />

            <span aria-hidden="true" className="hidden h-4 w-px bg-[#DFE6ED] dark:bg-slate-800 sm:inline-block" />

            {task.deadline ? (
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() =>
                  setInlineAction((prev) => (prev === 'deadline' ? 'none' : 'deadline'))
                }
                title={urgency.tooltip || (isReadOnly ? undefined : 'Нажмите, чтобы перенести срок')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-medium tabular-nums transition-colors ${
                  isReadOnly ? 'cursor-default' : 'cursor-pointer'
                } ${
                  urgency.state === 'overdue'
                    ? 'bg-rose-50 text-[#BA2138] hover:bg-rose-100/70 dark:bg-rose-950/50 dark:text-rose-300'
                    : urgency.state === 'approaching'
                    ? 'bg-amber-50 text-[#965510] hover:bg-amber-100/70 dark:bg-amber-950/50 dark:text-amber-300'
                    : 'text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {urgency.state === 'overdue' ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                ) : urgency.state === 'approaching' ? (
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#345064] dark:text-slate-400" />
                )}
                <span>{new Date(task.deadline).toLocaleDateString('ru-RU')}</span>
                {urgency.badgeText && (
                  <span className="font-semibold">· {urgency.badgeText}</span>
                )}
              </button>
            ) : !isReadOnly ? (
              <button
                type="button"
                onClick={() =>
                  setInlineAction((prev) => (prev === 'deadline' ? 'none' : 'deadline'))
                }
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs text-[#345064] transition-colors hover:bg-[#F5F7FA] hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-sky-300"
              >
                <Calendar className="h-3.5 w-3.5" />
                <span>Указать срок</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs text-[#345064]/75 dark:text-slate-400">
                <Calendar className="h-3.5 w-3.5" />
                <span>Срок не задан</span>
              </span>
            )}

            {task.isWaiting && (() => {
              const rawReason = task.waitingReason?.trim() || '';
              const isGenericReason = !rawReason || rawReason === 'Ожидание от заказчика';
              const waitingLabel =
                task.status === 'waiting'
                  ? isGenericReason
                    ? ''
                    : rawReason
                  : rawReason || 'Ожидание от заказчика';

              if (!waitingLabel && isReadOnly) return null;

              return (
                <div className="ml-auto flex items-center gap-1.5 text-xs text-violet-700 dark:text-violet-300">
                  <Hourglass className="h-3.5 w-3.5 shrink-0" />
                  {waitingLabel && (
                    <span className="max-w-[240px] truncate font-medium">
                      {waitingLabel}
                    </span>
                  )}
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setTaskWaiting(task.id, false)}
                      className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-violet-700 underline-offset-2 hover:underline dark:text-violet-300"
                    >
                      {waitingLabel ? 'Снять' : 'Снять ожидание'}
                    </button>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Inline Action Drawer */}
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
                      className="h-8 min-w-[200px] flex-1 rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">
                    Срок выполнения:
                  </span>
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
                      Сохранить
                    </PearlButton>
                  </div>
                </div>
              )}

              {inlineAction === 'assignee' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">
                    Ответственный:
                  </span>
                  <select
                    value={assigneeDraft}
                    onChange={(e) => setAssigneeDraft(e.target.value)}
                    className="h-8 min-w-[200px] flex-1 rounded-lg border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
                          assigneeIds: Array.from(
                            new Set([assigneeDraft, ...(task.assigneeIds || [])])
                          ),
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

        {/* Two-Column Body: Work Content Left, Parameters & Received Documents Right */}
        <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] md:overflow-hidden">
          {/* Left Column: Description, Checklists, Comments */}
          <div className="space-y-6 p-6 md:overflow-y-auto">
            {descriptionText && (
              <section className="border-b border-[#DFE6ED]/75 pb-5 dark:border-slate-800">
                <h3 className="mb-2 text-[13px] font-semibold text-[#345064] dark:text-slate-400">
                  Описание
                </h3>
                <p
                  className={`whitespace-pre-wrap text-sm leading-relaxed text-[#15324B] dark:text-slate-200 ${
                    isLongDescription && !isDescriptionExpanded ? 'line-clamp-4' : ''
                  }`}
                >
                  {descriptionText}
                </p>
                {isLongDescription && (
                  <button
                    type="button"
                    aria-expanded={isDescriptionExpanded}
                    onClick={() => setIsDescriptionExpanded((prev) => !prev)}
                    className="mt-2 cursor-pointer text-[13px] font-medium text-[#0358A1] hover:underline dark:text-sky-400"
                  >
                    {isDescriptionExpanded ? 'Свернуть' : 'Показать полностью'}
                  </button>
                )}
              </section>
            )}

            {/* Collapsible Checklists Section (collapsed by default) */}
            <section>
              <button
                type="button"
                aria-expanded={showChecklists}
                onClick={() => setShowChecklists((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 text-left text-sm font-semibold text-[#15324B] hover:text-[#0358A1] dark:text-slate-100 dark:hover:text-sky-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ChevronRight
                    className={`h-4 w-4 text-[#345064] transition-transform duration-150 dark:text-slate-400 ${
                      showChecklists ? 'rotate-90' : ''
                    }`}
                  />
                  <span>Чек-листы</span>
                  <span className="text-[13px] font-medium tabular-nums text-[#345064] dark:text-slate-400">
                    {checklistProgress.total > 0
                      ? `${checklistProgress.completed}/${checklistProgress.total} · ${checklistProgress.percent}%`
                      : checklistGroupsCount}
                  </span>
                </span>

                {checklistProgress.total > 0 && (
                  <span className="flex w-24 items-center">
                    <span className="h-1.5 w-full overflow-hidden rounded-full bg-[#E8EFF3] dark:bg-slate-800">
                      <span
                        className={`block h-full rounded-full transition-all duration-200 ${
                          checklistProgress.allDone ? 'bg-[#0E7354]' : 'bg-[#0358A1]'
                        }`}
                        style={{ width: `${checklistProgress.percent}%` }}
                      />
                    </span>
                  </span>
                )}
              </button>

              <AnimatePresence initial={false}>
                {showChecklists && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="overflow-hidden"
                  >
                    <div className="pt-3">
                      <TaskChecklistsManager
                        checklists={task.checklists}
                        items={task.checklist || []}
                        taskType={task.taskType}
                        users={users}
                        isReadOnly={isReadOnly}
                        compact
                        flat
                        hideSummaryHeader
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
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* Task Comments (always expanded, chronological) */}
            <section className="border-t border-[#DFE6ED]/75 pt-5 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                  Комментарии{' '}
                  <span className="text-[13px] font-medium tabular-nums text-[#345064] dark:text-slate-400">
                    {comments.length}
                  </span>
                </h3>
              </div>

              <TaskCommentsSection
                task={task}
                comments={comments}
                users={users}
                currentUser={currentUser}
                isReadOnly={isReadOnly}
                onAdd={handleAddComment}
                onEdit={handleSaveEditComment}
                onDelete={handleDeleteComment}
                maxHeightClass="max-h-[380px]"
              />
            </section>
          </div>

          {/* Right Column: Context, Team, Received Documents, Collapsible Meta Details */}
          <aside className="space-y-5 border-t border-[#DFE6ED] bg-[#F5F7FA]/55 p-6 dark:border-slate-800 dark:bg-slate-950/35 md:overflow-y-auto md:border-l md:border-t-0">
            {/* Context & Links */}
            <section>
              <h3 className="mb-2.5 text-[13px] font-semibold text-[#345064] dark:text-slate-400">
                Контекст и связи
              </h3>
              <dl className="space-y-2.5 text-[13px]">
                <div>
                  <dt className="text-xs text-[#345064]/80 dark:text-slate-400">
                    Организация
                  </dt>
                  <dd className="mt-0.5 font-medium text-[#15324B] dark:text-slate-100">
                    {org ? (
                      <button
                        type="button"
                        onClick={() => {
                          openOrganizationDetail(org.id);
                          onClose();
                        }}
                        className="cursor-pointer text-left text-[#0358A1] hover:underline dark:text-sky-400"
                      >
                        {org.name}
                      </button>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>

                {opoLabel && (
                  <div>
                    <dt className="text-xs text-[#345064]/80 dark:text-slate-400">
                      Опасный объект (ОПО)
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#15324B] dark:text-slate-100">
                      {opoLabel}
                    </dd>
                  </div>
                )}

                {project && (
                  <div>
                    <dt className="text-xs text-[#345064]/80 dark:text-slate-400">
                      Проект
                    </dt>
                    <dd className="mt-0.5 font-medium">
                      <button
                        type="button"
                        onClick={() => {
                          openProjectDetail(project.id);
                          onClose();
                        }}
                        className="cursor-pointer text-left text-[#0358A1] hover:underline dark:text-sky-400"
                      >
                        {project.number} · {project.name}
                      </button>
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Team */}
            <section className="border-t border-[#DFE6ED]/80 pt-5 dark:border-slate-800">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-[#345064] dark:text-slate-400">
                  Команда{' '}
                  <span className="font-normal tabular-nums text-[#345064]/75">
                    ({members.length})
                  </span>
                </h3>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      setInlineAction((prev) => (prev === 'assignee' ? 'none' : 'assignee'))
                    }
                    className="cursor-pointer text-xs font-medium text-[#0358A1] hover:underline dark:text-sky-400"
                  >
                    Изменить
                  </button>
                )}
              </div>

              {members.length > 0 ? (
                <div className="space-y-1">
                  {members.map((member) => (
                    <MemberRow
                      key={member.id}
                      user={member}
                      isLead={member.id === task.headExecutorId}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[#345064]/75 dark:text-slate-400">
                  Исполнители не назначены
                </p>
              )}
            </section>

            {/* Collapsible Received Documents */}
            <section className="border-t border-[#DFE6ED]/80 pt-5 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={showDocuments}
                  onClick={() => setShowDocuments((prev) => !prev)}
                  className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 text-left text-[13px] font-semibold text-[#15324B] hover:text-[#0358A1] dark:text-slate-100 dark:hover:text-sky-300"
                >
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 text-[#345064] transition-transform duration-150 dark:text-slate-400 ${
                      showDocuments ? 'rotate-90' : ''
                    }`}
                  />
                  <span className="truncate">Полученные документы</span>
                  <span className="shrink-0 text-xs font-medium tabular-nums text-[#345064] dark:text-slate-400">
                    {linkedDocs.length}
                  </span>
                </button>

                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDocuments(true);
                      setIsAddReceivedDocOpen(true);
                    }}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#0358A1] transition-colors hover:bg-[#E8EFF3] dark:text-sky-400 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Добавить в реестр</span>
                  </button>
                )}
              </div>

              <AnimatePresence initial={false}>
                {showDocuments && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.2, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="overflow-hidden"
                  >
                    <div className="pt-3">
                      {linkedDocs.length === 0 ? (
                        <p className="text-[13px] leading-relaxed text-[#345064]/75 dark:text-slate-400">
                          Документы из централизованного реестра пока не связаны с задачей.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#DFE6ED]/60 dark:divide-slate-800">
                          {linkedDocs.map((doc) => {
                            const docOpo = doc.hazardObjectId
                              ? hazardObjects.find((o) => o.id === doc.hazardObjectId)
                              : undefined;
                            return (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between gap-2 py-2.5 text-[13px] first:pt-0 last:pb-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium text-[#15324B] dark:text-slate-100">
                                    {doc.docType}
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#345064] dark:text-slate-400">
                                    <span className="truncate">{doc.fileName}</span>
                                    {docOpo && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="truncate text-[#0358A1] dark:text-sky-300">
                                          ОПО: {docOpo.name}
                                        </span>
                                      </>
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
                                      aria-label={`Скачать ${doc.fileName}`}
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
                                    aria-label="Открыть в реестре документов организации"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </button>
                                  {!isReadOnly && (
                                    <button
                                      type="button"
                                      onClick={() => unlinkDocumentFromTask(task.id, doc.id)}
                                      className="cursor-pointer rounded p-1 text-[#345064] hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/40"
                                      title="Отвязать от задачи"
                                      aria-label={`Отвязать ${doc.fileName}`}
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
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* Collapsible Service Details */}
            <section className="border-t border-[#DFE6ED]/80 pt-5 dark:border-slate-800">
              <button
                type="button"
                aria-expanded={showMetaDetails}
                onClick={() => setShowMetaDetails((prev) => !prev)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[13px] font-semibold text-[#345064] hover:text-[#15324B] dark:text-slate-400 dark:hover:text-slate-200"
              >
                <span className="inline-flex items-center gap-1">
                  {showMetaDetails ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  <span>Подробности</span>
                </span>
              </button>

              {showMetaDetails && (
                <dl className="mt-3 space-y-2 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#345064] dark:text-slate-400">Постановщик</dt>
                    <dd className="truncate font-medium text-[#15324B] dark:text-slate-200">
                      {author?.fullName || 'Система'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[#345064] dark:text-slate-400">Создана</dt>
                    <dd className="font-medium tabular-nums text-[#15324B] dark:text-slate-200">
                      {new Date(task.createdAt).toLocaleDateString('ru-RU')}
                    </dd>
                  </div>
                  {task.status === 'done' && task.completedAt && (
                    <div className="flex items-start justify-between gap-2 text-[#0E7354] dark:text-emerald-300">
                      <dt>Завершена</dt>
                      <dd className="text-right font-medium tabular-nums">
                        {new Date(task.completedAt).toLocaleDateString('ru-RU')}
                        {task.completedByName ? ` · ${task.completedByName}` : ''}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </section>
          </aside>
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
