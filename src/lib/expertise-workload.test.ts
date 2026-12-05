import { describe, expect, it } from 'vitest';
import {
  buildMonthlyExpertiseWorkload,
  extractAvailableWorkloadYears,
  parseExpertiseDateYearMonth,
} from './expertise-workload';
import { buildExpertiseUnifiedRows } from './expertise-unified';
import type { Expertise, ZepbRegistryRecord } from '../types';

function makeExpertise(overrides: Partial<Expertise> = {}): Expertise {
  return {
    id: overrides.id || 'exp-1',
    organizationId: 'org-1',
    name: 'Экспертиза ПБ',
    type: overrides.type || 'ТУ',
    date: overrides.date || '2026-03-15',
    term: 5,
    endDate: '2031-03-15',
    expertName: 'Иванов И.И.',
    status: 'registered',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeZepbRecord(
  overrides: Partial<ZepbRegistryRecord> = {}
): ZepbRegistryRecord {
  return {
    id: overrides.id || 'zepb-1',
    regNumber: overrides.regNumber || '77-ЗС-00010-2025',
    regDate: overrides.regDate || '2025-10-12',
    erulNumber: '',
    applicant: 'ООО «Тест»',
    applicantInnIp: '',
    applicantInnOrg: '7701010101',
    termUntil: '2030-10-12',
    zepbName: 'ЗЭПБ',
    expertiseObject: 'Здание котельной',
    expertOrgName: 'ООО «Эксперт»',
    expertOrgInn: '7712345678',
    conclusionVerdict: 'Соответствует',
    conclusionNumber: 'З-1',
    signingDate: overrides.signingDate || '2025-10-05',
    exclusionDate: '',
    importedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('parseExpertiseDateYearMonth', () => {
  it('parses ISO and Russian DD.MM.YYYY date strings', () => {
    expect(parseExpertiseDateYearMonth('2026-02-15')).toEqual({
      year: 2026,
      month: 1,
    });
    expect(parseExpertiseDateYearMonth('2026-12-05T10:20:00Z')).toEqual({
      year: 2026,
      month: 11,
    });
    expect(parseExpertiseDateYearMonth('09.08.2025')).toEqual({
      year: 2025,
      month: 7,
    });
    expect(parseExpertiseDateYearMonth('')).toBeNull();
  });
});

describe('buildMonthlyExpertiseWorkload', () => {
  const expertises: Expertise[] = [
    makeExpertise({ id: 'e1', type: 'ТУ', date: '2026-03-10' }),
    makeExpertise({ id: 'e2', type: 'ЗС', date: '2026-03-22' }),
    makeExpertise({ id: 'e3', type: 'ТУ', date: '2026-03-28' }),
    makeExpertise({ id: 'e4', type: 'ТП', date: '2026-10-04' }),
    makeExpertise({ id: 'e5', type: 'ТУ', date: '2025-10-18' }),
  ];

  const zepbRecords: ZepbRegistryRecord[] = [
    makeZepbRecord({
      id: 'z1',
      regNumber: '77-ЗС-00100-2026',
      signingDate: '2026-10-15',
    }),
    makeZepbRecord({
      id: 'z2',
      regNumber: '50-ДК-00200-2025',
      signingDate: '12.11.2025',
    }),
  ];

  const rows = buildExpertiseUnifiedRows({
    expertises,
    zepbRegistry: zepbRecords,
    organizations: [],
    hazardObjects: [],
  });

  it('extracts sorted available years for all and filtered sources', () => {
    expect(extractAvailableWorkloadYears(rows, 'all')).toEqual([2026, 2025]);
    expect(extractAvailableWorkloadYears(rows, 'own')).toEqual([2026, 2025]);
    expect(extractAvailableWorkloadYears(rows, 'imported')).toEqual([2026, 2025]);
  });

  it('aggregates 12 months for selected year with type breakdown and peak stats', () => {
    const res = buildMonthlyExpertiseWorkload(rows, {
      year: 2026,
      source: 'all',
    });

    expect(res.points).toHaveLength(12);
    expect(res.summary.total).toBe(5);
    expect(res.summary.activeMonthsCount).toBe(2);
    expect(res.summary.peakMonth?.monthIndex).toBe(2); // Март (3 шт.)
    expect(res.summary.peakMonth?.total).toBe(3);

    const march = res.points[2];
    expect(march.ТУ).toBe(2);
    expect(march.ЗС).toBe(1);
    expect(march.sharePercent).toBe(60);

    const october = res.points[9];
    expect(october.ТП).toBe(1);
    expect(october.ЗС).toBe(1);
    expect(october.total).toBe(2);
  });

  it('filters by source (own vs imported) and aggregates across all years', () => {
    const ownOnly = buildMonthlyExpertiseWorkload(rows, {
      year: 2026,
      source: 'own',
    });
    expect(ownOnly.summary.total).toBe(4);
    expect(ownOnly.points[9].total).toBe(1);

    const allYears = buildMonthlyExpertiseWorkload(rows, {
      year: 'all',
      source: 'all',
    });
    expect(allYears.summary.total).toBe(7);
    expect(allYears.points[9].total).toBe(3); // Oct 2026 (2) + Oct 2025 (1)
    expect(allYears.points[10].ДК).toBe(1); // Nov 2025
  });
});
