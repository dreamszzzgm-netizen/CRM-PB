import { HazardObject, Organization } from '../types';

const LEGAL_FORM_PREFIX_RE =
  /^(ооо|оао|зао|пао|ао|ип|фгуп|муп|гуп|ано|нко|фгбу|гбу|гаоу|фгаоу)\s+/i;

export const normalizeOrgSearchText = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const normalizeOrgSearchCode = (value?: string): string =>
  (value || '').toLowerCase().replace(/\s+/g, '');

const stripLegalForm = (normalized: string): string =>
  normalized.replace(LEGAL_FORM_PREFIX_RE, '').trim();

/**
 * Returns match rank for an organization against `rawQuery`:
 * - 400: exact match on name (or core name without legal form), shortName, or INN (preserving leading zeros)
 * - 300: prefix match on name/shortName/INN
 * - 200: substring match on name/shortName/INN
 * - 100: secondary match (legalForm, contactPerson, director, address, OGRN/KPP, linked OPO)
 * - 0: no match (or empty query)
 */
export function getOrgSearchRank(
  org: Pick<
    Organization,
    | 'name'
    | 'shortName'
    | 'inn'
    | 'kpp'
    | 'ogrn'
    | 'ogrnip'
    | 'legalForm'
    | 'contactPerson'
    | 'director'
    | 'address'
    | 'legalAddress'
    | 'actualAddress'
  >,
  orgOpos: Pick<HazardObject, 'name' | 'regNumber'>[],
  rawQuery: string
): number {
  const normalizedQuery = normalizeOrgSearchText(rawQuery);
  const compactQuery = normalizeOrgSearchCode(rawQuery);
  if (!normalizedQuery && !compactQuery) return 0;

  const rawLower = rawQuery.toLowerCase().trim();
  const normName = normalizeOrgSearchText(org.name);
  const strippedName = stripLegalForm(normName);
  const normShort = normalizeOrgSearchText(org.shortName);
  const strippedShort = stripLegalForm(normShort);
  const compactInn = normalizeOrgSearchCode(org.inn);

  if (
    (normalizedQuery &&
      (normName === normalizedQuery ||
        strippedName === normalizedQuery ||
        normShort === normalizedQuery ||
        strippedShort === normalizedQuery)) ||
    (compactQuery && compactInn === compactQuery)
  ) {
    return 400;
  }

  if (
    (normalizedQuery &&
      (normName.startsWith(normalizedQuery) ||
        strippedName.startsWith(normalizedQuery) ||
        normShort.startsWith(normalizedQuery) ||
        strippedShort.startsWith(normalizedQuery))) ||
    (compactQuery && compactInn.startsWith(compactQuery))
  ) {
    return 300;
  }

  if (
    (normalizedQuery &&
      (normName.includes(normalizedQuery) ||
        normShort.includes(normalizedQuery) ||
        (org.name || '').toLowerCase().includes(rawLower))) ||
    (compactQuery && compactInn.includes(compactQuery))
  ) {
    return 200;
  }

  const matchesNormalized = (value?: string) =>
    normalizedQuery.length > 0 && normalizeOrgSearchText(value).includes(normalizedQuery);

  const secondaryMatched =
    matchesNormalized(org.legalForm) ||
    matchesNormalized(org.contactPerson) ||
    matchesNormalized(org.director) ||
    matchesNormalized(org.address) ||
    matchesNormalized(org.legalAddress) ||
    matchesNormalized(org.actualAddress) ||
    (compactQuery.length > 0 &&
      (normalizeOrgSearchCode(org.ogrn).includes(compactQuery) ||
        normalizeOrgSearchCode(org.ogrnip).includes(compactQuery) ||
        normalizeOrgSearchCode(org.kpp).includes(compactQuery))) ||
    orgOpos.some(
      (opo) =>
        matchesNormalized(opo.name) ||
        (compactQuery.length > 0 && normalizeOrgSearchCode(opo.regNumber).includes(compactQuery))
    );

  return secondaryMatched ? 100 : 0;
}

export function matchesOrgSearch(
  org: Pick<
    Organization,
    | 'name'
    | 'shortName'
    | 'inn'
    | 'kpp'
    | 'ogrn'
    | 'ogrnip'
    | 'legalForm'
    | 'contactPerson'
    | 'director'
    | 'address'
    | 'legalAddress'
    | 'actualAddress'
  >,
  orgOpos: Pick<HazardObject, 'name' | 'regNumber'>[],
  rawQuery: string
): boolean {
  const normalizedQuery = normalizeOrgSearchText(rawQuery);
  const compactQuery = normalizeOrgSearchCode(rawQuery);
  if (!normalizedQuery && !compactQuery) return true;
  return getOrgSearchRank(org, orgOpos, rawQuery) > 0;
}
