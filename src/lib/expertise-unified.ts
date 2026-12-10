import type { Expertise, HazardObject, Organization, ZepbRegistryRecord } from '../types';
import { EXPERTISE_STATUS_OPTIONS } from './expertise-draft';
import { isZepbUnlimitedDate } from './zepb-import';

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
    row.expertise?.name || '',
    row.expertise?.regNumber || '',
    row.expertise?.conclusionNumber || '',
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
      record.regNumber,
      record.tempNumber || '',
      record.conclusionNumber,
      record.expertiseObject,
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
  const compactNeedle = needle.replace(/[\s-]+/g, '');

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
      const compactHaystack = haystack.replace(/[\s-]+/g, '');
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

export type ExpertiseDeadlineState =
  | 'ok'
  | 'expiring'
  | 'expired'
  | 'unlimited'
  | 'none';

export interface ExpertiseDeadlineIndicator {
  state: ExpertiseDeadlineState;
  label: string;
  daysRemaining: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDateOnlyUtc(raw?: string): number | null {
  const value = text(raw);
  if (!value) return null;

  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const ms = Date.UTC(year, month - 1, day);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() === year &&
      check.getUTCMonth() === month - 1 &&
      check.getUTCDate() === day
    ) {
      return ms;
    }
    return null;
  }

  const ruMatch = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ruMatch) {
    const day = Number(ruMatch[1]);
    const month = Number(ruMatch[2]);
    const year = Number(ruMatch[3]);
    const ms = Date.UTC(year, month - 1, day);
    const check = new Date(ms);
    if (
      check.getUTCFullYear() === year &&
      check.getUTCMonth() === month - 1 &&
      check.getUTCDate() === day
    ) {
      return ms;
    }
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * Вычисляет визуальный индикатор срока действия ЭПБ/ЗЭПБ.
 * Учитывает явный статус `expired`, бессрочный sentinel `9999-01-01`,
 * истечение срока (<= 60 дн.) и просрочку относительно текущей даты.
 */
export function resolveExpertiseDeadlineIndicator(
  termUntil?: string,
  statusTone?: ExpertiseUnifiedStatusTone,
  now: Date = new Date()
): ExpertiseDeadlineIndicator {
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = isZepbUnlimitedDate(termUntil) ? null : parseDateOnlyUtc(termUntil);
  const daysRemaining =
    targetUtc !== null ? Math.round((targetUtc - todayUtc) / DAY_MS) : null;

  if (statusTone === 'expired') {
    return {
      state: 'expired',
      label: 'Просрочена',
      daysRemaining,
    };
  }

  if (isZepbUnlimitedDate(termUntil)) {
    return {
      state: 'unlimited',
      label: 'Бессрочно',
      daysRemaining: null,
    };
  }

  if (targetUtc === null || daysRemaining === null) {
    return {
      state: 'none',
      label: '',
      daysRemaining: null,
    };
  }

  if (daysRemaining < 0) {
    return {
      state: 'expired',
      label: 'Просрочена',
      daysRemaining,
    };
  }

  if (daysRemaining <= 60) {
    return {
      state: 'expiring',
      label: daysRemaining === 0 ? 'Истекает сегодня' : `Осталось ${daysRemaining} дн.`,
      daysRemaining,
    };
  }

  return {
    state: 'ok',
    label: 'Действует',
    daysRemaining,
  };
}

export type UnifiedStatusBreakdown = Record<ExpertiseUnifiedStatusFilter, number>;

/** Подсчитывает количество строк по каждому фильтру статуса (согласовано с filterExpertiseUnifiedRows). */
export function countUnifiedStatusBreakdown(
  rows: ExpertiseUnifiedRow[]
): UnifiedStatusBreakdown {
  const counts: UnifiedStatusBreakdown = {
    all: rows.length,
    in_progress: 0,
    approved: 0,
    registered: 0,
    expired: 0,
    rejected: 0,
    excluded: 0,
  };

  for (const row of rows) {
    if (row.status.tone === 'registry' || row.status.tone === 'registered') {
      counts.registered += 1;
    } else if (row.status.tone in counts) {
      counts[row.status.tone] += 1;
    }
  }

  return counts;
}

export interface DeadlineRelativeCaption {
  label: string;
  tone: 'red' | 'amber' | 'muted';
}

/**
 * Человекочитаемая относительная подпись срока («сегодня», «через N дн.», «просрочено на N дн.»).
 */
export function formatDeadlineRelativeCaption(
  termUntil?: string,
  statusTone?: ExpertiseUnifiedStatusTone,
  now: Date = new Date()
): DeadlineRelativeCaption | null {
  if (statusTone === 'rejected' || statusTone === 'excluded') {
    return null;
  }

  const indicator = resolveExpertiseDeadlineIndicator(termUntil, statusTone, now);
  if (indicator.state === 'unlimited') {
    return { label: 'Бессрочно', tone: 'muted' };
  }
  if (indicator.state === 'none') {
    return null;
  }
  if (indicator.state === 'expired') {
    if (indicator.daysRemaining !== null && indicator.daysRemaining < 0) {
      return {
        label: `просрочено на ${Math.abs(indicator.daysRemaining)} дн.`,
        tone: 'red',
      };
    }
    return { label: 'просрочено', tone: 'red' };
  }
  if (indicator.state === 'expiring') {
    if (indicator.daysRemaining === 0) {
      return { label: 'сегодня', tone: 'amber' };
    }
    return {
      label: `через ${indicator.daysRemaining} дн.`,
      tone: 'amber',
    };
  }
  if (indicator.daysRemaining !== null) {
    return {
      label: `через ${indicator.daysRemaining} дн.`,
      tone: 'muted',
    };
  }
  return null;
}

export type ExpertiseSortKey =
  | 'urgency'
  | 'status'
  | 'conclusionNumber'
  | 'applicantName'
  | 'expertiseObject'
  | 'signingDate'
  | 'termUntil'
  | 'regNumber'
  | 'regDate';

export type ExpertiseSortDirection = 'asc' | 'desc';

const STATUS_SORT_PRIORITY: Record<ExpertiseUnifiedStatusTone, number> = {
  expired: 0,
  in_progress: 1,
  approved: 2,
  registered: 3,
  registry: 3,
  rejected: 4,
  excluded: 5,
};

function compareText(a?: string, b?: string): number {
  const va = text(a);
  const vb = text(b);
  if (!va && !vb) return 0;
  if (!va) return 1;
  if (!vb) return -1;
  return va.localeCompare(vb, 'ru', { numeric: true, sensitivity: 'base' });
}

function compareDates(a?: string, b?: string): number {
  const ta = isZepbUnlimitedDate(a) ? Number.MAX_SAFE_INTEGER - 1 : parseDateOnlyUtc(a);
  const tb = isZepbUnlimitedDate(b) ? Number.MAX_SAFE_INTEGER - 1 : parseDateOnlyUtc(b);
  if (ta === null && tb === null) return 0;
  if (ta === null) return 1;
  if (tb === null) return -1;
  return ta - tb;
}

function getUrgencyTuple(
  row: ExpertiseUnifiedRow,
  now: Date
): [group: number, rankValue: number] {
  if (row.status.tone === 'rejected' || row.status.tone === 'excluded') {
    return [4, STATUS_SORT_PRIORITY[row.status.tone]];
  }
  const indicator = resolveExpertiseDeadlineIndicator(
    row.fields.termUntil,
    row.status.tone,
    now
  );
  if (indicator.state === 'expired') {
    return [0, indicator.daysRemaining ?? -99999];
  }
  if (indicator.state === 'expiring') {
    return [1, indicator.daysRemaining ?? 0];
  }
  if (indicator.state === 'ok') {
    return [2, indicator.daysRemaining ?? 99999];
  }
  if (indicator.state === 'unlimited') {
    return [3, 0];
  }
  return [3, 1];
}

/**
 * Сортирует единый список экспертиз. По умолчанию (`urgency` / `asc`)
 * первыми идут просроченные и истекающие в ближайшие 60 дней.
 */
export function sortExpertiseUnifiedRows(
  rows: ExpertiseUnifiedRow[],
  sortKey: ExpertiseSortKey = 'urgency',
  sortDir: ExpertiseSortDirection = 'asc',
  now: Date = new Date()
): ExpertiseUnifiedRow[] {
  const factor = sortDir === 'desc' ? -1 : 1;

  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      let cmp = 0;

      switch (sortKey) {
        case 'urgency': {
          const [ga, ra] = getUrgencyTuple(a.row, now);
          const [gb, rb] = getUrgencyTuple(b.row, now);
          cmp = ga !== gb ? ga - gb : ra - rb;
          break;
        }
        case 'status': {
          const pa = STATUS_SORT_PRIORITY[a.row.status.tone] ?? 99;
          const pb = STATUS_SORT_PRIORITY[b.row.status.tone] ?? 99;
          cmp = pa !== pb ? pa - pb : compareText(a.row.status.label, b.row.status.label);
          break;
        }
        case 'conclusionNumber':
          cmp = compareText(a.row.fields.conclusionNumber, b.row.fields.conclusionNumber);
          break;
        case 'applicantName':
          cmp = compareText(a.row.fields.applicantName, b.row.fields.applicantName);
          break;
        case 'expertiseObject':
          cmp = compareText(a.row.fields.expertiseObject, b.row.fields.expertiseObject);
          break;
        case 'signingDate':
          cmp = compareDates(a.row.fields.signingDate, b.row.fields.signingDate);
          break;
        case 'termUntil':
          cmp = compareDates(a.row.fields.termUntil, b.row.fields.termUntil);
          break;
        case 'regNumber':
          cmp = compareText(a.row.fields.regNumber, b.row.fields.regNumber);
          break;
        case 'regDate':
          cmp = compareDates(a.row.fields.regDate, b.row.fields.regDate);
          break;
      }

      if (cmp === 0) {
        return a.index - b.index;
      }
      return cmp * factor;
    })
    .map((entry) => entry.row);
}
