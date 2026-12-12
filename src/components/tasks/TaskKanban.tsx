import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskPriority, TaskStatus } from '../../types';
import { TASK_STATUS_META } from '../../lib/checklist-templates';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { getChecklistProgress } from '../../lib/task-progress';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { DropdownMenu, DropdownMenuOption } from '@/components/ui/dropdown-menu';
import {
  buildKanbanSwimlanes,
  formatShortUserName,
  getKanbanColumnCounts,
  KanbanSwimlane,
  KanbanSwimlaneBy,
  normalizeKanbanSwimlaneBy,
} from '../../lib/task-filters';
import { areAllTasksSelected } from '../../lib/task-bulk';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Ban,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  CircleDashed,
  Clock,
  ExternalLink,
  Eye,
  Flag,
  FolderKanban,
  GripVertical,
  Hourglass,
  Layers,
  MoreHorizontal,
  PauseCircle,
  Printer,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
} from 'lucide-react';

interface TaskKanbanProps {
  tasks: Task[];
  filterSignature?: string;
  selectedTaskId?: string | null;
  selectedTaskIds?: string[];
  onToggleSelectTask?: (taskId: string) => void;
  onToggleSelectAll?: () => void;
  swimlaneBy?: KanbanSwimlaneBy;
  onSwimlaneByChange?: (mode: Exclude<KanbanSwimlaneBy, 'none'>) => void;
  onOpenTask: (taskId: string) => void;
}

const SWIMLANE_STORAGE_KEY = 'pb_tasks_kanban_swimlanes';

const KANBAN_COLUMNS: {
  id: TaskStatus;
  title: string;
  accentClass: string;
}[] = [
  { id: 'new', title: 'Новая', accentClass: 'border-t-2 border-t-[#0358A1]/75' },
  { id: 'in_progress', title: 'В работе', accentClass: 'border-t-2 border-t-sky-500/80' },
  { id: 'waiting', title: 'Ожидание', accentClass: 'border-t-2 border-t-violet-500/80' },
  { id: 'paused', title: 'Отложена', accentClass: 'border-t-2 border-t-slate-400/80' },
  { id: 'review', title: 'На проверке', accentClass: 'border-t-2 border-t-amber-500/80' },
  { id: 'done', title: 'Завершена', accentClass: 'border-t-2 border-t-[#0E7354]/80' },
];

const PRIORITY_TEXT_META: Record<TaskPriority, { label: string; className: string }> = {
  high: { label: 'Высокий', className: 'text-[#965510] dark:text-amber-300' },
  medium: { label: 'Средний', className: 'text-[#0358A1] dark:text-sky-400' },
  low: { label: 'Низкий', className: 'text-[#345064] dark:text-slate-400' },
};

const STATUS_INDICATOR_META: Record<
  TaskStatus,
  { icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>; textClass: string }
> = {
  new: { icon: CircleDashed, textClass: 'text-[#0358A1] dark:text-sky-400' },
  in_progress: { icon: Clock, textClass: 'text-sky-700 dark:text-sky-300' },
  waiting: { icon: Hourglass, textClass: 'text-violet-700 dark:text-violet-300' },
  paused: { icon: PauseCircle, textClass: 'text-[#345064] dark:text-slate-400' },
  review: { icon: Eye, textClass: 'text-[#965510] dark:text-amber-300' },
  done: { icon: CheckCircle2, textClass: 'text-[#0E7354] dark:text-emerald-400' },
  cancelled: { icon: Ban, textClass: 'text-[#BA2138] dark:text-rose-400' },
};

const SWIMLANE_MODE_OPTIONS: {
  value: Exclude<KanbanSwimlaneBy, 'none'>;
  label: string;
  description: string;
}[] = [
  {
    value: 'status',
    label: 'По статусу',
    description: 'Текущий вид — колонки по этапам без горизонтальных полос',
  },
  {
    value: 'priority',
    label: 'По приоритету',
    description: 'Горизонтальные полосы: Высокий, Средний и Низкий приоритет',
  },
  {
    value: 'project',
    label: 'По проектам',
    description: 'Горизонтальные полосы по проектам и объектам',
  },
];

export const TaskKanban: React.FC<TaskKanbanProps> = ({
  tasks,
  filterSignature = '',
  selectedTaskId,
  selectedTaskIds = [],
  onToggleSelectTask,
  onToggleSelectAll,
  swimlaneBy: controlledSwimlaneBy,
  onSwimlaneByChange,
  onOpenTask,
}) => {
  const { organizations, users, projects, createOrUpdateTask, setTaskArchived, currentUser } = useApp();
  const shouldReduceMotion = useReducedMotion();
  const selectedIdSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);
  const allSelected = useMemo(
    () => areAllTasksSelected(selectedTaskIds, tasks),
    [selectedTaskIds, tasks]
  );

  const [internalSwimlaneBy, setInternalSwimlaneBy] = useState<Exclude<KanbanSwimlaneBy, 'none'>>(
    () => {
      try {
        return normalizeKanbanSwimlaneBy(localStorage.getItem(SWIMLANE_STORAGE_KEY));
      } catch {
        return 'status';
      }
    }
  );
  const swimlaneBy = normalizeKanbanSwimlaneBy(controlledSwimlaneBy ?? internalSwimlaneBy);
  const isFlatStatusView = swimlaneBy === 'status';

  const [isViewSettingsOpen, setIsViewSettingsOpen] = useState(false);
  const viewSettingsRef = useRef<HTMLDivElement | null>(null);
  const [collapsedLaneIds, setCollapsedLaneIds] = useState<Record<string, boolean>>({});
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{
    laneId: string;
    status: TaskStatus;
  } | null>(null);
  const dragCounterRef = useRef<Record<string, number>>({});
  const justDraggedRef = useRef(false);

  useEffect(() => {
    if (!isViewSettingsOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (viewSettingsRef.current && !viewSettingsRef.current.contains(event.target as Node)) {
        setIsViewSettingsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsViewSettingsOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isViewSettingsOpen]);

  const isReadOnly = currentUser.role === 'viewer';
  const draggedTask = draggedTaskId ? tasks.find((t) => t.id === draggedTaskId) || null : null;

  const handleSwimlaneChange = (next: Exclude<KanbanSwimlaneBy, 'none'>) => {
    setCollapsedLaneIds({});
    if (onSwimlaneByChange) {
      onSwimlaneByChange(next);
    } else {
      setInternalSwimlaneBy(next);
      try {
        localStorage.setItem(SWIMLANE_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const columnCounts = useMemo(() => getKanbanColumnCounts(tasks), [tasks]);
  const swimlanes = useMemo(
    () => buildKanbanSwimlanes(tasks, swimlaneBy, projects, organizations),
    [tasks, swimlaneBy, projects, organizations]
  );

  const projectIdSet = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);

  const getTaskLaneId = (task: Task): string => {
    if (isFlatStatusView) return 'all';
    if (swimlaneBy === 'priority') return task.priority || 'medium';
    return task.projectId && projectIdSet.has(task.projectId) ? task.projectId : '__no_project__';
  };

  const canDropIntoCell = (task: Task | null, lane: KanbanSwimlane, colId: TaskStatus): boolean => {
    if (isReadOnly || !task) return false;
    if (swimlaneBy === 'project') {
      const sourceLaneId = getTaskLaneId(task);
      return sourceLaneId === lane.id && task.status !== colId;
    }
    if (swimlaneBy === 'priority') {
      const targetPriority = lane.priority || task.priority;
      return task.status !== colId || task.priority !== targetPriority;
    }
    return task.status !== colId;
  };

  const moveTaskToStatus = (task: Task, nextStatus: TaskStatus, nextPriority?: TaskPriority) => {
    if (isReadOnly) return;
    const priorityToApply = nextPriority ?? task.priority;
    if (task.status === nextStatus && task.priority === priorityToApply) return;
    createOrUpdateTask({
      ...task,
      status: nextStatus,
      priority: priorityToApply,
    });
  };

  const handleMoveStatus = (task: Task, nextStatus: TaskStatus, e: React.MouseEvent) => {
    e.stopPropagation();
    moveTaskToStatus(task, nextStatus);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, task: Task) => {
    if (isReadOnly) {
      e.preventDefault();
      return;
    }
    setDraggedTaskId(task.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task.id);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverTarget(null);
    dragCounterRef.current = {};
    justDraggedRef.current = true;
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 100);
  };

  const handleCellDragEnter = (
    e: React.DragEvent<HTMLDivElement>,
    lane: KanbanSwimlane,
    colId: TaskStatus
  ) => {
    if (!canDropIntoCell(draggedTask, lane, colId)) return;
    e.preventDefault();
    const key = `${lane.id}:${colId}`;
    dragCounterRef.current[key] = (dragCounterRef.current[key] || 0) + 1;
    setDragOverTarget({ laneId: lane.id, status: colId });
  };

  const handleCellDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    lane: KanbanSwimlane,
    colId: TaskStatus
  ) => {
    if (!canDropIntoCell(draggedTask, lane, colId)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTarget?.laneId !== lane.id || dragOverTarget?.status !== colId) {
      setDragOverTarget({ laneId: lane.id, status: colId });
    }
  };

  const handleCellDragLeave = (laneId: string, colId: TaskStatus) => {
    if (isReadOnly) return;
    const key = `${laneId}:${colId}`;
    const nextCount = Math.max(0, (dragCounterRef.current[key] || 1) - 1);
    dragCounterRef.current[key] = nextCount;
    if (
      nextCount === 0 &&
      dragOverTarget?.laneId === laneId &&
      dragOverTarget?.status === colId
    ) {
      setDragOverTarget(null);
    }
  };

  const handleCellDrop = (
    e: React.DragEvent<HTMLDivElement>,
    lane: KanbanSwimlane,
    colId: TaskStatus
  ) => {
    e.preventDefault();
    dragCounterRef.current = {};
    setDragOverTarget(null);

    if (isReadOnly) return;
    const droppedTaskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    if (!droppedTaskId) return;

    const targetTask = tasks.find((t) => t.id === droppedTaskId);
    if (!targetTask || !canDropIntoCell(targetTask, lane, colId)) return;

    const nextPriority = swimlaneBy === 'priority' ? lane.priority : undefined;
    moveTaskToStatus(targetTask, colId, nextPriority);
  };

  const getNextStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'new') return 'in_progress';
    if (current === 'in_progress') return 'waiting';
    if (current === 'waiting') return 'review';
    if (current === 'review') return 'done';
    return null;
  };

  const getPrevStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'done') return 'review';
    if (current === 'review') return 'waiting';
    if (current === 'waiting') return 'in_progress';
    if (current === 'in_progress') return 'new';
    return null;
  };

  const toggleLaneCollapsed = (laneId: string) => {
    setCollapsedLaneIds((prev) => ({
      ...prev,
      [laneId]: !prev[laneId],
    }));
  };

  const allLanesCollapsed =
    swimlanes.length > 0 && swimlanes.every((lane) => Boolean(collapsedLaneIds[lane.id]));

  const handleToggleAllLanes = () => {
    if (allLanesCollapsed) {
      setCollapsedLaneIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const lane of swimlanes) {
        next[lane.id] = true;
      }
      setCollapsedLaneIds(next);
    }
  };

  const cardAnimationBatchKey = `${swimlaneBy}:${filterSignature}`;

  const renderTaskCard = (task: Task, index: number) => {
    const org = organizations.find((o) => o.id === task.organizationId);
    const assignee = users.find((u) => u.id === task.assigneeId);
    const checklist = getChecklistProgress(task.checklist);
    const isDragging = draggedTaskId === task.id;
    const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
    const priorityMeta = PRIORITY_TEXT_META[task.priority || 'medium'];
    const statusLabel = (TASK_STATUS_META[task.status] || TASK_STATUS_META.new).label;
    const statusIndicator = STATUS_INDICATOR_META[task.status] || STATUS_INDICATOR_META.new;
    const StatusIcon = statusIndicator.icon;

    const cardBorderClass = 'border-[#DFE6ED] dark:border-slate-800';

    const isSelected = selectedTaskId === task.id;
    const showBulkSelect = !isReadOnly && Boolean(onToggleSelectTask);
    const isBulkSelected = showBulkSelect && selectedIdSet.has(task.id);
    const prevStatus = getPrevStatus(task.status);
    const nextStatus = getNextStatus(task.status);

    const cardMenuOptions: DropdownMenuOption[] = [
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
      if (nextStatus) {
        cardMenuOptions.push({
          label: `В «${TASK_STATUS_META[nextStatus].label}»`,
          Icon: <ArrowRight className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />,
          onClick: () => moveTaskToStatus(task, nextStatus),
        });
      }
      cardMenuOptions.push({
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
        cardMenuOptions.push({
          label: task.archived ? 'Восстановить из архива' : 'Архивировать',
          Icon: task.archived ? (
            <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
          ) : (
            <Archive className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400" />
          ),
          onClick: () => setTaskArchived(task.id, !task.archived),
        });
      }
    }

    return (
      <motion.div
        key={`${cardAnimationBatchKey}:${task.id}`}
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{
          duration: shouldReduceMotion ? 0 : 0.22,
          delay: shouldReduceMotion ? 0 : Math.min(index * 0.024, 0.18),
          ease: [0.22, 1, 0.36, 1],
        }}
      >
        <div
          draggable={!isReadOnly}
          onDragStart={(e) => handleDragStart(e, task)}
          onDragEnd={handleDragEnd}
          onClick={() => {
            if (justDraggedRef.current) return;
            onOpenTask(task.id);
          }}
        className={`border hover:border-[#0358A1]/60 dark:hover:border-sky-500/60 rounded-lg p-3 transition-colors space-y-2 group ${
          !isReadOnly ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        } ${
          isBulkSelected
            ? 'bg-[#E8EFF3]/35 dark:bg-sky-950/25 ring-2 ring-[#0358A1]/55 border-[#0358A1] dark:border-sky-400'
            : isSelected
            ? `bg-white dark:bg-slate-900 ${cardBorderClass} ring-2 ring-[#0358A1]/40 border-[#0358A1] dark:border-sky-400`
            : `bg-white dark:bg-slate-900 ${cardBorderClass}`
        } ${isDragging ? 'opacity-45 scale-[0.98] ring-2 ring-[#0358A1]/40' : ''}`}
      >
        {/* Top Status Indicator, Selection Checkbox, Actions & Drag Handle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {showBulkSelect && (
              <div
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onDragStart={(e) => e.stopPropagation()}
                className="flex items-center shrink-0"
              >
                <input
                  type="checkbox"
                  checked={isBulkSelected}
                  onChange={() => onToggleSelectTask?.(task.id)}
                  aria-label={`Выбрать задачу «${task.title}»`}
                  className="h-3.5 w-3.5 rounded border-[#DFE6ED] dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1]/40 cursor-pointer"
                />
              </div>
            )}
            <div
              className={`inline-flex min-w-0 items-center gap-1.5 text-[11px] font-semibold ${statusIndicator.textClass}`}
              aria-label={`Статус: ${statusLabel}`}
            >
              <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{statusLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <DropdownMenu
              options={cardMenuOptions}
              align="right"
              size="icon"
              variant="ghost"
              ariaLabel={`Действия с задачей «${task.title}»`}
              title="Действия с задачей"
              triggerClassName="h-6 w-6 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </DropdownMenu>
            {!isReadOnly && (
              <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
            )}
          </div>
        </div>

        {/* Title row */}
        <h4 className="font-semibold text-[13px] text-[#15324B] dark:text-slate-100 leading-snug group-hover:text-[#0358A1] dark:group-hover:text-sky-400 transition-colors line-clamp-2">
          {task.title}
        </h4>

        {/* Organization & EPB Number */}
        <div className="space-y-0.5 text-xs text-[#345064] dark:text-slate-400">
          <div className="flex items-center gap-1.5 min-w-0">
            <Building2 className="w-3.5 h-3.5 text-[#345064]/70 dark:text-slate-500 shrink-0" />
            <span className="truncate">{org?.shortName || org?.name || 'Организация'}</span>
          </div>
          {task.expertiseNumber && (
            <div className="font-mono text-[11px] font-semibold text-[#0358A1] dark:text-sky-400 tabular-nums truncate">
              № {task.expertiseNumber}
            </div>
          )}
        </div>

        {/* Waiting / Archived inline indicator */}
        {(task.isWaiting || task.archived) && (
          <div className="space-y-1 text-[11px]">
            {task.isWaiting && (
              <div
                title={task.waitingReason || 'Ожидает документов или действий заказчика'}
                className="flex items-center gap-1 text-violet-700 dark:text-violet-300 min-w-0"
              >
                <Hourglass className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {task.waitingReason || 'Ожидание от заказчика'}
                </span>
              </div>
            )}
            {task.archived && (
              <div className="flex items-center gap-1 text-[#345064] dark:text-slate-400">
                <Archive className="w-3 h-3 shrink-0" />
                <span>Архив</span>
              </div>
            )}
          </div>
        )}

        {/* Checklist Progress */}
        {checklist.total > 0 && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <CheckSquare className="w-3 h-3" />
                <span>Чек-лист</span>
              </span>
              <span>
                {checklist.completed}/{checklist.total} ({checklist.percent}%)
              </span>
            </div>
            <div className="w-full h-1 bg-[#E8EFF3] dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  checklist.allDone ? 'bg-[#0E7354]' : 'bg-[#0358A1]'
                }`}
                style={{ width: `${checklist.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Footer: Assignee · Priority · Deadline */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DFE6ED]/70 dark:border-slate-800 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[#345064] dark:text-slate-300 truncate max-w-[92px]">
              {assignee ? formatShortUserName(assignee.fullName) : 'Не назначен'}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium shrink-0 ${priorityMeta.className}`}
              title={`Приоритет: ${priorityMeta.label}`}
            >
              <Flag className="w-3 h-3 shrink-0" />
              <span>{priorityMeta.label}</span>
            </span>
          </div>

          {task.deadline && (
            <div
              title={urgency.tooltip || undefined}
              className={`inline-flex items-center gap-1 font-medium tabular-nums shrink-0 ${
                urgency.state === 'approaching'
                  ? 'text-[#965510] dark:text-amber-300 font-semibold'
                  : 'text-[#345064] dark:text-slate-400'
              }`}
            >
              {urgency.state === 'approaching' ? (
                <Clock className="w-3 h-3 shrink-0" />
              ) : (
                <Calendar className="w-3 h-3 shrink-0" />
              )}
              <span>
                {new Date(task.deadline).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                })}
              </span>
            </div>
          )}
        </div>

        {/* Overdue explicit text label + Quick move controls */}
        {(urgency.state === 'overdue' || (!isReadOnly && (prevStatus || nextStatus))) && (
          <div
            className="flex items-center justify-between gap-2 pt-1"
            onClick={(e) => e.stopPropagation()}
          >
            {urgency.state === 'overdue' ? (
              <span className="text-[11px] font-semibold text-[#BA2138] dark:text-rose-400">
                Просрочено
              </span>
            ) : urgency.state === 'approaching' && urgency.badgeText ? (
              <span className="text-[11px] font-medium text-[#965510] dark:text-amber-400">
                Срок: {urgency.badgeText}
              </span>
            ) : (
              <span />
            )}

            {!isReadOnly && (prevStatus || nextStatus) && (
              <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                {prevStatus && (
                  <button
                    type="button"
                    onClick={(e) => handleMoveStatus(task, prevStatus, e)}
                    className="h-6 w-6 rounded border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 hover:bg-[#E8EFF3] dark:hover:bg-slate-700 text-[#345064] dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                    title="На предыдущий этап"
                    aria-label="Переместить задачу на предыдущий этап"
                  >
                    <ArrowLeft className="w-3 h-3" />
                  </button>
                )}
                {nextStatus && (
                  <button
                    type="button"
                    onClick={(e) => handleMoveStatus(task, nextStatus, e)}
                    className="h-6 w-6 rounded border border-[#0358A1]/30 bg-[#E8EFF3]/70 dark:bg-sky-950/60 hover:bg-[#0358A1] hover:text-white text-[#0358A1] dark:text-sky-300 inline-flex items-center justify-center transition-colors cursor-pointer"
                    title="На следующий этап"
                    aria-label="Переместить задачу на следующий этап"
                  >
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </motion.div>
    );
  };

  const activeModeMeta =
    SWIMLANE_MODE_OPTIONS.find((opt) => opt.value === swimlaneBy) || SWIMLANE_MODE_OPTIONS[0];

  return (
    <div className="space-y-3">
      {/* Kanban View Settings & Horizontal Band Grouping Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Dedicated View Settings Popover */}
          <div ref={viewSettingsRef} className="relative">
            <button
              type="button"
              aria-expanded={isViewSettingsOpen}
              aria-haspopup="dialog"
              aria-label="Настройки вида Kanban-доски"
              onClick={() => setIsViewSettingsOpen((prev) => !prev)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isViewSettingsOpen
                  ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/50 text-[#0358A1] dark:text-sky-300'
                  : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-800 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
              <span>Настройки вида</span>
              <span className="text-[#345064]/80 dark:text-slate-400 font-normal hidden sm:inline">
                · {activeModeMeta.label}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#345064]/70 dark:text-slate-400 shrink-0" />
            </button>

            {isViewSettingsOpen && (
              <div
                role="dialog"
                aria-label="Настройки вида Kanban-доски"
                className="absolute left-0 top-full mt-1.5 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#DFE6ED]/80 dark:border-slate-800">
                  <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                    Настройки вида Kanban-доски
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                    Группировка горизонтальных полос
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Группировка горизонтальных полос"
                    className="space-y-1"
                  >
                    {SWIMLANE_MODE_OPTIONS.map((opt) => {
                      const active = swimlaneBy === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => {
                            handleSwimlaneChange(opt.value);
                            setIsViewSettingsOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                            active
                              ? 'bg-[#E8EFF3]/75 dark:bg-slate-800/90 border-[#0358A1]/50 dark:border-sky-500/50'
                              : 'bg-transparent border-transparent hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div
                              className={`text-xs font-semibold ${
                                active
                                  ? 'text-[#0358A1] dark:text-sky-300'
                                  : 'text-[#15324B] dark:text-slate-200'
                              }`}
                            >
                              {opt.label}
                            </div>
                            <div className="text-[11px] leading-snug text-[#345064] dark:text-slate-400">
                              {opt.description}
                            </div>
                          </div>
                          {active && (
                            <Check className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-300 shrink-0 mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Quick Inline Horizontal Band Switcher */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#345064] dark:text-slate-400 whitespace-nowrap">
              <Rows3 className="w-3.5 h-3.5 shrink-0" />
              <span>Полосы:</span>
            </span>
            <div
              role="group"
              aria-label="Группировка горизонтальных полос Kanban-доски"
              className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-[#DFE6ED] dark:border-slate-800"
            >
              {SWIMLANE_MODE_OPTIONS.map((opt) => {
                const active = swimlaneBy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    title={opt.description}
                    onClick={() => handleSwimlaneChange(opt.value)}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300'
                        : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isReadOnly && onToggleSelectAll && tasks.length > 0 && (
            <button
              type="button"
              aria-pressed={allSelected}
              onClick={onToggleSelectAll}
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                allSelected
                  ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/50 text-[#0358A1] dark:text-sky-300'
                  : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-800 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
              <span>{allSelected ? 'Снять выбор' : 'Выбрать все'}</span>
            </button>
          )}
          {!isFlatStatusView && swimlanes.length > 1 && (
            <button
              type="button"
              onClick={handleToggleAllLanes}
              className="text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              {allLanesCollapsed ? 'Развернуть все полосы' : 'Свернуть все полосы'}
            </button>
          )}
        </div>
      </div>

      {/* Flat Kanban Mode or Swimlane Matrix */}
      <AnimatePresence mode="wait" initial={false}>
        {isFlatStatusView ? (
          <motion.div
            key="kanban-flat-mode"
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.15, ease: 'easeOut' }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 items-start"
          >
          {KANBAN_COLUMNS.map((col) => {
            const lane = swimlanes[0];
            const colTasks = lane.tasksByStatus[col.id];
            const colCount = columnCounts[col.id];
            const isDropTarget = Boolean(
              dragOverTarget?.laneId === lane.id &&
                dragOverTarget?.status === col.id &&
                canDropIntoCell(draggedTask, lane, col.id)
            );

            return (
              <div
                key={col.id}
                onDragEnter={(e) => handleCellDragEnter(e, lane, col.id)}
                onDragOver={(e) => handleCellDragOver(e, lane, col.id)}
                onDragLeave={() => handleCellDragLeave(lane.id, col.id)}
                onDrop={(e) => handleCellDrop(e, lane, col.id)}
                className={`bg-[#F5F7FA]/85 dark:bg-slate-900/70 border ${col.accentClass} rounded-xl p-2.5 space-y-2.5 min-h-[480px] flex flex-col transition-colors ${
                  isDropTarget
                    ? 'border-[#0358A1] ring-2 ring-[#0358A1]/20 bg-[#E8EFF3]/60 dark:bg-blue-950/20'
                    : 'border-[#DFE6ED] dark:border-slate-800'
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between gap-2 px-1.5 py-1 border-b border-[#DFE6ED]/70 dark:border-slate-800">
                  <span className="font-semibold text-xs text-[#15324B] dark:text-slate-200 truncate">
                    {col.title}
                  </span>
                  <span
                    aria-label={`Задач в статусе «${col.title}»: ${colCount}`}
                    title={`Задач в статусе «${col.title}»: ${colCount}`}
                    className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded text-xs font-semibold tabular-nums border ${
                      colCount > 0
                        ? 'bg-white dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-100'
                        : 'bg-transparent border-transparent text-[#345064]/60 dark:text-slate-500'
                    }`}
                  >
                    {colCount}
                  </span>
                </div>

                {/* Column Body Cards */}
                <div className="space-y-2 flex-1 overflow-y-auto max-h-[72vh] pr-0.5">
                  {colTasks.length === 0 ? (
                    <div
                      className={`p-5 text-center text-xs rounded-lg border border-dashed transition-colors ${
                        isDropTarget
                          ? 'border-[#0358A1] bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 font-medium'
                          : 'border-[#DFE6ED] dark:border-slate-800 text-[#345064]/70 dark:text-slate-500'
                      }`}
                    >
                      {isDropTarget ? `Отпустите для переноса в «${col.title}»` : 'Нет задач'}
                    </div>
                  ) : (
                    <>
                      {colTasks.map((task, index) => renderTaskCard(task, index))}
                      {isDropTarget && (
                        <div className="p-3 text-center text-xs font-medium text-[#0358A1] dark:text-sky-300 border border-dashed border-[#0358A1] bg-white dark:bg-slate-900 rounded-lg">
                          Отпустите для переноса в «{col.title}»
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
          </motion.div>
        ) : (
          /* Swimlane Kanban Matrix */
          <motion.div
            key={`kanban-swimlane-mode-${swimlaneBy}`}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.15, ease: 'easeOut' }}
            className="space-y-3"
          >
          {/* Shared Sticky Status Column Headers (Desktop xl+) */}
          <div className="hidden xl:grid xl:grid-cols-6 gap-2.5 px-2.5">
            {KANBAN_COLUMNS.map((col) => {
              const colCount = columnCounts[col.id];
              return (
                <div
                  key={col.id}
                  className={`bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 ${col.accentClass} rounded-lg px-3 py-2 flex items-center justify-between gap-2`}
                >
                  <span className="font-semibold text-xs text-[#15324B] dark:text-slate-200 truncate">
                    {col.title}
                  </span>
                  <span
                    aria-label={`Задач в статусе «${col.title}»: ${colCount}`}
                    title={`Задач в статусе «${col.title}»: ${colCount}`}
                    className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded text-xs font-semibold tabular-nums border ${
                      colCount > 0
                        ? 'bg-[#F5F7FA] dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-100'
                        : 'bg-transparent border-transparent text-[#345064]/60 dark:text-slate-500'
                    }`}
                  >
                    {colCount}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Swimlane Rows */}
          {swimlanes.map((lane) => {
            const isCollapsed = Boolean(collapsedLaneIds[lane.id]);
            const priorityClass = lane.priority
              ? PRIORITY_TEXT_META[lane.priority].className
              : 'text-[#0358A1] dark:text-sky-400';

            return (
              <section
                key={lane.id}
                aria-label={`Дорожка: ${lane.title}`}
                className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden"
              >
                {/* Swimlane Header */}
                <button
                  type="button"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleLaneCollapsed(lane.id)}
                  className="w-full px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA]/75 dark:bg-slate-800/60 hover:bg-[#E8EFF3]/60 dark:hover:bg-slate-800 border-b border-[#DFE6ED]/80 dark:border-slate-800 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
                    )}
                    {lane.kind === 'priority' ? (
                      <Flag className={`w-4 h-4 shrink-0 ${priorityClass}`} />
                    ) : lane.kind === 'project' ? (
                      <FolderKanban className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    ) : (
                      <Layers className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
                    )}
                    <span className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                      {lane.title}
                    </span>
                    {lane.subtitle && (
                      <span className="text-xs text-[#345064] dark:text-slate-400 truncate hidden sm:inline">
                        · {lane.subtitle}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                    {lane.overdueCount > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#BA2138] dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Просрочено: {lane.overdueCount}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center justify-center min-w-[24px] h-5 px-2 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 font-semibold text-[#15324B] dark:text-slate-200">
                      {lane.totalCount}
                    </span>
                  </div>
                </button>

                {/* Swimlane Status Columns Grid */}
                {!isCollapsed && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 p-2.5 bg-[#F5F7FA]/45 dark:bg-slate-950/30">
                    {KANBAN_COLUMNS.map((col) => {
                      const cellTasks = lane.tasksByStatus[col.id];
                      const cellCount = lane.columnCounts[col.id];
                      const isDropTarget = Boolean(
                        dragOverTarget?.laneId === lane.id &&
                          dragOverTarget?.status === col.id &&
                          canDropIntoCell(draggedTask, lane, col.id)
                      );

                      return (
                        <div
                          key={col.id}
                          onDragEnter={(e) => handleCellDragEnter(e, lane, col.id)}
                          onDragOver={(e) => handleCellDragOver(e, lane, col.id)}
                          onDragLeave={() => handleCellDragLeave(lane.id, col.id)}
                          onDrop={(e) => handleCellDrop(e, lane, col.id)}
                          className={`rounded-lg border p-2 space-y-2 min-h-[120px] flex flex-col transition-colors ${
                            isDropTarget
                              ? 'border-[#0358A1] ring-2 ring-[#0358A1]/20 bg-[#E8EFF3]/60 dark:bg-blue-950/20'
                              : 'border-[#DFE6ED]/80 dark:border-slate-800/90 bg-[#F5F7FA]/75 dark:bg-slate-900/50'
                          }`}
                        >
                          {/* Responsive Status Subheader (< xl) */}
                          <div className="flex xl:hidden items-center justify-between gap-1 px-1 pb-1 border-b border-[#DFE6ED]/70 dark:border-slate-800 text-[11px]">
                            <span className="font-semibold text-[#15324B] dark:text-slate-200 truncate">
                              {col.title}
                            </span>
                            <span className="font-semibold tabular-nums text-[#345064] dark:text-slate-400">
                              {cellCount}
                            </span>
                          </div>

                          {cellTasks.length === 0 ? (
                            <div
                              className={`flex-1 min-h-[72px] flex items-center justify-center p-2 text-center text-[11px] rounded-md border border-dashed transition-colors ${
                                isDropTarget
                                  ? 'border-[#0358A1] bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 font-medium'
                                  : 'border-transparent text-[#345064]/45 dark:text-slate-600'
                              }`}
                            >
                              {isDropTarget ? `Перенести в «${col.title}»` : '—'}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {cellTasks.map((task, index) => renderTaskCard(task, index))}
                              {isDropTarget && (
                                <div className="p-2 text-center text-[11px] font-medium text-[#0358A1] dark:text-sky-300 border border-dashed border-[#0358A1] bg-white dark:bg-slate-900 rounded-md">
                                  Перенести в «{col.title}»
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
