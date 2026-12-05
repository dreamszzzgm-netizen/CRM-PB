import { describe, expect, it } from 'vitest';
import type { Expertise, HazardObject, Organization, ZepbRegistryRecord } from '../types';
import { isZepbUnlimitedDate } from './zepb-import';
import {
  buildExpertiseUnifiedRows,
  buildUnifiedRowForZepbRecord,
  countExpertiseUnifiedRows,
  countUnifiedRows,
  filterExpertiseUnifiedRows,
  isInteractiveTableTarget,
  resolveExpertiseExperts,
  type BuildExpertiseUnifiedRowsInput,
} from './expertise-unified';

function makeExpertise(overrides: Partial<Expertise> = {}): Expertise {
  return {
    id: 'exp-1',
    organizationId: 'org-1',
    name: 'ЭПБ резервуара вертикального',
    type: 'ТУ',
    date: '2026-03-10',
    term: 5,
    endDate: '2031-03-10',
    expertName: 'Иванов Иван Иванович',
    status: 'in_progress',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeRecord(overrides: Partial<ZepbRegistryRecord> = {}): ZepbRegistryRecord {
  return {
    id: 'zepb-1',
    regNumber: '00-ТУ-10001-2026',
    regDate: '2026-03-10',
    erulNumber: 'ЕРУЛ-2026-000101',
    applicant: 'ООО «СинтезПромСервис»',
    applicantInnIp: '',
    applicantInnOrg: '7708123456',
    termUntil: '2031-03-10',
    zepbName: 'Заключение ЭПБ №1',
    expertiseObject: 'Резервуар РВС-3000',
    expertOrgName: 'ООО «ЭкспертЦентр»',
    expertOrgInn: '0012345678',
    conclusionVerdict: 'Соответствует требованиям',
    conclusionNumber: 'ЗЭПБ-2026/001',
    signingDate: '2026-02-28',
    exclusionDate: '',
    importedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeOrganization(overrides: Partial<Organization> = {}): Organization {
  return {
    id: 'org-1',
    name: 'ООО «СинтезПромСервис»',
    inn: '7708123456',
    phone: '+7 000 000-00-00',
    email: 'test@example.com',
    addedDate: '2026-01-01',
    allowNotifications: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeHazardObject(overrides: Partial<HazardObject> = {}): HazardObject {
  return {
    id: 'opo-1',
    organizationId: 'org-1',
    name: 'Резервуар РВС-3000',
    address: 'промзона, 1',
    regNumber: 'А01-00001',
    hazardClass: 'III',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function build(overrides: Partial<BuildExpertiseUnifiedRowsInput> = {}) {
  return buildExpertiseUnifiedRows({
    expertises: [],
    zepbRegistry: [],
    organizations: [],
    hazardObjects: [],
    ...overrides,
  });
}

describe('buildExpertiseUnifiedRows — базовые случаи', () => {
  it('возвращает пустой список и нулевые счётчики для пустых входов', () => {
    const rows = build();

    expect(rows).toEqual([]);
    expect(countExpertiseUnifiedRows(rows)).toEqual({
      total: 0,
      ownOnly: 0,
      merged: 0,
      imported: 0,
      own: 0,
      dangling: 0,
    });
  });

  it('строит строки только из своих экспертиз', () => {
    const rows = build({
      expertises: [
        makeExpertise({ id: 'exp-1' }),
        makeExpertise({ id: 'exp-2', name: 'ЭПБ здания' }),
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.source)).toEqual(['own', 'own']);
    expect(rows[0].key).toBe('exp:exp-1');
    expect(rows[0].registryRecords).toEqual([]);
    expect(rows[0].primaryRegistryRecord).toBeUndefined();
    expect(rows[0].fields.termUntil).toBe('2031-03-10');
    expect(rows[0].status.tone).toBe('in_progress');
    expect(rows[0].status.label).toBe('На оформлении');
  });

  it('строит строки только из импортированных записей реестра', () => {
    const rows = build({
      zepbRegistry: [
        makeRecord({ id: 'zepb-1', tempNumber: 'ВР-001' }),
        makeRecord({ id: 'zepb-2', regNumber: '00-ЗС-10002-2026' }),
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0].source).toBe('imported');
    expect(rows[0].key).toBe('zepb:zepb-1');
    expect(rows[0].expertise).toBeUndefined();
    expect(rows[0].fields.erulNumber).toBe('ЕРУЛ-2026-000101');
    expect(rows[0].fields.tempNumber).toBe('ВР-001');
    expect(rows[0].status.tone).toBe('registry');
    expect(rows[0].status.label).toBe('В реестре');
  });
});

describe('buildExpertiseUnifiedRows — склейка', () => {
  it('склеивает экспертизу и привязанную запись, отдавая приоритет CRM', () => {
    const rows = build({
      expertises: [
        makeExpertise({
          id: 'exp-1',
          regNumber: 'CRM-REG-1',
          conclusionNumber: 'CRM-001',
        }),
      ],
      zepbRegistry: [
        makeRecord({
          id: 'zepb-1',
          linkedExpertiseId: 'exp-1',
          regNumber: 'ZEPB-REG-9',
          conclusionNumber: 'ZEPB-999',
          erulNumber: 'ЕРУЛ-777',
          exclusionDate: '2026-05-01',
        }),
      ],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe('merged');
    expect(rows[0].registryRecords).toHaveLength(1);
    expect(rows[0].fields.regNumber).toBe('CRM-REG-1');
    expect(rows[0].fields.conclusionNumber).toBe('CRM-001');
    expect(rows[0].fields.erulNumber).toBe('ЕРУЛ-777');
    expect(rows[0].fields.exclusionDate).toBe('2026-05-01');
  });

  it('схлопывает несколько привязок к одной экспертизе в одну строку', () => {
    const rows = build({
      expertises: [makeExpertise({ id: 'exp-1' })],
      zepbRegistry: [
        makeRecord({ id: 'zepb-2', regNumber: 'R-2', linkedExpertiseId: 'exp-1' }),
        makeRecord({ id: 'zepb-1', regNumber: 'R-1', linkedExpertiseId: 'exp-1' }),
      ],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].registryRecords).toHaveLength(2);
    expect(rows[0].primaryRegistryRecord?.id).toBe('zepb-2');
    expect(rows[0].fields.regNumber).toBe('R-2');

    const counts = countExpertiseUnifiedRows(rows);
    expect(counts.merged).toBe(1);
    expect(counts.total).toBe(1);
  });

  it('показывает запись с привязкой на удалённую экспертизу как импортированную', () => {
    const rows = build({
      zepbRegistry: [makeRecord({ id: 'zepb-1', linkedExpertiseId: 'exp-missing' })],
    });

    expect(rows).toHaveLength(1);
    expect(rows[0].source).toBe('imported');
    expect(rows[0].danglingLink).toBe(true);

    const counts = countExpertiseUnifiedRows(rows);
    expect(counts.dangling).toBe(1);
    expect(counts.own).toBe(0);
    expect(filterExpertiseUnifiedRows(rows, { source: 'own' })).toEqual([]);
  });
});

describe('счётчики и фильтры', () => {
  function mixedRows() {
    return build({
      expertises: [
        makeExpertise({ id: 'exp-own-1' }),
        makeExpertise({ id: 'exp-own-2', status: 'registered' }),
        makeExpertise({ id: 'exp-merged' }),
      ],
      zepbRegistry: [
        makeRecord({ id: 'zepb-linked', linkedExpertiseId: 'exp-merged' }),
        makeRecord({ id: 'zepb-free-1', regNumber: 'FREE-1' }),
        makeRecord({ id: 'zepb-free-2', regNumber: 'FREE-2', exclusionDate: '2026-06-01' }),
      ],
    });
  }

  it('считает счётчики так, что Все = Свои + Импортированные', () => {
    const rows = mixedRows();
    const counts = countExpertiseUnifiedRows(rows);

    expect(counts).toEqual({
      total: 5,
      ownOnly: 2,
      merged: 1,
      imported: 2,
      own: 3,
      dangling: 0,
    });
    expect(counts.total).toBe(counts.ownOnly + counts.merged + counts.imported);
    expect(counts.own).toBe(counts.ownOnly + counts.merged);
    expect(filterExpertiseUnifiedRows(rows, { source: 'all' })).toHaveLength(counts.total);
    expect(
      countUnifiedRows(
        [makeExpertise({ id: 'exp-own-1' }), makeExpertise({ id: 'exp-own-2' }), makeExpertise({ id: 'exp-merged' })],
        [
          makeRecord({ id: 'zepb-linked', linkedExpertiseId: 'exp-merged' }),
          makeRecord({ id: 'zepb-free-1', regNumber: 'FREE-1' }),
          makeRecord({ id: 'zepb-free-2', regNumber: 'FREE-2' }),
        ]
      )
    ).toBe(5);
  });

  it('фильтрует по источнику: свои включают склейку, импорт — только непривязанные', () => {
    const rows = mixedRows();

    expect(filterExpertiseUnifiedRows(rows, { source: 'own' }).map((row) => row.key)).toEqual([
      'exp:exp-own-1',
      'exp:exp-own-2',
      'exp:exp-merged',
    ]);
    expect(filterExpertiseUnifiedRows(rows, { source: 'imported' }).map((row) => row.key)).toEqual([
      'zepb:zepb-free-1',
      'zepb:zepb-free-2',
    ]);
  });

  it('ищет по ЕРУЛ, ИНН с ведущими нулями, названию в кавычках и ФИО эксперта', () => {
    const rows = mixedRows();

    expect(filterExpertiseUnifiedRows(rows, { query: 'ЕРУЛ-2026-000101' })).toHaveLength(3);
    expect(filterExpertiseUnifiedRows(rows, { query: '0012345678' })).toHaveLength(3);
    expect(filterExpertiseUnifiedRows(rows, { query: '«СинтезПромСервис»' }).length).toBeGreaterThan(0);
    expect(filterExpertiseUnifiedRows(rows, { query: 'Иванов' })).toHaveLength(3);
    expect(filterExpertiseUnifiedRows(rows, { query: '   ' })).toHaveLength(5);
    expect(filterExpertiseUnifiedRows(rows, { query: 'несуществующий-запрос' })).toEqual([]);
  });

  it('фильтрует по статусу, разделяя реестр и исключённые записи', () => {
    const rows = mixedRows();

    const inProgress = filterExpertiseUnifiedRows(rows, { status: 'in_progress' });
    expect(inProgress.map((row) => row.key)).toEqual(['exp:exp-own-1', 'exp:exp-merged']);

    const excluded = filterExpertiseUnifiedRows(rows, { status: 'excluded' });
    expect(excluded.map((row) => row.key)).toEqual(['zepb:zepb-free-2']);

    const registered = filterExpertiseUnifiedRows(rows, { status: 'registered' });
    expect(registered.map((row) => row.key)).toEqual([
      'exp:exp-own-2',
      'zepb:zepb-free-1',
    ]);
  });
});

describe('краевые случаи', () => {
  it('сохраняет sentinel бессрочного срока, но в склейке побеждает endDate', () => {
    const importedRows = build({
      zepbRegistry: [makeRecord({ id: 'zepb-1', termUntil: '9999-01-01' })],
    });

    expect(importedRows[0].fields.termUntil).toBe('9999-01-01');
    expect(isZepbUnlimitedDate(importedRows[0].fields.termUntil)).toBe(true);

    const mergedRows = build({
      expertises: [makeExpertise({ id: 'exp-1', endDate: '2031-03-10' })],
      zepbRegistry: [
        makeRecord({ id: 'zepb-1', linkedExpertiseId: 'exp-1', termUntil: '9999-01-01' }),
      ],
    });

    expect(mergedRows[0].fields.termUntil).toBe('2031-03-10');
  });

  it('нормализует отсутствующие значения в пустые строки', () => {
    const rows = build({
      expertises: [makeExpertise({ id: 'exp-1' })],
      zepbRegistry: [
        makeRecord({
          id: 'zepb-empty',
          regNumber: '',
          regDate: '',
          erulNumber: '',
          applicant: '',
          applicantInnOrg: '',
          termUntil: '',
          zepbName: '',
          expertiseObject: '',
          expertOrgName: '',
          expertOrgInn: '',
          conclusionVerdict: '',
          conclusionNumber: '',
          signingDate: '',
          exclusionDate: '',
          registryStatus: undefined,
          tempNumber: undefined,
          tempNumberDate: undefined,
        }),
      ],
    });

    for (const row of rows) {
      for (const [field, value] of Object.entries(row.fields)) {
        expect(typeof value, `поле ${field} должно быть строкой`).toBe('string');
        expect(value).not.toBe('undefined');
      }
    }
    expect(JSON.stringify(rows.map((row) => row.fields))).not.toContain('undefined');
  });

  it('держит порядок строк и не мутирует входные массивы', () => {
    const expertises = [
      makeExpertise({ id: 'exp-1' }),
      makeExpertise({ id: 'exp-2' }),
    ];
    const zepbRegistry = [
      makeRecord({ id: 'zepb-linked', linkedExpertiseId: 'exp-1' }),
      makeRecord({ id: 'zepb-free', regNumber: 'FREE-1' }),
    ];
    const input = { expertises, zepbRegistry, organizations: [], hazardObjects: [] };

    const first = buildExpertiseUnifiedRows(input);
    const second = buildExpertiseUnifiedRows(input);

    expect(first.map((row) => row.key)).toEqual([
      'exp:exp-1',
      'exp:exp-2',
      'zepb:zepb-free',
    ]);
    expect(second.map((row) => row.key)).toEqual(first.map((row) => row.key));
    expect(expertises).toHaveLength(2);
    expect(zepbRegistry).toHaveLength(2);
    expect(zepbRegistry[0].linkedExpertiseId).toBe('exp-1');
    expect(expertises[0].id).toBe('exp-1');
  });

  it('подставляет организацию и ОПО в поля строки', () => {
    const rows = build({
      expertises: [makeExpertise({ id: 'exp-1', hazardObjectId: 'opo-1' })],
      organizations: [makeOrganization()],
      hazardObjects: [makeHazardObject()],
    });

    expect(rows[0].organization?.id).toBe('org-1');
    expect(rows[0].hazardObject?.id).toBe('opo-1');
    expect(rows[0].fields.applicantName).toBe('ООО «СинтезПромСервис»');
    expect(rows[0].fields.applicantInn).toBe('7708123456');
    expect(rows[0].fields.expertiseObject).toBe('Резервуар РВС-3000');
  });
});

describe('помощники карточки экспертизы и двойного клика', () => {
  it('resolveExpertiseExperts учитывает expertNames и legacy expertName', () => {
    expect(
      resolveExpertiseExperts(
        makeExpertise({
          expertName: 'Иванов И.И.',
          expertNames: ['Иванов И.И.', 'Петров П.П.'],
        })
      )
    ).toEqual(['Иванов И.И.', 'Петров П.П.']);

    expect(
      resolveExpertiseExperts(
        makeExpertise({
          expertName: 'Сидоров С.С., Козлов К.К.',
          expertNames: undefined,
        })
      )
    ).toEqual(['Сидоров С.С.', 'Козлов К.К.']);

    expect(resolveExpertiseExperts(null)).toEqual([]);
  });

  it('buildUnifiedRowForZepbRecord строит merged-карточку при наличии привязки и imported без неё', () => {
    const exp = makeExpertise({ id: 'exp-1', hazardObjectId: 'opo-1' });
    const linkedRecord = makeRecord({ id: 'zepb-1', linkedExpertiseId: 'exp-1' });
    const freeRecord = makeRecord({ id: 'zepb-2', regNumber: '00-ТУ-99999-2026' });

    const mergedRow = buildUnifiedRowForZepbRecord({
      record: linkedRecord,
      expertises: [exp],
      zepbRegistry: [linkedRecord, freeRecord],
      organizations: [makeOrganization()],
      hazardObjects: [makeHazardObject()],
    });

    expect(mergedRow.source).toBe('merged');
    expect(mergedRow.key).toBe('exp:exp-1');
    expect(mergedRow.expertise?.id).toBe('exp-1');
    expect(mergedRow.organization?.id).toBe('org-1');
    expect(mergedRow.hazardObject?.id).toBe('opo-1');

    const importedRow = buildUnifiedRowForZepbRecord({
      record: freeRecord,
      expertises: [exp],
      zepbRegistry: [linkedRecord, freeRecord],
      organizations: [makeOrganization()],
      hazardObjects: [makeHazardObject()],
    });

    expect(importedRow.source).toBe('imported');
    expect(importedRow.key).toBe('zepb:zepb-2');
    expect(importedRow.expertise).toBeUndefined();
    expect(importedRow.primaryRegistryRecord?.id).toBe('zepb-2');
  });

  it('isInteractiveTableTarget распознаёт кнопки и ссылки, но пропускает обычные ячейки', () => {
    expect(isInteractiveTableTarget(null)).toBe(false);
    expect(
      isInteractiveTableTarget({
        closest: (selector: string) =>
          selector.includes('button') ? ({} as Element) : null,
      } as unknown as EventTarget)
    ).toBe(true);
    expect(
      isInteractiveTableTarget({
        closest: () => null,
      } as unknown as EventTarget)
    ).toBe(false);
  });
});
