import { Organization, Project, Task, TaskPriority, TaskStatus, TaskType, User } from '../types';
import { TASK_STATUS_META, TASK_TYPE_LABELS } from './checklist-templates';
import { formatLocalDateISO, getTaskDeadlineUrgency } from './task-deadline';
import { matchesTaskSearch } from './task-search';

export type TaskSortField = 'default' | 'priority' | 'deadline' | 'status' | 'title' | 'createdAt';
export type TaskDeadlineFilter = 'all' | 'overdue' | 'soon48h' | 'today' | 'week' | 'none';
export type TaskArchiveScope = 'active' | 'archived';
export type QuickFilterId = 'overdue' | 'soon48h' | 'today' | 'mine' | 'my_deadlines';
export type KanbanSwimlaneBy = 'status' | 'none' | 'project' | 'priority';

export const normalizeKanbanSwimlaneBy = (
  value: string | null | undefined
): Exclude<KanbanSwimlaneBy, 'none'> => {
  if (value === 'priority' || value === 'project') return value;
  return 'status';
};

export interface KanbanSwimlane {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'all' | 'project' | 'unassigned_project' | 'priority';
  priority?: TaskPriority;
  projectId?: string;
  tasks: Task[];
  tasksByStatus: Record<TaskStatus, Task[]>;
  columnCounts: Record<TaskStatus, number>;
  totalCount: number;
  overdueCount: number;
}

export interface TaskFiltersState {
  taskTypes: TaskType[];
  organizationIds: string[];
  assigneeIds: string[];
  priorities: TaskPriority[];
  statuses: TaskStatus[];
  deadline: TaskDeadlineFilter;
  archiveScope: TaskArchiveScope;
  quickFilters: QuickFilterId[];
}

export const DEFAULT_TASK_FILTERS: TaskFiltersState = {
  taskTypes: [],
  organizationIds: [],
  assigneeIds: [],
  priorities: [],
  statuses: [],
  deadline: 'all',
  archiveScope: 'active',
  quickFilters: [],
};

export interface FilterTasksOptions {
  filters: TaskFiltersState;
  localSearch?: string;
  globalSearch?: string;
  organizations: Organization[];
  currentUserId?: string;
  now?: Date;
}

export interface QuickFilterCounts {
  overdue: number;
  soon48h: number;
  today: number;
  mine: number;
  my_deadlines: number;
}

export type TaskFilterTokenCategory =
  | 'taskTypes'
  | 'organizationIds'
  | 'assigneeIds'
  | 'priorities'
  | 'statuses'
  | 'deadline'
  | 'archiveScope';

export interface TaskFilterToken {
  id: string;
  category: TaskFilterTokenCategory;
  rawValue: string;
  label: string;
  value: string;
}

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: 'Высокий',
  medium: 'Средний',
  low: 'Низкий',
};

const DEADLINE_FILTER_LABELS: Record<Exclude<TaskDeadlineFilter, 'all'>, string> = {
  overdue: 'Просрочено',
  soon48h: 'До 48 часов',
  today: 'Сегодня',
  week: 'На неделе',
  none: 'Без срока',
};

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const STATUS_SORT_ORDER: Record<TaskStatus, number> = {
  new: 1,
  in_progress: 2,
  waiting: 3,
  paused: 4,
  review: 5,
  done: 6,
  cancelled: 7,
};

export const formatShortUserName = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  return `${parts[0]} ${parts[1][0]}.`;
};

const isTaskAssignedToUser = (task: Task, userId: string): boolean =>
  task.assigneeId === userId || (task.assigneeIds || []).includes(userId);

const matchesDeadlinePreset = (
  task: Task,
  preset: Exclude<TaskDeadlineFilter, 'all'>,
  todayStr: string,
  weekEndStr: string,
  refNow: Date
): boolean => {
  const urgency = getTaskDeadlineUrgency(task.deadline, task.status, refNow);
  const dateStr = urgency.dateStr;
  const isClosed = task.status === 'done' || task.status === 'cancelled';

  switch (preset) {
    case 'overdue':
      return urgency.state === 'overdue';
    case 'soon48h':
      return urgency.state === 'approaching';
    case 'today':
      return dateStr === todayStr;
    case 'week':
      return Boolean(dateStr && dateStr >= todayStr && dateStr <= weekEndStr && !isClosed);
    case 'none':
      return dateStr === null;
  }
};

export const filterTasks = (
  tasks: Task[],
  {
    filters,
    localSearch = '',
    globalSearch = '',
    organizations,
    currentUserId,
    now = new Date(),
  }: FilterTasksOptions
): Task[] => {
  const localQuery = localSearch.trim();
  const globalQuery = globalSearch.trim();
  const todayStr = formatLocalDateISO(now);
  const weekEndDate = new Date(now);
  weekEndDate.setDate(weekEndDate.getDate() + 7);
  const weekEndStr = formatLocalDateISO(weekEndDate);

  const orgMap = new Map<string, Organization>(organizations.map((org) => [org.id, org]));
  const deadlineQuickFilters = filters.quickFilters.filter(
    (q): q is 'overdue' | 'soon48h' | 'today' => q !== 'mine' && q !== 'my_deadlines'
  );
  const hasMineQuickFilter = filters.quickFilters.includes('mine');
  const hasMyDeadlinesQuickFilter = filters.quickFilters.includes('my_deadlines');

  return tasks.filter((task) => {
    if (filters.archiveScope === 'archived') {
      if (!task.archived) return false;
    } else if (task.archived) {
      return false;
    }

    if (globalQuery || localQuery) {
      const org = orgMap.get(task.organizationId);
      const orgNames = org
        ? [org.name, org.shortName].filter(Boolean).join(' ')
        : undefined;
      if (globalQuery && !matchesTaskSearch(task, globalQuery, orgNames, org?.inn)) {
        return false;
      }
      if (localQuery && !matchesTaskSearch(task, localQuery, orgNames, org?.inn)) {
        return false;
      }
    }

    if (filters.taskTypes.length > 0 && !filters.taskTypes.includes(task.taskType)) {
      return false;
    }

    if (
      filters.organizationIds.length > 0 &&
      !filters.organizationIds.includes(task.organizationId)
    ) {
      return false;
    }

    if (
      filters.assigneeIds.length > 0 &&
      !filters.assigneeIds.some((uid) => isTaskAssignedToUser(task, uid))
    ) {
      return false;
    }

    if (filters.priorities.length > 0 && !filters.priorities.includes(task.priority)) {
      return false;
    }

    if (filters.statuses.length > 0 && !filters.statuses.includes(task.status)) {
      return false;
    }

    if (
      filters.deadline !== 'all' &&
      !matchesDeadlinePreset(task, filters.deadline, todayStr, weekEndStr, now)
    ) {
      return false;
    }

    if (hasMineQuickFilter && currentUserId && !isTaskAssignedToUser(task, currentUserId)) {
      return false;
    }

    if (hasMyDeadlinesQuickFilter) {
      if (currentUserId && !isTaskAssignedToUser(task, currentUserId)) {
        return false;
      }
      if (task.status === 'done' || task.status === 'cancelled') {
        return false;
      }
      const urgency = getTaskDeadlineUrgency(task.deadline, task.status, now);
      const isUrgentOrWaiting =
        urgency.state === 'overdue' ||
        urgency.state === 'approaching' ||
        Boolean(task.isWaiting) ||
        task.status === 'waiting';
      if (!isUrgentOrWaiting) {
        return false;
      }
    }

    if (deadlineQuickFilters.length > 0) {
      const matchesAnyQuickDeadline = deadlineQuickFilters.some((qf) =>
        matchesDeadlinePreset(task, qf, todayStr, weekEndStr, now)
      );
      if (!matchesAnyQuickDeadline) return false;
    }

    return true;
  });
};

export const getQuickFilterCounts = (
  tasks: Task[],
  currentUserId: string,
  now: Date = new Date()
): QuickFilterCounts => {
  const todayStr = formatLocalDateISO(now);
  let overdue = 0;
  let soon48h = 0;
  let today = 0;
  let mine = 0;
  let my_deadlines = 0;

  for (const task of tasks) {
    if (task.archived) continue;
    const urgency = getTaskDeadlineUrgency(task.deadline, task.status, now);

    if (urgency.state === 'overdue') overdue += 1;
    if (urgency.state === 'approaching') soon48h += 1;
    if (urgency.dateStr === todayStr) today += 1;
    if (currentUserId && isTaskAssignedToUser(task, currentUserId)) {
      mine += 1;
      if (
        task.status !== 'done' &&
        task.status !== 'cancelled' &&
        (urgency.state === 'overdue' ||
          urgency.state === 'approaching' ||
          Boolean(task.isWaiting) ||
          task.status === 'waiting')
      ) {
        my_deadlines += 1;
      }
    }
  }

  return { overdue, soon48h, today, mine, my_deadlines };
};

export const getKanbanColumnCounts = (tasks: Task[]): Record<TaskStatus, number> => {
  const counts: Record<TaskStatus, number> = {
    new: 0,
    in_progress: 0,
    waiting: 0,
    paused: 0,
    review: 0,
    done: 0,
    cancelled: 0,
  };

  for (const task of tasks) {
    if (task.status in counts) {
      counts[task.status] += 1;
    }
  }

  return counts;
};

export const groupTasksByStatus = (tasks: Task[]): Record<TaskStatus, Task[]> => {
  const grouped: Record<TaskStatus, Task[]> = {
    new: [],
    in_progress: [],
    waiting: [],
    paused: [],
    review: [],
    done: [],
    cancelled: [],
  };

  for (const task of tasks) {
    if (task.status in grouped) {
      grouped[task.status].push(task);
    }
  }

  return grouped;
};

const PRIORITY_SWIMLANE_ORDER: { id: TaskPriority; title: string }[] = [
  { id: 'high', title: 'Высокий приоритет' },
  { id: 'medium', title: 'Средний приоритет' },
  { id: 'low', title: 'Низкий приоритет' },
];

const buildSwimlaneRecord = (
  base: Omit<
    KanbanSwimlane,
    'tasksByStatus' | 'columnCounts' | 'totalCount' | 'overdueCount'
  >,
  now: Date
): KanbanSwimlane => {
  let overdueCount = 0;
  for (const task of base.tasks) {
    if (getTaskDeadlineUrgency(task.deadline, task.status, now).state === 'overdue') {
      overdueCount += 1;
    }
  }
  return {
    ...base,
    tasksByStatus: groupTasksByStatus(base.tasks),
    columnCounts: getKanbanColumnCounts(base.tasks),
    totalCount: base.tasks.length,
    overdueCount,
  };
};

export const buildKanbanSwimlanes = (
  tasks: Task[],
  swimlaneBy: KanbanSwimlaneBy,
  projects: Project[],
  organizations: Organization[],
  now: Date = new Date()
): KanbanSwimlane[] => {
  if (swimlaneBy === 'none' || swimlaneBy === 'status') {
    return [
      buildSwimlaneRecord(
        {
          id: 'all',
          title: 'Все задачи',
          kind: 'all',
          tasks,
        },
        now
      ),
    ];
  }

  if (swimlaneBy === 'priority') {
    const lanes: KanbanSwimlane[] = [];
    for (const p of PRIORITY_SWIMLANE_ORDER) {
      const laneTasks = tasks.filter((t) => (t.priority || 'medium') === p.id);
      if (laneTasks.length === 0) continue;
      lanes.push(
        buildSwimlaneRecord(
          {
            id: p.id,
            title: p.title,
            kind: 'priority',
            priority: p.id,
            tasks: laneTasks,
          },
          now
        )
      );
    }
    return lanes;
  }

  // Group by project
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const orgMap = new Map(organizations.map((o) => [o.id, o]));
  const byProject = new Map<string, Task[]>();
  const unassigned: Task[] = [];

  for (const task of tasks) {
    const project = task.projectId ? projectMap.get(task.projectId) : undefined;
    if (project) {
      const list = byProject.get(project.id) || [];
      list.push(task);
      byProject.set(project.id, list);
    } else {
      unassigned.push(task);
    }
  }

  const projectLanes: KanbanSwimlane[] = [];
  for (const [projectId, laneTasks] of byProject.entries()) {
    const project = projectMap.get(projectId)!;
    const org = orgMap.get(project.organizationId);
    const title = project.number ? `${project.number} · ${project.name}` : project.name;
    projectLanes.push(
      buildSwimlaneRecord(
        {
          id: project.id,
          title,
          subtitle: org?.shortName || org?.name,
          kind: 'project',
          projectId: project.id,
          tasks: laneTasks,
        },
        now
      )
    );
  }

  projectLanes.sort((a, b) => a.title.localeCompare(b.title, 'ru'));

  if (unassigned.length > 0) {
    projectLanes.push(
      buildSwimlaneRecord(
        {
          id: '__no_project__',
          title: 'Отдельные задачи (вне проекта)',
          kind: 'unassigned_project',
          tasks: unassigned,
        },
        now
      )
    );
  }

  return projectLanes;
};

export const countActiveAdvancedFilters = (filters: TaskFiltersState): number =>
  filters.taskTypes.length +
  filters.organizationIds.length +
  filters.assigneeIds.length +
  filters.priorities.length +
  filters.statuses.length +
  (filters.deadline !== 'all' ? 1 : 0) +
  (filters.archiveScope === 'archived' ? 1 : 0);

export const buildFilterTokens = (
  filters: TaskFiltersState,
  organizations: Organization[],
  users: User[]
): TaskFilterToken[] => {
  const orgMap = new Map(organizations.map((org) => [org.id, org]));
  const userMap = new Map(users.map((user) => [user.id, user]));
  const tokens: TaskFilterToken[] = [];

  for (const type of filters.taskTypes) {
    tokens.push({
      id: `taskTypes:${type}`,
      category: 'taskTypes',
      rawValue: type,
      label: 'Тип',
      value: TASK_TYPE_LABELS[type]?.label || type,
    });
  }

  for (const orgId of filters.organizationIds) {
    const org = orgMap.get(orgId);
    tokens.push({
      id: `organizationIds:${orgId}`,
      category: 'organizationIds',
      rawValue: orgId,
      label: 'Организация',
      value: org?.shortName || org?.name || 'Организация',
    });
  }

  for (const userId of filters.assigneeIds) {
    const user = userMap.get(userId);
    tokens.push({
      id: `assigneeIds:${userId}`,
      category: 'assigneeIds',
      rawValue: userId,
      label: 'Исполнитель',
      value: user ? formatShortUserName(user.fullName) : 'Неизвестен',
    });
  }

  for (const priority of filters.priorities) {
    tokens.push({
      id: `priorities:${priority}`,
      category: 'priorities',
      rawValue: priority,
      label: 'Приоритет',
      value: PRIORITY_LABELS[priority] || priority,
    });
  }

  for (const status of filters.statuses) {
    tokens.push({
      id: `statuses:${status}`,
      category: 'statuses',
      rawValue: status,
      label: 'Статус',
      value: TASK_STATUS_META[status]?.label || status,
    });
  }

  if (filters.deadline !== 'all') {
    tokens.push({
      id: `deadline:${filters.deadline}`,
      category: 'deadline',
      rawValue: filters.deadline,
      label: 'Срок',
      value: DEADLINE_FILTER_LABELS[filters.deadline],
    });
  }

  if (filters.archiveScope === 'archived') {
    tokens.push({
      id: 'archiveScope:archived',
      category: 'archiveScope',
      rawValue: 'archived',
      label: 'Раздел',
      value: 'Архив',
    });
  }

  return tokens;
};

export const removeFilterToken = (
  filters: TaskFiltersState,
  token: Pick<TaskFilterToken, 'category' | 'rawValue'>
): TaskFiltersState => {
  switch (token.category) {
    case 'taskTypes':
      return {
        ...filters,
        taskTypes: filters.taskTypes.filter((v) => v !== token.rawValue),
      };
    case 'organizationIds':
      return {
        ...filters,
        organizationIds: filters.organizationIds.filter((v) => v !== token.rawValue),
      };
    case 'assigneeIds':
      return {
        ...filters,
        assigneeIds: filters.assigneeIds.filter((v) => v !== token.rawValue),
      };
    case 'priorities':
      return {
        ...filters,
        priorities: filters.priorities.filter((v) => v !== token.rawValue),
      };
    case 'statuses':
      return {
        ...filters,
        statuses: filters.statuses.filter((v) => v !== token.rawValue),
      };
    case 'deadline':
      return {
        ...filters,
        deadline: 'all',
      };
    case 'archiveScope':
      return {
        ...filters,
        archiveScope: 'active',
      };
  }
};

export const resetAdvancedFilters = (filters: TaskFiltersState): TaskFiltersState => ({
  ...DEFAULT_TASK_FILTERS,
  quickFilters: filters.quickFilters,
});

export const resetAllFilters = (): TaskFiltersState => ({
  ...DEFAULT_TASK_FILTERS,
});

export const sortTasks = (
  tasks: Task[],
  sortBy: TaskSortField,
  sortOrder: 'asc' | 'desc'
): Task[] => {
  if (sortBy === 'default') return tasks;
  const dir = sortOrder === 'asc' ? 1 : -1;

  return [...tasks].sort((a, b) => {
    if (sortBy === 'priority') {
      const weightA = PRIORITY_WEIGHT[a.priority] || 0;
      const weightB = PRIORITY_WEIGHT[b.priority] || 0;
      if (weightA !== weightB) {
        return (weightA - weightB) * dir;
      }
      const timeA = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const timeB = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      if (timeA !== timeB) return timeA - timeB;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }

    if (sortBy === 'deadline') {
      const timeA = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const timeB = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
      if (timeA === Number.MAX_SAFE_INTEGER && timeB === Number.MAX_SAFE_INTEGER) return 0;
      if (timeA === Number.MAX_SAFE_INTEGER) return 1;
      if (timeB === Number.MAX_SAFE_INTEGER) return -1;
      return (timeA - timeB) * dir;
    }

    if (sortBy === 'status') {
      const stA = STATUS_SORT_ORDER[a.status] ?? 99;
      const stB = STATUS_SORT_ORDER[b.status] ?? 99;
      if (stA !== stB) return (stA - stB) * dir;
      return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    }

    if (sortBy === 'title') {
      return a.title.localeCompare(b.title, 'ru') * dir;
    }

    if (sortBy === 'createdAt') {
      return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
    }

    return 0;
  });
};
