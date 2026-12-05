import * as XLSX from 'xlsx';
import { resolveFieldDefinition } from './field-catalog';
import {
  getExtractionWarnings,
  normalizeExtractedValue,
} from './normalize';
import type { ExtractedField, FieldDefinition } from './types';

const MAX_ROWS_PER_SHEET = 10_000;
const MAX_FIELDS_PER_FILE = 50_000;
const HEADER_SCAN_ROWS = 20;

interface HeaderColumn {
  columnIndex: number;
  definition: FieldDefinition;
}

function getCell(
  sheet: XLSX.WorkSheet,
  rowIndex: number,
  columnIndex: number
): XLSX.CellObject | undefined {
  return sheet[XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })] as
    | XLSX.CellObject
    | undefined;
}

function cellText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === null || cell.v === undefined) return '';
  if (cell.v instanceof Date) return cell.v.toISOString();
  return String(cell.v);
}

function findHeaderColumns(
  sheet: XLSX.WorkSheet,
  range: XLSX.Range
): { rowIndex: number; columns: HeaderColumn[] } | null {
  const scanEnd = Math.min(range.e.r, range.s.r + HEADER_SCAN_ROWS - 1);

  for (let rowIndex = range.s.r; rowIndex <= scanEnd; rowIndex += 1) {
    const columns: HeaderColumn[] = [];
    for (
      let columnIndex = range.s.c;
      columnIndex <= range.e.c;
      columnIndex += 1
    ) {
      const definition = resolveFieldDefinition(
        cellText(getCell(sheet, rowIndex, columnIndex))
      );
      if (definition) {
        columns.push({ columnIndex, definition });
      }
    }

    if (columns.length >= 2) {
      return { rowIndex, columns };
    }

    // A one-column table is distinguishable from key/value rows when the
    // following row has a value under that header, rather than another label.
    if (columns.length === 1 && rowIndex < range.e.r) {
      const hasValueToRight = Array.from(
        { length: range.e.c - columns[0].columnIndex },
        (_, index) =>
          cellText(
            getCell(sheet, rowIndex, columns[0].columnIndex + index + 1)
          ).trim()
      ).some(Boolean);

      const nextRowValue = cellText(
        getCell(sheet, rowIndex + 1, columns[0].columnIndex)
      );
      if (
        !hasValueToRight &&
        nextRowValue.trim() &&
        !resolveFieldDefinition(nextRowValue)
      ) {
        return { rowIndex, columns };
      }
    }
  }

  return null;
}

function createField(input: {
  sourceFileId: string;
  sheetName: string;
  rowIndex: number;
  columnIndex: number;
  cell: XLSX.CellObject;
  definition: FieldDefinition;
}): ExtractedField | null {
  const {
    sourceFileId,
    sheetName,
    rowIndex,
    columnIndex,
    cell,
    definition,
  } = input;
  const rawValue = cellText(cell);
  if (!rawValue.trim()) return null;

  return {
    sourceFileId,
    entityType: definition.entityType,
    recordGroup: `${sheetName}:${rowIndex + 1}`,
    fieldPath: definition.fieldPath,
    rawValue,
    normalizedValue: normalizeExtractedValue(definition, rawValue),
    sourceLocator: {
      kind: 'xlsx_cell',
      sheet: sheetName,
      row: rowIndex + 1,
      column: columnIndex + 1,
      cellAddress: XLSX.utils.encode_cell({
        r: rowIndex,
        c: columnIndex,
      }),
    },
    extractionMethod: 'xlsx',
    warnings: getExtractionWarnings(definition, cell.t),
  };
}

/**
 * Extracts known organization, contact and OPO fields from XLS/XLSX sheets.
 * Unknown headers are ignored; no domain records are written by this parser.
 */
export async function extractXlsxFields(
  buffer: Buffer,
  sourceFileId: string
): Promise<ExtractedField[]> {
  if (!buffer.length) {
    throw new Error('XLSX source file is empty');
  }

  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellDates: false,
    raw: true,
  });
  const fields: ExtractedField[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet?.['!ref']) continue;

    const range = XLSX.utils.decode_range(sheet['!ref']);
    const rowCount = range.e.r - range.s.r + 1;
    if (rowCount > MAX_ROWS_PER_SHEET) {
      throw new Error(
        `Worksheet "${sheetName}" exceeds the ${MAX_ROWS_PER_SHEET} row limit`
      );
    }

    const header = findHeaderColumns(sheet, range);
    if (header) {
      for (
        let rowIndex = header.rowIndex + 1;
        rowIndex <= range.e.r;
        rowIndex += 1
      ) {
        for (const headerColumn of header.columns) {
          const cell = getCell(sheet, rowIndex, headerColumn.columnIndex);
          if (!cell) continue;
          const extracted = createField({
            sourceFileId,
            sheetName,
            rowIndex,
            columnIndex: headerColumn.columnIndex,
            cell,
            definition: headerColumn.definition,
          });
          if (extracted) fields.push(extracted);
        }
      }
    } else {
      // Fallback for sheets arranged as key/value pairs:
      // column A contains a known field label, the next non-empty cell its value.
      for (let rowIndex = range.s.r; rowIndex <= range.e.r; rowIndex += 1) {
        for (
          let columnIndex = range.s.c;
          columnIndex < range.e.c;
          columnIndex += 1
        ) {
          const label = cellText(getCell(sheet, rowIndex, columnIndex));
          const definition = resolveFieldDefinition(label);
          if (!definition) continue;

          let valueColumn = columnIndex + 1;
          while (
            valueColumn <= range.e.c &&
            !cellText(getCell(sheet, rowIndex, valueColumn)).trim()
          ) {
            valueColumn += 1;
          }
          if (valueColumn > range.e.c) continue;

          const valueCell = getCell(sheet, rowIndex, valueColumn);
          if (!valueCell) continue;
          const extracted = createField({
            sourceFileId,
            sheetName,
            rowIndex,
            columnIndex: valueColumn,
            cell: valueCell,
            definition,
          });
          if (extracted) fields.push(extracted);
          columnIndex = valueColumn;
        }
      }
    }

    if (fields.length > MAX_FIELDS_PER_FILE) {
      throw new Error(
        `Workbook exceeds the ${MAX_FIELDS_PER_FILE} extracted field limit`
      );
    }
  }

  return fields;
}
