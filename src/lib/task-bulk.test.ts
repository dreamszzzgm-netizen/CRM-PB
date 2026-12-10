import { describe, expect, it } from 'vitest';
import type { Expertise, HazardObject, Organization, Task } from '../types';
import {
  areAllTasksSelected,
  areSomeTasksSelected,
  buildAssigneePatch,
  buildTaskBulkEmailTargets,
  partitionBulkStatusTargets,
  pruneSelectedTaskIds,
  toggleSelectAllTaskIds,
  toggleTaskIdSelection,
} from './task-bulk';

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'task-1',
  title: 'Тестовая задача',
  description: '',
  organizationId: 'org-1',
  assigneeId: 'u-1',
  assigneeIds: ['u-1'],
  headExecutorId: 'u-1',
  authorId: 'u-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  deadline: '2026-12-31T00:00:00.000Z',
  priority: 'medium',
  status: 'new',
  taskType: 'other',
  tags: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

describe('утилиты массового выбора задач', () => {
  it('отсеивает скрытые и дублирующиеся ID при изменении видимого списка', () => {
    const visible = [makeTask({ id: 't1' }), makeTask({ id: 't3' })];
    expect(pruneSelectedTaskIds(['t2', 't1', 't1', 't3', 't9'], visible)).toEqual(['t1', 't3']);
    expect(pruneSelectedTaskIds(['t1'], [])).toEqual([]);
  });

  it('переключает отдельный ID и состояние «Выбрать все»', () => {
    const visible = [makeTask({ id: 't1' }), makeTask({ id: 't2' })];
    let selected = toggleTaskIdSelection([], 't1');
    expect(selected).toEqual(['t1']);
    expect(areSomeTasksSelected(selected, visible)).toBe(true);
    expect(areAllTasksSelected(selected, visible)).toBe(false);

    selected = toggleSelectAllTaskIds(selected, visible);
    expect(selected).toEqual(['t1', 't2']);
    expect(areAllTasksSelected(selected, visible)).toBe(true);
    expect(areSomeTasksSelected(selected, visible)).toBe(false);

    selected = toggleSelectAllTaskIds(selected, visible);
    expect(selected).toEqual([]);

    expect(toggleTaskIdSelection(['t1', 't2'], 't1')).toEqual(['t2']);
  });

  it('сохраняет соисполнителей при пакетной смене ответственного', () => {
    const patch = buildAssigneePatch({ assigneeIds: ['u-1', 'u-2'] }, 'u-3');
    expect(patch).toEqual({
      assigneeId: 'u-3',
      headExecutorId: 'u-3',
      assigneeIds: ['u-3', 'u-1', 'u-2'],
    });
  });

  it('блокирует закрытие задач expertiza_pb с незаполненными полями заявления', () => {
    const org: Organization = {
      id: 'org-1',
      name: 'ООО «Промтест»',
      inn: '7701234567',
      address: '',
      phone: '',
      email: '',
      allowNotifications: false,
      addedDate: '2026-01-01',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const opo: HazardObject = {
      id: 'opo-1',
      organizationId: 'org-1',
      name: 'Склад ГСМ',
      address: '',
      regNumber: '',
      hazardClass: 'III',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const exp: Expertise = {
      id: 'exp-1',
      organizationId: 'org-1',
      name: 'ЭПБ здания',
      type: 'ЗС',
      date: '2026-01-01',
      term: 5,
      endDate: '2031-01-01',
      expertName: 'Иванов И.И.',
      status: 'in_progress',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const epbTask = makeTask({
      id: 't-epb',
      taskType: 'expertiza_pb',
      expertiseId: exp.id,
      opoLinks: [{ id: 'l-1', taskId: 't-epb', opoId: opo.id }],
    });
    const otherTask = makeTask({ id: 't-other', taskType: 'other' });

    const res = partitionBulkStatusTargets({
      taskIds: ['t-epb', 't-other'],
      nextStatus: 'done',
      tasks: [epbTask, otherTask],
      organizations: [org],
      hazardObjects: [opo],
      expertises: [exp],
      nomenclatureItems: [],
    });

    expect(res.allowed.map((t) => t.id)).toEqual(['t-other']);
    expect(res.blocked).toHaveLength(1);
    expect(res.blocked[0].task.id).toBe('t-epb');
    expect(res.blocked[0].missingFields.length).toBeGreaterThan(0);

    // Non-closing statuses should allow epbTask without blocking
    const inProgressRes = partitionBulkStatusTargets({
      taskIds: ['t-epb', 't-other'],
      nextStatus: 'in_progress',
      tasks: [epbTask, otherTask],
      organizations: [org],
      hazardObjects: [opo],
      expertises: [exp],
      nomenclatureItems: [],
    });
    expect(inProgressRes.allowed.map((t) => t.id)).toEqual(['t-epb', 't-other']);
    expect(inProgressRes.blocked).toHaveLength(0);
  });

  it('формирует цели массовой рассылки из выбранных задач со связью организации, ЭПБ и ОПО', () => {
    const org: Organization = {
      id: 'org-1',
      name: 'ООО «Промтест»',
      inn: '7701234567',
      address: '',
      phone: '',
      email: 'info@promtest.ru',
      allowNotifications: true,
      addedDate: '2026-01-01',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const opo: HazardObject = {
      id: 'opo-1',
      organizationId: 'org-1',
      name: 'Котельная № 1',
      address: '',
      regNumber: 'А01-0001-0001',
      hazardClass: 'III',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const exp: Expertise = {
      id: 'exp-1',
      organizationId: 'org-1',
      hazardObjectId: 'opo-1',
      name: 'ЭПБ котлов',
      type: 'ТУ',
      conclusionNumber: 'ЭПБ-2026-01',
      date: '2026-01-01',
      term: 5,
      endDate: '2031-01-01',
      expertName: 'Иванов И.И.',
      status: 'in_progress',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const t1 = makeTask({
      id: 't1',
      title: 'Провести ЭПБ котлов',
      expertiseId: 'exp-1',
      expertiseNumber: 'ЭПБ-2026-01',
      organizationId: 'org-1',
    });
    const t2 = makeTask({
      id: 't2',
      title: 'Запросить документы по ОПО',
      organizationId: 'org-1',
      opoLinks: [{ id: 'l1', taskId: 't2', opoId: 'opo-1' }],
    });

    const targets = buildTaskBulkEmailTargets({
      selectedTaskIds: ['t2', 'missing', 't1'],
      tasks: [t1, t2],
      organizations: [org],
      expertises: [exp],
      hazardObjects: [opo],
    });

    expect(targets).toHaveLength(2);
    expect(targets[0]).toMatchObject({
      key: 'task:t2',
      label: 'Запросить документы по ОПО',
      expertise: null,
      organization: org,
      opo,
      applicantName: 'ООО «Промтест»',
    });
    expect(targets[1]).toMatchObject({
      key: 'task:t1',
      label: 'ЭПБ-2026-01 — Провести ЭПБ котлов',
      expertise: exp,
      organization: org,
      opo,
    });
    expect(
      buildTaskBulkEmailTargets({
        selectedTaskIds: [],
        tasks: [t1],
        organizations: [org],
        expertises: [exp],
        hazardObjects: [opo],
      })
    ).toEqual([]);
  });
});

