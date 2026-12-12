import { describe, expect, it } from 'vitest';
import { getOrgSearchRank, matchesOrgSearch } from './org-search';
import type { HazardObject, Organization } from '../types';

const makeOrg = (overrides: Partial<Organization> = {}): Organization => ({
  id: 'org-1',
  name: 'ООО «ГазТехМонтаж»',
  shortName: 'ГазТехМонтаж',
  inn: '0278123456',
  phone: '',
  email: '',
  addedDate: '2026-01-01',
  allowNotifications: true,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const OPOS: Pick<HazardObject, 'name' | 'regNumber'>[] = [
  { name: 'Сеть газопотребления ГазТехМонтаж', regNumber: 'А42-00123-2024' },
];

describe('org-search', () => {
  it('ranks exact name (with or without legal form) and exact INN ahead of partial/OPO matches', () => {
    const exactOrg = makeOrg({ id: 'exact', name: 'ООО «ГазТехМонтаж»', inn: '7701234567' });
    const partialOrg = makeOrg({
      id: 'partial',
      name: 'ООО «ГазТехМонтаж-Сервис»',
      shortName: 'ГазТехМонтаж-Сервис',
      inn: '7701234568',
    });
    const opoLinkedOrg = makeOrg({
      id: 'opo-only',
      name: 'АО «ЭнергоСтрой»',
      shortName: 'ЭнергоСтрой',
      inn: '7709998877',
    });

    const exactRank = getOrgSearchRank(exactOrg, [], 'ГазТехМонтаж');
    const partialRank = getOrgSearchRank(partialOrg, [], 'ГазТехМонтаж');
    const opoRank = getOrgSearchRank(opoLinkedOrg, OPOS, 'ГазТехМонтаж');

    expect(exactRank).toBe(400);
    expect(partialRank).toBe(300);
    expect(opoRank).toBe(100);
    expect(exactRank).toBeGreaterThan(partialRank);
    expect(partialRank).toBeGreaterThan(opoRank);
  });

  it('does not turn a quote-only query into a match on every organization', () => {
    expect(matchesOrgSearch(makeOrg(), OPOS, '«»')).toBe(false);
  });

  it('matches INN preserving leading zeros and ranks exact INN match as 400', () => {
    const orgLeadingZero = makeOrg({ inn: '0278123456' });
    expect(matchesOrgSearch(orgLeadingZero, [], '0278123456')).toBe(true);
    expect(getOrgSearchRank(orgLeadingZero, [], '0278123456')).toBe(400);
    expect(getOrgSearchRank(orgLeadingZero, [], '0278')).toBe(300);
    expect(matchesOrgSearch(orgLeadingZero, [], '999999')).toBe(false);
  });
});
