import JSZip from 'jszip';
import { resolveFieldDefinition } from './field-catalog';
import {
  normalizeExtractedValue,
} from './normalize';
import type { ExtractedField, FieldDefinition } from './types';

const MAX_DOCX_XML_BYTES = 20 * 1024 * 1024;
const MAX_FIELDS_PER_FILE = 50_000;

function decodeXmlText(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16))
    )
    .replace(/&#([0-9]+);/g, (_match, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 10))
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function wordText(fragment: string): string {
  const textNodes = [
    ...fragment.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g),
  ];
  return textNodes.map((match) => decodeXmlText(match[1] || '')).join('');
}

function parseRows(tableXml: string): string[][] {
  const rows = [
    ...tableXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g),
  ];

  return rows.map((rowMatch) => {
    const cells = [
      ...(rowMatch[1] || '').matchAll(
        /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g
      ),
    ];
    return cells.map((cellMatch) => wordText(cellMatch[1] || '').trim());
  });
}

function findTableHeader(
  rows: string[][]
): { rowIndex: number; columns: Array<{ index: number; definition: FieldDefinition }> } | null {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] || [];
    const columns: Array<{ index: number; definition: FieldDefinition }> = [];

    row.forEach((label, index) => {
      const definition = resolveFieldDefinition(label);
      if (definition) columns.push({ index, definition });
    });

    if (columns.length >= 2) {
      return { rowIndex, columns };
    }

    if (columns.length === 1 && rowIndex + 1 < rows.length) {
      const headerColumn = columns[0].index;
      const hasValueToRight = row
        .slice(headerColumn + 1)
        .some((value) => value.trim().length > 0);
      const nextRowValue = (rows[rowIndex + 1] || [])[headerColumn] || '';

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
  recordGroup: string;
  definition: FieldDefinition;
  rawValue: string;
  sourceLocator: ExtractedField['sourceLocator'];
}): ExtractedField | null {
  const rawValue = input.rawValue.trim();
  if (!rawValue) return null;

  return {
    sourceFileId: input.sourceFileId,
    entityType: input.definition.entityType,
    recordGroup: input.recordGroup,
    fieldPath: input.definition.fieldPath,
    rawValue,
    normalizedValue: normalizeExtractedValue(input.definition, rawValue),
    sourceLocator: input.sourceLocator,
    extractionMethod: 'docx',
    warnings: [],
  };
}

function extractTableFields(
  rows: string[][],
  tableIndex: number,
  sourceFileId: string
): ExtractedField[] {
  const result: ExtractedField[] = [];
  const header = findTableHeader(rows);

  if (header) {
    for (
      let rowIndex = header.rowIndex + 1;
      rowIndex < rows.length;
      rowIndex += 1
    ) {
      const row = rows[rowIndex] || [];
      for (const column of header.columns) {
        const field = createField({
          sourceFileId,
          recordGroup: `table:${tableIndex + 1}:row:${rowIndex + 1}`,
          definition: column.definition,
          rawValue: row[column.index] || '',
          sourceLocator: {
            kind: 'docx_table_cell',
            table: tableIndex + 1,
            row: rowIndex + 1,
            column: column.index + 1,
          },
        });
        if (field) result.push(field);
      }
    }
    return result;
  }

  // Key/value tables: first cell is a known label, next non-empty cell is the value.
  rows.forEach((row, rowIndex) => {
    for (let columnIndex = 0; columnIndex < row.length; columnIndex += 1) {
      const definition = resolveFieldDefinition(row[columnIndex] || '');
      if (!definition) continue;

      let valueColumn = columnIndex + 1;
      while (valueColumn < row.length && !(row[valueColumn] || '').trim()) {
        valueColumn += 1;
      }
      if (valueColumn >= row.length) continue;

      const field = createField({
        sourceFileId,
        recordGroup: `table:${tableIndex + 1}:row:${rowIndex + 1}`,
        definition,
        rawValue: row[valueColumn] || '',
        sourceLocator: {
          kind: 'docx_table_cell',
          table: tableIndex + 1,
          row: rowIndex + 1,
          column: valueColumn + 1,
        },
      });
      if (field) result.push(field);
      columnIndex = valueColumn;
    }
  });

  return result;
}

function extractParagraphFields(
  documentXml: string,
  sourceFileId: string
): ExtractedField[] {
  const withoutTables = documentXml.replace(
    /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g,
    ''
  );
  const paragraphs = [
    ...withoutTables.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g),
  ];
  const fields: ExtractedField[] = [];

  paragraphs.forEach((paragraph, index) => {
    const text = wordText(paragraph[1] || '').trim();
    if (!text) return;

    const separatorIndex = Math.max(
      text.indexOf(':'),
      text.indexOf('：')
    );
    if (separatorIndex <= 0) return;

    const label = text.slice(0, separatorIndex).trim();
    const value = text.slice(separatorIndex + 1).trim();
    const definition = resolveFieldDefinition(label);
    if (!definition || !value) return;

    const field = createField({
      sourceFileId,
      recordGroup: `paragraph:${index + 1}`,
      definition,
      rawValue: value,
      sourceLocator: {
        kind: 'docx_paragraph',
        paragraph: index + 1,
      },
    });
    if (field) fields.push(field);
  });

  return fields;
}

/**
 * Extracts known CRM fields from Word paragraphs and tables.
 * The original DOCX remains the evidence source; no domain records are written.
 */
export async function extractDocxFields(
  buffer: Buffer,
  sourceFileId: string
): Promise<ExtractedField[]> {
  if (!buffer.length) {
    throw new Error('DOCX source file is empty');
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('Invalid DOCX archive');
  }

  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry) {
    throw new Error('DOCX archive does not contain word/document.xml');
  }

  const metadata = documentEntry as unknown as {
    _data?: { uncompressedSize?: number };
  };
  if (
    metadata._data?.uncompressedSize !== undefined &&
    metadata._data.uncompressedSize > MAX_DOCX_XML_BYTES
  ) {
    throw new Error('DOCX document.xml exceeds the maximum uncompressed size');
  }

  const documentXml = await documentEntry.async('string');
  if (Buffer.byteLength(documentXml, 'utf8') > MAX_DOCX_XML_BYTES) {
    throw new Error('DOCX document.xml exceeds the maximum uncompressed size');
  }
  if (!/<w:document\b/.test(documentXml)) {
    throw new Error('DOCX document.xml has an invalid Word document root');
  }

  const fields = extractParagraphFields(documentXml, sourceFileId);
  const tables = [
    ...documentXml.matchAll(/<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/g),
  ];

  tables.forEach((tableMatch, tableIndex) => {
    fields.push(
      ...extractTableFields(
        parseRows(tableMatch[1] || ''),
        tableIndex,
        sourceFileId
      )
    );
  });

  if (fields.length > MAX_FIELDS_PER_FILE) {
    throw new Error(
      `DOCX exceeds the ${MAX_FIELDS_PER_FILE} extracted field limit`
    );
  }

  return fields;
}
