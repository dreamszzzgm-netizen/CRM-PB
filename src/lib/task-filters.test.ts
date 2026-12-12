import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TASK_FILTERS,
  buildFilterTokens,
  buildKanbanSwimlanes,
  countActiveAdvancedFilters,
  filterTasks,
  getKanbanColumnCounts,
  getQuickFilterCounts,
  normalizeKanbanSwimlaneBy,
  removeFilterToken,
  resetAdvancedFilters,
  resetAllFilters,
  sortTasks,
  type TaskFiltersState,
} from './task-filters';
import type { Organization, Project, Task, User } from '../types';

const REF_NOW = new Date('2026-03-10T10:00:00');

const ORGS: Organization[] = [
  {
    id: 'org-1',
    name: 'ООО «Газпром трансгаз»',
    shortName: 'Газпром трансгаз',
    inn: '0278123456',
    phone: '',
    email: '',
    addedDate: '2026-01-01',
    allowNotifications: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'org-2',
    name: 'АО «Уралхим»',
    inn: '5903004567',
    phone: '',
    email: '',
    addedDate: '2026-01-01',
    allowNotifications: true,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const USERS: User[] = [
  {
    id: 'user-1',
    username: 'smirnov',
    fullName: 'Смирнов Алексей Петрович',
    role: 'operator',
    email: 'smirnov@pb.local',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 'user-2',
    username: 'ivanova',
    fullName: 'Иванова Мария Сергеевна',
    role: 'operator',
    email: 'ivanova@pb.local',
    createdAt: '2026-01-01T00:00:00Z',
  },
];

const PROJECTS: Project[] = [
  {
    id: 'proj-1',
    number: 'ЭПБ-2026-01',
    name: 'Комплексная ЭПБ котельной',
    description: '',
    organizationId: 'org-1',
    managerId: 'user-1',
    assigneeIds: ['user-1'],
    startDate: '2026-03-01',
    plannedEndDate: '2026-04-01',
    status: 'in_progress',
    stages: [],
    dependencies: [],
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
  {
    id: 'proj-2',
    number: 'ПМЛА-2026-02',
    name: 'ПМЛА цеха аммиака',
    description: '',
    organizationId: 'org-2',
    managerId: 'user-2',
    assigneeIds: ['user-2'],
    startDate: '2026-03-01',
    plannedEndDate: '2026-04-15',
    status: 'new',
    stages: [],
    dependencies: [],
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-03-01T00:00:00Z',
  },
];

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 't-1',
  title: 'ЭПБ парового котла',
  description: 'Техническое диагностирование барабана',
  organizationId: 'org-1',
  assigneeId: 'user-1',
  assigneeIds: ['user-1'],
  authorId: 'user-1',
  createdAt: '2026-03-01T08:00:00Z',
  deadline: '2026-03-15',
  priority: 'high',
  status: 'in_progress',
  taskType: 'expertiza_pb',
  tags: ['котел'],
  updatedAt: '2026-03-01T08:00:00Z',
  expertiseNumber: 'ЭПБ-2026-101',
  ...overrides,
});

const SAMPLE_TASKS: Task[] = [
  // Просрочена, user-1, org-1, high, in_progress
  makeTask({
    id: 't-overdue',
    title: 'Просроченная ЭПБ котла',
    deadline: '2026-03-08',
    priority: 'high',
    status: 'in_progress',
    organizationId: 'org-1',
    assigneeId: 'user-1',
    assigneeIds: ['user-1'],
    taskType: 'expertiza_pb',
  }),
  // На сегодня (approaching <= 48h и date == today), user-2, org-2, medium, new
  makeTask({
    id: 't-today',
    title: 'Подготовка ПМЛА',
    deadline: '2026-03-10',
    priority: 'medium',
    status: 'new',
    organizationId: 'org-2',
    assigneeId: 'user-2',
    assigneeIds: ['user-2'],
    taskType: 'pmla',
    expertiseNumber: 'ПМЛА-2026-005',
  }),
  // До 48 часов (завтра), user-1 как соисполнитель, org-2, low, review
  makeTask({
    id: 't-soon',
    title: 'Аудит цеха аммиака',
    deadline: '2026-03-11',
    priority: 'low',
    status: 'review',
    organizationId: 'org-2',
    assigneeId: 'user-2',
    assigneeIds: ['user-2', 'user-1'],
    taskType: 'audit_pb',
  }),
  // Без срока, завершённая (не должна считаться просроченной), user-1
  makeTask({
    id: 't-done',
    title: 'Согласование договора',
    deadline: '',
    priority: 'low',
    status: 'done',
    organizationId: 'org-1',
    assigneeId: 'user-1',
    assigneeIds: ['user-1'],
    taskType: 'dogovor',
  }),
  // Архивная задача
  makeTask({
    id: 't-archived',
    title: 'Архивная декларация ПБ',
    deadline: '2026-02-01',
    priority: 'medium',
    status: 'done',
    organizationId: 'org-1',
    assigneeId: 'user-1',
    assigneeIds: ['user-1'],
    taskType: 'declaration_pb',
    archived: true,
  }),
];

describe('task-filters domain logic', () => {
  it('excludes archived tasks by default and shows only archived when archiveScope=archived', () => {
    const active = filterTasks(SAMPLE_TASKS, {
      filters: DEFAULT_TASK_FILTERS,
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(active.map((t) => t.id)).toEqual(['t-overdue', 't-today', 't-soon', 't-done']);

    const archived = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, archiveScope: 'archived' },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(archived.map((t) => t.id)).toEqual(['t-archived']);
  });

  it('applies OR within multi-select arrays and AND across categories', () => {
    const filters: TaskFiltersState = {
      ...DEFAULT_TASK_FILTERS,
      statuses: ['new', 'review'],
      organizationIds: ['org-2'],
      priorities: ['medium', 'low'],
    };

    const result = filterTasks(SAMPLE_TASKS, {
      filters,
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });

    expect(result.map((t) => t.id)).toEqual(['t-today', 't-soon']);
  });

  it('filters by assignee across primary assigneeId and assigneeIds array', () => {
    const filters: TaskFiltersState = {
      ...DEFAULT_TASK_FILTERS,
      assigneeIds: ['user-1'],
    };

    const result = filterTasks(SAMPLE_TASKS, {
      filters,
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });

    expect(result.map((t) => t.id)).toEqual(['t-overdue', 't-soon', 't-done']);
  });

  it('combines search query (title, INN with leading zeros, EPB number) with advanced filters', () => {
    const byInn = filterTasks(SAMPLE_TASKS, {
      filters: DEFAULT_TASK_FILTERS,
      localSearch: '0278',
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(byInn.map((t) => t.id)).toEqual(['t-overdue', 't-done']);

    const byEpbAndStatus = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, statuses: ['new'] },
      localSearch: 'ПМЛА-2026-005',
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(byEpbAndStatus.map((t) => t.id)).toEqual(['t-today']);
  });

  it('supports quick filters (overdue, soon48h, today, mine) and their combinations', () => {
    const overdueOnly = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, quickFilters: ['overdue'] },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(overdueOnly.map((t) => t.id)).toEqual(['t-overdue']);

    const overdueOrSoonForUser1 = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, quickFilters: ['overdue', 'soon48h', 'mine'] },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(overdueOrSoonForUser1.map((t) => t.id)).toEqual(['t-overdue', 't-soon']);

    const todayOnly = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, quickFilters: ['today'] },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(todayOnly.map((t) => t.id)).toEqual(['t-today']);
  });

  it('computes accurate quick filter counts for non-archived tasks', () => {
    const counts = getQuickFilterCounts(SAMPLE_TASKS, 'user-1', REF_NOW);
    expect(counts).toEqual({
      overdue: 1,
      soon48h: 2, // t-today (2026-03-10) and t-soon (2026-03-11) are both approaching relative to 2026-03-10T10:00
      today: 1,
      mine: 3, // t-overdue, t-soon (co-assignee), t-done
      my_deadlines: 2, // t-overdue + t-soon (excludes t-done & user-2's t-today)
    });
  });

  it('supports my_deadlines view including overdue, <=48h, and waiting tasks for current user', () => {
    const waitingTask = makeTask({
      id: 't-waiting',
      title: 'Ждём паспорт ОПО от заказчика',
      deadline: '2026-03-25',
      status: 'waiting',
      isWaiting: true,
      assigneeId: 'user-1',
      assigneeIds: ['user-1'],
    });
    const otherWaitingTask = makeTask({
      id: 't-other-waiting',
      title: 'Чужое ожидание',
      deadline: '2026-03-25',
      status: 'waiting',
      isWaiting: true,
      assigneeId: 'user-2',
      assigneeIds: ['user-2'],
    });

    const extendedTasks = [...SAMPLE_TASKS, waitingTask, otherWaitingTask];
    const myDeadlines = filterTasks(extendedTasks, {
      filters: { ...DEFAULT_TASK_FILTERS, quickFilters: ['my_deadlines'] },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(myDeadlines.map((t) => t.id)).toEqual(['t-overdue', 't-soon', 't-waiting']);

    const counts = getQuickFilterCounts(extendedTasks, 'user-1', REF_NOW);
    expect(counts.my_deadlines).toBe(3);
  });

  it('builds filter tokens, counts active advanced filters, and removes individual tokens cleanly', () => {
    const filters: TaskFiltersState = {
      ...DEFAULT_TASK_FILTERS,
      organizationIds: ['org-1'],
      statuses: ['in_progress', 'review'],
      priorities: ['high'],
      assigneeIds: ['user-1'],
      deadline: 'overdue',
      quickFilters: ['mine'],
    };

    expect(countActiveAdvancedFilters(filters)).toBe(6);

    const tokens = buildFilterTokens(filters, ORGS, USERS);
    expect(tokens.map((t) => `${t.label}: ${t.value}`)).toEqual([
      'Организация: Газпром трансгаз',
      'Исполнитель: Смирнов А.',
      'Приоритет: Высокий',
      'Статус: В работе',
      'Статус: На проверке',
      'Срок: Просрочено',
    ]);

    const afterRemoveStatus = removeFilterToken(filters, tokens[3]);
    expect(afterRemoveStatus.statuses).toEqual(['review']);
    expect(afterRemoveStatus.quickFilters).toEqual(['mine']);

    const afterRemoveDeadline = removeFilterToken(afterRemoveStatus, tokens[5]);
    expect(afterRemoveDeadline.deadline).toBe('all');

    const clearedAdvanced = resetAdvancedFilters(filters);
    expect(countActiveAdvancedFilters(clearedAdvanced)).toBe(0);
    expect(clearedAdvanced.quickFilters).toEqual(['mine']);

    const clearedAll = resetAllFilters();
    expect(clearedAll).toEqual(DEFAULT_TASK_FILTERS);
  });

  it('sorts tasks by deadline, priority, and createdAt consistently', () => {
    const byDeadlineAsc = sortTasks(SAMPLE_TASKS.slice(0, 4), 'deadline', 'asc');
    expect(byDeadlineAsc.map((t) => t.id)).toEqual(['t-overdue', 't-today', 't-soon', 't-done']);

    const byPriorityDesc = sortTasks(SAMPLE_TASKS.slice(0, 4), 'priority', 'desc');
    expect(byPriorityDesc.map((t) => t.id)).toEqual(['t-overdue', 't-today', 't-soon', 't-done']);
  });

  it('computes kanban column counts dynamically from filtered tasks', () => {
    const unfilteredActive = filterTasks(SAMPLE_TASKS, {
      filters: DEFAULT_TASK_FILTERS,
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(getKanbanColumnCounts(unfilteredActive)).toEqual({
      new: 1,
      in_progress: 1,
      waiting: 0,
      paused: 0,
      review: 1,
      done: 1,
      cancelled: 0,
    });

    const filteredByOrg2 = filterTasks(SAMPLE_TASKS, {
      filters: { ...DEFAULT_TASK_FILTERS, organizationIds: ['org-2'] },
      organizations: ORGS,
      currentUserId: 'user-1',
      now: REF_NOW,
    });
    expect(getKanbanColumnCounts(filteredByOrg2)).toEqual({
      new: 1,
      in_progress: 0,
      waiting: 0,
      paused: 0,
      review: 1,
      done: 0,
      cancelled: 0,
    });
  });

  it('builds horizontal kanban swimlanes grouped by priority and by project', () => {
    const tasksWithProjects: Task[] = [
      { ...SAMPLE_TASKS[0], projectId: 'proj-1' }, // high, in_progress, overdue
      { ...SAMPLE_TASKS[1], projectId: 'proj-2' }, // medium, new
      { ...SAMPLE_TASKS[2], projectId: 'proj-2' }, // low, review
      { ...SAMPLE_TASKS[3] }, // low, done, no project
    ];

    const statusLanes = buildKanbanSwimlanes(tasksWithProjects, 'status', PROJECTS, ORGS, REF_NOW);
    expect(statusLanes).toHaveLength(1);
    expect(statusLanes[0].totalCount).toBe(4);
    expect(statusLanes[0].overdueCount).toBe(1);

    const noneLanes = buildKanbanSwimlanes(tasksWithProjects, 'none', PROJECTS, ORGS, REF_NOW);
    expect(noneLanes).toHaveLength(1);
    expect(noneLanes[0].totalCount).toBe(4);
    expect(noneLanes[0].overdueCount).toBe(1);

    expect(normalizeKanbanSwimlaneBy('none')).toBe('status');
    expect(normalizeKanbanSwimlaneBy('status')).toBe('status');
    expect(normalizeKanbanSwimlaneBy('priority')).toBe('priority');
    expect(normalizeKanbanSwimlaneBy('project')).toBe('project');
    expect(normalizeKanbanSwimlaneBy(null)).toBe('status');

    const priorityLanes = buildKanbanSwimlanes(
      tasksWithProjects,
      'priority',
      PROJECTS,
      ORGS,
      REF_NOW
    );
    expect(priorityLanes.map((l) => l.id)).toEqual(['high', 'medium', 'low']);
    expect(priorityLanes[0].title).toBe('Высокий приоритет');
    expect(priorityLanes[0].columnCounts.in_progress).toBe(1);
    expect(priorityLanes[0].overdueCount).toBe(1);
    expect(priorityLanes[2].totalCount).toBe(2);
    expect(priorityLanes[2].columnCounts.review).toBe(1);
    expect(priorityLanes[2].columnCounts.done).toBe(1);

    const projectLanes = buildKanbanSwimlanes(
      tasksWithProjects,
      'project',
      PROJECTS,
      ORGS,
      REF_NOW
    );
    expect(projectLanes.map((l) => l.id)).toEqual(['proj-2', 'proj-1', '__no_project__']);
    expect(projectLanes[0].title).toContain('ПМЛА-2026-02');
    expect(projectLanes[0].subtitle).toBe('АО «Уралхим»');
    expect(projectLanes[0].totalCount).toBe(2);
    expect(projectLanes[1].overdueCount).toBe(1);
    expect(projectLanes[2].kind).toBe('unassigned_project');
    expect(projectLanes[2].totalCount).toBe(1);
  });
});
