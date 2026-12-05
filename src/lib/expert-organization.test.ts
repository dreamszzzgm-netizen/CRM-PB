import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  filterExpertOrgEmployees,
  formatRuDate,
  getAccreditationExpiryInfo,
} from './expert-organization';
import {
  deleteExpertOrgEmployee,
  getAuditLogs,
  getExpertOrgEmployees,
  getExpertOrgProfile,
  initStorage,
  saveExpertOrgEmployee,
  saveExpertOrgProfile,
  STORAGE_KEYS,
} from './storage';
import { createBackup, restoreBackup, serializeBackup } from './backup';
import { INITIAL_USERS } from './mock-data';
import type { ExpertOrgEmployee } from '../types';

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
  storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getAccreditationExpiryInfo', () => {
  const refDate = new Date('2026-06-01T12:00:00');

  it('returns unlimited when isUnlimited is true', () => {
    const info = getAccreditationExpiryInfo('2020-01-01', {
      isUnlimited: true,
      referenceDate: refDate,
    });
    expect(info.state).toBe('unlimited');
    expect(info.label).toBe('Бессрочно');
  });

  it('returns unconfigured when validUntil is missing', () => {
    expect(getAccreditationExpiryInfo('', { referenceDate: refDate }).state).toBe(
      'unconfigured'
    );
  });

  it('returns expired when date is in the past', () => {
    const info = getAccreditationExpiryInfo('2026-05-20', {
      referenceDate: refDate,
    });
    expect(info.state).toBe('expired');
    expect(info.daysLeft).toBe(-12);
  });

  it('returns expiring when within warning threshold', () => {
    const info = getAccreditationExpiryInfo('2026-06-30', {
      referenceDate: refDate,
    });
    expect(info.state).toBe('expiring');
    expect(info.daysLeft).toBe(29);
  });

  it('returns valid when more than 60 days remain', () => {
    const info = getAccreditationExpiryInfo('2027-01-15', {
      referenceDate: refDate,
    });
    expect(info.state).toBe('valid');
    expect(info.daysLeft).toBeGreaterThan(60);
  });
});

describe('filterExpertOrgEmployees', () => {
  const sample: ExpertOrgEmployee[] = [
    {
      id: 'e1',
      fullName: 'Иванов Алексей Сергеевич',
      position: 'Эксперт ЭПБ',
      category: 'expert_epb',
      attestationNumber: 'НОА-1001',
      attestationArea: 'Э7 ТУ',
      ndtMethods: ['ВИК'],
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'e2',
      fullName: 'Петрова Мария Викторовна',
      position: 'Дефектоскопист',
      category: 'ndt_specialist',
      attestationNumber: 'ЛНК-2044',
      ndtMethods: ['УЗК', 'ПВК'],
      isActive: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'e3',
      fullName: 'Сидоров Олег Павлович',
      position: 'Инженер',
      category: 'staff',
      isActive: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('filters by query matching NDT methods, attestation number, and name', () => {
    expect(filterExpertOrgEmployees(sample, 'УЗК').map((e) => e.id)).toEqual([
      'e2',
    ]);
    expect(filterExpertOrgEmployees(sample, 'ноа-1001').map((e) => e.id)).toEqual([
      'e1',
    ]);
    expect(filterExpertOrgEmployees(sample, 'сидоров').map((e) => e.id)).toEqual([
      'e3',
    ]);
  });

  it('filters by category and active status', () => {
    expect(
      filterExpertOrgEmployees(sample, '', 'expert_epb', true).map((e) => e.id)
    ).toEqual(['e1']);
    expect(
      filterExpertOrgEmployees(sample, '', 'all', true).map((e) => e.id)
    ).toEqual(['e1', 'e2']);
  });
});

describe('expert organization storage and backup', () => {
  it('persists profile sections incrementally without losing prior fields', () => {
    initStorage();

    saveExpertOrgProfile({
      fullName: 'ООО «ПромЭксперт»',
      shortName: 'ООО «ПромЭксперт»',
      inn: '7712345678',
      kpp: '771201001',
      ogrn: '1157746000000',
      city: 'Москва',
      directorName: 'Смирнов И.В.',
    });

    saveExpertOrgProfile({
      licenseNumber: 'ДЭ-00-019999',
      licenseDate: '2024-03-10',
      licenseIsUnlimited: true,
      licenseWorkTypes: ['ТУ', 'ЗС'],
    });

    saveExpertOrgProfile({
      lnkName: 'ЛНК ПромЭксперт',
      lnkCertNumber: 'ЛНК-77А001234',
      lnkRegDate: '2025-01-15',
      lnkValidUntil: '2028-01-15',
      lnkMethods: ['ВИК', 'УЗК', 'МК'],
    });

    const loaded = getExpertOrgProfile();
    expect(loaded.shortName).toBe('ООО «ПромЭксперт»');
    expect(loaded.ogrn).toBe('1157746000000');
    expect(loaded.licenseNumber).toBe('ДЭ-00-019999');
    expect(loaded.licenseTerm).toBe('бессрочно');
    expect(loaded.licenseWorkTypes).toEqual(['ТУ', 'ЗС']);
    expect(loaded.lnkName).toBe('ЛНК ПромЭксперт');
    expect(loaded.lnkMethods).toEqual(['ВИК', 'УЗК', 'МК']);
  });

  it('creates, updates, deletes employees and includes them in backups', () => {
    initStorage();

    const created = saveExpertOrgEmployee({
      fullName: 'Кузнецов Д.А.',
      position: 'Эксперт ЭПБ',
      category: 'expert_epb',
      attestationNumber: 'ЭПБ-5501',
      attestationArea: 'Э11 ТУ',
      attestationValidUntil: '2027-11-30',
      ndtMethods: ['ВИК', 'УЗК'],
    });

    expect(getExpertOrgEmployees()).toHaveLength(1);
    expect(created.id).toBeTruthy();

    const updated = saveExpertOrgEmployee({
      id: created.id,
      fullName: 'Кузнецов Дмитрий Андреевич',
      position: 'Ведущий эксперт ЭПБ',
      category: 'expert_epb',
      isActive: true,
    });
    expect(updated.fullName).toBe('Кузнецов Дмитрий Андреевич');
    expect(getExpertOrgEmployees()).toHaveLength(1);

    const backupJson = serializeBackup(createBackup());
    storage.clear();
    const restoreRes = restoreBackup(backupJson);
    expect(restoreRes.ok).toBe(true);
    expect(getExpertOrgEmployees()).toHaveLength(1);
    expect(getExpertOrgEmployees()[0].fullName).toBe(
      'Кузнецов Дмитрий Андреевич'
    );

    deleteExpertOrgEmployee(created.id);
    expect(getExpertOrgEmployees()).toHaveLength(0);
    expect(
      getAuditLogs().some((l) => l.entityType === 'expert_org_employee')
    ).toBe(true);
  });

  it('formats ISO dates to DD.MM.YYYY', () => {
    expect(formatRuDate('2026-12-05')).toBe('05.12.2026');
    expect(formatRuDate('')).toBe('—');
  });
});
