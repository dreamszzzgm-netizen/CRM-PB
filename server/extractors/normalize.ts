import type { FieldDefinition } from './types';

export function normalizeExtractedValue(
  definition: FieldDefinition,
  value: unknown
): string | null {
  if (value === null || value === undefined) return null;

  const raw = String(value).replace(/\u00a0/g, ' ').trim();
  if (!raw) return null;

  if (definition.isIdentifier && ['inn', 'kpp', 'ogrn', 'ogrnip'].includes(definition.fieldPath)) {
    const digits = raw.replace(/\D/g, '');
    return digits || null;
  }

  if (definition.fieldPath === 'email') {
    return raw.toLocaleLowerCase('en-US');
  }

  if (definition.fieldPath === 'phone') {
    const compact = raw.replace(/(?!^)\+|[^\d+]/g, '');
    return compact || null;
  }

  return raw.replace(/\s+/g, ' ');
}

export function getExtractionWarnings(
  definition: FieldDefinition,
  sourceCellType?: string
): string[] {
  if (definition.isIdentifier && sourceCellType === 'n') {
    return ['numeric_identifier_may_have_lost_leading_zeroes'];
  }
  return [];
}
