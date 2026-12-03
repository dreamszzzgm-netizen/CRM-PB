import { describe, expect, it } from 'vitest';
import type {
  Project,
  ProjectStage,
  ProjectTemplate,
  Task,
} from '../types';
import {
  buildProjectCalendarEvents,
  buildProjectTaskPlan,
  calculateProjectPlannedEndDate,
  calculateProjectProgress,
  canActivateTask,
  deriveProjectStatus,
  generateProjectNumber,
  getProjectProblemStages,
} from './project-management';

function makeTemplate(overrides: Partial<ProjectTemplate> = {}): ProjectTemplate {
  return {
    id: 'tmpl-1',
    name: 'Тестовый проект',
    description: 'Описание',
    createdAt: '2026-01-01T00:00:00.000Z',
    tasks: [
      {
        title: 'Договор',
        taskType: 'dogovor',
        priority: 'high',
        daysToDeadline: 5,
        isMandatory: true,
      },
      {
        title: 'Экспертиза',
        taskType: 'expertiza_pb',
        priority: 'high',
        daysToDeadline: 20,
        predecessorIndex: 0,
        isMandatory: true,
      },
      {
        title: 'ПМЛА',
        taskType: 'pmla',
        priority: 'medium',
        daysToDeadline: 15,
        predecessorIndexes: [0, 1],
        isMandatory: false,
      },
    ],
    ...overrides,
  };
}

function makeStage(overrides: Partial<ProjectStage> = {}): ProjectStage {
  return {
    id: 'stage-1',
    projectId: 'project-1',
    title: 'Этап',
    order: 1,
    isMandatory: true,
    taskIds: ['task-1'],
    status: 'pending',
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    number: 'ПР-2026-0001',
    name: 'Проект',
    description: '',
    organizationId: 'org-1',
    managerId: 'user-1',
    assigneeIds: ['user-1'],
    startDate: '2026-05-10',
    plannedEndDate: '2026-06-01',
    status: 'new',
    stages: [makeStage()],
    dependencies: [],
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    title: 'Задача',
    description: '',
    organizationId: 'org-1',
    assigneeId: 'user-1',
    assigneeIds: ['user-1'],
    authorId: 'user-1',
    createdAt: '2026-05-01T00:00:00.000Z',
    deadline: '2026-05-20T00:00:00.000Z',
    priority: 'medium',
    status: 'new',
    taskType: 'expertiza_pb',
    tags: [],
    projectId: 'project-1',
    projectStageId: 'stage-1',
    updatedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('нумерация и планирование проекта', () => {
  it('generateProjectNumber продолжает последовательность в рамках года', () => {
    const projects = [
      makeProject({ number: 'ПР-2026-0001' }),
      makeProject({ id: 'project-2', number: 'ПР-2026-0007' }),
      makeProject({ id: 'project-3', number: 'ПР-2025-0099' }),
    ];
    expect(generateProjectNumber(projects, new Date('2026-12-03T12:00:00Z'))).toBe('ПР-2026-0008');
    expect(generateProjectNumber([], new Date('2026-12-03T12:00:00Z'))).toBe('ПР-2026-0001');
  });

  it('buildProjectTaskPlan считает сроки от выбранной даты, а не от текущей', () => {
    const plan = buildProjectTaskPlan({
      template: makeTemplate(),
      startDate: '2026-05-10',
      defaultAssigneeId: 'user-1',
      overrides: {
        1: { deadline: '2026-06-15', assigneeId: 'user-2' },
      },
    });

    expect(plan).toHaveLength(3);
    expect(plan[0].plannedDate).toBe('2026-05-15');
    expect(plan[1].plannedDate).toBe('2026-06-15');
    expect(plan[1].assigneeId).toBe('user-2');
    expect(plan[2].plannedDate).toBe('2026-05-25');
    expect(calculateProjectPlannedEndDate(plan)).toBe('2026-06-15');
  });

  it('исключённые необязательные задачи не попадают в план и не ломают зависимости', () => {
    const plan = buildProjectTaskPlan({
      template: makeTemplate(),
      startDate: '2026-05-10',
      defaultAssigneeId: 'user-1',
      overrides: { 2: { excluded: true } },
    });

    expect(plan.map((item) => item.title)).toEqual(['Договор', 'Экспертиза']);
    expect(plan[1].dependsOnTemplateIndexes).toEqual([0]);
    expect(plan.some((item) => item.title === 'ПМЛА')).toBe(false);
  });

  it('зависимости поддерживают несколько предыдущих задач', () => {
    const plan = buildProjectTaskPlan({
      template: makeTemplate(),
      startDate: '2026-05-10',
      defaultAssigneeId: 'user-1',
    });
    expect(plan[2].dependsOnTemplateIndexes).toEqual([0, 1]);
  });
});

describe('прогресс и статусы проекта', () => {
  it('calculateProjectProgress считает задачи по состояниям и просрочку', () => {
    const project = makeProject();
    const tasks = [
      makeTask({ id: 'task-1', status: 'done' }),
      makeTask({ id: 'task-2', status: 'in_progress', deadline: '2026-05-01T00:00:00.000Z' }),
      makeTask({ id: 'task-3', status: 'waiting' }),
      makeTask({ id: 'task-4', status: 'cancelled' }),
    ];

    const progress = calculateProjectProgress(project, tasks, new Date('2026-05-10T12:00:00Z'));
    expect(progress.total).toBe(4);
    expect(progress.done).toBe(1);
    expect(progress.active).toBe(1);
    expect(progress.waiting).toBe(1);
    expect(progress.overdue).toBe(1);
    expect(progress.percent).toBe(25);
  });

  it('deriveProjectStatus не завершает проект при отменённой обязательной задаче', () => {
    const project = makeProject({
      stages: [makeStage({ isMandatory: true, taskIds: ['task-1'] })],
    });
    expect(deriveProjectStatus(project, [makeTask({ status: 'done' })])).toBe('completed');
    expect(deriveProjectStatus(project, [makeTask({ status: 'cancelled' })])).toBe('in_progress');
  });

  it('deriveProjectStatus сохраняет ручные paused и cancelled', () => {
    const project = makeProject();
    expect(deriveProjectStatus({ ...project, status: 'paused' }, [makeTask({ status: 'done' })])).toBe('paused');
    expect(deriveProjectStatus({ ...project, status: 'cancelled' }, [makeTask({ status: 'done' })])).toBe('cancelled');
  });

  it('getProjectProblemStages показывает просроченные и заблокированные этапы', () => {
    const project = makeProject({
      stages: [
        makeStage({ id: 'stage-1', order: 1, title: 'Договор', taskIds: ['task-1'], isMandatory: true }),
        makeStage({ id: 'stage-2', order: 2, title: 'Экспертиза', taskIds: ['task-2'], isMandatory: true }),
      ],
    });
    const tasks = [
      makeTask({ id: 'task-1', status: 'in_progress', deadline: '2026-05-01T00:00:00.000Z' }),
      makeTask({ id: 'task-2', status: 'waiting', deadline: '2026-06-01T00:00:00.000Z', dependsOnTaskIds: ['task-1'] }),
    ];

    const problems = getProjectProblemStages(project, tasks, new Date('2026-05-10T12:00:00Z'));
    expect(problems.map((item) => item.stage.id)).toContain('stage-1');
    expect(problems.map((item) => item.stage.id)).toContain('stage-2');
    expect(problems.find((item) => item.stage.id === 'stage-2')?.reason).toBe('blocked');
  });

  it('canActivateTask разрешает этап только после выполнения всех зависимостей', () => {
    const project = makeProject();
    const waiting = makeTask({ id: 'task-2', status: 'waiting', dependsOnTaskIds: ['task-1'] });
    expect(canActivateTask(project, waiting, [makeTask({ id: 'task-1', status: 'done' })])).toBe(true);
    expect(canActivateTask(project, waiting, [makeTask({ id: 'task-1', status: 'in_progress' })])).toBe(false);
  });
});

describe('календарь проекта', () => {
  it('buildProjectCalendarEvents включает старт, финиш и сроки задач', () => {
    const project = makeProject({ startDate: '2026-05-10', plannedEndDate: '2026-06-01' });
    const tasks = [
      makeTask({ id: 'task-1', title: 'Договор', deadline: '2026-05-15T00:00:00.000Z' }),
    ];

    const events = buildProjectCalendarEvents(project, tasks);
    expect(events.map((event) => event.type)).toEqual(['start', 'deadline', 'end']);
    expect(events[1].date).toBe('2026-05-15');
    expect(events[1].taskId).toBe('task-1');
  });
});
