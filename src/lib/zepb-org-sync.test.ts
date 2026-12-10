import { describe, expect, it } from 'vitest';
import type { Organization, ZepbRegistryRecord } from '../types';
import {
  buildZepbOrganizationDrafts,
  evaluateZepbOrganizationDrafts,
  resolveOrganizationByZepbInn,
} from './zepb-org-sync';

function makeOrg(overrides: Partial<Organization> = {}): Organization {
  return {
    id: 'org-1',
    name: 'ООО «ПромГазСервис»',
    inn: '0077012345',
    orgType: 'legal_entity',
    phone: '',
    email: '',
    addedDate: '2026-01-10',
    allowNotifications: true,
    createdAt: '2026-01-10T00:00:00.000Z',
    updatedAt: '2026-01-10T00:00:00.000Z',
    ...overrides,
  };
}

function makeZepb(overrides: Partial<ZepbRegistryRecord> = {}): ZepbRegistryRecord {
  return {
    id: 'zepb-1',
    regNumber: '77-ТУ-00001-2026',
    regDate: '2026-02-10',
    erulNumber: 'ЕРУЛ-1',
    applicant: 'ООО «Новый Заявитель»',
    applicantInnIp: '',
    applicantInnOrg: '7708123456',
    termUntil: '2031-02-10',
    zepbName: 'ЭПБ котла',
    expertiseObject: 'Котёл ДЕ-10-14',
    expertOrgName: 'ООО «Эксперт»',
    expertOrgInn: '7709998877',
    conclusionVerdict: 'Соответствует',
    conclusionNumber: '01/26-ТУ-2026',
    signingDate: '2026-02-01',
    exclusionDate: '',
    importedAt: '2026-02-11T00:00:00.000Z',
    updatedAt: '2026-02-11T00:00:00.000Z',
    ...overrides,
  };
}

describe('zepb-org-sync', () => {
  it('сопоставляет организацию по ИНН с сохранением ведущих нулей и приоритетом неархивной', () => {
    const archived = makeOrg({
      id: 'org-arch',
      inn: '0077012345',
      archived: true,
    });
    const active = makeOrg({
      id: 'org-active',
      inn: '0077012345',
      archived: false,
    });

    const record = makeZepb({ applicantInnOrg: '0077012345' });
    expect(resolveOrganizationByZepbInn(record, [archived, active])?.id).toBe('org-active');
    expect(resolveOrganizationByZepbInn(record, [archived])?.id).toBe('org-arch');
    expect(resolveOrganizationByZepbInn(makeZepb({ applicantInnOrg: '77012345' }), [active])).toBeUndefined();
  });

  it('группирует записи по ИНН, определяет ЮЛ и ИП и отмечает уже существующие в базе', () => {
    const existingOrg = makeOrg({ id: 'org-existing', inn: '0077012345' });
    const records: ZepbRegistryRecord[] = [
      makeZepb({
        id: 'z-1',
        regNumber: '77-ТУ-00001-2026',
        applicant: 'ООО «Альфа»',
        applicantInnOrg: '0077012345',
      }),
      makeZepb({
        id: 'z-2',
        regNumber: '77-ТУ-00002-2026',
        applicant: 'ООО «Бета»',
        applicantInnOrg: '0123456789',
      }),
      makeZepb({
        id: 'z-3',
        regNumber: '77-ТУ-00003-2026',
        applicant: 'ООО «Бета»',
        applicantInnOrg: '0123456789',
      }),
      makeZepb({
        id: 'z-4',
        regNumber: '77-ЗС-00004-2026',
        applicant: 'ИП Петров Пётр Петрович',
        applicantInnOrg: '',
        applicantInnIp: '770100220033',
      }),
      makeZepb({
        id: 'z-5',
        regNumber: '77-ЗС-00005-2026',
        applicant: 'ООО «Без ИНН»',
        applicantInnOrg: '',
        applicantInnIp: '',
      }),
    ];

    const drafts = buildZepbOrganizationDrafts(records, [existingOrg]);
    const evaluated = evaluateZepbOrganizationDrafts(drafts, [existingOrg]);

    expect(evaluated).toHaveLength(4);

    const existingDraft = evaluated.find((d) => d.inn === '0077012345')!;
    expect(existingDraft.status).toBe('exists');
    expect(existingDraft.existingOrg?.id).toBe('org-existing');
    expect(existingDraft.selected).toBe(false);

    const betaDraft = evaluated.find((d) => d.inn === '0123456789')!;
    expect(betaDraft.status).toBe('ready');
    expect(betaDraft.orgType).toBe('legal_entity');
    expect(betaDraft.sourceRecords).toHaveLength(2);
    expect(betaDraft.selected).toBe(true);

    const ipDraft = evaluated.find((d) => d.inn === '770100220033')!;
    expect(ipDraft.status).toBe('ready');
    expect(ipDraft.orgType).toBe('individual_entrepreneur');
    expect(ipDraft.selected).toBe(true);

    const noInnDraft = evaluated.find((d) => d.name === 'ООО «Без ИНН»')!;
    expect(noInnDraft.status).toBe('needs_inn');
    expect(noInnDraft.selected).toBe(false);
  });

  it('позволяет проверить и дозаполнить ИНН в предпросмотре и выявляет дубликаты и невалидный ИНН', () => {
    const existingOrg = makeOrg({ id: 'org-1', inn: '7708000001' });
    const drafts = buildZepbOrganizationDrafts(
      [
        makeZepb({
          id: 'z-no-inn',
          applicant: 'ООО «Ручной ИНН»',
          applicantInnOrg: '',
          applicantInnIp: '',
        }),
        makeZepb({
          id: 'z-valid',
          applicant: 'ООО «Гамма»',
          applicantInnOrg: '7708000002',
        }),
      ],
      [existingOrg]
    );

    // Пользователь вводит слишком короткий ИНН
    const withShortInn = evaluateZepbOrganizationDrafts(
      drafts.map((d) =>
        d.name === 'ООО «Ручной ИНН»' ? { ...d, inn: '12345', selected: true } : d
      ),
      [existingOrg]
    );
    expect(withShortInn[0].status).toBe('invalid_inn');

    // Пользователь вводит ИНН, который уже есть в базе
    const withExistingInn = evaluateZepbOrganizationDrafts(
      drafts.map((d) =>
        d.name === 'ООО «Ручной ИНН»' ? { ...d, inn: '7708000001', selected: true } : d
      ),
      [existingOrg]
    );
    expect(withExistingInn[0].status).toBe('exists');
    expect(withExistingInn[0].existingOrg?.id).toBe('org-1');

    // Пользователь вводит ИНН, совпадающий с другой выбранной строкой предпросмотра
    const withSelectionDuplicate = evaluateZepbOrganizationDrafts(
      drafts.map((d) =>
        d.name === 'ООО «Ручной ИНН»' ? { ...d, inn: '7708000002', selected: true } : d
      ),
      [existingOrg]
    );
    expect(
      withSelectionDuplicate.some((d) => d.status === 'duplicate_in_selection')
    ).toBe(true);

    // Пользователь вводит корректный уникальный ИНН с ведущим нулём
    const withValidInn = evaluateZepbOrganizationDrafts(
      drafts.map((d) =>
        d.name === 'ООО «Ручной ИНН»' ? { ...d, inn: '0077000099', selected: true } : d
      ),
      [existingOrg]
    );
    expect(withValidInn[0].status).toBe('ready');
    expect(withValidInn[0].inn).toBe('0077000099');
  });
});
