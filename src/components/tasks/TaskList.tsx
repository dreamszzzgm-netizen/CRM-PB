import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus } from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
  EXPERTISE_LIFECYCLE_LABELS,
} from '../../lib/checklist-templates';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { getChecklistProgress } from '../../lib/task-progress';
import { TaskSortField } from '../../lib/task-filters';
import { areAllTasksSelected, areSomeTasksSelected } from '../../lib/task-bulk';
import { PearlButton } from '@/components/ui/pearl-button';
import { DropdownMenu, DropdownMenuOption } from '@/components/ui/dropdown-menu';
import { CopyableMonospaceNumber } from '../common/CopyableMonospaceNumber';
import {
  CheckSquare,
  AlertTriangle,
  Printer,
  Trash2,
  ChevronRight,
  Shield,
  Award,
  SlidersHorizontal,
  Ban,
  RotateCcw,
  Clock,
  Flag,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Hourglass,
  Archive,
  ArchiveRestore,
  MoreHorizontal,
  ExternalLink,
} from 'lucide-react';

export type { TaskSortField };

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; badgeClass: string; textClass: string }
> = {
  high: {
    label: 'Высокий',
    badgeClass:
      'bg-rose-50 text-[#BA2138] border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60',
    textClass: 'text-[#BA2138] dark:text-rose-400',
  },
  medium: {
    label: 'Средний',
    badgeClass:
      'bg-amber-50 text-[#965510] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
    textClass: 'text-[#965510] dark:text-amber-400',
  },
  low: {
    label: 'Низкий',
    badgeClass:
      'bg-emerald-50 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    textClass: 'text-[#0E7354] dark:text-emerald-400',
  },
};

interface TaskListProps {
  tasks: Task[];
  filterSignature?: string;
  selectedTaskId?: string | null;
  selectedTaskIds?: string[];
  onToggleSelectTask?: (taskId: string) => void;
  onToggleSelectAll?: () => void;
  sortBy?: TaskSortField;
  sortOrder?: 'asc' | 'desc';
  onSortColumn?: (field: TaskSortField) => void;
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (task: Task) => void;
  onOpenColumnsConfig?: () => void;
}

export const TaskList: React.FC<TaskListProps> = ({
  tasks,
  filterSignature = '',
  selectedTaskId,
  selectedTaskIds = [],
  onToggleSelectTask,
  onToggleSelectAll,
  sortBy = 'default',
  sortOrder = 'desc',
  onSortColumn,
  onOpenTask,
  onDeleteTask,
  onOpenColumnsConfig,
}) => {
  const {
    organizations,
    users,
    projects,
    createOrUpdateTask,
    setTaskArchived,
    currentUser,
    uiConfig,
    addToast,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';
  const shouldReduceMotion = useReducedMotion();
  const rowAnimationBatchKey = `${sortBy}:${sortOrder}:${filterSignature}`;
  const showSelection = !isReadOnly && Boolean(onToggleSelectTask);
  const selectedIdSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);
  const allSelected = useMemo(
    () => areAllTasksSelected(selectedTaskIds, tasks),
    [selectedTaskIds, tasks]
  );
  const someSelected = useMemo(
    () => areSomeTasksSelected(selectedTaskIds, tasks),
    [selectedTaskIds, tasks]
  );
  const selectAllRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someSelected;
    }
  }, [someSelected]);

  const visibleColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.tasks, currentUser.role),
    [uiConfig.tables.tasks, currentUser.role]
  );

  const handleStatusChange = (task: Task, newStatus: TaskStatus, e: React.ChangeEvent<HTMLSelectElement>) => {
    e.stopPropagation();
    if (isReadOnly) return;
    createOrUpdateTask({
      ...task,
      status: newStatus,
    });
  };

  const handlePriorityChange = (
    task: Task,
    newPriority: TaskPriority,
    e: React.ChangeEvent<HTMLSelectElement>
  ) => {
    e.stopPropagation();
    if (isReadOnly) return;
    createOrUpdateTask({
      ...task,
      priority: newPriority,
    });
  };

  if (visibleColumns.length === 0) {
    return (
      <div className="p-10 text-center space-y-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
        <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Все столбцы таблицы задач скрыты или отключены для текущей роли
        </div>
        {onOpenColumnsConfig && (
          <PearlButton
            variant="primary"
            size="sm"
            onClick={onOpenColumnsConfig}
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          >
            Настроить столбцы
          </PearlButton>
        )}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="p-12 text-center text-slate-400 space-y-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <CheckSquare className="w-8 h-8 mx-auto stroke-1 text-slate-300" />
        <div className="font-medium text-slate-700 dark:text-slate-300 text-sm">Задачи не найдены</div>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">
          Измените параметры фильтрации или создайте новую задачу по экспертизе
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
      <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-800 text-[12px] font-medium text-[#345064] dark:text-slate-400 sticky top-0">
            <tr>
              {showSelection && (
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    checked={allSelected}
                    onChange={() => onToggleSelectAll?.()}
                    aria-label="Выбрать все видимые задачи"
                    className="h-4 w-4 rounded border-[#DFE6ED] dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1]/40 cursor-pointer align-middle"
                  />
                </th>
              )}
              {visibleColumns.map((col) => {
                const sortableKey: TaskSortField | null =
                  col.id === 'title'
                    ? 'title'
                    : col.id === 'priority'
                    ? 'priority'
                    : col.id === 'deadline'
                    ? 'deadline'
                    : col.id === 'status'
                    ? 'status'
                    : null;
                const isSorted = sortableKey !== null && sortBy === sortableKey;
                return (
                  <th
                    key={col.id}
                    className={`py-3 px-4 whitespace-nowrap ${col.id === 'actions' ? 'text-right' : ''}`}
                  >
                    {sortableKey && onSortColumn ? (
                      <button
                        type="button"
                        onClick={() => onSortColumn(sortableKey)}
                        className={`inline-flex items-center gap-1 hover:text-[#15324B] dark:hover:text-slate-200 transition-colors cursor-pointer ${
                          isSorted ? 'text-[#0358A1] dark:text-sky-400 font-semibold' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {tasks.map((task, index) => {
              const org = organizations.find((o) => o.id === task.organizationId);
              const assignee = users.find((u) => u.id === task.assigneeId);
              const {
                total: totalSteps,
                completed: completedSteps,
                percent: progress,
              } = getChecklistProgress(task.checklist);
              const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
              const isExpertise = TASK_TYPE_LABELS[task.taskType]?.isExpertise;

              const renderCell = (colId: string) => {
                switch (colId) {
                  case 'title':
                    return (
                      <td key={colId} className="py-3 px-4 max-w-[260px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors text-xs leading-snug">
                          {task.title}
                        </div>
                        {(task.isWaiting || task.archived) && (
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {task.isWaiting && (
                              <span
                                title={task.waitingReason || 'Ожидаем документы или решение заказчика'}
                                className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300 font-medium max-w-full"
                              >
                                <Hourglass className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{task.waitingReason || 'Ожидание от заказчика'}</span>
                              </span>
                            )}
                            {task.archived && (
                              <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 font-medium">
                                <Archive className="w-2.5 h-2.5 shrink-0" />
                                <span>Архив</span>
                              </span>
                            )}
                          </div>
                        )}
                        {task.expertiseNumber && (
                          <div className="mt-0.5">
                            <CopyableMonospaceNumber
                              value={task.expertiseNumber}
                              displayPrefix="№ "
                              textClassName="font-mono tabular-nums text-[10px] text-blue-600 dark:text-blue-400 font-bold"
                              buttonClassName="p-0.5"
                              onCopied={(copiedValue) =>
                                addToast({
                                  type: 'success',
                                  title: 'Скопировано в буфер',
                                  message: copiedValue,
                                })
                              }
                              onCopyFailed={() =>
                                addToast({
                                  type: 'warning',
                                  title: 'Не удалось скопировать номер',
                                })
                              }
                            />
                          </div>
                        )}
                      </td>
                    );
                  case 'orgOpo':
                    return (
                      <td key={colId} className="py-3 px-4 text-xs max-w-[180px]">
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {org?.name || '—'}
                        </div>
                        {task.opoLinks?.[0] && (
                          <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <Shield className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{task.opoLinks[0].opoName || task.opoLinks[0].manualText}</span>
                          </div>
                        )}
                      </td>
                    );
                  case 'project': {
                    const project = task.projectId
                      ? projects.find((item) => item.id === task.projectId)
                      : undefined;
                    return (
                      <td key={colId} className="py-3 px-4 max-w-[170px]">
                        {project ? (
                          <div>
                            <div className="font-mono text-[10px] font-bold text-[#0358A1] dark:text-sky-400">
                              {project.number}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={project.name}>
                              {project.name}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    );
                  }
                  case 'taskType':
                    return (
                      <td key={colId} className="py-3 px-4">
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/40 whitespace-nowrap">
                          {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
                        </span>
                      </td>
                    );
                  case 'checklist':
                    return (
                      <td key={colId} className="py-3 px-4 min-w-[120px]">
                        {totalSteps > 0 ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span>{completedSteps}/{totalSteps}</span>
                              <span>{progress}%</span>
                            </div>
                            <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-600 rounded-full transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    );
                  case 'lifecycle':
                    return (
                      <td key={colId} className="py-3 px-4">
                        {isExpertise && task.expertiseStatus ? (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap ${
                              task.expertiseStatus === 'registered'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : task.expertiseStatus === 'completed'
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : task.expertiseStatus === 'drafting'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {task.expertiseStatus === 'registered' && <Award className="w-3 h-3" />}
                            <span>{EXPERTISE_LIFECYCLE_LABELS[task.expertiseStatus]?.shortLabel}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    );
                  case 'assignee':
                    return (
                      <td key={colId} className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {assignee?.fullName?.split(' ')[0]} {assignee?.fullName?.split(' ')[1]?.[0]}.
                      </td>
                    );
                  case 'priority': {
                    const pMeta = PRIORITY_META[task.priority] || PRIORITY_META.medium;
                    return (
                      <td
                        key={colId}
                        className="py-3 px-4 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isReadOnly ? (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11.5px] font-semibold ${pMeta.textClass}`}
                          >
                            <Flag className="w-3 h-3 shrink-0" />
                            <span>{pMeta.label}</span>
                          </span>
                        ) : (
                          <div
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${pMeta.badgeClass}`}
                          >
                            <Flag className="w-3 h-3 shrink-0" />
                            <select
                              value={task.priority || 'medium'}
                              aria-label={`Приоритет задачи ${task.title}`}
                              onChange={(e) =>
                                handlePriorityChange(task, e.target.value as TaskPriority, e)
                              }
                              className="text-[11.5px] font-semibold bg-transparent focus:outline-none cursor-pointer"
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
                      </td>
                    );
                  }
                  case 'deadline':
                    return (
                      <td key={colId} className="py-3 px-4 whitespace-nowrap">
                        {task.deadline ? (
                          <div
                            title={urgency.tooltip || undefined}
                            className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                              urgency.state === 'overdue'
                                ? 'px-2 py-0.5 rounded-md bg-rose-100/90 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 font-bold'
                                : urgency.state === 'approaching'
                                ? 'px-2 py-0.5 rounded-md bg-amber-100/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border border-amber-300/70 dark:border-amber-700/60'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {urgency.state === 'overdue' && (
                              <AlertTriangle className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                            )}
                            {urgency.state === 'approaching' && (
                              <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span>{new Date(task.deadline).toLocaleDateString('ru-RU')}</span>
                            {urgency.badgeText && (
                              <span
                                className={`text-[10px] font-bold px-1 rounded ${
                                  urgency.state === 'overdue'
                                    ? 'bg-rose-200/80 dark:bg-rose-800/70 text-rose-800 dark:text-rose-100'
                                    : 'bg-amber-200/80 dark:bg-amber-800/70 text-amber-900 dark:text-amber-100'
                                }`}
                              >
                                {urgency.badgeText}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    );
                  case 'status':
                    return (
                      <td key={colId} className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        {task.status === 'cancelled' ? (
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11px] font-medium py-1 px-2 rounded-md border ${TASK_STATUS_META.cancelled.pillClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${TASK_STATUS_META.cancelled.dotClass}`} />
                            <span>Отменена</span>
                          </span>
                        ) : (
                          <select
                            disabled={isReadOnly}
                            value={task.status}
                            onChange={(e) => handleStatusChange(task, e.target.value as TaskStatus, e)}
                            className={`text-[11px] font-medium py-1 px-2 rounded-md border focus:outline-none ${
                              TASK_STATUS_META[task.status]?.pillClass ||
                              'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {TASK_WORKFLOW_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {TASK_STATUS_META[st].label}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                    );
                  case 'actions': {
                    const rowOptions: DropdownMenuOption[] = [
                      {
                        label: 'Открыть карточку',
                        Icon: <ExternalLink className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />,
                        onClick: () => onOpenTask(task.id),
                      },
                      {
                        label: 'Печать паспорта (PDF)',
                        Icon: <Printer className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400" />,
                        onClick: () => exportTaskPassportPDF(task, org),
                      },
                    ];

                    if (!isReadOnly) {
                      rowOptions.push({
                        label: task.status === 'cancelled' ? 'Восстановить задачу' : 'Отменить задачу',
                        Icon:
                          task.status === 'cancelled' ? (
                            <RotateCcw className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
                          ) : (
                            <Ban className="w-3.5 h-3.5 text-[#965510] dark:text-amber-400" />
                          ),
                        onClick: () =>
                          createOrUpdateTask({
                            ...task,
                            status: task.status === 'cancelled' ? 'new' : 'cancelled',
                          }),
                      });

                      if (task.status === 'done') {
                        rowOptions.push({
                          label: task.archived ? 'Восстановить из архива' : 'Архивировать задачу',
                          Icon: task.archived ? (
                            <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
                          ) : (
                            <Archive className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400" />
                          ),
                          onClick: () => setTaskArchived(task.id, !task.archived),
                        });
                      } else {
                        rowOptions.push({
                          label: 'Удалить задачу',
                          Icon: <Trash2 className="w-3.5 h-3.5" />,
                          destructive: true,
                          onClick: () => onDeleteTask(task),
                        });
                      }
                    }

                    return (
                      <td key={colId} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenTask(task.id)}
                            className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-[#0358A1]"
                            title="Открыть задачу"
                            aria-label="Открыть задачу"
                          >
                            <ChevronRight className="w-3.5 h-3.5 relative z-10" />
                          </button>
                          <DropdownMenu
                            options={rowOptions}
                            align="right"
                            size="icon"
                            variant="ghost"
                            ariaLabel={`Действия с задачей «${task.title}»`}
                            title="Действия с задачей"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </DropdownMenu>
                        </div>
                      </td>
                    );
                  }
                  default:
                    return null;
                }
              };

              const rowUrgencyClass =
                urgency.state === 'overdue'
                  ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/70 dark:hover:bg-rose-950/25 shadow-[inset_3px_0_0_0_#f43f5e]'
                  : urgency.state === 'approaching'
                  ? 'bg-amber-50/45 dark:bg-amber-950/15 hover:bg-amber-50/80 dark:hover:bg-amber-950/25 shadow-[inset_3px_0_0_0_#f59e0b]'
                  : 'hover:bg-blue-50/30 dark:hover:bg-slate-800/50';

              const isSelected = selectedTaskId === task.id;
              const isBulkChecked = showSelection && selectedIdSet.has(task.id);

              return (
                <motion.tr
                  key={`${rowAnimationBatchKey}:${task.id}`}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.2,
                    delay: shouldReduceMotion ? 0 : Math.min(index * 0.018, 0.16),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  tabIndex={0}
                  onClick={() => onOpenTask(task.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenTask(task.id);
                    }
                  }}
                  className={`transition-colors cursor-pointer group group/row focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0358A1] ${rowUrgencyClass} ${
                    isBulkChecked
                      ? 'bg-[#E8EFF3]/70 dark:bg-sky-950/35'
                      : isSelected
                      ? 'bg-blue-50/75 dark:bg-blue-950/35 ring-1 ring-inset ring-[#0358A1]/35'
                      : ''
                  }`}
                >
                  {showSelection && (
                    <td className="py-3 pl-4 pr-2 w-10" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isBulkChecked}
                        onChange={() => onToggleSelectTask?.(task.id)}
                        aria-label={`Выбрать задачу «${task.title}»`}
                        className="h-4 w-4 rounded border-[#DFE6ED] dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1]/40 cursor-pointer align-middle"
                      />
                    </td>
                  )}
                  {visibleColumns.map((col) => renderCell(col.id))}
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </TableScrollArea>
    </div>
  );
};
