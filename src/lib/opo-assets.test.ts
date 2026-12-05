import { describe, expect, it } from 'vitest';
import { Expertise, HazardObject } from '../types';
import {
  getOpoRtnStatus,
  removeBuildingStructure,
  removeTechnicalDevice,
  setTechnicalDeviceNumberType,
  upsertBuildingStructure,
  upsertTechnicalDevice,
} from './opo-assets';

const baseOpo: HazardObject = {
  id: 'opo-test',
  organizationId: 'org-1',
  name: 'Тестовый ОПО',
  address: 'г. Москва',
  regNumber: 'А01-12490-0001',
  hazardClass: 'II',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const makeExp = (overrides: Partial<Expertise>): Expertise => ({
  id: 'exp-1',
  organizationId: 'org-1',
  hazardObjectId: 'opo-test',
  name: 'ЭПБ',
  type: 'ТУ',
  date: '2025-01-01',
  term: 5,
  endDate: '2028-01-01',
  expertName: 'Иванов И.И.',
  status: 'registered',
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-01-01T00:00:00Z',
  ...overrides,
});

describe('opo-assets helpers', () => {
  it('adds, updates, switches numberType and deletes technical devices', () => {
    const afterAdd = upsertTechnicalDevice([], {
      name: 'Сосуд под давлением',
      brandModel: 'РГС-50',
      numberType: 'factory',
      numberValue: 'ЗВ-102',
      regNumber: '77-0012',
      characteristics: 'P=1.6 МПа, V=50 м3',
      manufactureYear: '2018',
      commissioningYear: '2019',
    });

    expect(afterAdd).toHaveLength(1);
    expect(afterAdd[0].numberType).toBe('factory');
    expect(afterAdd[0].numberValue).toBe('ЗВ-102');

    const switched = setTechnicalDeviceNumberType(afterAdd, afterAdd[0].id, 'inventory');
    expect(switched[0].numberType).toBe('inventory');

    const updated = upsertTechnicalDevice(switched, {
      id: switched[0].id,
      name: 'Сосуд под давлением (модернизированный)',
      brandModel: 'РГС-50М',
      numberType: 'inventory',
      numberValue: 'ИНВ-884',
      regNumber: '77-0012',
      characteristics: 'P=2.0 МПа',
      manufactureYear: '2018',
      commissioningYear: '2020',
    });

    expect(updated).toHaveLength(1);
    expect(updated[0].name).toBe('Сосуд под давлением (модернизированный)');
    expect(updated[0].numberType).toBe('inventory');
    expect(updated[0].numberValue).toBe('ИНВ-884');

    const afterRemove = removeTechnicalDevice(updated, updated[0].id);
    expect(afterRemove).toHaveLength(0);
  });

  it('adds, updates and deletes buildings and structures', () => {
    const afterAdd = upsertBuildingStructure([], {
      name: 'Здание котельной',
      area: '420',
      width: '14',
      length: '30',
      height: '9.5',
      constructionYear: '2014',
      commissioningYear: '2015',
      cadastralNumber: '77:01:0004012:104',
    });

    expect(afterAdd).toHaveLength(1);
    expect(afterAdd[0]).toMatchObject({
      name: 'Здание котельной',
      area: '420',
      width: '14',
      length: '30',
      height: '9.5',
      constructionYear: '2014',
      commissioningYear: '2015',
      cadastralNumber: '77:01:0004012:104',
    });

    const updated = upsertBuildingStructure(afterAdd, {
      id: afterAdd[0].id,
      name: 'Здание котельной №1',
      area: '450',
      width: '15',
      length: '30',
      height: '10',
      constructionYear: '2014',
      commissioningYear: '2015',
      cadastralNumber: '77:01:0004012:104',
    });

    expect(updated).toHaveLength(1);
    expect(updated[0].area).toBe('450');

    const afterRemove = removeBuildingStructure(updated, updated[0].id);
    expect(afterRemove).toHaveLength(0);
  });

  it('computes green, yellow, red, and none RTN inspection status from expertise expiration', () => {
    const now = new Date(2026, 11, 5); // 2026-12-05

    const noneRes = getOpoRtnStatus({ opo: baseOpo, expertises: [], now });
    expect(noneRes.tone).toBe('none');

    const greenRes = getOpoRtnStatus({
      opo: baseOpo,
      expertises: [makeExp({ endDate: '2027-06-15' })],
      now,
    });
    expect(greenRes.tone).toBe('green');

    const yellowRes = getOpoRtnStatus({
      opo: baseOpo,
      expertises: [makeExp({ endDate: '2027-01-10' })],
      now,
    });
    expect(yellowRes.tone).toBe('yellow');

    const redRes = getOpoRtnStatus({
      opo: baseOpo,
      expertises: [
        makeExp({ id: 'exp-ok', endDate: '2028-01-01' }),
        makeExp({ id: 'exp-old', endDate: '2026-11-01', status: 'expired' }),
      ],
      now,
    });
    expect(redRes.tone).toBe('red');
  });
});
