import type { OrgType, Organization } from '../types';
import { getOrgType } from '../types';

/**
 * Сокращённое наименование — реквизит только юридического лица.
 * Старые записи без orgType считаются юрлицами, как и в остальном коде.
 */
export const isShortNameApplicable = (
  org: Pick<Organization, 'orgType'>
): boolean => getOrgType(org) === 'legal_entity';

/** Нормализует значение перед сохранением; для ИП и филиала поле очищается. */
export const normalizeOrganizationShortName = (
  orgType: OrgType | undefined,
  value: string | undefined
): string => {
  if (!isShortNameApplicable({ orgType })) return '';
  return (value ?? '').trim();
};
