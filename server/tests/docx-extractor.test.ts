import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { extractDocxFields } from '../extractors/docx';

async function createDocx(documentXml: string): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('word/document.xml', documentXml);
  return zip.generateAsync({ type: 'nodebuffer' });
}

const wordStart =
  '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>';
const wordEnd = '</w:body></w:document>';
const cell = (text: string) =>
  `<w:tc><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
const row = (...cells: string[]) => `<w:tr>${cells.map(cell).join('')}</w:tr>`;
const table = (...rows: string[]) => `<w:tbl>${rows.join('')}</w:tbl>`;

describe('DOCX data extraction', () => {
  it('extracts key/value rows from Word tables and records cell provenance', async () => {
    const xml =
      wordStart +
      table(
        row('ИНН организации', '0012345678'),
        row('Наименование организации', 'ООО Север')
      ) +
      wordEnd;

    const fields = await extractDocxFields(
      await createDocx(xml),
      'docx-file-1'
    );

    expect(fields).toHaveLength(2);
    expect(fields).toContainEqual(
      expect.objectContaining({
        sourceFileId: 'docx-file-1',
        entityType: 'organization',
        fieldPath: 'inn',
        rawValue: '0012345678',
        normalizedValue: '0012345678',
        recordGroup: 'table:1:row:1',
        sourceLocator: {
          kind: 'docx_table_cell',
          table: 1,
          row: 1,
          column: 2,
        },
        extractionMethod: 'docx',
      })
    );
  });

  it('extracts a header-based table and its organization row', async () => {
    const xml =
      wordStart +
      table(
        row('Наименование организации', 'ИНН организации'),
        row('ООО Ромашка', '0011223344')
      ) +
      wordEnd;

    const fields = await extractDocxFields(await createDocx(xml), 'docx-table');

    expect(fields).toHaveLength(2);
    expect(fields).toContainEqual(
      expect.objectContaining({
        fieldPath: 'name',
        rawValue: 'ООО Ромашка',
        sourceLocator: expect.objectContaining({
          kind: 'docx_table_cell',
          table: 1,
          row: 2,
          column: 1,
        }),
      })
    );
  });

  it('extracts labelled paragraphs and decodes XML entities', async () => {
    const xml =
      wordStart +
      '<w:p><w:r><w:t>ИНН организации: 0012345678</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>Наименование организации: ООО &amp;quot;Север&amp;quot;</w:t></w:r></w:p>' +
      wordEnd;

    const fields = await extractDocxFields(await createDocx(xml), 'docx-text');

    expect(fields.map((field) => field.fieldPath)).toEqual(['inn', 'name']);
    expect(fields[0]?.sourceLocator).toEqual({
      kind: 'docx_paragraph',
      paragraph: 1,
    });
    expect(fields[0]?.sourceFileId).toBe('docx-text');
  });

  it('ignores unknown labels and paragraphs without a value', async () => {
    const xml =
      wordStart +
      '<w:p><w:r><w:t>Неизвестное поле: произвольный текст</w:t></w:r></w:p>' +
      '<w:p><w:r><w:t>ИНН организации:</w:t></w:r></w:p>' +
      wordEnd;

    await expect(
      extractDocxFields(await createDocx(xml), 'docx-unknown')
    ).resolves.toEqual([]);
  });

  it('rejects an archive without word/document.xml', async () => {
    const zip = new JSZip();
    zip.file('readme.txt', 'not a Word document');

    await expect(
      extractDocxFields(
        await zip.generateAsync({ type: 'nodebuffer' }),
        'invalid-docx'
      )
    ).rejects.toThrow('DOCX archive does not contain word/document.xml');
  });
});
