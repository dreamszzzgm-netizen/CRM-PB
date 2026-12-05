import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrgType } from '../types';
import { getOrganizationById, saveOrganization } from './storage';
import {
  isShortNameApplicable,
  normalizeOrganizationShortName,
} from './organization-fields';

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

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isShortNameApplicable', () => {
  it('разрешает поле только для юридического лица', () => {
    expect(isShortNameApplicable({ orgType: 'legal_entity' })).toBe(true);
    expect(isShortNameApplicable({ orgType: 'individual_entrepreneur' })).toBe(false);
    expect(isShortNameApplicable({ orgType: 'branch' })).toBe(false);
  });

  it('считает старые записи без orgType юридическим лицом', () => {
    expect(isShortNameApplicable({})).toBe(true);
  });
});

describe('normalizeOrganizationShortName', () => {
  it('обрезает внешние пробелы и сохраняет регистр и кавычки', () => {
    expect(
      normalizeOrganizationShortName('legal_entity', '  ООО «Вертикаль»  ')
    ).toBe('ООО «Вертикаль»');
    expect(normalizeOrganizationShortName('legal_entity', undefined)).toBe('');
  });

  it('возвращает пустую строку для ИП и филиала', () => {
    const value = '  ООО «Вертикаль»  ';
    expect(normalizeOrganizationShortName('individual_entrepreneur', value)).toBe('');
    expect(normalizeOrganizationShortName('branch', value)).toBe('');
  });
});

describe('storage shortName', () => {
  it('сохраняет и читает сокращённое наименование юрлица', () => {
    const orgType: OrgType = 'legal_entity';
    const saved = saveOrganization({
      name: 'ООО «Вертикаль»',
      inn: '7708123456',
      orgType,
      shortName: normalizeOrganizationShortName(orgType, '  ООО «Вертикаль»  '),
    });

    expect(saved.shortName).toBe('ООО «Вертикаль»');
    expect(getOrganizationById(saved.id)?.shortName).toBe('ООО «Вертикаль»');
  });

  it('не пишет короткое имя для ИП и филиала', () => {
    for (const orgType of ['individual_entrepreneur', 'branch'] as const) {
      const saved = saveOrganization({
        name: 'Тестовая организация',
        inn: orgType === 'individual_entrepreneur' ? '770812345678' : '7708123456',
        orgType,
        shortName: normalizeOrganizationShortName(orgType, 'ООО «Вертикаль»'),
      });

      expect(saved.shortName).toBe('');
    }
  });

  it('сохраняет existing shortName при частичном обновлении', () => {
    const saved = saveOrganization({
      name: 'ООО «Вертикаль»',
      inn: '7708123456',
      orgType: 'legal_entity',
      shortName: 'ООО «Вертикаль»',
    });

    saveOrganization({
      id: saved.id,
      name: saved.name,
      inn: saved.inn,
      legalForm: 'ООО',
    });

    expect(getOrganizationById(saved.id)?.shortName).toBe('ООО «Вертикаль»');
  });
});
