import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskStatus } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import {
  Building2,
  Calendar,
  CheckSquare,
  ArrowRight,
  ArrowLeft,
  GripVertical,
  Clock,
  AlertTriangle,
  Hourglass,
  Archive,
} from 'lucide-react';

interface TaskKanbanProps {
  tasks: Task[];
  selectedTaskId?: string | null;
  onOpenTask: (taskId: string) => void;
}

const KANBAN_COLUMNS: { id: TaskStatus; title: string; color: string; badgeBg: string }[] = [
  { id: 'new', title: 'Новая', color: 'border-t-blue-400', badgeBg: 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300' },
  { id: 'in_progress', title: 'В работе', color: 'border-t-sky-500', badgeBg: 'bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300' },
  { id: 'waiting', title: 'Ожидание', color: 'border-t-violet-500', badgeBg: 'bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300' },
  { id: 'paused', title: 'Отложена', color: 'border-t-slate-400', badgeBg: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  { id: 'review', title: 'На проверке', color: 'border-t-amber-500', badgeBg: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300' },
  { id: 'done', title: 'Завершена', color: 'border-t-emerald-500', badgeBg: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' },
];

export const TaskKanban: React.FC<TaskKanbanProps> = ({
  tasks,
  selectedTaskId,
  onOpenTask,
}) => {
  const { organizations, users, createOrUpdateTask, currentUser } = useApp();

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const dragCounterRef = useRef<Partial<Record<TaskStatus, number>>>({});
  const justDraggedRef = useRef(false);

  const isReadOnly = currentUser.role === 'viewer';
  const draggedTask = draggedTaskId ? tasks.find((t) => t.id === draggedTaskId) || null : null;

  const moveTaskToStatus = (task: Task, nextStatus: TaskStatus) => {
    if (isReadOnly || task.status === nextStatus) return;
    createOrUpdateTask({
      ...task,
      status: nextStatus,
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
    setDragOverColumn(null);
    dragCounterRef.current = {};
    justDraggedRef.current = true;
    window.setTimeout(() => {
      justDraggedRef.current = false;
    }, 100);
  };

  const handleColumnDragEnter = (e: React.DragEvent<HTMLDivElement>, colId: TaskStatus) => {
    if (isReadOnly) return;
    e.preventDefault();
    dragCounterRef.current[colId] = (dragCounterRef.current[colId] || 0) + 1;
    setDragOverColumn(colId);
  };

  const handleColumnDragOver = (e: React.DragEvent<HTMLDivElement>, colId: TaskStatus) => {
    if (isReadOnly) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== colId) {
      setDragOverColumn(colId);
    }
  };

  const handleColumnDragLeave = (colId: TaskStatus) => {
    if (isReadOnly) return;
    const nextCount = Math.max(0, (dragCounterRef.current[colId] || 1) - 1);
    dragCounterRef.current[colId] = nextCount;
    if (nextCount === 0 && dragOverColumn === colId) {
      setDragOverColumn(null);
    }
  };

  const handleColumnDrop = (e: React.DragEvent<HTMLDivElement>, colId: TaskStatus) => {
    e.preventDefault();
    dragCounterRef.current = {};
    setDragOverColumn(null);

    if (isReadOnly) return;
    const droppedTaskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDraggedTaskId(null);
    if (!droppedTaskId) return;

    const targetTask = tasks.find((t) => t.id === droppedTaskId);
    if (targetTask) {
      moveTaskToStatus(targetTask, colId);
    }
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

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 items-start">
      {KANBAN_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.id);
        const isDropTarget = Boolean(
          !isReadOnly && draggedTask && draggedTask.status !== col.id && dragOverColumn === col.id
        );

        return (
          <div
            key={col.id}
            onDragEnter={(e) => handleColumnDragEnter(e, col.id)}
            onDragOver={(e) => handleColumnDragOver(e, col.id)}
            onDragLeave={() => handleColumnDragLeave(col.id)}
            onDrop={(e) => handleColumnDrop(e, col.id)}
            className={`bg-white dark:bg-slate-900 border border-t-[3px] ${col.color} rounded-xl p-3 space-y-3 min-h-[500px] flex flex-col shadow-xs transition-all ${
              isDropTarget
                ? 'border-blue-500 ring-2 ring-blue-500/25 bg-blue-50/40 dark:bg-blue-950/20'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between px-1 pb-2 border-b border-slate-100 dark:border-slate-800">
              <span className="font-semibold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-200">
                {col.title}
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${col.badgeBg}`}>
                {colTasks.length}
              </span>
            </div>

            {/* Column Body Cards */}
            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[72vh] pr-1">
              {colTasks.length === 0 ? (
                <div
                  className={`p-6 text-center text-xs rounded-lg border border-dashed transition-colors ${
                    isDropTarget
                      ? 'border-blue-400 bg-blue-50/70 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300 font-medium'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  {isDropTarget ? `Отпустите, чтобы перенести в «${col.title}»` : 'Нет задач'}
                </div>
              ) : (
                <>
                  {colTasks.map((task) => {
                    const org = organizations.find((o) => o.id === task.organizationId);
                    const assignee = users.find((u) => u.id === task.assigneeId);
                    const totalSteps = task.checklist?.length || 0;
                    const completedSteps = task.checklist?.filter((c) => c.isChecked).length || 0;
                    const progress = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
                    const isDragging = draggedTaskId === task.id;
                    const urgency = getTaskDeadlineUrgency(task.deadline, task.status);

                    const cardUrgencyClass =
                      urgency.state === 'overdue'
                        ? 'bg-rose-50/45 dark:bg-rose-950/15 border-rose-200 dark:border-rose-900/70 border-l-[3px] border-l-rose-500'
                        : urgency.state === 'approaching'
                        ? 'bg-amber-50/55 dark:bg-amber-950/15 border-amber-300/80 dark:border-amber-800/70 border-l-[3px] border-l-amber-500'
                        : 'bg-slate-50/70 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/60';

                    const isSelected = selectedTaskId === task.id;

                    return (
                      <div
                        key={task.id}
                        draggable={!isReadOnly}
                        onDragStart={(e) => handleDragStart(e, task)}
                        onDragEnd={handleDragEnd}
                        onClick={() => {
                          if (justDraggedRef.current) return;
                          onOpenTask(task.id);
                        }}
                        className={`border hover:border-blue-400 dark:hover:border-blue-500 rounded-lg p-3 shadow-xs hover:shadow-sm transition-all space-y-2 group ${cardUrgencyClass} ${
                          !isReadOnly ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                        } ${
                          isSelected
                            ? 'ring-2 ring-[#0358A1]/50 border-[#0358A1] dark:border-sky-400'
                            : ''
                        } ${isDragging ? 'opacity-45 scale-[0.98] ring-2 ring-blue-400/50 border-blue-400' : ''}`}
                      >
                        {/* Top Badges */}
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 min-w-0">
                            {!isReadOnly && (
                              <GripVertical className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-400 shrink-0 transition-colors" />
                            )}
                            <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/40 truncate">
                              {TASK_TYPE_LABELS[task.taskType]?.label || 'Задача'}
                            </span>
                          </div>

                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                              task.priority === 'high'
                                ? 'bg-rose-100 text-[#BA2138] dark:bg-rose-950/60 dark:text-rose-300'
                                : task.priority === 'medium'
                                ? 'bg-amber-100 text-[#965510] dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-emerald-50 text-[#0E7354] dark:bg-emerald-950/50 dark:text-emerald-300'
                            }`}
                          >
                            {task.priority === 'high'
                              ? 'Высокий'
                              : task.priority === 'medium'
                              ? 'Средний'
                              : 'Низкий'}
                          </span>
                        </div>

                        {/* Title */}
                        <h4 className="font-semibold text-xs text-slate-900 dark:text-slate-100 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {task.title}
                        </h4>

                        {(task.isWaiting || task.archived) && (
                          <div className="flex flex-wrap items-center gap-1">
                            {task.isWaiting && (
                              <span
                                title={task.waitingReason || 'Ожидает документов или действий заказчика'}
                                className="inline-flex items-center gap-1 rounded border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:border-violet-800/60 dark:bg-violet-950/60 dark:text-violet-300 max-w-full"
                              >
                                <Hourglass className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">
                                  {task.waitingReason || 'Ожидание от заказчика'}
                                </span>
                              </span>
                            )}
                            {task.archived && (
                              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                <Archive className="w-2.5 h-2.5 shrink-0" />
                                <span>Архив</span>
                              </span>
                            )}
                          </div>
                        )}

                        {/* Organization & OPO info */}
                        <div className="text-[11px] text-slate-500 space-y-0.5">
                          <div className="flex items-center gap-1 truncate">
                            <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{org?.name || 'Организация'}</span>
                          </div>
                          {task.expertiseNumber && (
                            <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                              № {task.expertiseNumber}
                            </div>
                          )}
                        </div>

                        {/* Checklist Progress */}
                        {totalSteps > 0 && (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span className="flex items-center gap-1">
                                <CheckSquare className="w-3 h-3" />
                                <span>Этапы</span>
                              </span>
                              <span>
                                {completedSteps}/{totalSteps} ({progress}%)
                              </span>
                            </div>
                            <div className="w-full h-1 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-blue-500 rounded-full transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        )}

                        {/* Footer: Assignee & Deadline & Move Buttons */}
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-700/40 text-[10px]">
                          <div className="flex items-center gap-1.5">
                            <div className="w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold flex items-center justify-center text-[8px]">
                              {assignee?.fullName?.split(' ')[0]?.[0] || 'Э'}
                            </div>
                            <span className="text-slate-500 truncate max-w-[80px]">
                              {assignee?.fullName?.split(' ')[0]}
                            </span>
                          </div>

                          {task.deadline && (
                            <div
                              title={urgency.tooltip || undefined}
                              className={`inline-flex items-center gap-1 font-semibold ${
                                urgency.state === 'overdue'
                                  ? 'px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                                  : urgency.state === 'approaching'
                                  ? 'px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/45 text-amber-800 dark:text-amber-200'
                                  : 'text-slate-500'
                              }`}
                            >
                              {urgency.state === 'overdue' ? (
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                              ) : urgency.state === 'approaching' ? (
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
                              {urgency.state === 'approaching' && urgency.badgeText && (
                                <span className="text-[9px] font-bold px-1 rounded bg-amber-200/80 dark:bg-amber-800/70 text-amber-900 dark:text-amber-100">
                                  {urgency.badgeText}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Fast Shift Status Strip */}
                        {!isReadOnly && (
                          <div
                            className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-slate-700/40"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {getPrevStatus(task.status) ? (
                              <button
                                type="button"
                                onClick={(e) => handleMoveStatus(task, getPrevStatus(task.status)!, e)}
                                className="pearl-btn pearl-btn-secondary h-6 w-7 p-0 rounded-md"
                                title="Переместить назад"
                              >
                                <ArrowLeft className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            ) : (
                              <div />
                            )}

                            {getNextStatus(task.status) && (
                              <button
                                type="button"
                                onClick={(e) => handleMoveStatus(task, getNextStatus(task.status)!, e)}
                                className="pearl-btn pearl-btn-primary h-6 w-7 p-0 rounded-md ml-auto"
                                title="Переместить на следующий этап"
                              >
                                <ArrowRight className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {isDropTarget && (
                    <div className="p-3 text-center text-[11px] font-medium text-blue-600 dark:text-blue-300 border border-dashed border-blue-400 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg">
                      Отпустите, чтобы перенести в «{col.title}»
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
