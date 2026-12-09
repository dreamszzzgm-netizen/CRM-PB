import { describe, expect, it } from 'vitest';
import type { Expertise, ZepbRegistryRecord } from '../types';
import {
  areAllRowsSelected,
  areSomeRowsSelected,
  partitionSelectedExpertiseRows,
  pruneSelectedRowKeys,
  toggleRowKeySelection,
  toggleSelectAllRowKeys,
} from './expertise-bulk';
import type { ExpertiseUnifiedFields, ExpertiseUnifiedRow } from './expertise-unified';

function makeEmptyFields(overrides: Partial<ExpertiseUnifiedFields> = {}): ExpertiseUnifiedFields {
  return {
    regNumber: '',
    regDate: '',
    erulNumber: '',
    tempNumber: '',
    tempNumberDate: '',
    conclusionNumber: '',
    signingDate: '',
    termUntil: '',
    expertOrgInn: '',
    conclusionVerdict: '',
    applicantName: '',
    applicantInn: '',
    expertiseObject: '',
    zepbName: '',
    expertOrgName: '',
    exclusionDate: '',
    registryStatus: '',
    ...overrides,
  };
}

function makeExpertise(id: string): Expertise {
  return {
    id,
    organizationId: 'org-1',
    name: `ЭПБ ${id}`,
    type: 'ТУ',
    date: '2026-01-15',
    term: 5,
    endDate: '2031-01-15',
    expertName: 'Иванов И. И.',
    status: 'in_progress',
    createdAt: '2026-01-15T00:00:00Z',
    updatedAt: '2026-01-15T00:00:00Z',
  };
}

function makeZepb(id: string, linkedExpertiseId?: string): ZepbRegistryRecord {
  return {
    id,
    regNumber: `00-00-${id}`,
    regDate: '2026-02-01',
    erulNumber: '',
    applicant: 'ООО «Заявитель»',
    applicantInnIp: '',
    applicantInnOrg: '0077012345',
    termUntil: '2031-02-01',
    zepbName: `ЗЭПБ ${id}`,
    expertiseObject: 'Резервуар',
    expertOrgName: 'ООО «Эксперт»',
    expertOrgInn: '0077998877',
    conclusionVerdict: 'Соответствует',
    conclusionNumber: `1/${id}`,
    signingDate: '2026-01-20',
    exclusionDate: '',
    linkedExpertiseId,
    importedAt: '2026-02-02T00:00:00Z',
    updatedAt: '2026-02-02T00:00:00Z',
  };
}

function makeRow(
  source: ExpertiseUnifiedRow['source'],
  id: string
): ExpertiseUnifiedRow {
  if (source === 'own') {
    const exp = makeExpertise(id);
    return {
      key: `exp:${id}`,
      source: 'own',
      expertise: exp,
      registryRecords: [],
      fields: makeEmptyFields(),
      status: { label: 'В работе', tone: 'in_progress' },
      danglingLink: false,
    };
  }
  if (source === 'merged') {
    const exp = makeExpertise(id);
    const rec = makeZepb(`z-${id}`, id);
    return {
      key: `exp:${id}`,
      source: 'merged',
      expertise: exp,
      registryRecords: [rec],
      primaryRegistryRecord: rec,
      fields: makeEmptyFields(),
      status: { label: 'Внесено в реестр РТН', tone: 'registered' },
      danglingLink: false,
    };
  }
  const rec = makeZepb(id);
  return {
    key: `zepb:${id}`,
    source: 'imported',
    registryRecords: [rec],
    primaryRegistryRecord: rec,
    fields: makeEmptyFields(),
    status: { label: 'Реестр ЗЭПБ', tone: 'registry' },
    danglingLink: false,
  };
}

describe('expertise-bulk helpers', () => {
  it('prunes selected keys to visible rows and deduplicates them preserving order', () => {
    const visible = [makeRow('own', '1'), makeRow('imported', '2')];
    expect(
      pruneSelectedRowKeys(['zepb:2', 'exp:999', 'exp:1', 'zepb:2'], visible)
    ).toEqual(['zepb:2', 'exp:1']);
    expect(pruneSelectedRowKeys(['exp:1'], [])).toEqual([]);
  });

  it('toggles individual row keys and select-all states', () => {
    const rows = [makeRow('own', '1'), makeRow('merged', '2'), makeRow('imported', '3')];

    expect(toggleRowKeySelection([], 'exp:1')).toEqual(['exp:1']);
    expect(toggleRowKeySelection(['exp:1', 'zepb:3'], 'exp:1')).toEqual(['zepb:3']);

    expect(areAllRowsSelected([], rows)).toBe(false);
    expect(areSomeRowsSelected([], rows)).toBe(false);

    expect(areAllRowsSelected(['exp:1'], rows)).toBe(false);
    expect(areSomeRowsSelected(['exp:1'], rows)).toBe(true);

    const all = toggleSelectAllRowKeys(['exp:1'], rows);
    expect(all).toEqual(['exp:1', 'exp:2', 'zepb:3']);
    expect(areAllRowsSelected(all, rows)).toBe(true);
    expect(areSomeRowsSelected(all, rows)).toBe(false);

    expect(toggleSelectAllRowKeys(all, rows)).toEqual([]);
    expect(toggleSelectAllRowKeys([], [])).toEqual([]);
  });

  it('partitions own, merged, and imported rows without deleting linked ZEPB records of merged rows', () => {
    const selected: ExpertiseUnifiedRow[] = [
      makeRow('own', 'e1'),
      makeRow('merged', 'e2'),
      makeRow('own', 'e1'),
      makeRow('imported', 'z3'),
      makeRow('imported', 'z3'),
    ];

    const result = partitionSelectedExpertiseRows(selected);
    expect(result.expertiseIds).toEqual(['e1', 'e2']);
    expect(result.ownExpertises.map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(result.importedRecordIds).toEqual(['z3']);
  });
});
