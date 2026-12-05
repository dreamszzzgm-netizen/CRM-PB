import { describe, expect, it } from 'vitest';
import {
  normalizeFieldLabel,
  resolveFieldDefinition,
} from '../extractors/field-catalog';
import {
  getExtractionWarnings,
  normalizeExtractedValue,
} from '../extractors/normalize';

describe('data intake field catalog', () => {
  it('matches organization identifiers independently of punctuation and ё', () => {
    expect(resolveFieldDefinition(' ИНН организации ')).toMatchObject({
      entityType: 'organization',
      fieldPath: 'inn',
      isIdentifier: true,
    });
    expect(resolveFieldDefinition('Сокращённое наименование')).toMatchObject({
      entityType: 'organization',
      fieldPath: 'shortName',
    });
    expect(normalizeFieldLabel('Рег. № ОПО')).toBe('рег опо');
  });

  it('does not guess an unknown field label', () => {
    expect(resolveFieldDefinition('неизвестная характеристика')).toBeNull();
  });

  it('normalizes identifiers as strings and preserves leading zeroes', () => {
    const inn = resolveFieldDefinition('ИНН')!;
    expect(normalizeExtractedValue(inn, '001 234 5678')).toBe('0012345678');
    expect(normalizeExtractedValue(inn, 1234567890)).toBe('1234567890');
    expect(normalizeExtractedValue(inn, '')).toBeNull();
  });

  it('normalizes email and phone without inventing missing values', () => {
    const email = resolveFieldDefinition('E-mail')!;
    const phone = resolveFieldDefinition('Телефон')!;

    expect(normalizeExtractedValue(email, ' User@Example.COM ')).toBe(
      'user@example.com'
    );
    expect(normalizeExtractedValue(phone, '+7 (900) 123-45-67')).toBe(
      '+79001234567'
    );
    expect(normalizeExtractedValue(phone, '   ')).toBeNull();
  });

  it('warns when a numeric spreadsheet cell may have lost leading zeroes', () => {
    const inn = resolveFieldDefinition('ИНН')!;

    expect(getExtractionWarnings(inn, 'n')).toEqual([
      'numeric_identifier_may_have_lost_leading_zeroes',
    ]);
    expect(getExtractionWarnings(inn, 's')).toEqual([]);
    expect(getExtractionWarnings(resolveFieldDefinition('Наименование организации')!, 'n')).toEqual([]);
  });
});
