import React, { useEffect, useMemo, useState } from 'react';
import { useApp, type ProjectDetailTab } from '../../context/AppContext';
import type { ProjectStatus, Task, TaskStatus, TaskType } from '../../types';
import {
  PROJECT_STAGE_STATUS_LABELS,
  PROJECT_STATUS_META,
  buildProjectCalendarEvents,
  calculateProjectProgress,
  canActivateTask,
  formatProjectDate,
  formatProjectDateLong,
  getProjectDependenciesForTask,
  getProjectDurationDays,
  getProjectNextDeadlines,
  getProjectProblemStages,
  getProjectProgressTone,
  getProjectStageForTask,
  getProjectTasks,
  isTaskOverdue,
  parseDateKey,
} from '../../lib/project-management';
import {
  TASK_STATUS_META,
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
} from '../../lib/checklist-templates';
import { PearlButton } from '@/components/ui/pearl-button';
import { TableScrollArea } from '@/components/ui/table-scroll-area';
import { TaskDialog } from '../tasks/TaskDialog';
import { ProjectFormDialog } from './ProjectFormDialog';
import { ProjectStatusDialog } from './ProjectStatusDialog';
import { ProjectWorkflowMap } from './ProjectWorkflowMap';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileText,
  FolderKanban,
  History,
  Link2,
  ListChecks,
  Mail,
  Network,
  Rows3,
  Pause,
  Pencil,
  Play,
  Plus,
  ShieldAlert,
  SkipForward,
  Undo2,
  Users,
  X,
  XCircle,
} from 'lucide-react';

interface ProjectDetailModalProps {
  projectId: string;
  activeTab: ProjectDetailTab;
  onTabChange: (tab: ProjectDetailTab) => void;
  onClose: () => void;
}

const TABS: Array<{ id: ProjectDetailTab; label: string; icon: React.ReactNode }> = [
  { id: 'overview', label: 'Обзор', icon: <FolderKanban className="w-3.5 h-3.5" /> },
  { id: 'tasks', label: 'Задачи', icon: <ListChecks className="w-3.5 h-3.5" /> },
  { id: 'stages', label: 'Этапы и зависимости', icon: <Link2 className="w-3.5 h-3.5" /> },
  { id: 'documents', label: 'Документы', icon: <FileText className="w-3.5 h-3.5" /> },
  { id: 'participants', label: 'Участники', icon: <Users className="w-3.5 h-3.5" /> },
  { id: 'calendar', label: 'Календарь', icon: <CalendarDays className="w-3.5 h-3.5" /> },
  { id: 'history', label: 'История', icon: <History className="w-3.5 h-3.5" /> },
];

const statusPill = (status: ProjectStatus): string =>
  `inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold whitespace-nowrap ${
    PROJECT_STATUS_META[status].pillClass
  }`;

const problemLabels = {
  overdue: 'Просрочен',
  blocked: 'Заблокирован зависимостью',
  cancelled: 'Обязательная задача отменена',
  unassigned: 'Не назначен исполнитель',
} as const;

const historyLabels: Record<string, string> = {
  created: 'Проект создан',
  updated: 'Параметры обновлены',
  status_changed: 'Статус изменён',
  status_auto_changed: 'Статус пересчитан',
  task_added: 'Задача добавлена',
  task_updated: 'Задача изменена',
  task_deleted: 'Задача удалена',
  tasks_unblocked: 'Снято ожидание задач',
  stages_reordered: 'Порядок этапов изменён',
  stage_activated: 'Этап активирован',
  stage_skipped: 'Этап пропущен',
  stage_returned: 'Этап возвращён',
};

export const ProjectDetailModal: React.FC<ProjectDetailModalProps> = ({
  projectId,
  activeTab,
  onTabChange,
  onClose,
}) => {
  const {
    projects,
    tasks,
    organizations,
    hazardObjects,
    users,
    documents,
    auditLogs,
    currentUser,
    selectedTaskId,
    setSelectedTaskId,
    isNewTaskOpen,
    setIsNewTaskOpen,
    createOrUpdateTask,
    addProjectTask,
    updateProject,
    setProjectStatus,
    activateProjectStage,
    skipProjectStage,
    reorderProjectStages,
    setActiveTab,
  } = useApp();

  const project = projects.find((item) => item.id === projectId);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [stagesView, setStagesView] = useState<'map' | 'list'>('map');
  const [statusDialog, setStatusDialog] = useState<'paused' | 'cancelled' | null>(null);
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false);
  const [addTaskTitle, setAddTaskTitle] = useState('');
  const [addTaskType, setAddTaskType] = useState<TaskType>('expertiza_pb');
  const [addTaskAssignee, setAddTaskAssignee] = useState('');
  const [addTaskDeadline, setAddTaskDeadline] = useState('');
  const [addTaskError, setAddTaskError] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const start = parseDateKey(project?.startDate || '');
    return start ? new Date(start.getFullYear(), start.getMonth(), 1) : new Date();
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  useEffect(() => {
    const start = parseDateKey(project?.startDate || '');
    setCalendarMonth(start ? new Date(start.getFullYear(), start.getMonth(), 1) : new Date());
    setSelectedDay(null);
    setStagesView('map');
  }, [projectId, project?.startDate]);

  const projectTasks = useMemo(
    () => (project ? getProjectTasks(project, tasks) : []),
    [project, tasks]
  );
  const progress = useMemo(
    () => (project ? calculateProjectProgress(project, tasks) : null),
    [project, tasks]
  );
  const problems = useMemo(
    () => (project ? getProjectProblemStages(project, tasks) : []),
    [project, tasks]
  );
  const nextDeadlines = useMemo(
    () => (project ? getProjectNextDeadlines(project, tasks, 6) : []),
    [project, tasks]
  );
  const calendarEvents = useMemo(
    () => (project ? buildProjectCalendarEvents(project, tasks) : []),
    [project, tasks]
  );

  if (!project || !progress) return null;

  const organization = organizations.find((org) => org.id === project.organizationId);
  const hazardObject = hazardObjects.find((opo) => opo.id === project.hazardObjectId);
  const manager = users.find((user) => user.id === project.managerId);
  const isReadOnly = currentUser.role === 'viewer';
  const canComplete =
    (project.status === 'new' || project.status === 'in_progress') &&
    progress.mandatoryDone === progress.mandatoryTotal &&
    progress.active === 0 &&
    progress.waiting === 0;

  const openTask = (taskId: string) => {
    setSelectedTaskId(taskId);
    setIsNewTaskOpen(true);
  };

  const handleAddTask = () => {
    if (!addTaskTitle.trim()) {
      setAddTaskError('Укажите название задачи');
      return;
    }
    const assigneeId = addTaskAssignee || project.managerId;
    try {
      addProjectTask(project.id, {
        title: addTaskTitle.trim(),
        description: '',
        organizationId: project.organizationId,
        taskType: addTaskType,
        priority: 'medium',
        status: 'new',
        assigneeId,
        assigneeIds: [assigneeId],
        headExecutorId: project.managerId,
        deadline: addTaskDeadline ? `${addTaskDeadline}T12:00:00.000Z` : undefined,
        tags: ['Проект', project.number],
        opoLinks: project.hazardObjectId
          ? [
              {
                id: `lnk-${Date.now()}`,
                taskId: '',
                opoId: project.hazardObjectId,
                opoName: hazardObject?.name,
              },
            ]
          : [],
      });
      setAddTaskTitle('');
      setAddTaskDeadline('');
      setAddTaskError('');
      setIsAddTaskOpen(false);
    } catch (err) {
      setAddTaskError(err instanceof Error ? err.message : 'Не удалось добавить задачу');
    }
  };

  const changeTaskStatus = (task: Task, status: TaskStatus) => {
    if (isReadOnly) return;
    createOrUpdateTask({ ...task, status });
  };

  const goToGeneralCalendar = () => {
    setActiveTab('calendar');
    onClose();
  };

  const renderOverview = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-3">
        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] uppercase tracking-wider font-semibold text-[#345064] dark:text-slate-400">
                Общий прогресс
              </div>
              <div className="text-[30px] font-semibold text-[#15324B] dark:text-slate-100 tabular-nums leading-none mt-1">
                {progress.percent}%
              </div>
            </div>
            <div className="text-right text-[11px] text-[#345064] dark:text-slate-400">
              <div>
                Выполнено: <strong>{progress.done}</strong> из {progress.total}
              </div>
              <div className="mt-0.5">
                Обязательные: <strong>{progress.mandatoryDone}</strong> из{' '}
                {progress.mandatoryTotal}
              </div>
            </div>
          </div>
          <div className="mt-3 h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${getProjectProgressTone(
                progress.percent
              )}`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mt-4">
            {[
              ['Всего', progress.total, 'text-[#15324B] dark:text-slate-100'],
              ['Готово', progress.done, 'text-[#0E7354] dark:text-emerald-400'],
              ['Активных', progress.active, 'text-[#0358A1] dark:text-sky-400'],
              ['Ожидают', progress.waiting, 'text-violet-700 dark:text-violet-300'],
              ['Просрочено', progress.overdue, 'text-[#BA2138] dark:text-rose-400'],
              ['Отменено', progress.cancelled, 'text-[#345064] dark:text-slate-400'],
            ].map(([label, value, color]) => (
              <div key={String(label)} className="rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 px-2 py-1.5">
                <div className={`text-[15px] font-semibold tabular-nums ${color}`}>{value}</div>
                <div className="text-[9.5px] uppercase tracking-wider text-[#345064] dark:text-slate-500">
                  {label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#345064] dark:text-slate-400">
            Параметры проекта
          </div>
          {[
            ['Организация', organization?.name || '—'],
            ['ОПО', hazardObject?.name || 'Без привязки'],
            ['Руководитель', manager?.fullName || '—'],
            ['План', `${formatProjectDate(project.startDate)} — ${formatProjectDate(project.plannedEndDate)}`],
            ['Длительность', `${getProjectDurationDays(project)} дн.`],
            ['Шаблон', project.templateName || 'Создан вручную'],
          ].map(([label, value]) => (
            <div key={label} className="flex items-start justify-between gap-3 text-[11.5px]">
              <span className="text-[#345064] dark:text-slate-500 shrink-0">{label}</span>
              <span className="text-[#15324B] dark:text-slate-200 text-right">{value}</span>
            </div>
          ))}
          {project.description && (
            <div className="pt-2 border-t border-[#DFE6ED] dark:border-slate-800 text-[11.5px] text-[#345064] dark:text-slate-400">
              {project.description}
            </div>
          )}
        </div>
      </div>

      {(project.pauseReason || project.cancelReason) && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-[12px] text-amber-900 dark:text-amber-200">
          <strong>{project.status === 'cancelled' ? 'Причина отмены' : 'Причина приостановки'}:</strong>{' '}
          {project.cancelReason || project.pauseReason}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between">
            <div className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
              Ближайшие контрольные сроки
            </div>
            <Clock className="w-4 h-4 text-[#345064] dark:text-slate-500" />
          </div>
          {nextDeadlines.length === 0 ? (
            <div className="px-4 py-6 text-[12px] text-[#345064] dark:text-slate-400">
              Нет открытых задач со сроком.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {nextDeadlines.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => openTask(task.id)}
                  className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/30 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#15324B] dark:text-slate-200 truncate">
                      {task.title}
                    </div>
                    <div className="text-[10.5px] text-[#345064] dark:text-slate-500">
                      {users.find((user) => user.id === task.assigneeId)?.fullName || 'Без исполнителя'}
                    </div>
                  </div>
                  <span
                    className={`text-[10.5px] font-semibold whitespace-nowrap ${
                      isTaskOverdue(task)
                        ? 'text-[#BA2138] dark:text-rose-400'
                        : 'text-[#345064] dark:text-slate-400'
                    }`}
                  >
                    {formatProjectDate(task.deadline)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between">
            <div className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
              Проблемные этапы
            </div>
            <AlertTriangle className="w-4 h-4 text-[#BA2138]" />
          </div>
          {problems.length === 0 ? (
            <div className="px-4 py-6 text-[12px] text-[#0E7354] dark:text-emerald-400">
              Проблемных этапов нет.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {problems.slice(0, 5).map((problem) => (
                <div key={problem.stage.id} className="px-4 py-2.5">
                  <div className="text-[12px] font-medium text-[#15324B] dark:text-slate-200">
                    {problem.stage.title}
                  </div>
                  <div className="text-[10.5px] text-[#BA2138] dark:text-rose-400">
                    {problemLabels[problem.reason]}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {projectTasks.length === 0 && (
        <div className="rounded-xl border border-dashed border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 p-6 text-center space-y-2">
          <FolderKanban className="w-8 h-8 mx-auto text-slate-300" />
          <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-200">
            В проекте пока нет задач
          </div>
          <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
            Добавьте первую задачу — она появится в общем реестре задач и календаре.
          </p>
          {!isReadOnly && (
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => {
                onTabChange('tasks');
                setIsAddTaskOpen(true);
              }}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Добавить задачу
            </PearlButton>
          )}
        </div>
      )}
    </div>
  );

  const renderTasks = () => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[12.5px] text-[#345064] dark:text-slate-400">
          Задачи проекта доступны и в общем разделе «Задачи».
        </div>
        {!isReadOnly && (
          <PearlButton
            variant="primary"
            size="sm"
            onClick={() => setIsAddTaskOpen((value) => !value)}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            Добавить задачу
          </PearlButton>
        )}
      </div>

      {isAddTaskOpen && !isReadOnly && (
        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-900/60 p-3 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <input
              value={addTaskTitle}
              onChange={(event) => setAddTaskTitle(event.target.value)}
              placeholder="Название задачи"
              className="h-8 px-2.5 text-[12px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
            />
            <select
              value={addTaskType}
              onChange={(event) => setAddTaskType(event.target.value as TaskType)}
              className="h-8 px-2.5 text-[12px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
            >
              {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((type) => (
                <option key={type} value={type}>
                  {TASK_TYPE_LABELS[type].label}
                </option>
              ))}
            </select>
            <select
              value={addTaskAssignee || project.managerId}
              onChange={(event) => setAddTaskAssignee(event.target.value)}
              className="h-8 px-2.5 text-[12px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
            >
              {users
                .filter((user) => user.role !== 'viewer')
                .map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.fullName}
                  </option>
                ))}
            </select>
            <input
              type="date"
              value={addTaskDeadline}
              onChange={(event) => setAddTaskDeadline(event.target.value)}
              className="h-8 px-2.5 text-[12px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
            />
          </div>
          {addTaskError && (
            <div className="text-[11px] text-[#BA2138] dark:text-rose-400">{addTaskError}</div>
          )}
          <div className="flex items-center justify-end gap-2">
            <PearlButton variant="secondary" size="sm" onClick={() => setIsAddTaskOpen(false)}>
              Отмена
            </PearlButton>
            <PearlButton variant="primary" size="sm" onClick={handleAddTask}>
              Добавить
            </PearlButton>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {projectTasks.length === 0 ? (
          <div className="p-8 text-center text-[12px] text-[#345064] dark:text-slate-400">
            Задач пока нет.
          </div>
        ) : (
          <TableScrollArea className="overflow-x-auto" title="Задачи проекта прокручиваются по горизонтали">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-800 text-[11px] uppercase tracking-wider text-[#345064] dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-3">Этап</th>
                  <th className="py-2.5 px-3">Задача</th>
                  <th className="py-2.5 px-3">Исполнитель</th>
                  <th className="py-2.5 px-3">Срок</th>
                  <th className="py-2.5 px-3">Зависимости</th>
                  <th className="py-2.5 px-3">Статус</th>
                  <th className="py-2.5 px-3 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
                {projectTasks.map((task) => {
                  const stage = getProjectStageForTask(project, task.id);
                  const assignee = users.find((user) => user.id === task.assigneeId);
                  const dependencies = getProjectDependenciesForTask(project, task.id)
                    .map((dependency) => {
                      const dependencyTask = projectTasks.find(
                        (item) => item.id === dependency.dependsOnTaskId
                      );
                      return dependencyTask?.title || dependency.dependsOnTaskId;
                    })
                    .filter(Boolean);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => openTask(task.id)}
                      className="hover:bg-blue-50/30 dark:hover:bg-slate-800/40 cursor-pointer align-top"
                    >
                      <td className="py-2.5 px-3 text-[11px] text-[#345064] dark:text-slate-400 max-w-[150px]">
                        {stage?.title || '—'}
                      </td>
                      <td className="py-2.5 px-3 max-w-[260px]">
                        <div className="font-medium text-[#15324B] dark:text-slate-200">
                          {task.title}
                        </div>
                        <div className="text-[10px] text-[#345064] dark:text-slate-500">
                          {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[11px] whitespace-nowrap text-[#15324B] dark:text-slate-300">
                        {assignee?.fullName || '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-medium ${
                            isTaskOverdue(task)
                              ? 'text-[#BA2138] dark:text-rose-400'
                              : 'text-[#345064] dark:text-slate-300'
                          }`}
                        >
                          {formatProjectDate(task.deadline)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[10.5px] text-[#345064] dark:text-slate-400 max-w-[170px]">
                        {dependencies.length > 0 ? dependencies.join(' · ') : '—'}
                      </td>
                      <td className="py-2.5 px-3" onClick={(event) => event.stopPropagation()}>
                        <select
                          value={task.status}
                          disabled={isReadOnly}
                          onChange={(event) =>
                            changeTaskStatus(task, event.target.value as TaskStatus)
                          }
                          className={`text-[10.5px] font-medium py-1 px-2 rounded-md border ${
                            TASK_STATUS_META[task.status]?.pillClass ||
                            'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {TASK_WORKFLOW_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {TASK_STATUS_META[status].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 text-right" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => openTask(task.id)}
                          className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
                          title="Открыть задачу"
                        >
                          <ArrowRight className="w-3.5 h-3.5 relative z-10" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScrollArea>
        )}
      </div>
    </div>
  );

  const renderStages = () => {
    const readyStages = [...project.stages]
      .filter((stage) => stage.status === 'ready')
      .sort((a, b) => a.order - b.order);

    return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="max-w-2xl text-[12px] text-[#345064] dark:text-slate-400">
          Этапы выстроены в последовательность. Зависимые задачи находятся в ожидании до завершения
          предыдущих. Нажмите на задачу в схеме, чтобы открыть её.
        </div>
        <div
          role="group"
          aria-label="Вид отображения этапов"
          className="inline-flex items-center gap-1 rounded-lg border border-[#DFE6ED] bg-[#F5F7FA] p-0.5 dark:border-slate-700 dark:bg-slate-800"
        >
          <button
            type="button"
            aria-pressed={stagesView === 'map'}
            onClick={() => setStagesView('map')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              stagesView === 'map'
                ? 'border border-[#DFE6ED] bg-white text-[#0358A1] shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300'
                : 'text-[#345064] hover:text-[#15324B] dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Network className="h-3.5 w-3.5" />
            Схема
          </button>
          <button
            type="button"
            aria-pressed={stagesView === 'list'}
            onClick={() => setStagesView('list')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
              stagesView === 'list'
                ? 'border border-[#DFE6ED] bg-white text-[#0358A1] shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300'
                : 'text-[#345064] hover:text-[#15324B] dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Rows3 className="h-3.5 w-3.5" />
            Список
          </button>
        </div>
      </div>
      {readyStages.length > 0 && (
        <div className="rounded-lg border border-sky-200 dark:border-sky-900 bg-sky-50 dark:bg-sky-950/40 px-3 py-2.5 text-[12px] text-[#0358A1] dark:text-sky-300">
          <span className="font-semibold">Готовы к старту:</span>{' '}
          {readyStages.map((stage) => stage.title).join(' · ')}. Условия зависимостей выполнены —
          активируйте этап, чтобы перевести задачу в работу.
        </div>
      )}
      {stagesView === 'map' && (
        <ProjectWorkflowMap
          project={project}
          tasks={projectTasks}
          users={users}
          onOpenTask={openTask}
        />
      )}
      {stagesView === 'list' && [...project.stages]
        .sort((a, b) => a.order - b.order)
        .map((stage, index) => {
          const stageTask = projectTasks.find((task) => stage.taskIds.includes(task.id));
          const dependencies = stageTask
            ? getProjectDependenciesForTask(project, stageTask.id)
                .map((dependency) => {
                  const dependencyTask = projectTasks.find(
                    (item) => item.id === dependency.dependsOnTaskId
                  );
                  return dependencyTask?.title || dependency.dependsOnTaskId;
                })
                .filter(Boolean)
            : [];
          const canActivate = stageTask
            ? canActivateTask(project, stageTask, projectTasks)
            : false;
          return (
            <div
              key={stage.id}
              className={`rounded-xl border bg-white dark:bg-slate-900 p-3.5 ${
                stage.status === 'completed'
                  ? 'border-emerald-200 dark:border-emerald-900'
                  : stage.status === 'active'
                  ? 'border-[#0358A1]/40 dark:border-sky-800'
                  : stage.status === 'ready'
                  ? 'border-sky-200 dark:border-sky-900'
                  : 'border-[#DFE6ED] dark:border-slate-800'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#F5F7FA] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center text-[11px] font-bold shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
                        {stage.title}
                      </span>
                      <span
                        className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${
                          stage.isMandatory
                            ? 'bg-rose-50 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900'
                            : 'bg-slate-100 text-[#345064] border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {stage.isMandatory ? 'обязательный' : 'опциональный'}
                      </span>
                      <span className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-400">
                        {PROJECT_STAGE_STATUS_LABELS[stage.status]}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[#345064] dark:text-slate-500 mt-1">
                      {stageTask
                        ? `Задача: ${stageTask.title} · срок ${formatProjectDate(stageTask.deadline)}`
                        : 'Задача не назначена'}
                      {dependencies.length > 0 ? ` · после: ${dependencies.join(' · ')}` : ''}
                    </div>
                  </div>
                </div>
                {!isReadOnly && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => reorderProjectStages(project.id, stage.id, 'up')}
                      disabled={index === 0}
                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md disabled:opacity-40"
                      title="Выше"
                    >
                      <ArrowUp className="w-3.5 h-3.5 relative z-10" />
                    </button>
                    <button
                      type="button"
                      onClick={() => reorderProjectStages(project.id, stage.id, 'down')}
                      disabled={index === project.stages.length - 1}
                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md disabled:opacity-40"
                      title="Ниже"
                    >
                      <ArrowDown className="w-3.5 h-3.5 relative z-10" />
                    </button>
                    {canActivate && (
                      <PearlButton
                        variant="primary"
                        size="xs"
                        onClick={() => activateProjectStage(project.id, stage.id)}
                        icon={<Play className="w-3 h-3" />}
                      >
                        Активировать
                      </PearlButton>
                    )}
                    {!stage.isMandatory && (
                      <PearlButton
                        variant="secondary"
                        size="xs"
                        onClick={() =>
                          skipProjectStage(
                            project.id,
                            stage.id,
                            stage.status !== 'skipped'
                          )
                        }
                        icon={
                          stage.status === 'skipped' ? (
                            <Undo2 className="w-3 h-3" />
                          ) : (
                            <SkipForward className="w-3 h-3" />
                          )
                        }
                      >
                        {stage.status === 'skipped' ? 'Вернуть' : 'Пропустить'}
                      </PearlButton>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
    </div>
    );
  };

  const renderDocuments = () => {
    const orgDocs = documents.filter(
      (document) =>
        document.organizationId === project.organizationId &&
        (!project.hazardObjectId ||
          !document.hazardObjectId ||
          document.hazardObjectId === project.hazardObjectId)
    );
    const attachments = projectTasks.flatMap((task) =>
      (task.attachments || []).map((attachment) => ({ attachment, task }))
    );

    return (
      <div className="space-y-4">
        <div className="text-[12px] text-[#345064] dark:text-slate-400">
          Документы проекта не дублируются: показаны документы организации и вложения задач.
        </div>
        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
            Документы организации ({orgDocs.length})
          </div>
          {orgDocs.length === 0 ? (
            <div className="px-4 py-5 text-[12px] text-[#345064] dark:text-slate-400">
              Документов организации пока нет.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {orgDocs.map((document) => (
                <div key={document.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#15324B] dark:text-slate-200 truncate">
                      {document.fileName}
                    </div>
                    <div className="text-[10.5px] text-[#345064] dark:text-slate-500">
                      {document.docType} · {formatProjectDate(document.date)} · версия{' '}
                      {document.version}
                    </div>
                  </div>
                  {document.fileDataUrl || document.filePath ? (
                    <a
                      href={document.fileDataUrl || document.filePath}
                      download={document.fileName}
                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md inline-flex items-center justify-center"
                      title="Скачать"
                    >
                      <Download className="w-3.5 h-3.5 relative z-10" />
                    </a>
                  ) : (
                    <span className="text-[10px] text-[#345064] dark:text-slate-500">нет файла</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
            Вложения задач ({attachments.length})
          </div>
          {attachments.length === 0 ? (
            <div className="px-4 py-5 text-[12px] text-[#345064] dark:text-slate-400">
              Вложений в задачах проекта пока нет.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {attachments.map(({ attachment, task }) => (
                <div
                  key={`${task.id}-${attachment.id}`}
                  className="px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-[#15324B] dark:text-slate-200 truncate">
                      {attachment.name}
                    </div>
                    <button
                      type="button"
                      onClick={() => openTask(task.id)}
                      className="text-[10.5px] text-[#0358A1] dark:text-sky-400 hover:underline"
                    >
                      Задача: {task.title}
                    </button>
                  </div>
                  {attachment.dataUrl ? (
                    <a
                      href={attachment.dataUrl}
                      download={attachment.name}
                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md inline-flex items-center justify-center"
                      title="Скачать"
                    >
                      <Download className="w-3.5 h-3.5 relative z-10" />
                    </a>
                  ) : (
                    <span className="text-[10px] text-[#345064] dark:text-slate-500">нет файла</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderParticipants = () => {
    const participantIds = Array.from(
      new Set([
        project.managerId,
        ...project.assigneeIds,
        ...projectTasks.flatMap((task) => [task.assigneeId, ...(task.assigneeIds || [])]),
      ])
    ).filter(Boolean);
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {participantIds.map((userId) => {
          const user = users.find((item) => item.id === userId);
          const userTasks = projectTasks.filter(
            (task) => task.assigneeId === userId || (task.assigneeIds || []).includes(userId)
          );
          const done = userTasks.filter((task) => task.status === 'done').length;
          const active = userTasks.filter(
            (task) => task.status === 'in_progress' || task.status === 'review'
          ).length;
          return (
            <div
              key={userId}
              className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center text-[12px] font-bold shrink-0">
                  {user?.fullName?.charAt(0) || '?'}
                </div>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                    {user?.fullName || userId}
                  </div>
                  <div className="text-[10.5px] text-[#345064] dark:text-slate-500">
                    {userId === project.managerId ? 'Руководитель проекта' : 'Исполнитель'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div className="rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 py-1.5">
                  <div className="text-[14px] font-semibold text-[#15324B] dark:text-slate-100">
                    {userTasks.length}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#345064] dark:text-slate-500">
                    задач
                  </div>
                </div>
                <div className="rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 py-1.5">
                  <div className="text-[14px] font-semibold text-[#0358A1] dark:text-sky-400">
                    {active}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#345064] dark:text-slate-500">
                    активных
                  </div>
                </div>
                <div className="rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 py-1.5">
                  <div className="text-[14px] font-semibold text-[#0E7354] dark:text-emerald-400">
                    {done}
                  </div>
                  <div className="text-[9px] uppercase tracking-wider text-[#345064] dark:text-slate-500">
                    готово
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderCalendar = () => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leading = (firstDay.getDay() + 6) % 7;
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const monthEvents = calendarEvents.filter((event) => event.date.startsWith(monthPrefix));
    const selectedEvents = selectedDay
      ? calendarEvents.filter((event) => event.date === selectedDay)
      : [];
    const dayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const cells: Array<number | null> = [
      ...Array.from({ length: leading }, () => null),
      ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
              aria-label="Предыдущий месяц"
            >
              <ChevronLeft className="w-3.5 h-3.5 relative z-10" />
            </button>
            <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 min-w-[150px] text-center">
              {calendarMonth.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}
            </div>
            <button
              type="button"
              onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
              aria-label="Следующий месяц"
            >
              <ChevronRight className="w-3.5 h-3.5 relative z-10" />
            </button>
          </div>
          <PearlButton
            variant="secondary"
            size="sm"
            onClick={goToGeneralCalendar}
            icon={<CalendarDays className="w-3.5 h-3.5" />}
          >
            Открыть общий календарь
          </PearlButton>
        </div>

        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="grid grid-cols-7 gap-1 mb-1">
            {dayNames.map((day) => (
              <div
                key={day}
                className="text-center text-[9.5px] uppercase tracking-wider text-[#345064] dark:text-slate-500 py-1"
              >
                {day}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (!day) return <div key={`empty-${index}`} className="h-16 rounded-lg" />;
              const dateKey = `${monthPrefix}${String(day).padStart(2, '0')}`;
              const events = monthEvents.filter((event) => event.date === dateKey);
              const isSelected = selectedDay === dateKey;
              const isStart = project.startDate === dateKey;
              const isEnd = project.plannedEndDate === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => setSelectedDay(dateKey)}
                  className={`h-16 rounded-lg border p-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#0358A1] bg-[#E8EFF3]/60 dark:bg-sky-950/30'
                      : 'border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[#15324B] dark:text-slate-200">
                      {day}
                    </span>
                    {(isStart || isEnd) && (
                      <span className="text-[8px] px-1 rounded bg-[#0358A1] text-white">
                        {isStart ? 'старт' : 'финиш'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-0.5 mt-1">
                    {events.slice(0, 3).map((event) => (
                      <span
                        key={event.id}
                        className={`w-1.5 h-1.5 rounded-full ${
                          event.type === 'start'
                            ? 'bg-[#0358A1]'
                            : event.type === 'end'
                            ? 'bg-[#0E7354]'
                            : event.isOverdue
                            ? 'bg-[#BA2138]'
                            : 'bg-amber-500'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#DFE6ED] dark:border-slate-800 text-[12px] font-semibold text-[#15324B] dark:text-slate-100">
            {selectedDay ? formatProjectDateLong(selectedDay) : 'Выберите день'}
          </div>
          {selectedEvents.length === 0 ? (
            <div className="px-4 py-4 text-[11.5px] text-[#345064] dark:text-slate-400">
              Событий нет.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {selectedEvents.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => event.taskId && openTask(event.taskId)}
                  className="w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-blue-50/30 dark:hover:bg-slate-800/40"
                >
                  <div>
                    <div className="text-[12px] font-medium text-[#15324B] dark:text-slate-200">
                      {event.title}
                    </div>
                    <div className="text-[10px] text-[#345064] dark:text-slate-500">
                      {event.type === 'start'
                        ? 'Старт проекта'
                        : event.type === 'end'
                        ? 'Завершение проекта'
                        : 'Срок задачи'}
                    </div>
                  </div>
                  {event.taskId && <ArrowRight className="w-3.5 h-3.5 text-[#0358A1]" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHistory = () => {
    const logs = auditLogs.filter(
      (log) => log.entityType === 'project' && log.entityId === project.id
    );
    return (
      <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-[12px] text-[#345064] dark:text-slate-400">
            История проекта пока пуста.
          </div>
        ) : (
          <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
            {logs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex items-start gap-3">
                <span className="mt-1 w-2 h-2 rounded-full bg-[#0358A1] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[12px] font-semibold text-[#15324B] dark:text-slate-200">
                      {historyLabels[log.action] || log.action}
                    </div>
                    <div className="text-[10px] text-[#345064] dark:text-slate-500">
                      {new Date(log.createdAt).toLocaleString('ru-RU')}
                    </div>
                  </div>
                  <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                    {log.details}
                  </div>
                  <div className="text-[10px] text-[#345064] dark:text-slate-500 mt-0.5">
                    Пользователь: {log.username}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-6xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-bold text-[#0358A1] dark:text-sky-400">
                  {project.number}
                </span>
                <span className={statusPill(project.status)}>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      PROJECT_STATUS_META[project.status].dotClass
                    }`}
                  />
                  {PROJECT_STATUS_META[project.status].label}
                </span>
                {project.templateName && (
                  <span className="hidden max-w-[220px] truncate rounded bg-[#F5F7FA] px-1.5 py-0.5 text-[10px] text-[#345064] dark:bg-slate-800 dark:text-slate-400 sm:inline">
                    {project.templateName}
                  </span>
                )}
              </div>
              <h2 className="mt-1 break-words text-[18px] font-semibold leading-tight text-[#15324B] dark:text-slate-100">
                {project.name}
              </h2>
              <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3 h-3" /> {organization?.name || '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" /> {manager?.fullName || '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="w-3 h-3" /> {formatProjectDate(project.startDate)} —{' '}
                  {formatProjectDate(project.plannedEndDate)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                  title="Редактировать проект"
                >
                  <Pencil className="w-3.5 h-3.5 relative z-10" />
                </button>
                {project.status === 'paused' ? (
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={() => setProjectStatus(project.id, 'in_progress')}
                    icon={<Play className="w-3 h-3" />}
                  >
                    Возобновить
                  </PearlButton>
                ) : (
                  project.status !== 'completed' &&
                  project.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => setStatusDialog('paused')}
                      className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                      title="Приостановить"
                    >
                      <Pause className="w-3.5 h-3.5 relative z-10" />
                    </button>
                  )
                )}
                {canComplete && (
                  <PearlButton
                    variant="emerald"
                    size="xs"
                    onClick={() => setProjectStatus(project.id, 'completed')}
                    icon={<CheckCircle2 className="w-3 h-3" />}
                  >
                    Завершить
                  </PearlButton>
                )}
                {project.status !== 'completed' && project.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={() => setStatusDialog('cancelled')}
                    className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg text-[#BA2138]"
                    title="Отменить проект"
                  >
                    <XCircle className="w-3.5 h-3.5 relative z-10" />
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть карточку проекта"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        <div className="px-3 sm:px-5 border-b border-[#DFE6ED] dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-[11.5px] font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {activeTab === 'overview' && renderOverview()}
          {activeTab === 'tasks' && renderTasks()}
          {activeTab === 'stages' && renderStages()}
          {activeTab === 'documents' && renderDocuments()}
          {activeTab === 'participants' && renderParticipants()}
          {activeTab === 'calendar' && renderCalendar()}
          {activeTab === 'history' && renderHistory()}
        </div>
      </div>

      <ProjectFormDialog
        isOpen={isEditOpen}
        project={project}
        onClose={() => setIsEditOpen(false)}
      />
      <ProjectStatusDialog
        isOpen={statusDialog !== null}
        status={statusDialog}
        projectName={`${project.number} · ${project.name}`}
        onClose={() => setStatusDialog(null)}
        onConfirm={(reason) => {
          if (statusDialog) {
            setProjectStatus(project.id, statusDialog, reason);
            setStatusDialog(null);
          }
        }}
      />
      <TaskDialog
        isOpen={isNewTaskOpen}
        taskIdToEdit={selectedTaskId}
        onClose={() => {
          setIsNewTaskOpen(false);
          setSelectedTaskId(null);
        }}
      />
    </div>
  );
};
