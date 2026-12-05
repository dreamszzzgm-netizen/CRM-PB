import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteCalendarEvent,
  getCalendarEvents,
  getCalendarTaskColors,
  resetCalendarTaskColors,
  saveCalendarEvent,
  saveCalendarTaskColors,
  saveTask,
  setCurrentUser,
  STORAGE_KEYS,
} from './storage';
import { getDefaultTaskTypeColors, normalizeTaskTypeColors } from './calendar-colors';
import { INITIAL_USERS } from './mock-data';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  storage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
  storage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.CALENDAR_EVENTS, JSON.stringify([]));
  storage.setItem(
    STORAGE_KEYS.CALENDAR_TASK_COLORS,
    JSON.stringify(getDefaultTaskTypeColors())
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('calendar events task linking', () => {
  it('creates an unlinked calendar event and persists it', () => {
    const created = saveCalendarEvent({
      title: 'Плановое совещание экспертов',
      date: '2026-12-05',
      time: '10:30',
      eventType: 'meeting',
      description: 'Согласование графика на декабрь',
    });

    expect(created.id).toBeTruthy();
    expect(created.taskId).toBeUndefined();
    expect(created.date).toBe('2026-12-05');
    expect(created.time).toBe('10:30');

    const stored = getCalendarEvents();
    expect(stored).toHaveLength(1);
    expect(stored[0].title).toBe('Плановое совещание экспертов');
  });

  it('links a calendar event to an existing task and inherits its organizationId', () => {
    const task = saveTask({
      title: 'ЭПБ газопровода высокого давления',
      organizationId: 'org-test-42',
    });

    const event = saveCalendarEvent({
      title: 'Выезд комиссии на объект',
      date: '2026-12-10',
      eventType: 'visit',
      taskId: task.id,
    });

    expect(event.taskId).toBe(task.id);
    expect(event.organizationId).toBe('org-test-42');

    const stored = getCalendarEvents();
    expect(stored[0].taskId).toBe(task.id);
    expect(stored[0].organizationId).toBe('org-test-42');
  });

  it('allows updating and unlinking a task from an existing event, and deleting the event', () => {
    const task = saveTask({
      title: 'Подготовка ПМЛА',
      organizationId: 'org-7',
    });

    const event = saveCalendarEvent({
      title: 'Сбор исходных данных',
      date: '2026-12-12',
      taskId: task.id,
    });

    const unlinked = saveCalendarEvent({
      id: event.id,
      title: event.title,
      date: event.date,
      taskId: '',
    });

    expect(unlinked.taskId).toBeUndefined();
    expect(getCalendarEvents()).toHaveLength(1);

    deleteCalendarEvent(event.id);
    expect(getCalendarEvents()).toHaveLength(0);
  });

  it('forbids viewer role from creating or deleting calendar events', () => {
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer');
    expect(viewer).toBeDefined();
    setCurrentUser(viewer!);

    expect(() =>
      saveCalendarEvent({
        title: 'Попытка создания',
        date: '2026-12-15',
      })
    ).toThrow();
  });
});

describe('calendar task-type color coding', () => {
  it('returns default colors and normalizes partial or invalid inputs', () => {
    const defaults = getDefaultTaskTypeColors();
    expect(getCalendarTaskColors()).toEqual(defaults);

    const normalized = normalizeTaskTypeColors({
      expertiza_pb: 'rose',
      pmla: 'invalid-color',
    });
    expect(normalized.expertiza_pb).toBe('rose');
    expect(normalized.pmla).toBe(defaults.pmla);
  });

  it('persists custom colors per task type and resets to defaults', () => {
    const defaults = getDefaultTaskTypeColors();
    const updated = saveCalendarTaskColors({
      expertiza_pb: 'rose',
      pmla: 'cyan',
      audit_pb: 'teal',
    });

    expect(updated.expertiza_pb).toBe('rose');
    expect(updated.pmla).toBe('cyan');
    expect(updated.audit_pb).toBe('teal');
    expect(getCalendarTaskColors()).toEqual(updated);

    const reset = resetCalendarTaskColors();
    expect(reset).toEqual(defaults);
    expect(getCalendarTaskColors()).toEqual(defaults);
  });

  it('forbids viewer role from modifying or resetting task-type colors', () => {
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer');
    expect(viewer).toBeDefined();
    setCurrentUser(viewer!);

    expect(() => saveCalendarTaskColors({ expertiza_pb: 'rose' })).toThrow();
    expect(() => resetCalendarTaskColors()).toThrow();
  });
});
