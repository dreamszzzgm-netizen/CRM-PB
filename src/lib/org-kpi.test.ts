import { describe, expect, it } from 'vitest';
import type {
  DocumentItem,
  Expertise,
  Organization,
  ZepbRegistryRecord,
} from '../types';
import { buildOrgKpiStats } from './org-kpi';

const makeOrg = (
  overrides: Partial<Organization> & { id: string }
): Organization => ({
  name: 'ООО «Тест»',
  inn: '7708123456',
  phone: '+7 495 000-00-00',
  email: 'test@example.com',
  addedDate: '2026-01-10',
  allowNotifications: true,
  createdAt: '2026-01-10T09:00:00Z',
  updatedAt: '2026-01-10T09:00:00Z',
  ...overrides,
});

const makeDoc = (
  overrides: Partial<DocumentItem> & { id: string; organizationId: string }
): DocumentItem => ({
  docType: 'Заключение ЭПБ',
  fileName: 'doc.pdf',
  date: '2026-01-10',
  term: 5,
  endDate: '2031-01-10',
  version: 1,
  createdAt: '2026-01-10T09:00:00Z',
  updatedAt: '2026-01-10T09:00:00Z',
  ...overrides,
});

const makeExpertise = (
  overrides: Partial<Expertise> & { id: string; organizationId: string }
): Expertise => ({
  name: 'ЭПБ котла',
  type: 'ТУ',
  date: '2026-01-10',
  term: 5,
  endDate: '2031-01-10',
  expertName: 'Иванов И.И.',
  status: 'in_progress',
  createdAt: '2026-01-10T09:00:00Z',
  updatedAt: '2026-01-10T09:00:00Z',
  ...overrides,
});

const makeZepb = (overrides: Partial<ZepbRegistryRecord> & { id: string }) =>
  ({
    regNumber: '77-ТУ-00001-2026',
    regDate: '2026-01-10',
    erulNumber: '',
    applicant: '',
    applicantInnIp: '',
    applicantInnOrg: '',
    termUntil: '2031-01-10',
    zepbName: '',
    expertiseObject: '',
    expertOrgName: '',
    expertOrgInn: '',
    ...overrides,
  }) as ZepbRegistryRecord;

const NOW = new Date(2026, 11, 1); // 2026-12-01, локальное время

describe('buildOrgKpiStats', () => {
  it('возвращает нули для пустых данных', () => {
    const stats = buildOrgKpiStats({
      organizations: [],
      documents: [],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats).toEqual({
      totalOrgs: 0,
      archivedOrgsCount: 0,
      ownExpertisesCount: 0,
      importedZepbCount: 0,
      actualDocsCount: 0,
      expiredDocsCount: 0,
      attentionOrgsCount: 0,
      expiredOrgsCount: 0,
      expiringOrgsCount: 0,
    });
  });

  it('считает только неархивные организации и отдельно архивные', () => {
    const stats = buildOrgKpiStats({
      organizations: [
        makeOrg({ id: 'org-1' }),
        makeOrg({ id: 'org-2' }),
        makeOrg({ id: 'org-3', archived: true }),
      ],
      documents: [],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.totalOrgs).toBe(2);
    expect(stats.archivedOrgsCount).toBe(1);
  });

  it('считает собственные экспертизы и импортированные записи реестра отдельно', () => {
    const stats = buildOrgKpiStats({
      organizations: [makeOrg({ id: 'org-1' })],
      documents: [],
      expertises: [
        makeExpertise({ id: 'exp-1', organizationId: 'org-1' }),
        makeExpertise({ id: 'exp-2', organizationId: 'org-1' }),
      ],
      zepbRegistry: [
        makeZepb({ id: 'zepb-1', linkedExpertiseId: 'exp-1' }),
        makeZepb({ id: 'zepb-2' }),
        makeZepb({ id: 'zepb-3', linkedExpertiseId: 'exp-deleted' }),
      ],
      now: NOW,
    });

    expect(stats.ownExpertisesCount).toBe(2);
    expect(stats.importedZepbCount).toBe(2);
  });

  it('считает актуальными документы без срока и с будущим сроком', () => {
    const stats = buildOrgKpiStats({
      organizations: [makeOrg({ id: 'org-1' })],
      documents: [
        makeDoc({ id: 'doc-future', organizationId: 'org-1', endDate: '2027-05-01' }),
        makeDoc({ id: 'doc-today', organizationId: 'org-1', endDate: '2026-12-01' }),
        makeDoc({ id: 'doc-empty', organizationId: 'org-1', endDate: '' }),
        makeDoc({ id: 'doc-expired', organizationId: 'org-1', endDate: '2026-06-01' }),
      ],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.actualDocsCount).toBe(3);
    expect(stats.expiredDocsCount).toBe(1);
  });

  it('не учитывает документы архивных организаций', () => {
    const stats = buildOrgKpiStats({
      organizations: [
        makeOrg({ id: 'org-active' }),
        makeOrg({ id: 'org-archived', archived: true }),
      ],
      documents: [
        makeDoc({ id: 'doc-active', organizationId: 'org-active' }),
        makeDoc({
          id: 'doc-archived',
          organizationId: 'org-archived',
          endDate: '2020-01-01',
        }),
      ],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.actualDocsCount).toBe(1);
    expect(stats.expiredDocsCount).toBe(0);
    expect(stats.attentionOrgsCount).toBe(0);
  });

  it('разделяет организации с просроченными и истекающими сроками', () => {
    const stats = buildOrgKpiStats({
      organizations: [
        makeOrg({ id: 'org-expired' }),
        makeOrg({ id: 'org-expiring' }),
        makeOrg({ id: 'org-ok' }),
      ],
      documents: [
        makeDoc({ id: 'doc-1', organizationId: 'org-expired', endDate: '2026-11-01' }),
        makeDoc({ id: 'doc-2', organizationId: 'org-expiring', endDate: '2027-01-15' }),
        makeDoc({ id: 'doc-3', organizationId: 'org-ok', endDate: '2029-01-15' }),
      ],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.attentionOrgsCount).toBe(2);
    expect(stats.expiredOrgsCount).toBe(1);
    expect(stats.expiringOrgsCount).toBe(1);
  });

  it('учитывает просроченную экспертизу организации', () => {
    const stats = buildOrgKpiStats({
      organizations: [makeOrg({ id: 'org-1' })],
      documents: [],
      expertises: [
        makeExpertise({
          id: 'exp-1',
          organizationId: 'org-1',
          endDate: '2026-03-01',
        }),
      ],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.attentionOrgsCount).toBe(1);
    expect(stats.expiredOrgsCount).toBe(1);
  });

  it('держит границы окна истечения: сегодня и +60 дней в норме по сроку, +61 — нет', () => {
    const stats = buildOrgKpiStats({
      organizations: [
        makeOrg({ id: 'org-today' }),
        makeOrg({ id: 'org-60' }),
        makeOrg({ id: 'org-61' }),
      ],
      documents: [
        makeDoc({ id: 'doc-today', organizationId: 'org-today', endDate: '2026-12-01' }),
        makeDoc({ id: 'doc-60', organizationId: 'org-60', endDate: '2027-01-30' }),
        makeDoc({ id: 'doc-61', organizationId: 'org-61', endDate: '2027-01-31' }),
      ],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.attentionOrgsCount).toBe(2);
    expect(stats.expiredOrgsCount).toBe(0);
    expect(stats.expiringOrgsCount).toBe(2);
  });

  it('игнорирует документы без даты и с некорректной датой', () => {
    const stats = buildOrgKpiStats({
      organizations: [makeOrg({ id: 'org-1' })],
      documents: [
        makeDoc({ id: 'doc-bad', organizationId: 'org-1', endDate: 'не дата' }),
      ],
      expertises: [],
      zepbRegistry: [],
      now: NOW,
    });

    expect(stats.actualDocsCount).toBe(1);
    expect(stats.attentionOrgsCount).toBe(0);
  });
});
