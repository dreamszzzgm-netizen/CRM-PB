import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { ZepbRegistryRecord } from '../types';
import {
  ZEPB_COLUMNS,
  ZEPB_SENTINEL_UNLIMITED_DATE,
  formatZepbDate,
  isZepbUnlimitedDate,
  parseZepbWorkbook,
} from './zepb-import';

const HEADERS = ZEPB_COLUMNS.map((c) => c.header);

type CellValue = string | number | null;

function toArrayBuffer(rows: CellValue[][], sheetName = 'Реестр'): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

/** Классическая выгрузка: заголовок, пустая строка, шапка на строке 3. */
function classicRows(dataRows: CellValue[][]): CellValue[][] {
  return [['Реестр заключений экспертизы промышленной безопасности'], [], HEADERS, ...dataRows];
}

const BASE_ROW: Record<string, string> = {
  regNumber: '00-ТУ-10001-2026',
  regDate: '2026-03-10',
  erulNumber: 'ЕРУЛ-2026-000101',
  applicant: 'ООО «СинтезПромСервис» (образец)',
  applicantInnIp: '',
  applicantInnOrg: '7708123456',
  termUntil: '2031-03-10',
  zepbName: 'Заключение ЭПБ №1 (синтетический пример)',
  expertiseObject: 'Резервуар РВС-3000 (тестовый объект)',
  expertOrgName: 'ООО «ЭкспертЦентр-Тест»',
  expertOrgInn: '0012345678',
  conclusionVerdict: 'Соответствует требованиям промышленной безопасности',
  conclusionNumber: 'ЗЭПБ-2026/001',
  signingDate: '2026-02-28',
  exclusionDate: '',
};

function dataRow(overrides: Record<string, string> = {}): CellValue[] {
  const merged = { ...BASE_ROW, ...overrides };
  return ZEPB_COLUMNS.map((col) => merged[col.key] ?? '');
}

function existingRecord(overrides: Partial<ZepbRegistryRecord> = {}): ZepbRegistryRecord {
  return {
    id: 'zepb-1',
    regNumber: BASE_ROW.regNumber,
    regDate: BASE_ROW.regDate,
    erulNumber: BASE_ROW.erulNumber,
    applicant: BASE_ROW.applicant,
    applicantInnIp: BASE_ROW.applicantInnIp,
    applicantInnOrg: BASE_ROW.applicantInnOrg,
    termUntil: BASE_ROW.termUntil,
    zepbName: BASE_ROW.zepbName,
    expertiseObject: BASE_ROW.expertiseObject,
    expertOrgName: BASE_ROW.expertOrgName,
    expertOrgInn: BASE_ROW.expertOrgInn,
    conclusionVerdict: BASE_ROW.conclusionVerdict,
    conclusionNumber: BASE_ROW.conclusionNumber,
    signingDate: BASE_ROW.signingDate,
    exclusionDate: BASE_ROW.exclusionDate,
    importedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('parseZepbWorkbook — раскладка и маппинг', () => {
  it('читает классическую выгрузку A–O и помечает строки как новые', () => {
    const result = parseZepbWorkbook(toArrayBuffer(classicRows([dataRow()])), []);

    expect(result.sheetName).toBe('Реестр');
    expect(result.headerRowNumber).toBe(3);
    expect(result.rows).toHaveLength(1);

    const [row] = result.rows;
    expect(row.status).toBe('new');
    expect(row.reason).toBeUndefined();
    expect(row.rowIndex).toBe(4);
    expect(row.data.regNumber).toBe('00-ТУ-10001-2026');
    expect(row.data.applicant).toBe('ООО «СинтезПромСервис» (образец)');
    expect(row.data.expertOrgName).toBe('ООО «ЭкспертЦентр-Тест»');
    expect(row.data.conclusionNumber).toBe('ЗЭПБ-2026/001');

    expect(result.counts).toEqual({ total: 1, new: 1, update: 0, duplicates: 0, errors: 0 });
  });

  it('предупреждает, если лист называется не «Реестр»', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(classicRows([dataRow()]), 'Лист1'),
      []
    );

    expect(result.sheetName).toBe('Лист1');
    expect(result.warnings.join(' ')).toContain('Лист «Реестр» не найден');
    expect(result.rows).toHaveLength(1);
  });

  it('падает, если шапка не распознана', () => {
    const garbageHeaders = Array.from({ length: 15 }, (_, i) => `колонка ${i + 1}`);
    const rows = [['Неизвестный отчёт'], [], garbageHeaders, dataRow()];

    expect(() => parseZepbWorkbook(toArrayBuffer(rows), [])).toThrow(/распознать шапку/);
  });
});

describe('parseZepbWorkbook — дедупликация', () => {
  it('не считает изменением запись, полностью совпадающую с загруженной', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(classicRows([dataRow()])),
      [existingRecord()]
    );

    expect(result.rows[0].status).toBe('duplicate_existing');
    expect(result.rows[0].reason).toContain('без изменений');
    expect(result.counts.duplicates).toBe(1);
    expect(result.counts.new).toBe(0);
  });

  it('помечает запись как обновление при расхождении полей', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(classicRows([dataRow({ conclusionVerdict: 'Не соответствует требованиям' })])),
      [existingRecord()]
    );

    expect(result.rows[0].status).toBe('update');
    expect(result.rows[0].reason).toContain('Обновление полей');
    expect(result.counts.update).toBe(1);
  });

  it('ловит повтор регномера внутри одного файла', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(classicRows([dataRow(), dataRow({ conclusionNumber: 'ЗЭПБ-2026/777' })])),
      []
    );

    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].status).toBe('new');
    expect(result.rows[1].status).toBe('duplicate_in_file');
    expect(result.rows[1].reason).toContain('Повтор Рег. номера');
    expect(result.counts).toEqual({ total: 2, new: 1, update: 0, duplicates: 1, errors: 0 });
  });

  it('помечает строку ошибкой без регномера и пропускает полностью пустые строки', () => {
    const emptyRow = ZEPB_COLUMNS.map(() => '');
    const result = parseZepbWorkbook(
      toArrayBuffer(classicRows([dataRow({ regNumber: '' }), emptyRow, dataRow()])),
      []
    );

    expect(result.rows).toHaveLength(2);
    expect(result.rows[0].status).toBe('error');
    expect(result.rows[0].reason).toContain('Не заполнен обязательный «Рег. номер»');
    expect(result.rows[1].status).toBe('new');
    expect(result.counts.errors).toBe(1);
  });
});

describe('parseZepbWorkbook — идентификаторы и даты', () => {
  it('сохраняет ведущие нули ИНН как строку', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(
        classicRows([dataRow({ applicantInnOrg: '0716010024', expertOrgInn: '0012345678' })])
      ),
      []
    );

    expect(result.rows[0].data.applicantInnOrg).toBe('0716010024');
    expect(result.rows[0].data.expertOrgInn).toBe('0012345678');
  });

  it('переносит 12-значный ИНН из единого столбца «ИНН заявителя» в ИНН ИП', () => {
    const headers = [...HEADERS];
    headers[4] = 'ИНН ИП'; // E не совпадает по названию
    headers[5] = 'ИНН заявителя'; // F — единый столбец-алиас
    const rows = [headers, dataRow({ applicantInnOrg: '770100220033' })];

    const result = parseZepbWorkbook(toArrayBuffer(rows), []);

    expect(result.rows[0].data.applicantInnIp).toBe('770100220033');
    expect(result.rows[0].data.applicantInnOrg).toBe('');
  });

  it('приводит даты из ISO, русского формата и Excel-serial к YYYY-MM-DD', () => {
    const rows = classicRows([
      dataRow({ regNumber: 'A-1', regDate: '2026-03-10' }),
      dataRow({ regNumber: 'A-2', regDate: '10.03.2026' }),
      dataRow({ regNumber: 'A-3', regDate: '' }),
    ]);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    // Excel-serial для 2026-03-10 в строке 6 (третья запись), колонка B
    const serial = Math.round((Date.UTC(2026, 2, 10) - Date.UTC(1899, 11, 30)) / 86400000);
    ws['B6'] = { t: 'n', v: serial, z: 'yyyy-mm-dd' };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Реестр');
    const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const result = parseZepbWorkbook(buffer, []);

    expect(result.rows.map((row) => row.data.regDate)).toEqual([
      '2026-03-10',
      '2026-03-10',
      '2026-03-10',
    ]);
  });

  it('распознаёт бессрочный срок в текстовом и ISO-представлении', () => {
    const result = parseZepbWorkbook(
      toArrayBuffer(
        classicRows([
          dataRow({ regNumber: 'A-1', termUntil: '01.01.9999' }),
          dataRow({ regNumber: 'A-2', termUntil: '9999-01-01' }),
        ])
      ),
      []
    );

    expect(result.rows[0].data.termUntil).toBe(ZEPB_SENTINEL_UNLIMITED_DATE);
    expect(result.rows[1].data.termUntil).toBe(ZEPB_SENTINEL_UNLIMITED_DATE);
  });
});

describe('хелперы дат ЗЭПБ', () => {
  it('определяет бессрочную дату только для sentinel', () => {
    expect(isZepbUnlimitedDate('9999-01-01')).toBe(true);
    expect(isZepbUnlimitedDate(' 9999-01-01 ')).toBe(true);
    expect(isZepbUnlimitedDate('2031-03-10')).toBe(false);
    expect(isZepbUnlimitedDate('')).toBe(false);
    expect(isZepbUnlimitedDate(undefined)).toBe(false);
  });

  it('форматирует дату для интерфейса', () => {
    expect(formatZepbDate('9999-01-01')).toBe('Бессрочно (9999-01-01)');
    expect(formatZepbDate('2031-03-10')).toBe('10.03.2031');
    expect(formatZepbDate('')).toBe('—');
    expect(formatZepbDate(undefined)).toBe('—');
  });
});
