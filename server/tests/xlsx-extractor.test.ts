import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { extractXlsxFields } from '../extractors/xlsx';

function createWorkbookBuffer(sheets: Array<{ name: string; rows: unknown[][] }>): Buffer {
  const workbook = XLSX.utils.book_new();
  for (const item of sheets) {
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(item.rows),
      item.name
    );
  }
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('XLSX data extraction', () => {
  it('extracts organization and OPO records from separate worksheets with exact cell locations', async () => {
    const buffer = createWorkbookBuffer([
      {
        name: 'Организация',
        rows: [
          ['Наименование организации', 'ИНН организации', 'КПП организации'],
          ['ООО Север', '0012345678', '123456789'],
        ],
      },
      {
        name: 'ОПО',
        rows: [
          [
            'Наименование ОПО',
            'Регистрационный номер ОПО',
            'Класс опасности ОПО',
          ],
          ['Котельная', 'А12-34567', 'III'],
        ],
      },
    ]);

    const fields = await extractXlsxFields(buffer, 'file-1');

    expect(fields).toHaveLength(6);
    expect(fields).toContainEqual(
      expect.objectContaining({
        entityType: 'organization',
        fieldPath: 'inn',
        rawValue: '0012345678',
        normalizedValue: '0012345678',
        sourceFileId: 'file-1',
        recordGroup: 'Организация:2',
        sourceLocator: {
          kind: 'xlsx_cell',
          sheet: 'Организация',
          row: 2,
          column: 2,
          cellAddress: 'B2',
        },
        warnings: [],
      })
    );
    expect(fields).toContainEqual(
      expect.objectContaining({
        entityType: 'hazard_object',
        fieldPath: 'regNumber',
        rawValue: 'А12-34567',
        sourceLocator: expect.objectContaining({
          sheet: 'ОПО',
          cellAddress: 'B2',
        }),
      })
    );
  });

  it('warns when Excel stored an identifier as a numeric cell', async () => {
    const buffer = createWorkbookBuffer([
      {
        name: 'Карточка',
        rows: [
          ['ИНН организации', 'Наименование организации'],
          [7707083893, 'ООО Тест'],
        ],
      },
    ]);

    const fields = await extractXlsxFields(buffer, 'numeric-file');
    const inn = fields.find((field) => field.fieldPath === 'inn');

    expect(inn?.rawValue).toBe('7707083893');
    expect(inn?.warnings).toContain(
      'numeric_identifier_may_have_lost_leading_zeroes'
    );
  });

  it('supports key-value worksheets and does not invent unknown fields', async () => {
    const buffer = createWorkbookBuffer([
      {
        name: 'Реквизиты',
        rows: [
          ['ИНН организации', '0012345678'],
          ['Наименование организации', 'ООО Ромашка'],
          ['Неизвестное поле', 'любое значение'],
        ],
      },
    ]);

    const fields = await extractXlsxFields(buffer, 'key-value-file');

    expect(fields).toHaveLength(2);
    expect(fields.map((field) => field.fieldPath)).toEqual(['inn', 'name']);
    expect(fields[0]?.sourceLocator).toMatchObject({
      kind: 'xlsx_cell',
      sheet: 'Реквизиты',
      row: 1,
      column: 2,
      cellAddress: 'B1',
    });
  });

  it('returns an empty result for an empty workbook', async () => {
    const buffer = createWorkbookBuffer([{ name: 'Пустой', rows: [['Сторонняя таблица']] }]);

    await expect(extractXlsxFields(buffer, 'empty')).resolves.toEqual([]);
  });
});
