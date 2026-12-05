import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS, getAuditLogs, initStorage, logAudit } from './storage';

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

const MIGRATION_EPB_KEY = 'pb_migration_checklist_epb_v1';
const MIGRATION_OTHER_KEY = 'pb_migration_checklist_other_v1';

const REMOVED_EPB_TEXTS = [
  'Неразрушающий контроль (УЗК, МК, ПВК)',
  'Поверочные прочностные расчеты и оценка остаточного ресурса',
];

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function readJson<T>(key: string): T {
  return JSON.parse(storage.getItem(key) ?? 'null') as T;
}

function seedTasks(tasks: unknown[]) {
  storage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
}

function epbTaskWithLegacyChecklist() {
  return {
    id: 'task-epb',
    taskType: 'expertiza_pb',
    checklist: [
      {
        id: 'chk-1',
        taskId: 'task-epb',
        text: REMOVED_EPB_TEXTS[0],
        isChecked: false,
        sortOrder: 1,
      },
      {
        id: 'chk-2',
        taskId: 'task-epb',
        text: REMOVED_EPB_TEXTS[1],
        isChecked: true,
        sortOrder: 2,
      },
      {
        id: 'chk-3',
        taskId: 'task-epb',
        text: 'Анализ документации объекта',
        isChecked: false,
        sortOrder: 3,
      },
    ],
  };
}

describe('initStorage — начальное заполнение', () => {
  it('заполняет пустое хранилище базовыми сущностями', () => {
    initStorage();

    for (const key of [
      STORAGE_KEYS.ORGANIZATIONS,
      STORAGE_KEYS.USERS,
      STORAGE_KEYS.HAZARD_OBJECTS,
      STORAGE_KEYS.EXPERTISES,
      STORAGE_KEYS.TASKS,
      STORAGE_KEYS.UI_CONFIG,
      STORAGE_KEYS.CURRENT_USER,
      STORAGE_KEYS.EMAIL_TEMPLATES,
      STORAGE_KEYS.DOCUMENT_LIBRARY,
    ]) {
      expect(storage.getItem(key), `ключ ${key} должен быть заполнен`).not.toBeNull();
    }

    expect(readJson<unknown[]>(STORAGE_KEYS.ORGANIZATIONS).length).toBeGreaterThan(0);
    expect(readJson<{ id: string }>(STORAGE_KEYS.CURRENT_USER).id).toBeTruthy();
    expect(readJson<unknown[]>(STORAGE_KEYS.DOCUMENT_LIBRARY)).toEqual([]);
  });

  it('не перезаписывает уже существующие данные при повторном вызове', () => {
    const customOrgs = [{ id: 'org-custom', name: 'Пользовательская организация' }];
    storage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(customOrgs));

    initStorage();
    initStorage();

    expect(readJson<unknown[]>(STORAGE_KEYS.ORGANIZATIONS)).toEqual(customOrgs);
  });
});

describe('initStorage — миграция чек-листов ЭПБ', () => {
  it('удаляет устаревшие пункты и перенумеровывает оставшиеся', () => {
    seedTasks([epbTaskWithLegacyChecklist()]);

    initStorage();

    const tasks = readJson<{ checklist: { text: string; sortOrder: number; isChecked: boolean }[] }[]>(
      STORAGE_KEYS.TASKS
    );
    const checklist = tasks[0].checklist;

    expect(checklist).toHaveLength(1);
    expect(checklist[0].text).toBe('Анализ документации объекта');
    expect(checklist[0].sortOrder).toBe(1);
    expect(checklist[0].isChecked).toBe(false);
    expect(storage.getItem(MIGRATION_EPB_KEY)).toBe('1');
  });

  it('не трогает задачи другого типа с тем же текстом пункта', () => {
    const otherTask = {
      id: 'task-other',
      taskType: 'other',
      checklist: [
        {
          id: 'chk-o1',
          taskId: 'task-other',
          text: REMOVED_EPB_TEXTS[0],
          isChecked: false,
          sortOrder: 1,
        },
      ],
    };
    seedTasks([epbTaskWithLegacyChecklist(), otherTask]);

    initStorage();

    const tasks = readJson<{ id: string; checklist: { text: string }[] }[]>(STORAGE_KEYS.TASKS);
    const untouched = tasks.find((task) => task.id === 'task-other');

    expect(untouched?.checklist).toHaveLength(1);
    expect(untouched?.checklist[0].text).toBe(REMOVED_EPB_TEXTS[0]);
  });

  it('не запускается повторно, если флаг миграции уже установлен', () => {
    seedTasks([epbTaskWithLegacyChecklist()]);
    storage.setItem(MIGRATION_EPB_KEY, '1');
    storage.setItem(MIGRATION_OTHER_KEY, '1');

    initStorage();

    const tasks = readJson<{ checklist: { text: string }[] }[]>(STORAGE_KEYS.TASKS);
    expect(tasks[0].checklist).toHaveLength(3);
    expect(tasks[0].checklist.map((item) => item.text)).toEqual(REMOVED_EPB_TEXTS.concat([
      'Анализ документации объекта',
    ]));
  });

  it('переживает повреждённый JSON в задачах и не выставляет флаг', () => {
    storage.setItem(STORAGE_KEYS.TASKS, '{битый json');

    expect(() => initStorage()).not.toThrow();

    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe('{битый json');
    // Флаг не выставляется: миграция повторится при следующей загрузке.
    expect(storage.getItem(MIGRATION_EPB_KEY)).toBeNull();
    expect(storage.getItem(MIGRATION_OTHER_KEY)).toBeNull();
  });
});

describe('logAudit — ограничение журнала', () => {
  it('обрезает журнал до 200 записей и ставит новую первой', () => {
    const existing = Array.from({ length: 250 }, (_, i) => ({
      id: `log-${i}`,
      userId: 'user-1',
      username: 'Тестовый пользователь',
      action: 'seed_action',
      entityType: 'organization',
      entityId: `org-${i}`,
      details: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    }));
    storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(existing));

    logAudit({
      userId: 'user-1',
      username: 'Тестовый пользователь',
      action: 'test_action',
      entityType: 'organization',
      entityId: 'org-target',
      details: 'проверка лимита журнала',
    });

    const logs = getAuditLogs();

    expect(logs).toHaveLength(200);
    expect(logs[0].action).toBe('test_action');
    expect(logs[0].id).not.toBe(logs[1].id);
    expect(logs[0].createdAt).toBeTruthy();
    expect(logs.filter((log) => log.action === 'test_action')).toHaveLength(1);
  });
});
