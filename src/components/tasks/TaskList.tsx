import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskStatus } from '../../types';
import { TASK_TYPE_LABELS, EXPERTISE_LIFECYCLE_LABELS } from '../../lib/checklist-templates';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { getVisibleConfigItems } from '../../lib/ui-config';
import {
  CheckSquare,
  AlertTriangle,
  Printer,
  Trash2,
  ChevronRight,
  Shield,
  Award,
  SlidersHorizontal,
} from 'lucide-react';

interface TaskListProps {
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (task: Task) => void;
  onOpenColumnsConfig?: () => void;
}

export const TaskList: React.FC<TaskListProps> = ({
  tasks,
  onOpenTask,
  onDeleteTask,
  onOpenColumnsConfig,
}) => {
  const { organizations, users, createOrUpdateTask, currentUser, uiConfig } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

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

  if (visibleColumns.length === 0) {
    return (
      <div className="p-10 text-center space-y-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
        <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
        <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Все столбцы таблицы задач скрыты или отключены для текущей роли
        </div>
        {onOpenColumnsConfig && (
          <button
            type="button"
            onClick={onOpenColumnsConfig}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Настроить столбцы</span>
          </button>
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
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 sticky top-0">
            <tr>
              {visibleColumns.map((col) => (
                <th
                  key={col.id}
                  className={`py-3 px-4 ${col.id === 'actions' ? 'text-right' : ''}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {tasks.map((task) => {
              const org = organizations.find((o) => o.id === task.organizationId);
              const assignee = users.find((u) => u.id === task.assigneeId);
              const totalSteps = task.checklist?.length || 0;
              const completedSteps = task.checklist?.filter((c) => c.isChecked).length || 0;
              const progress = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
              const isOverdue = task.deadline && new Date(task.deadline) < new Date() && task.status !== 'done';
              const isExpertise = TASK_TYPE_LABELS[task.taskType]?.isExpertise;

              const renderCell = (colId: string) => {
                switch (colId) {
                  case 'title':
                    return (
                      <td key={colId} className="py-3 px-4 max-w-[260px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors text-xs leading-snug">
                          {task.title}
                        </div>
                        {task.expertiseNumber && (
                          <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400 font-bold mt-0.5">
                            № {task.expertiseNumber}
                          </div>
                        )}
                        {task.tags && task.tags.length > 0 && (
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {task.tags.map((t) => (
                              <span
                                key={t}
                                className="text-[9px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-medium"
                              >
                                #{t}
                              </span>
                            ))}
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
                  case 'deadline':
                    return (
                      <td key={colId} className="py-3 px-4 whitespace-nowrap">
                        {task.deadline ? (
                          <div
                            className={`text-xs font-semibold flex items-center gap-1 ${
                              isOverdue
                                ? 'text-rose-600 dark:text-rose-400 font-bold'
                                : 'text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isOverdue && <AlertTriangle className="w-3 h-3 text-rose-600" />}
                            <span>{new Date(task.deadline).toLocaleDateString('ru-RU')}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    );
                  case 'status':
                    return (
                      <td key={colId} className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                        <select
                          disabled={isReadOnly}
                          value={task.status}
                          onChange={(e) => handleStatusChange(task, e.target.value as TaskStatus, e)}
                          className={`text-[11px] font-medium py-1 px-2 rounded-md border focus:outline-none ${
                            task.status === 'done'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                              : task.status === 'review'
                              ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                              : task.status === 'waiting'
                              ? 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800'
                              : task.status === 'in_progress'
                              ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                              : 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <option value="new">Новая</option>
                          <option value="in_progress">В работе</option>
                          <option value="waiting">Ожидание</option>
                          <option value="review">На проверке</option>
                          <option value="done">Завершена</option>
                          <option value="cancelled">Отменена</option>
                        </select>
                      </td>
                    );
                  case 'actions':
                    return (
                      <td key={colId} className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => exportTaskPassportPDF(task, org)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Печать карточки задачи"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onOpenTask(task.id)}
                            className="p-1 text-slate-400 hover:text-blue-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Открыть задачу"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                          {!isReadOnly && (
                            <button
                              onClick={() => onDeleteTask(task)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Удалить"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  default:
                    return null;
                }
              };

              return (
                <tr
                  key={task.id}
                  onClick={() => onOpenTask(task.id)}
                  className="hover:bg-blue-50/30 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                >
                  {visibleColumns.map((col) => renderCell(col.id))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
