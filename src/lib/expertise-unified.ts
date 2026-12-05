import type { Expertise, HazardObject, Organization, ZepbRegistryRecord } from '../types';
import { EXPERTISE_STATUS_OPTIONS } from './expertise-draft';

/** Источник строки объединённого списка. */
export type ExpertiseUnifiedSource = 'own' | 'imported' | 'merged';

export type ExpertiseUnifiedStatusTone =
  | 'in_progress'
  | 'approved'
  | 'registered'
  | 'expired'
  | 'rejected'
  | 'excluded'
  | 'registry';

export interface ExpertiseUnifiedStatus {
  label: string;
  tone: ExpertiseUnifiedStatusTone;
}

/** Плоские отображаемые значения строки. Пустая строка означает «нет данных». */
export interface ExpertiseUnifiedFields {
  regNumber: string;
  regDate: string;
  erulNumber: string;
  tempNumber: string;
  tempNumberDate: string;
  conclusionNumber: string;
  signingDate: string;
  termUntil: string;
  expertOrgInn: string;
  conclusionVerdict: string;
  applicantName: string;
  applicantInn: string;
  expertiseObject: string;
  zepbName: string;
  expertOrgName: string;
  exclusionDate: string;
  registryStatus: string;
}

export interface ExpertiseUnifiedRow {
  /** Стабильный ключ строки: `exp:<id>` для своих и склеенных, `zepb:<id>` для импортированных. */
  key: string;
  source: ExpertiseUnifiedSource;
  expertise?: Expertise;
  /** Все записи реестра, вошедшие в строку; для импортированной — ровно одна. */
  registryRecords: ZepbRegistryRecord[];
  /** Первая привязанная запись в порядке массива реестра. */
  primaryRegistryRecord?: ZepbRegistryRecord;
  organization?: Organization;
  hazardObject?: HazardObject;
  fields: ExpertiseUnifiedFields;
  status: ExpertiseUnifiedStatus;
  /** Привязка указывает на отсутствующую экспертизу. */
  danglingLink: boolean;
}

export interface BuildExpertiseUnifiedRowsInput {
  expertises: Expertise[];
  zepbRegistry: ZepbRegistryRecord[];
  organizations: Organization[];
  hazardObjects: HazardObject[];
}

export type ExpertiseUnifiedSourceFilter = 'all' | 'own' | 'imported';

export type ExpertiseUnifiedStatusFilter =
  | 'all'
  | 'in_progress'
  | 'approved'
  | 'registered'
  | 'expired'
  | 'rejected'
  | 'excluded';

export interface ExpertiseUnifiedFilterOptions {
  source?: ExpertiseUnifiedSourceFilter;
  status?: ExpertiseUnifiedStatusFilter;
  query?: string;
}

export interface ExpertiseUnifiedCounts {
  total: number;
  /** Свои без привязанных записей реестра. */
  ownOnly: number;
  /** Свои, склеенные хотя бы с одной записью реестра. */
  merged: number;
  /** Записи реестра без своей экспертизы. */
  imported: number;
  /** Для чипа «Свои»: ownOnly + merged. */
  own: number;
  /** Привязки на удалённые экспертизы. */
  dangling: number;
}

export const UNIFIED_STATUS_FILTER_OPTIONS: ReadonlyArray<{
  id: ExpertiseUnifiedStatusFilter;
  label: string;
}> = [
  { id: 'all', label: 'Все статусы' },
  { id: 'in_progress', label: 'На оформлении' },
  { id: 'approved', label: 'Оформлено' },
  { id: 'registered', label: 'В реестре' },
  { id: 'expired', label: 'Истёк срок' },
  { id: 'rejected', label: 'Отклонено' },
  { id: 'excluded', label: 'Исключено из реестра' },
];

const STATUS_LABEL_BY_VALUE = new Map<string, string>(
  EXPERTISE_STATUS_OPTIONS.map((option) => [option.value, option.label])
);

function text(value?: string | null): string {
  return typeof value === 'string' ? value.trim() : '';
}

function firstText(...values: Array<string | undefined | null>): string {
  for (const value of values) {
    const candidate = text(value);
    if (candidate) return candidate;
  }
  return '';
}

function resolveUnifiedStatus(
  expertise: Expertise | undefined,
  primaryRecord: ZepbRegistryRecord | undefined
): ExpertiseUnifiedStatus {
  if (expertise) {
    return {
      label: STATUS_LABEL_BY_VALUE.get(expertise.status) || expertise.status,
      tone: expertise.status,
    };
  }

  if (text(primaryRecord?.exclusionDate)) {
    return {
      label: firstText(primaryRecord?.registryStatus) || 'Исключено',
      tone: 'excluded',
    };
  }

  return {
    label: firstText(primaryRecord?.registryStatus) || 'В реестре',
    tone: 'registry',
  };
}

function buildFields(
  expertise: Expertise | undefined,
  primaryRecord: ZepbRegistryRecord | undefined,
  organization: Organization | undefined,
  hazardObject: HazardObject | undefined
): ExpertiseUnifiedFields {
  return {
    regNumber: firstText(expertise?.regNumber, primaryRecord?.regNumber),
    regDate: firstText(expertise?.regDate, primaryRecord?.regDate),
    erulNumber: text(primaryRecord?.erulNumber),
    tempNumber: text(primaryRecord?.tempNumber),
    tempNumberDate: text(primaryRecord?.tempNumberDate),
    conclusionNumber: firstText(expertise?.conclusionNumber, primaryRecord?.conclusionNumber),
    signingDate: firstText(expertise?.date, primaryRecord?.signingDate),
    termUntil: firstText(expertise?.endDate, primaryRecord?.termUntil),
    expertOrgInn: firstText(expertise?.expertOrgInn, primaryRecord?.expertOrgInn),
    conclusionVerdict: firstText(expertise?.verdict, primaryRecord?.conclusionVerdict),
    applicantName: firstText(organization?.name, expertise?.applicantName, primaryRecord?.applicant),
    applicantInn: firstText(
      organization?.inn,
      expertise?.applicantInn,
      primaryRecord?.applicantInnOrg,
      primaryRecord?.applicantInnIp
    ),
    // Наименование экспертной организации важнее ФИО эксперта: это разные сущности.
    expertOrgName: firstText(primaryRecord?.expertOrgName, expertise?.expertName),
    expertiseObject: firstText(
      hazardObject?.name,
      expertise?.objectCategory,
      primaryRecord?.expertiseObject,
      expertise?.type
    ),
    zepbName: firstText(expertise?.name, primaryRecord?.zepbName),
    exclusionDate: text(primaryRecord?.exclusionDate),
    registryStatus: text(primaryRecord?.registryStatus),
  };
}

function createRow(params: {
  key: string;
  source: ExpertiseUnifiedSource;
  expertise?: Expertise;
  registryRecords: ZepbRegistryRecord[];
  organization?: Organization;
  hazardObject?: HazardObject;
  danglingLink: boolean;
}): ExpertiseUnifiedRow {
  const primaryRegistryRecord = params.registryRecords[0];

  return {
    key: params.key,
    source: params.source,
    expertise: params.expertise,
    registryRecords: params.registryRecords,
    primaryRegistryRecord,
    organization: params.organization,
    hazardObject: params.hazardObject,
    fields: buildFields(
      params.expertise,
      primaryRegistryRecord,
      params.organization,
      params.hazardObject
    ),
    status: resolveUnifiedStatus(params.expertise, primaryRegistryRecord),
    danglingLink: params.danglingLink,
  };
}

/**
 * Строит объединённый список: сначала свои экспертизы (включая склеенные с реестром),
 * затем записи реестра без своей экспертизы. Входные массивы не изменяются.
 */
export function buildExpertiseUnifiedRows(
  input: BuildExpertiseUnifiedRowsInput
): ExpertiseUnifiedRow[] {
  const { expertises, zepbRegistry, organizations, hazardObjects } = input;

  const expertiseById = new Map(expertises.map((item) => [item.id, item]));
  const organizationById = new Map(organizations.map((item) => [item.id, item]));
  const hazardObjectById = new Map(hazardObjects.map((item) => [item.id, item]));

  const linkedByExpertiseId = new Map<string, ZepbRegistryRecord[]>();
  for (const record of zepbRegistry) {
    const targetId = record.linkedExpertiseId;
    if (!targetId || !expertiseById.has(targetId)) continue;
    const bucket = linkedByExpertiseId.get(targetId);
    if (bucket) {
      bucket.push(record);
    } else {
      linkedByExpertiseId.set(targetId, [record]);
    }
  }

  const rows: ExpertiseUnifiedRow[] = [];

  for (const expertise of expertises) {
    const registryRecords = linkedByExpertiseId.get(expertise.id) ?? [];
    rows.push(
      createRow({
        key: `exp:${expertise.id}`,
        source: registryRecords.length > 0 ? 'merged' : 'own',
        expertise,
        registryRecords,
        organization: organizationById.get(expertise.organizationId),
        hazardObject: expertise.hazardObjectId
          ? hazardObjectById.get(expertise.hazardObjectId)
          : undefined,
        danglingLink: false,
      })
    );
  }

  for (const record of zepbRegistry) {
    const targetId = record.linkedExpertiseId;
    if (targetId && expertiseById.has(targetId)) continue;
    rows.push(
      createRow({
        key: `zepb:${record.id}`,
        source: 'imported',
        registryRecords: [record],
        danglingLink: Boolean(targetId),
      })
    );
  }

  return rows;
}

export function normalizeUnifiedSearch(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“”`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getExpertiseUnifiedSearchText(row: ExpertiseUnifiedRow): string {
  const parts: string[] = [
    ...Object.values(row.fields),
    row.organization?.name || '',
    row.organization?.inn || '',
    row.organization?.shortName || '',
    row.expertise?.expertName || '',
    row.expertise?.type || '',
    row.expertise?.objectCategory || '',
    row.expertise?.applicantName || '',
    row.expertise?.applicantInn || '',
    row.hazardObject?.name || '',
    row.hazardObject?.regNumber || '',
  ];

  for (const record of row.registryRecords) {
    parts.push(
      record.applicantInnIp,
      record.applicantInnOrg,
      record.registryStatus || '',
      record.erulNumber,
      record.zepbName
    );
  }

  return parts.filter(Boolean).join(' ');
}

export function filterExpertiseUnifiedRows(
  rows: ExpertiseUnifiedRow[],
  options: ExpertiseUnifiedFilterOptions = {}
): ExpertiseUnifiedRow[] {
  const source = options.source ?? 'all';
  const status = options.status ?? 'all';
  const needle = normalizeUnifiedSearch(options.query);
  const compactNeedle = needle.replace(/\s+/g, '');

  return rows.filter((row) => {
    if (source === 'own' && row.source === 'imported') return false;
    if (source === 'imported' && row.source !== 'imported') return false;

    if (status !== 'all') {
      if (status === 'registered') {
        if (row.status.tone !== 'registered' && row.status.tone !== 'registry') return false;
      } else if (row.status.tone !== status) {
        return false;
      }
    }

    if (needle) {
      const haystack = normalizeUnifiedSearch(getExpertiseUnifiedSearchText(row));
      const compactHaystack = haystack.replace(/\s+/g, '');
      const matched =
        haystack.includes(needle) ||
        (compactNeedle.length > 0 && compactHaystack.includes(compactNeedle));
      if (!matched) return false;
    }

    return true;
  });
}

export function countExpertiseUnifiedRows(rows: ExpertiseUnifiedRow[]): ExpertiseUnifiedCounts {
  let ownOnly = 0;
  let merged = 0;
  let imported = 0;
  let dangling = 0;

  for (const row of rows) {
    if (row.source === 'own') ownOnly++;
    else if (row.source === 'merged') merged++;
    else imported++;
    if (row.danglingLink) dangling++;
  }

  return {
    total: rows.length,
    ownOnly,
    merged,
    imported,
    own: ownOnly + merged,
    dangling,
  };
}

/** Количество строк объединённого списка без их построения. */
export function countUnifiedRows(
  expertises: Expertise[],
  zepbRegistry: ZepbRegistryRecord[]
): number {
  const expertiseIds = new Set(expertises.map((item) => item.id));
  const imported = zepbRegistry.filter(
    (record) => !record.linkedExpertiseId || !expertiseIds.has(record.linkedExpertiseId)
  ).length;

  return expertises.length + imported;
}

const INTERACTIVE_ROW_SELECTOR =
  'button, a, input, select, textarea, label, [role="button"], [role="link"]';

/** Проверяет, пришёлся ли клик/двойной клик на интерактивный элемент внутри строки таблицы. */
export function isInteractiveTableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  return Boolean((target as Element).closest(INTERACTIVE_ROW_SELECTOR));
}

/** Возвращает список ФИО экспертов из карточки ЭПБ (учитывает expertNames и legacy expertName). */
export function resolveExpertiseExperts(
  expertise?: Pick<Expertise, 'expertName' | 'expertNames'> | null
): string[] {
  if (!expertise) return [];
  if (Array.isArray(expertise.expertNames) && expertise.expertNames.length > 0) {
    const cleaned = expertise.expertNames.map((item) => item.trim()).filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  return (expertise.expertName || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Строит объединённую карточку строки для отдельной записи реестра ЗЭПБ. */
export function buildUnifiedRowForZepbRecord(params: {
  record: ZepbRegistryRecord;
  expertises: Expertise[];
  zepbRegistry: ZepbRegistryRecord[];
  organizations: Organization[];
  hazardObjects: HazardObject[];
}): ExpertiseUnifiedRow {
  const { record, expertises, zepbRegistry, organizations, hazardObjects } = params;
  const linkedExpertise = record.linkedExpertiseId
    ? expertises.find((item) => item.id === record.linkedExpertiseId)
    : undefined;

  if (linkedExpertise) {
    const linkedRecords = zepbRegistry.filter(
      (item) => item.linkedExpertiseId === linkedExpertise.id
    );
    const organization = organizations.find(
      (item) => item.id === linkedExpertise.organizationId
    );
    const hazardObject = linkedExpertise.hazardObjectId
      ? hazardObjects.find((item) => item.id === linkedExpertise.hazardObjectId)
      : undefined;

    return createRow({
      key: `exp:${linkedExpertise.id}`,
      source: 'merged',
      expertise: linkedExpertise,
      registryRecords: linkedRecords.length > 0 ? linkedRecords : [record],
      organization,
      hazardObject,
      danglingLink: false,
    });
  }

  return createRow({
    key: `zepb:${record.id}`,
    source: 'imported',
    registryRecords: [record],
    danglingLink: Boolean(record.linkedExpertiseId),
  });
}
