import type { OrgType, Organization, ZepbRegistryRecord } from '../types';

export type ZepbOrgDraftStatus =
  | 'ready'
  | 'exists'
  | 'needs_inn'
  | 'invalid_inn'
  | 'missing_name'
  | 'duplicate_in_selection';

export interface ZepbOrgDraft {
  candidateKey: string;
  name: string;
  inn: string;
  orgType: OrgType;
  selected: boolean;
  sourceRecords: ZepbRegistryRecord[];
}

export interface EvaluatedZepbOrgDraft extends ZepbOrgDraft {
  status: ZepbOrgDraftStatus;
  statusMessage: string;
  existingOrg?: Organization;
  nameMatchedOrg?: Organization;
}

export interface ZepbOrgCreateInput {
  name: string;
  inn: string;
  orgType: OrgType;
}

export function normalizeInnInput(raw?: string | null): string {
  return typeof raw === 'string' ? raw.replace(/\s+/g, '').trim() : '';
}

export function normalizeOrgNameKey(raw?: string | null): string {
  return (raw || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“”`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractZepbOrganizationInn(
  record: Pick<ZepbRegistryRecord, 'applicantInnOrg' | 'applicantInnIp'>
): string {
  const orgInn = normalizeInnInput(record.applicantInnOrg);
  const ipInn = normalizeInnInput(record.applicantInnIp);
  return orgInn || ipInn;
}

export function detectOrgTypeFromZepb(
  record: Pick<ZepbRegistryRecord, 'applicantInnIp'>,
  inn: string,
  name: string
): OrgType {
  if (normalizeInnInput(record.applicantInnIp)) {
    return 'individual_entrepreneur';
  }
  if (inn.length === 12) {
    return 'individual_entrepreneur';
  }
  if (/^(ип|индивидуальный\s+предприниматель)\b/i.test(name.trim())) {
    return 'individual_entrepreneur';
  }
  return 'legal_entity';
}

export function buildOrganizationInnIndex(
  organizations: ReadonlyArray<Organization>
): Map<string, Organization> {
  const map = new Map<string, Organization>();
  for (const org of organizations) {
    const inn = normalizeInnInput(org.inn);
    if (!inn) continue;
    const prev = map.get(inn);
    if (!prev) {
      map.set(inn, org);
      continue;
    }
    const prevScore = (prev.archived ? 0 : 2) + (prev.orgType === 'branch' ? 0 : 1);
    const nextScore = (org.archived ? 0 : 2) + (org.orgType === 'branch' ? 0 : 1);
    if (nextScore > prevScore) {
      map.set(inn, org);
    }
  }
  return map;
}

export function resolveOrganizationByZepbInn(
  record: Pick<ZepbRegistryRecord, 'applicantInnOrg' | 'applicantInnIp'>,
  organizations: ReadonlyArray<Organization>,
  innIndex?: Map<string, Organization>
): Organization | undefined {
  const index = innIndex ?? buildOrganizationInnIndex(organizations);
  const orgInn = normalizeInnInput(record.applicantInnOrg);
  const ipInn = normalizeInnInput(record.applicantInnIp);
  if (orgInn && index.has(orgInn)) {
    return index.get(orgInn);
  }
  if (ipInn && index.has(ipInn)) {
    return index.get(ipInn);
  }
  return undefined;
}

export function buildZepbOrganizationDrafts(
  records: ReadonlyArray<ZepbRegistryRecord>,
  organizations: ReadonlyArray<Organization>
): ZepbOrgDraft[] {
  const innIndex = buildOrganizationInnIndex(organizations);
  const groups = new Map<string, ZepbOrgDraft>();

  for (const record of records) {
    const name = (record.applicant || '').trim();
    const inn = extractZepbOrganizationInn(record);
    const orgType = detectOrgTypeFromZepb(record, inn, name);
    const nameKey = normalizeOrgNameKey(name);

    const candidateKey = inn
      ? `inn:${inn}`
      : nameKey
      ? `name:${nameKey}`
      : `rec:${record.id}`;

    const existingGroup = groups.get(candidateKey);
    if (existingGroup) {
      existingGroup.sourceRecords.push(record);
      if (!existingGroup.name && name) {
        existingGroup.name = name;
      }
      continue;
    }

    const existsInDb = Boolean(inn && innIndex.has(inn));
    const expectedLen = orgType === 'individual_entrepreneur' ? 12 : 10;
    const isValidInn = Boolean(inn && new RegExp(`^\\d{${expectedLen}}$`).test(inn));

    groups.set(candidateKey, {
      candidateKey,
      name,
      inn,
      orgType,
      selected: Boolean(name && isValidInn && !existsInDb),
      sourceRecords: [record],
    });
  }

  return Array.from(groups.values());
}

export function evaluateZepbOrganizationDrafts(
  drafts: ReadonlyArray<ZepbOrgDraft>,
  organizations: ReadonlyArray<Organization>
): EvaluatedZepbOrgDraft[] {
  const innIndex = buildOrganizationInnIndex(organizations);
  const orgByName = new Map<string, Organization>();
  for (const org of organizations) {
    const key = normalizeOrgNameKey(org.name);
    if (key && !orgByName.has(key)) {
      orgByName.set(key, org);
    }
  }

  const seenSelectedInns = new Set<string>();

  return drafts.map((draft) => {
    const trimmedName = draft.name.trim();
    const normalizedInn = normalizeInnInput(draft.inn);
    const nameKey = normalizeOrgNameKey(trimmedName);
    const nameMatchedOrg = nameKey ? orgByName.get(nameKey) : undefined;

    if (!trimmedName) {
      return {
        ...draft,
        inn: normalizedInn,
        selected: false,
        status: 'missing_name',
        statusMessage: 'Не указано наименование заявителя',
        nameMatchedOrg,
      };
    }

    if (!normalizedInn) {
      return {
        ...draft,
        name: trimmedName,
        inn: '',
        selected: false,
        status: 'needs_inn',
        statusMessage: 'ИНН не указан в выписке — введите ИНН для проверки и добавления',
        nameMatchedOrg,
      };
    }

    const expectedLen = draft.orgType === 'individual_entrepreneur' ? 12 : 10;
    const isValidInn = new RegExp(`^\\d{${expectedLen}}$`).test(normalizedInn);
    if (!isValidInn) {
      return {
        ...draft,
        name: trimmedName,
        inn: normalizedInn,
        status: 'invalid_inn',
        statusMessage:
          draft.orgType === 'individual_entrepreneur'
            ? 'ИНН ИП должен состоять из 12 цифр'
            : 'ИНН ЮЛ должен состоять из 10 цифр',
        nameMatchedOrg,
      };
    }

    const existingOrg = innIndex.get(normalizedInn);
    if (existingOrg) {
      return {
        ...draft,
        name: trimmedName,
        inn: normalizedInn,
        selected: false,
        status: 'exists',
        statusMessage: existingOrg.archived
          ? `Организация с ИНН ${normalizedInn} уже есть в базе (в архиве)`
          : `Организация с ИНН ${normalizedInn} уже есть в базе`,
        existingOrg,
        nameMatchedOrg,
      };
    }

    if (draft.selected) {
      if (seenSelectedInns.has(normalizedInn)) {
        return {
          ...draft,
          name: trimmedName,
          inn: normalizedInn,
          status: 'duplicate_in_selection',
          statusMessage: `ИНН ${normalizedInn} уже выбран в другой строке этого списка`,
          nameMatchedOrg,
        };
      }
      seenSelectedInns.add(normalizedInn);
    }

    return {
      ...draft,
      name: trimmedName,
      inn: normalizedInn,
      status: 'ready',
      statusMessage: 'Готово к добавлению в базу организаций',
      nameMatchedOrg,
    };
  });
}
