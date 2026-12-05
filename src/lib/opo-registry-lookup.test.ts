import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  lookupOpoInRegistry,
  normalizeHazardClass,
  normalizeOpoRegNumber,
  parseOpoRegNumberMeta,
  parseOpoRegistryWorkbook,
} from './opo-registry-lookup';
import { INITIAL_EXPERTISES, INITIAL_HAZARD_OBJECTS, INITIAL_ORGANIZATIONS } from './mock-data';

describe('opo-registry-lookup', () => {
  it('normalizes Latin lookalikes and compact OPO registration numbers', () => {
    expect(normalizeOpoRegNumber('a01-12490-0001')).toBe('А01-12490-0001');
    expect(normalizeOpoRegNumber('A01124900001')).toBe('А01-12490-0001');
    expect(normalizeOpoRegNumber(' b14-00891-0001 ')).toBe('В14-00891-0001');
  });

  it('decodes valid RTN OPO registration number metadata and rejects invalid ones', () => {
    const valid = parseOpoRegNumberMeta('А01-12490-0001');
    expect(valid.isValid).toBe(true);
    expect(valid.departmentCode).toBe('А01');
    expect(valid.registryCaseNumber).toBe('12490');
    expect(valid.objectIndex).toBe('0001');
    expect(valid.departmentName).toContain('г. Москва');

    const invalid = parseOpoRegNumberMeta('123-INVALID');
    expect(invalid.isValid).toBe(false);
  });

  it('normalizes hazard classes from Roman and Arabic numerals', () => {
    expect(normalizeHazardClass('1')).toBe('I');
    expect(normalizeHazardClass('2 класс')).toBe('II');
    expect(normalizeHazardClass('III')).toBe('III');
    expect(normalizeHazardClass('4')).toBe('IV');
  });

  it('parses an Excel OPO registry extract and finds matching OPO records', () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ['Регистрационный номер ОПО', 'Наименование ОПО', 'Класс опасности', 'Адрес места нахождения ОПО'],
      ['А02-20415-0001', 'Котельная газовая цеха №1', 'III', 'Московская обл., г. Подольск'],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Реестр ОПО');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const extracted = parseOpoRegistryWorkbook(buffer);
    expect(extracted).toHaveLength(1);
    expect(extracted[0].regNumber).toBe('А02-20415-0001');
    expect(extracted[0].name).toBe('Котельная газовая цеха №1');

    const lookupFromExtract = lookupOpoInRegistry({
      regNumber: 'A02204150001',
      organization: INITIAL_ORGANIZATIONS[0],
      hazardObjects: INITIAL_HAZARD_OBJECTS,
      zepbRegistry: [],
      expertises: INITIAL_EXPERTISES,
      uploadedExtract: extracted,
    });
    expect(lookupFromExtract.exactMatches).toHaveLength(1);
    expect(lookupFromExtract.exactMatches[0].source).toBe('extract');

    const lookupFromCrm = lookupOpoInRegistry({
      regNumber: 'А01-12490-0001',
      organization: INITIAL_ORGANIZATIONS[0],
      hazardObjects: INITIAL_HAZARD_OBJECTS,
      zepbRegistry: [],
      expertises: INITIAL_EXPERTISES,
      uploadedExtract: [],
    });
    expect(lookupFromCrm.exactMatches).toHaveLength(1);
    expect(lookupFromCrm.exactMatches[0].name).toContain('НПС-4');
  });
});
