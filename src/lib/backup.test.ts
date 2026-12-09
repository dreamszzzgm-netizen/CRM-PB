import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from './storage';
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  createBackup,
  restoreBackup,
  serializeBackup,
  validateBackup,
} from './backup';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  throwOnceOnSet = false;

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
    if (this.throwOnceOnSet) {
      this.throwOnceOnSet = false;
      throw new Error('simulated storage failure');
    }
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

const ALL_KEYS = Object.values(STORAGE_KEYS);

const OBJECT_KEYS = new Set<string>([
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.UI_CONFIG,
  STORAGE_KEYS.CURRENT_USER,
  STORAGE_KEYS.NPA_DICTIONARIES,
  STORAGE_KEYS.CALENDAR_TASK_COLORS,
  STORAGE_KEYS.EXPERT_ORG_PROFILE,
  STORAGE_KEYS.REFERENCE_DICTIONARIES,
]);

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function seedStorage() {
  const data: Record<string, unknown> = {};
  for (const key of ALL_KEYS) {
    data[key] = OBJECT_KEYS.has(key) ? { marker: key } : [{ marker: key }];
  }

  data[STORAGE_KEYS.USERS] = [{ id: 'user-1', username: 'expert', fullName: 'Эксперт', role: 'admin' }];
  data[STORAGE_KEYS.CURRENT_USER] = { id: 'user-1', username: 'expert', fullName: 'Эксперт', role: 'admin' };
  data[STORAGE_KEYS.ORGANIZATIONS] = [
    { id: 'org-1', name: 'ООО «Тест-ОПО»', inn: '0001234567' },
  ];
  data[STORAGE_KEYS.ORG_CONTACTS] = [
    { id: 'cnt-1', organizationId: 'org-1', fullName: 'Иванов И.И.' },
  ];
  data[STORAGE_KEYS.HAZARD_OBJECTS] = [
    { id: 'opo-1', organizationId: 'org-1', name: 'Котельная №1', hazardClass: 'III' },
  ];
  data[STORAGE_KEYS.DOCUMENTS] = [
    { id: 'doc-1', organizationId: 'org-1', fileName: 'passport.pdf' },
  ];
  data[STORAGE_KEYS.EXPERTISES] = [
    { id: 'exp-1', organizationId: 'org-1', name: 'ЭПБ котла' },
  ];
  data[STORAGE_KEYS.TASKS] = [
    { id: 'task-1', organizationId: 'org-1', title: 'Проверить ЭПБ' },
  ];
  data[STORAGE_KEYS.PROJECTS] = [
    { id: 'proj-1', organizationId: 'org-1', name: 'Проект ПБ' },
  ];
  data[STORAGE_KEYS.UI_CONFIG] = { sections: { tasks: true }, nested: { deep: ['a'] } };

  for (const [key, value] of Object.entries(data)) {
    storage.setItem(key, JSON.stringify(value));
  }
  return data;
}

describe('backup envelope', () => {
  it('exports every storage key with a versioned envelope', () => {
    const seeded = seedStorage();
    const backup = createBackup();

    expect(backup.app).toBe(BACKUP_APP_ID);
    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(Number.isNaN(Date.parse(backup.exportedAt))).toBe(false);
    expect(Object.keys(backup.data).sort()).toEqual([...ALL_KEYS].sort());

    for (const key of ALL_KEYS) {
      expect(backup.data[key]).toEqual(seeded[key]);
    }
  });

  it('includes absent keys as null and does not write them back on restore', () => {
    storage.setItem(
      STORAGE_KEYS.ORGANIZATIONS,
      JSON.stringify([{ id: 'org-1', name: 'ООО «Ноль-ИНН»', inn: '0001234567' }])
    );

    const backup = createBackup();

    expect(Object.keys(backup.data).sort()).toEqual([...ALL_KEYS].sort());
    expect(backup.data[STORAGE_KEYS.COMMENTS]).toBeNull();
    expect(backup.data[STORAGE_KEYS.HISTORY]).toBeNull();

    const result = restoreBackup(serializeBackup(backup));

    expect(result.ok).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.COMMENTS)).toBeNull();
    expect(storage.getItem(STORAGE_KEYS.HISTORY)).toBeNull();
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)!)[0].inn).toBe('0001234567');
  });

  it('validates envelope shape and app id', () => {
    const valid = {
      app: BACKUP_APP_ID,
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {},
    };

    expect(validateBackup(valid).ok).toBe(true);
    expect(validateBackup(JSON.stringify(valid)).ok).toBe(true);
    expect(validateBackup({ ...valid, app: 'other-app' }).ok).toBe(false);
    expect(validateBackup({ ...valid, exportedAt: 'not-a-date' }).ok).toBe(false);
    expect(validateBackup({ ...valid, data: [] }).ok).toBe(false);
    expect(validateBackup('{broken').ok).toBe(false);
  });
});

describe('restore backup', () => {
  it('round-trips all keys and preserves leading-zero INN', () => {
    seedStorage();
    const json = serializeBackup(createBackup());
    storage.clear();

    const result = restoreBackup(json);

    expect(result.ok).toBe(true);
    for (const key of ALL_KEYS) {
      expect(storage.getItem(key)).not.toBeNull();
    }
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)!)[0].inn).toBe('0001234567');
  });

  it('rejects an unsupported schema version without touching current data', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.TASKS);
    const envelope = { ...createBackup(), schemaVersion: BACKUP_SCHEMA_VERSION + 1 };

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/верс/i);
    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe(before);
  });

  it('rejects malformed JSON without touching current data', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);

    const result = restoreBackup('{broken');

    expect(result.ok).toBe(false);
    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(before);
  });

  it('rejects malformed collection shape (object instead of array) without writing', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    const envelope = createBackup();
    envelope.data[STORAGE_KEYS.ORGANIZATIONS] = {};

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/массивом/i);
    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(before);
  });

  it('rejects malformed record missing required fields without writing', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    const envelope = createBackup();
    envelope.data[STORAGE_KEYS.ORGANIZATIONS] = [{ id: 'org-bad', inn: '7707083893' }];

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/name/i);
    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(before);
  });

  it('rejects non-object section for singleton settings without writing', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.SETTINGS);
    const envelope = createBackup();
    envelope.data[STORAGE_KEYS.SETTINGS] = ['invalid'];

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/объектом/i);
    expect(storage.getItem(STORAGE_KEYS.SETTINGS)).toBe(before);
  });

  it('rejects dangling organizationId references across collections without writing', () => {
    seedStorage();
    const before = storage.getItem(STORAGE_KEYS.HAZARD_OBJECTS);
    const envelope = createBackup();
    envelope.data[STORAGE_KEYS.HAZARD_OBJECTS] = [
      { id: 'opo-orphan', organizationId: 'org-missing', name: 'ОПО без организации' },
    ];

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join(' ')).toMatch(/org-missing/);
    expect(storage.getItem(STORAGE_KEYS.HAZARD_OBJECTS)).toBe(before);
  });

  it('does not write unknown keys from a backup', () => {
    seedStorage();
    const envelope = createBackup();
    (envelope.data as Record<string, unknown>)['evil_key'] = 'injected';

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(true);
    expect(storage.getItem('evil_key')).toBeNull();
  });

  it('leaves keys absent from the backup untouched', () => {
    seedStorage();
    const tasksBefore = storage.getItem(STORAGE_KEYS.TASKS);
    const envelope = createBackup();
    delete envelope.data[STORAGE_KEYS.TASKS];

    const result = restoreBackup(JSON.stringify(envelope));

    expect(result.ok).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe(tasksBefore);
  });

  it('rolls back current data when a storage write fails', () => {
    seedStorage();
    const before = new Map(ALL_KEYS.map((key) => [key, storage.getItem(key)]));
    storage.throwOnceOnSet = true;

    const result = restoreBackup(serializeBackup(createBackup()));

    expect(result.ok).toBe(false);
    for (const [key, value] of before) {
      expect(storage.getItem(key)).toBe(value);
    }
  });
});
