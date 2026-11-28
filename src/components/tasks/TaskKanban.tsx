import React from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskStatus } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  Building2,
  Calendar,
  CheckSquare,
  AlertTriangle,
  User,
  MoreHorizontal,
  ArrowRight,
  ArrowLeft,
  Award,
} from 'lucide-react';

interface TaskKanbanProps {
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
}

const KANBAN_COLUMNS: { id: TaskStatus; title: string; color: string; badgeBg: string }[] = [
  { id: 'new', title: 'Новые заявки', color: 'border-t-slate-400', badgeBg: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300' },
  { id: 'in_progress', title: 'В работе / Оформление', color: 'border-t-blue-500', badgeBg: 'bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300' },
  { id: 'waiting', title: 'Ожидание / Согласование', color: 'border-t-violet-500', badgeBg: 'bg-violet-100 dark:bg-violet-950 text-violet-700 dark:text-violet-300' },
  { id: 'review', title: 'На проверке / ЭЦП', color: 'border-t-amber-500', badgeBg: 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300' },
  { id: 'done', title: 'Завершены / Реестр РТН', color: 'border-t-emerald-500', badgeBg: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300' },
];

export const TaskKanban: React.FC<TaskKanbanProps> = ({ tasks, onOpenTask }) => {
  const { organizations, users, createOrUpdateTask, currentUser } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const handleMoveStatus = (task: Task, nextStatus: TaskStatus, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly) return;
    createOrUpdateTask({
      ...task,
      status: nextStatus,
    });
  };

  const getNextStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'new') return 'in_progress';
    if (current === 'in_progress') return 'review';
    if (current === 'review') return 'done';
    if (current === 'waiting') return 'review';
    return null;
  };

  const getPrevStatus = (current: TaskStatus): TaskStatus | null => {
    if (current === 'done') return 'review';
    if (current === 'review') return 'in_progress';
    if (current === 'in_progress') return 'new';
    if (current === 'waiting') return 'in_progress';
    return null;
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 items-start">
      {KANBAN_COLUMNS.map((col) => {
        const colTasks = tasks.filter((t) => t.status === col.id);

        return (
          <div
            key={col.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-3 min-h-[500px] flex flex-col shadow-xs"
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
                <div className="p-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Нет задач
                </div>
              ) : (
                colTasks.map((task) => {
                  const org = organizations.find((o) => o.id === task.organizationId);
                  const assignee = users.find((u) => u.id === task.assigneeId);
                  const totalSteps = task.checklist?.length || 0;
                  const completedSteps = task.checklist?.filter((c) => c.isChecked).length || 0;
                  const progress = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
                  
                  const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'done';

                  return (
                    <div
                      key={task.id}
                      onClick={() => onOpenTask(task.id)}
                      className="bg-slate-50/70 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 hover:border-blue-400 dark:hover:border-blue-500 rounded-lg p-3 shadow-xs hover:shadow-sm transition-all cursor-pointer space-y-2 group"
                    >
                      {/* Top Badges */}
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/40">
                          {TASK_TYPE_LABELS[task.taskType]?.label || 'Задача'}
                        </span>
                        
                        <span
                          className={`text-[9px] font-bold uppercase px-1.5 py-0.2 rounded ${
                            task.priority === 'high'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : task.priority === 'medium'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-slate-200/60 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {task.priority === 'high' ? 'Срочно' : task.priority === 'medium' ? 'Средний' : 'Низкий'}
                        </span>
                      </div>

                      {/* Title */}
                      <h4 className="font-semibold text-xs text-slate-900 dark:text-slate-100 leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {task.title}
                      </h4>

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
                            <span>{completedSteps}/{totalSteps} ({progress}%)</span>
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
                            className={`flex items-center gap-1 font-semibold ${
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                            }`}
                          >
                            <Calendar className="w-3 h-3" />
                            <span>{new Date(task.deadline).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })}</span>
                          </div>
                        )}
                      </div>

                      {/* Fast Shift Status Strip */}
                      {!isReadOnly && (
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 dark:border-slate-700/40" onClick={(e) => e.stopPropagation()}>
                          {getPrevStatus(task.status) ? (
                            <button
                              onClick={(e) => handleMoveStatus(task, getPrevStatus(task.status)!, e)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-700 rounded transition-colors"
                              title="Переместить назад"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                          ) : <div />}

                          {getNextStatus(task.status) && (
                            <button
                              onClick={(e) => handleMoveStatus(task, getNextStatus(task.status)!, e)}
                              className="p-1 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-slate-700 rounded transition-colors ml-auto"
                              title="Переместить на следующий этап"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
