import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_REFERENCE_DICTIONARIES,
  REFERENCE_DICTIONARY_META,
  findOpoAutoFillByFullName,
  getExpertiseDictionaryKeyByType,
  getExpertiseNameSuggestions,
  hasDictionaryValue,
  parseBulkDictionaryEntries,
} from './reference-dictionaries';
import {
  STORAGE_KEYS,
  addReferenceDictionaryItem,
  getReferenceDictionaries,
  initStorage,
  saveReferenceDictionaries,
  setCurrentUser,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import { createBackup, restoreBackup, serializeBackup } from './backup';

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
  initStorage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reference dictionaries seeds & helpers', () => {
  it('defines metadata for all 11 fillable dictionaries with requested initial items', () => {
    expect(REFERENCE_DICTIONARY_META).toHaveLength(11);
    expect(INITIAL_REFERENCE_DICTIONARIES.expertiseNamesTu).toHaveLength(10);
    expect(INITIAL_REFERENCE_DICTIONARIES.expertiseNamesTu).toContain(
      'Сосуд для хранения СУГ'
    );
    expect(INITIAL_REFERENCE_DICTIONARIES.expertiseNamesTu).toContain(
      'Газопровод высокого давления'
    );
    expect(INITIAL_REFERENCE_DICTIONARIES.expertiseNamesZs).toEqual([
      'Площадка многотопливной автомобильной заправочной станции',
      'Здание котельной',
      'Здание операторной',
      'Дымовой трубы котельной',
    ]);
    expect(INITIAL_REFERENCE_DICTIONARIES.opoFullNames).toEqual([
      'Сеть газопотребления',
      'Станция газонаполнительная',
      'Станция газозаправочная (автомобильная)',
      'Отдельно стоящий сушильный участок растительного сырья',
      'Система теплоснабжения',
    ]);
    expect(INITIAL_REFERENCE_DICTIONARIES.opoSectionCodes).toContain('XI.');
    expect(INITIAL_REFERENCE_DICTIONARIES.opoSectionCodes).toContain('XVI.');
  });

  it('resolves expertise name dictionary by expertise type', () => {
    expect(getExpertiseDictionaryKeyByType('ТУ')).toBe('expertiseNamesTu');
    expect(getExpertiseDictionaryKeyByType('ЗС')).toBe('expertiseNamesZs');
    expect(getExpertiseDictionaryKeyByType('ТП')).toBe('expertiseNamesTp');
    expect(getExpertiseDictionaryKeyByType('ДК')).toBe('expertiseNamesDk');
    expect(getExpertiseDictionaryKeyByType('ДЛ')).toBe('expertiseNamesDl');
    expect(getExpertiseDictionaryKeyByType('')).toBeNull();

    expect(
      getExpertiseNameSuggestions(INITIAL_REFERENCE_DICTIONARIES, 'ЗС')
    ).toEqual(INITIAL_REFERENCE_DICTIONARIES.expertiseNamesZs);
  });

  it('matches dictionary entries case-insensitively with whitespace normalization', () => {
    expect(
      hasDictionaryValue(
        INITIAL_REFERENCE_DICTIONARIES.opoFullNames,
        '  сеть   газопотребления '
      )
    ).toBe(true);
    expect(
      hasDictionaryValue(
        INITIAL_REFERENCE_DICTIONARIES.opoFullNames,
        'Нетиповой объект ОПО'
      )
    ).toBe(false);
  });

  it('auto-fills typicalName and industryCode when Полное наименование ОПО is Сеть газопотребления', () => {
    const rule = findOpoAutoFillByFullName(
      INITIAL_REFERENCE_DICTIONARIES,
      '  сеть газопотребления '
    );
    expect(rule).toBeDefined();
    expect(rule?.typicalName).toBe(
      'Сеть газопотребления (наименование эксплуатирующей организации или ее отдельной территории)'
    );
    expect(rule?.industryCode).toBe(
      'XI. Опасные производственные объекты газоснабжения'
    );
  });

  it('parses bulk multi-line dictionary entries and deduplicates ignoring case and extra whitespace', () => {
    const parsed = parseBulkDictionaryEntries(`
      Сосуд для хранения СУГ

        сосуд для хранения   суг
      Паровой котел
      \u0020\u0020\u0020\u0020\u0020\u0020
      Газопровод среднего давления\u0020\u0020
      ПАРОВОЙ КОТЕЛ
    `);
    expect(parsed).toEqual([
      'Сосуд для хранения СУГ',
      'Паровой котел',
      'Газопровод среднего давления',
    ]);
  });
});

describe('reference dictionaries storage & permissions', () => {
  it('saves custom items and OPO auto-fill link to localStorage and avoids duplicates', () => {
    const added = addReferenceDictionaryItem('expertiseNamesTp', 'Проект техперевооружения котельной');
    expect(added.added).toBe(true);
    expect(added.dictionaries.expertiseNamesTp).toContain(
      'Проект техперевооружения котельной'
    );

    const dup = addReferenceDictionaryItem(
      'expertiseNamesTp',
      '  проект техперевооружения КОТЕЛЬНОЙ '
    );
    expect(dup.added).toBe(false);

    const opoAdded = addReferenceDictionaryItem(
      'opoFullNames',
      'Площадка нефтебазы',
      {
        typicalName: 'Склад нефти и нефтепродуктов',
        industryCode: 'IX.',
      }
    );
    expect(opoAdded.added).toBe(true);
    const reloaded = getReferenceDictionaries();
    expect(reloaded.opoFullNames).toContain('Площадка нефтебазы');
    expect(reloaded.opoTypicalNames).toContain('Склад нефти и нефтепродуктов');
    expect(reloaded.opoSectionCodes).toContain('IX.');

    const rule = findOpoAutoFillByFullName(reloaded, 'Площадка нефтебазы');
    expect(rule?.typicalName).toBe('Склад нефти и нефтепродуктов');
    expect(rule?.industryCode).toBe('IX.');
  });

  it('blocks dictionary mutations for viewer role', () => {
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer');
    expect(viewer).toBeDefined();
    setCurrentUser(viewer!);

    expect(() =>
      addReferenceDictionaryItem('oktmoCodes', '45301000')
    ).toThrow(/просмотра/i);

    expect(() =>
      saveReferenceDictionaries(INITIAL_REFERENCE_DICTIONARIES)
    ).toThrow(/просмотра/i);
  });

  it('includes reference dictionaries in backup and restore', () => {
    addReferenceDictionaryItem('siteNames', 'Участок наполнения баллонов');
    addReferenceDictionaryItem('expertisePurposes', 'Для хранения СУГ');
    addReferenceDictionaryItem('oktmoCodes', '45301000');

    const json = serializeBackup(createBackup());
    storage.clear();
    const res = restoreBackup(json);
    expect(res.ok).toBe(true);

    const restored = getReferenceDictionaries();
    expect(restored.siteNames).toContain('Участок наполнения баллонов');
    expect(restored.expertisePurposes).toContain('Для хранения СУГ');
    expect(restored.oktmoCodes).toContain('45301000');
    expect(storage.getItem(STORAGE_KEYS.REFERENCE_DICTIONARIES)).not.toBeNull();
  });
});
