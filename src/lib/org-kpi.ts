import type {
  DocumentItem,
  Expertise,
  Organization,
  ZepbRegistryRecord,
} from '../types';

/** Окно «истекает» — 60 дней, как в карточке организации. */
export const EXPIRING_SOON_DAYS = 60;

export interface OrgKpiInput {
  organizations: Organization[];
  documents: DocumentItem[];
  expertises: Expertise[];
  zepbRegistry: ZepbRegistryRecord[];
  now: Date;
  expiringSoonDays?: number;
}

export interface OrgKpiStats {
  /** Организации без признака архива. */
  totalOrgs: number;
  archivedOrgsCount: number;
  /** Экспертизы, созданные в CRM (импорт реестра сюда не входит). */
  ownExpertisesCount: number;
  /** Записи реестра ЗЭПБ без живой привязки к экспертизе. */
  importedZepbCount: number;
  /** Документы активных организаций без истёкшего срока. */
  actualDocsCount: number;
  expiredDocsCount: number;
  attentionOrgsCount: number;
  expiredOrgsCount: number;
  expiringOrgsCount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Даты вида `YYYY-MM-DD` разбираем как локальную полночь: `new Date('2026-12-01')`
 * даёт UTC, из-за чего документ со сроком «сегодня» в поясах восточнее UTC
 * выглядел бы просроченным.
 */
const parseDateMs = (value: string): number => {
  if (ISO_DATE_RE.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).getTime();
  }
  return new Date(value).getTime();
};

/**
 * Сводные показатели реестра организаций. Считаются по активным организациям:
 * архивные не попадают ни в документы, ни в «требуют внимания».
 * Документ без срока или с некорректной датой считается актуальным.
 */
export function buildOrgKpiStats(input: OrgKpiInput): OrgKpiStats {
  const { organizations, documents, expertises, zepbRegistry, now } = input;
  const expiringSoonDays = input.expiringSoonDays ?? EXPIRING_SOON_DAYS;

  const todayMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const soonLimitMs = todayMs + expiringSoonDays * DAY_MS;

  const activeOrgs = organizations.filter((org) => !org.archived);
  const activeOrgIds = new Set(activeOrgs.map((org) => org.id));

  const expertiseIds = new Set(expertises.map((item) => item.id));
  const importedZepbCount = zepbRegistry.filter(
    (record) =>
      !record.linkedExpertiseId || !expertiseIds.has(record.linkedExpertiseId)
  ).length;

  let actualDocsCount = 0;
  let expiredDocsCount = 0;
  for (const doc of documents) {
    if (!activeOrgIds.has(doc.organizationId)) continue;
    const endMs = doc.endDate ? parseDateMs(doc.endDate) : Number.NaN;
    if (Number.isNaN(endMs)) {
      actualDocsCount += 1;
      continue;
    }
    if (endMs < todayMs) expiredDocsCount += 1;
    else actualDocsCount += 1;
  }

  let attentionOrgsCount = 0;
  let expiredOrgsCount = 0;
  let expiringOrgsCount = 0;

  for (const org of activeOrgs) {
    let hasExpired = false;
    let hasExpiring = false;

    for (const doc of documents) {
      if (doc.organizationId !== org.id || !doc.endDate) continue;
      const endMs = parseDateMs(doc.endDate);
      if (Number.isNaN(endMs)) continue;
      if (endMs < todayMs) hasExpired = true;
      else if (endMs <= soonLimitMs) hasExpiring = true;
    }

    for (const exp of expertises) {
      if (exp.organizationId !== org.id || !exp.endDate) continue;
      const endMs = parseDateMs(exp.endDate);
      if (Number.isNaN(endMs)) continue;
      if (endMs < todayMs) hasExpired = true;
      else if (endMs <= soonLimitMs) hasExpiring = true;
    }

    if (!hasExpired && !hasExpiring) continue;
    attentionOrgsCount += 1;
    if (hasExpired) expiredOrgsCount += 1;
    else expiringOrgsCount += 1;
  }

  return {
    totalOrgs: activeOrgs.length,
    archivedOrgsCount: organizations.length - activeOrgs.length,
    ownExpertisesCount: expertises.length,
    importedZepbCount,
    actualDocsCount,
    expiredDocsCount,
    attentionOrgsCount,
    expiredOrgsCount,
    expiringOrgsCount,
  };
}
