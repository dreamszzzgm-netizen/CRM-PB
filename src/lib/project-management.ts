import type {
  Project,
  ProjectDependency,
  ProjectStage,
  ProjectStatus,
  ProjectTemplate,
  ProjectTemplateTask,
  Task,
  TaskStatus,
} from '../types';

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; description: string; pillClass: string; dotClass: string }
> = {
  new: {
    label: 'Новый',
    description: 'Проект создан, работы ещё не начаты',
    pillClass:
      'bg-[#F5F7FA] text-[#345064] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-[#345064]/70 dark:bg-slate-400',
  },
  in_progress: {
    label: 'В работе',
    description: 'Выполняются задачи проекта',
    pillClass:
      'bg-[#E8EFF3] text-[#0358A1] border-[#0358A1]/25 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
    dotClass: 'bg-[#0358A1] dark:bg-sky-400',
  },
  paused: {
    label: 'Приостановлен',
    description: 'Выполнение временно остановлено',
    pillClass:
      'bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    dotClass: 'bg-[#965510] dark:bg-amber-400',
  },
  completed: {
    label: 'Завершён',
    description: 'Все обязательные работы завершены',
    pillClass:
      'bg-emerald-50/90 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    dotClass: 'bg-[#0E7354] dark:bg-emerald-400',
  },
  cancelled: {
    label: 'Отменён',
    description: 'Проект прекращён',
    pillClass:
      'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    dotClass: 'bg-[#BA2138] dark:bg-rose-400',
  },
};

export const PROJECT_STATUS_ORDER: ProjectStatus[] = [
  'new',
  'in_progress',
  'paused',
  'completed',
  'cancelled',
];

export const PROJECT_STAGE_STATUS_LABELS: Record<ProjectStage['status'], string> = {
  pending: 'Ожидает',
  ready: 'Готов к старту',
  active: 'Активен',
  completed: 'Завершён',
  skipped: 'Пропущен',
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const parseDateKey = (dateKey: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;

export const addDaysToDateKey = (dateKey: string, days: number): string => {
  const date = parseDateKey(dateKey);
  if (!date) return dateKey;
  date.setDate(date.getDate() + days);
  return formatDateKey(date);
};

export const todayDateKey = (now = new Date()): string => formatDateKey(now);

export const formatProjectDate = (dateKey?: string): string => {
  if (!dateKey) return '—';
  const date = parseDateKey(dateKey);
  return date ? date.toLocaleDateString('ru-RU') : dateKey;
};

export const formatProjectDateLong = (dateKey?: string): string => {
  if (!dateKey) return '—';
  const date = parseDateKey(dateKey);
  return date
    ? date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
    : dateKey;
};

export const generateProjectNumber = (projects: Project[], date = new Date()): string => {
  const year = date.getFullYear();
  const prefix = `ПР-${year}-`;
  let max = 0;
  for (const project of projects) {
    if (!project.number?.startsWith(prefix)) continue;
    const sequence = Number(project.number.slice(prefix.length));
    if (Number.isFinite(sequence)) max = Math.max(max, sequence);
  }
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
};

export interface ProjectTaskPlanOverride {
  excluded?: boolean;
  deadline?: string;
  assigneeId?: string;
}

export interface ProjectTaskPlanItem {
  templateIndex: number;
  title: string;
  description?: string;
  taskType: ProjectTemplateTask['taskType'];
  priority: ProjectTemplateTask['priority'];
  isMandatory: boolean;
  plannedDate: string;
  assigneeId?: string;
  dependsOnTemplateIndexes: number[];
}

export interface BuildProjectTaskPlanParams {
  template: ProjectTemplate;
  startDate: string;
  defaultAssigneeId?: string;
  overrides?: Record<number, ProjectTaskPlanOverride>;
}

const normalizeDependencyIndexes = (task: ProjectTemplateTask): number[] => {
  const source = Array.isArray(task.predecessorIndexes)
    ? task.predecessorIndexes
    : task.predecessorIndex !== undefined
    ? [task.predecessorIndex]
    : [];
  return Array.from(
    new Set(
      source.filter(
        (index) => Number.isInteger(index) && index >= 0
      )
    )
  );
};

export const buildProjectTaskPlan = ({
  template,
  startDate,
  defaultAssigneeId,
  overrides = {},
}: BuildProjectTaskPlanParams): ProjectTaskPlanItem[] => {
  const includedIndexes = template.tasks
    .map((task, index) => {
      const isMandatory = task.isMandatory !== false;
      const requestedExclusion = overrides[index]?.excluded === true;
      return isMandatory || !requestedExclusion ? index : -1;
    })
    .filter((index) => index >= 0);
  const included = new Set(includedIndexes);

  return includedIndexes.map((index) => {
    const task = template.tasks[index];
    const override = overrides[index];
    const fallbackDate = addDaysToDateKey(startDate, Math.max(0, task.daysToDeadline || 0));
    return {
      templateIndex: index,
      title: task.title,
      description: task.description,
      taskType: task.taskType,
      priority: task.priority,
      isMandatory: task.isMandatory !== false,
      plannedDate:
        override?.deadline && parseDateKey(override.deadline)
          ? override.deadline
          : fallbackDate,
      assigneeId: override?.assigneeId || defaultAssigneeId,
      dependsOnTemplateIndexes: normalizeDependencyIndexes(task).filter(
        (dependencyIndex) => included.has(dependencyIndex) && dependencyIndex !== index
      ),
    };
  });
};

export const calculateProjectPlannedEndDate = (plan: ProjectTaskPlanItem[]): string =>
  plan.reduce((latest, item) => (item.plannedDate > latest ? item.plannedDate : latest), '');

export const buildProjectStages = (
  projectId: string,
  plan: ProjectTaskPlanItem[],
  taskIdsByTemplateIndex: Record<number, string>
): ProjectStage[] =>
  plan.map((item, index) => ({
    id: `stage-${projectId}-${index + 1}`,
    projectId,
    title: item.title,
    description: item.description,
    order: index + 1,
    isMandatory: item.isMandatory,
    taskIds: taskIdsByTemplateIndex[item.templateIndex]
      ? [taskIdsByTemplateIndex[item.templateIndex]]
      : [],
    plannedStartDate: item.plannedDate,
    plannedEndDate: item.plannedDate,
    status: 'pending',
  }));

export const buildProjectDependencies = (
  projectId: string,
  plan: ProjectTaskPlanItem[],
  taskIdsByTemplateIndex: Record<number, string>
): ProjectDependency[] => {
  const dependencies: ProjectDependency[] = [];
  for (const item of plan) {
    const taskId = taskIdsByTemplateIndex[item.templateIndex];
    if (!taskId) continue;
    for (const dependencyIndex of item.dependsOnTemplateIndexes) {
      const dependsOnTaskId = taskIdsByTemplateIndex[dependencyIndex];
      if (!dependsOnTaskId) continue;
      dependencies.push({
        id: `dep-${projectId}-${taskId}-${dependsOnTaskId}`,
        projectId,
        taskId,
        dependsOnTaskId,
        type: 'finish_to_start',
      });
    }
  }
  return dependencies;
};

export const getProjectTasks = (project: Project, tasks: Task[]): Task[] =>
  tasks.filter((task) => task.projectId === project.id);

export const isTaskDone = (task: Task): boolean => task.status === 'done';
export const isTaskActive = (task: Task): boolean =>
  task.status === 'in_progress' || task.status === 'review';
export const isTaskOpen = (task: Task): boolean =>
  task.status !== 'done' && task.status !== 'cancelled';

export const isTaskOverdue = (task: Task, now = new Date()): boolean => {
  if (!isTaskOpen(task) || !task.deadline) return false;
  const deadline = parseDateKey(task.deadline);
  if (!deadline) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return deadline.getTime() < today.getTime();
};

export interface ProjectProgress {
  total: number;
  done: number;
  active: number;
  waiting: number;
  overdue: number;
  cancelled: number;
  percent: number;
  mandatoryTotal: number;
  mandatoryDone: number;
  mandatoryPercent: number;
}

export const calculateProjectProgress = (
  project: Project,
  tasks: Task[],
  now = new Date()
): ProjectProgress => {
  const projectTasks = getProjectTasks(project, tasks);
  const mandatoryTaskIds = new Set(
    project.stages.filter((stage) => stage.isMandatory).flatMap((stage) => stage.taskIds)
  );
  const mandatoryTasks = projectTasks.filter((task) => mandatoryTaskIds.has(task.id));
  const done = projectTasks.filter(isTaskDone).length;
  const mandatoryDone = mandatoryTasks.filter(isTaskDone).length;
  const total = projectTasks.length;

  return {
    total,
    done,
    active: projectTasks.filter(isTaskActive).length,
    waiting: projectTasks.filter((task) => task.status === 'waiting').length,
    overdue: projectTasks.filter((task) => isTaskOverdue(task, now)).length,
    cancelled: projectTasks.filter((task) => task.status === 'cancelled').length,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    mandatoryTotal: mandatoryTasks.length,
    mandatoryDone,
    mandatoryPercent:
      mandatoryTasks.length > 0
        ? Math.round((mandatoryDone / mandatoryTasks.length) * 100)
        : total > 0
        ? Math.round((done / total) * 100)
        : 0,
  };
};

export const deriveProjectStatus = (project: Project, tasks: Task[]): ProjectStatus => {
  if (project.status === 'paused' || project.status === 'cancelled') return project.status;

  const projectTasks = getProjectTasks(project, tasks);
  if (projectTasks.length === 0) return 'new';

  const mandatoryTaskIds = new Set(
    project.stages.filter((stage) => stage.isMandatory).flatMap((stage) => stage.taskIds)
  );
  const mandatoryTasks = projectTasks.filter((task) => mandatoryTaskIds.has(task.id));
  const mandatoryDone =
    mandatoryTasks.length > 0
      ? mandatoryTasks.every((task) => task.status === 'done')
      : projectTasks.every((task) => task.status === 'done' || task.status === 'cancelled');
  const hasActiveWork = projectTasks.some(
    (task) => task.status === 'in_progress' || task.status === 'review' || task.status === 'waiting'
  );

  if (mandatoryDone && !hasActiveWork) return 'completed';
  if (
    projectTasks.some((task) => task.status === 'done') ||
    projectTasks.some((task) => task.status === 'cancelled') ||
    hasActiveWork
  ) {
    return 'in_progress';
  }
  if (project.status === 'in_progress') return 'in_progress';
  return 'new';
};

export type ProjectProblemReason = 'overdue' | 'blocked' | 'cancelled' | 'unassigned';

export interface ProjectProblemStage {
  stage: ProjectStage;
  task?: Task;
  reason: ProjectProblemReason;
}

export const canActivateTask = (
  project: Project,
  task: Task,
  tasks: Task[]
): boolean => {
  if (project.status === 'paused' || project.status === 'cancelled') return false;
  if (task.status !== 'waiting' && task.status !== 'new') return false;
  const dependencies = task.dependsOnTaskIds || [];
  if (dependencies.length === 0) return task.status === 'waiting';
  return dependencies.every((dependencyId) => {
    const dependency = tasks.find((item) => item.id === dependencyId);
    return dependency?.status === 'done';
  });
};

export const getProjectProblemStages = (
  project: Project,
  tasks: Task[],
  now = new Date()
): ProjectProblemStage[] => {
  const projectTasks = getProjectTasks(project, tasks);
  const result: ProjectProblemStage[] = [];

  for (const stage of project.stages) {
    if (stage.status === 'skipped') continue;
    const stageTasks = projectTasks.filter((task) => stage.taskIds.includes(task.id));
    const overdue = stageTasks.find((task) => isTaskOverdue(task, now));
    if (overdue) {
      result.push({ stage, task: overdue, reason: 'overdue' });
      continue;
    }

    const cancelled = stageTasks.find((task) => task.status === 'cancelled');
    if (cancelled && stage.isMandatory) {
      result.push({ stage, task: cancelled, reason: 'cancelled' });
      continue;
    }

    const blocked = stageTasks.find(
      (task) =>
        task.status === 'waiting' &&
        (task.dependsOnTaskIds || []).some((dependencyId) => {
          const dependency = projectTasks.find((item) => item.id === dependencyId);
          return dependency?.status !== 'done';
        })
    );
    if (blocked) {
      result.push({ stage, task: blocked, reason: 'blocked' });
      continue;
    }

    const unassigned = stageTasks.find((task) => !task.assigneeId);
    if (unassigned) {
      result.push({ stage, task: unassigned, reason: 'unassigned' });
    }
  }

  return result;
};

export const getProjectNextDeadlines = (
  project: Project,
  tasks: Task[],
  limit = 5,
  now = new Date()
): Task[] =>
  getProjectTasks(project, tasks)
    .filter((task) => isTaskOpen(task) && Boolean(task.deadline))
    .sort((a, b) => {
      const aOverdue = isTaskOverdue(a, now) ? 0 : 1;
      const bOverdue = isTaskOverdue(b, now) ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      return a.deadline.localeCompare(b.deadline);
    })
    .slice(0, limit);

export const getProjectDependenciesForTask = (
  project: Project,
  taskId: string
): ProjectDependency[] => project.dependencies.filter((dependency) => dependency.taskId === taskId);

export const getProjectStageForTask = (
  project: Project,
  taskId: string
): ProjectStage | undefined =>
  project.stages.find((stage) => stage.taskIds.includes(taskId));

export interface ProjectCalendarEvent {
  id: string;
  type: 'start' | 'deadline' | 'end';
  date: string;
  title: string;
  taskId?: string;
  isOverdue?: boolean;
}

export const buildProjectCalendarEvents = (
  project: Project,
  tasks: Task[],
  now = new Date()
): ProjectCalendarEvent[] => {
  const events: ProjectCalendarEvent[] = [
    {
      id: `project-start-${project.id}`,
      type: 'start',
      date: project.startDate,
      title: `Старт проекта: ${project.name}`,
    },
  ];

  for (const task of getProjectTasks(project, tasks)) {
    if (!task.deadline) continue;
    events.push({
      id: `project-task-${task.id}`,
      type: 'deadline',
      date: task.deadline.slice(0, 10),
      title: task.title,
      taskId: task.id,
      isOverdue: isTaskOverdue(task, now),
    });
  }

  if (project.plannedEndDate) {
    events.push({
      id: `project-end-${project.id}`,
      type: 'end',
      date: project.plannedEndDate,
      title: `Завершение проекта: ${project.name}`,
    });
  }

  return events.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    const order: Record<ProjectCalendarEvent['type'], number> = {
      start: 0,
      deadline: 1,
      end: 2,
    };
    return order[a.type] - order[b.type];
  });
};

export const getProjectTaskStatusCounts = (project: Project, tasks: Task[]) => {
  const projectTasks = getProjectTasks(project, tasks);
  const counts: Record<TaskStatus, number> = {
    new: 0,
    in_progress: 0,
    waiting: 0,
    paused: 0,
    review: 0,
    done: 0,
    cancelled: 0,
  };
  for (const task of projectTasks) counts[task.status] += 1;
  return counts;
};

export const getProjectDurationDays = (project: Project): number => {
  const start = parseDateKey(project.startDate);
  const end = parseDateKey(project.plannedEndDate);
  if (!start || !end) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / MS_PER_DAY));
};

export const getProjectProgressTone = (percent: number): string => {
  if (percent >= 100) return 'bg-[#0E7354] dark:bg-emerald-500';
  if (percent >= 60) return 'bg-[#0358A1] dark:bg-sky-500';
  if (percent >= 30) return 'bg-[#965510] dark:bg-amber-500';
  return 'bg-[#345064]/45 dark:bg-slate-500';
};
