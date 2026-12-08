import { describe, expect, it } from 'vitest';
import { matchesTaskSearch } from './task-search';
import type { Task } from '../types';

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'task-1',
  title: 'ЭПБ парового котла',
  description: 'Провести неразрушающий контроль сварных швов и толщинометрию барабана',
  organizationId: 'org-1',
  assigneeId: 'user-1',
  assigneeIds: ['user-1'],
  authorId: 'user-1',
  createdAt: '2026-01-10T09:00:00.000Z',
  deadline: '2026-02-15T18:00:00.000Z',
  priority: 'high',
  status: 'in_progress',
  taskType: 'expertiza_pb',
  tags: ['котел', 'НК'],
  updatedAt: '2026-01-10T09:00:00.000Z',
  expertiseNumber: 'ЭПБ-2026-042',
  registryNumber: '77-ТУ-12345',
  waitingReason: 'Ожидаем паспорт от заказчика',
  ...overrides,
});

describe('matchesTaskSearch', () => {
  it('returns true for empty or whitespace-only query', () => {
    const task = makeTask();
    expect(matchesTaskSearch(task, '')).toBe(true);
    expect(matchesTaskSearch(task, '   ')).toBe(true);
  });

  it('matches tasks by title case-insensitively', () => {
    const task = makeTask();
    expect(matchesTaskSearch(task, 'парового')).toBe(true);
    expect(matchesTaskSearch(task, 'ПАРОВОГО КОТЛА')).toBe(true);
    expect(matchesTaskSearch(task, 'компрессор')).toBe(false);
  });

  it('matches tasks by description case-insensitively', () => {
    const task = makeTask();
    expect(matchesTaskSearch(task, 'толщинометрию')).toBe(true);
    expect(matchesTaskSearch(task, 'СВАРНЫХ ШВОВ')).toBe(true);
    expect(matchesTaskSearch(task, 'ультразвуковая дефектоскопия')).toBe(false);
  });

  it('handles missing description safely while still matching metadata fields', () => {
    const task = makeTask({ description: '' });
    expect(matchesTaskSearch(task, 'толщинометрию')).toBe(false);
    expect(matchesTaskSearch(task, 'ЭПБ-2026-042')).toBe(true);
    expect(matchesTaskSearch(task, '77-ту-12345')).toBe(true);
    expect(matchesTaskSearch(task, 'газпром', 'ООО Газпром трансгаз')).toBe(true);
    expect(matchesTaskSearch(task, 'паспорт')).toBe(true);
    expect(matchesTaskSearch(task, 'котел')).toBe(true);
  });

  it('matches tasks by organization INN preserving leading zeros', () => {
    const task = makeTask();
    expect(matchesTaskSearch(task, '0278123456', 'ООО Спецмонтаж', '0278123456')).toBe(true);
    expect(matchesTaskSearch(task, '0278', 'ООО Спецмонтаж', '0278123456')).toBe(true);
    expect(matchesTaskSearch(task, ' 0278123456 ', 'ООО Спецмонтаж', '0278123456')).toBe(true);
    expect(matchesTaskSearch(task, '9999000011', 'ООО Спецмонтаж', '0278123456')).toBe(false);
  });
});
