import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addTaskChecklistItem,
  appendTemplateChecklistItems,
  clearCompletedChecklistItems,
  deleteTaskChecklistItem,
  getTaskById,
  reorderTaskChecklistItem,
  saveTask,
  setAllTaskChecklistItems,
  setCurrentUser,
  STORAGE_KEYS,
  toggleTaskChecklistItem,
  updateTaskChecklistItem,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import { DEFAULT_CHECKLIST_TEMPLATES } from './checklist-templates';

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
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('task sub-tasks and checklist management', () => {
  it('adds sub-tasks with optional assignee and dueDate, and rejects empty text', () => {
    const task = saveTask({
      title: 'Комплексная ЭПБ резервуарного парка',
      organizationId: 'org-1',
      taskType: 'expertiza_pb',
      checklist: [
        {
          id: 'cl-init-1',
          taskId: '',
          text: 'Подготовительный этап',
          isChecked: false,
          sortOrder: 1,
        },
      ],
    });

    const afterAdd = addTaskChecklistItem(task.id, {
      text: 'УЗК сварных швов днища',
      assigneeId: 'user-operator-1',
      dueDate: '2026-12-20',
    });

    expect(afterAdd?.checklist).toHaveLength(2);
    expect(afterAdd?.checklist?.[1]).toMatchObject({
      taskId: task.id,
      text: 'УЗК сварных швов днища',
      isChecked: false,
      sortOrder: 2,
      assigneeId: 'user-operator-1',
      dueDate: '2026-12-20',
    });

    expect(() => addTaskChecklistItem(task.id, { text: '   ' })).toThrow();
  });

  it('toggles, edits, reorders, and clears completed sub-tasks', () => {
    const task = saveTask({
      title: 'Разработка ПМЛА',
      organizationId: 'org-2',
      taskType: 'pmla',
      checklist: [
        { id: 's1', taskId: '', text: 'Шаг 1', isChecked: false, sortOrder: 1 },
        { id: 's2', taskId: '', text: 'Шаг 2', isChecked: false, sortOrder: 2 },
        { id: 's3', taskId: '', text: 'Шаг 3', isChecked: false, sortOrder: 3 },
      ],
    });

    // Toggle s1
    const toggled = toggleTaskChecklistItem(task.id, 's1');
    expect(toggled?.checklist?.[0].isChecked).toBe(true);
    expect(toggled?.checklist?.[0].checkedAt).toBeTruthy();

    // Update s2 metadata and text
    const updated = updateTaskChecklistItem(task.id, 's2', {
      text: 'Шаг 2 (обновлённый)',
      assigneeId: 'user-admin',
      dueDate: '2026-12-18',
    });
    const s2 = updated?.checklist?.find((i) => i.id === 's2');
    expect(s2?.text).toBe('Шаг 2 (обновлённый)');
    expect(s2?.assigneeId).toBe('user-admin');
    expect(s2?.dueDate).toBe('2026-12-18');

    // Reorder s3 up -> order becomes s1, s3, s2
    const reordered = reorderTaskChecklistItem(task.id, 's3', 'up');
    expect(reordered?.checklist?.map((i) => i.id)).toEqual(['s1', 's3', 's2']);
    expect(reordered?.checklist?.map((i) => i.sortOrder)).toEqual([1, 2, 3]);

    // Clear completed (removes s1)
    const cleared = clearCompletedChecklistItems(task.id);
    expect(cleared?.checklist?.map((i) => i.id)).toEqual(['s3', 's2']);
    expect(cleared?.checklist?.map((i) => i.sortOrder)).toEqual([1, 2]);

    // Delete s3
    const deleted = deleteTaskChecklistItem(task.id, 's3');
    expect(deleted?.checklist?.map((i) => i.id)).toEqual(['s2']);
    expect(deleted?.checklist?.[0].sortOrder).toBe(1);

    // Toggle all true then false
    setAllTaskChecklistItems(task.id, true);
    expect(getTaskById(task.id)?.checklist?.every((i) => i.isChecked)).toBe(true);
    setAllTaskChecklistItems(task.id, false);
    expect(getTaskById(task.id)?.checklist?.every((i) => !i.isChecked)).toBe(true);
  });

  it('appends missing template steps without duplicating existing ones', () => {
    const firstTemplate = DEFAULT_CHECKLIST_TEMPLATES.expertiza_pb[0];
    const task = saveTask({
      title: 'ЭПБ трубопровода',
      organizationId: 'org-3',
      taskType: 'expertiza_pb',
      checklist: [
        {
          id: 'custom-1',
          taskId: '',
          text: firstTemplate,
          isChecked: true,
          sortOrder: 1,
        },
      ],
    });

    const appended = appendTemplateChecklistItems(task.id);
    expect(appended?.checklist).toHaveLength(DEFAULT_CHECKLIST_TEMPLATES.expertiza_pb.length);
    // Preserves already-checked first step
    expect(appended?.checklist?.[0].isChecked).toBe(true);
  });

  it('forbids viewer role from modifying sub-tasks', () => {
    const task = saveTask({
      title: 'Проверка доступа',
      organizationId: 'org-1',
      taskType: 'other',
      checklist: [
        { id: 'v1', taskId: '', text: 'Пункт 1', isChecked: false, sortOrder: 1 },
      ],
    });

    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer');
    expect(viewer).toBeDefined();
    setCurrentUser(viewer!);

    expect(() => addTaskChecklistItem(task.id, { text: 'Новый' })).toThrow();
    expect(() => toggleTaskChecklistItem(task.id, 'v1')).toThrow();
    expect(() => updateTaskChecklistItem(task.id, 'v1', { text: 'Изм.' })).toThrow();
    expect(() => deleteTaskChecklistItem(task.id, 'v1')).toThrow();
    expect(() => reorderTaskChecklistItem(task.id, 'v1', 'up')).toThrow();
    expect(() => setAllTaskChecklistItems(task.id, true)).toThrow();
    expect(() => appendTemplateChecklistItems(task.id)).toThrow();
    expect(() => clearCompletedChecklistItems(task.id)).toThrow();
  });
});
