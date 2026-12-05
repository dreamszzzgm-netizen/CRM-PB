import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import type { ExpertOrgProfile } from '../types';
import {
  epbConclusionFileName,
  generateEpbConclusionDocxBlob,
  getTitleTypeSubtitle,
  mergeExpertsWithParticipants,
  parseRegNumberBoxCells,
} from './epb-conclusion-docx';

const sampleExpertOrg: ExpertOrgProfile = {
  fullName: 'ООО «Центр Экспертиз Промышленной Безопасности»',
  shortName: 'ООО «ЦЭПБ»',
  legalAddress: '190000, г. Санкт-Петербург, ул. Промышленная, д. 10',
  postalAddress: '190000, г. Санкт-Петербург, а/я 42',
  inn: '7801234567',
  kpp: '780101001',
  phone: '+7 (812) 555-01-02',
  email: 'info@cepb.example',
  directorPosition: 'Генеральный директор',
  directorName: 'Иванов И.И.',
  city: 'Санкт-Петербург',
  licenseNumber: 'Л024-00109-78/00012345',
  licenseDate: '2023-05-15',
  licenseTempNumber: 'ДЭ-00-012345',
  licenseTerm: 'бессрочно',
  lnkCertNumber: 'ЛНК-01-0456',
  lnkRegDate: '2024-03-01',
  lnkValidUntil: '2027-03-01',
};

describe('getTitleTypeSubtitle', () => {
  it('возвращает корректный подзаголовок для ТУ в зависимости от режима применения', () => {
    expect(getTitleTypeSubtitle('ТУ', 'planned')).toContain(
      'ПЛАНИРУЕМОЕ К ПРИМЕНЕНИЮ'
    );
    expect(getTitleTypeSubtitle('ТУ', 'operating')).toContain(
      'ПРИМЕНЯЕМОЕ НА ОПАСНОМ ПРОИЗВОДСТВЕННОМ ОБЪЕКТЕ'
    );
    expect(getTitleTypeSubtitle('ТУ', 'operating')).not.toContain('ПЛАНИРУЕМОЕ');
  });

  it('возвращает корректные подзаголовки для ЗС, ТП, ДК, ДЛ', () => {
    expect(getTitleTypeSubtitle('ЗС')).toContain('ЗДАНИЯ И СООРУЖЕНИЯ');
    expect(getTitleTypeSubtitle('ТП')).toContain('ТЕХНИЧЕСКОЕ ПЕРЕВООРУЖЕНИЕ');
    expect(getTitleTypeSubtitle('ДК')).toContain('КОНСЕРВАЦИЮ');
    expect(getTitleTypeSubtitle('ДЛ')).toContain('ЛИКВИДАЦИЮ');
  });
});

describe('parseRegNumberBoxCells', () => {
  it('разбирает номер с дефисами на 4 группы ячеек (2-2-5-4)', () => {
    expect(parseRegNumberBoxCells('77-ТУ-04918-2026', '2026')).toEqual({
      g1: ['7', '7'],
      g2: ['Т', 'У'],
      g3: ['0', '4', '9', '1', '8'],
      g4: ['2', '0', '2', '6'],
    });
  });

  it('разбирает компактный номер без разделителей', () => {
    expect(parseRegNumberBoxCells('78ЗС123452025', '2025')).toEqual({
      g1: ['7', '8'],
      g2: ['З', 'С'],
      g3: ['1', '2', '3', '4', '5'],
      g4: ['2', '0', '2', '5'],
    });
  });

  it('подставляет пустые ячейки и резервный год при пустом номере', () => {
    expect(parseRegNumberBoxCells('', '2026')).toEqual({
      g1: ['', ''],
      g2: ['', ''],
      g3: ['', '', '', '', ''],
      g4: ['2', '0', '2', '6'],
    });
  });
});

describe('mergeExpertsWithParticipants', () => {
  it('объединяет список ФИО экспертов и подробные данные участников без дублей', () => {
    const merged = mergeExpertsWithParticipants(
      ['Петров П.П.', 'Сидоров С.С.'],
      [
        {
          id: 'p1',
          fullName: 'Петров П.П.',
          role: 'Руководитель группы',
          certificateType: 'Удостоверение',
          certificateNumber: 'ЭПБ-1001',
          attestationArea: 'Э11 ТУ',
          category: 'Высшая',
          issuedAt: '2022-01-10',
          validUntil: '2027-01-10',
        },
        {
          id: 'p2',
          fullName: 'Кузнецов К.К.',
          role: 'Специалист НК',
        },
      ]
    );

    expect(merged).toHaveLength(3);
    expect(merged[0]).toMatchObject({
      fullName: 'Петров П.П.',
      role: 'Руководитель группы',
      certificateNumber: 'ЭПБ-1001',
      attestationArea: 'Э11 ТУ',
      category: 'Высшая',
    });
    expect(merged[1]).toMatchObject({
      fullName: 'Сидоров С.С.',
      role: 'Эксперт по ПБ',
    });
    expect(merged[2]).toMatchObject({
      fullName: 'Кузнецов К.К.',
      role: 'Специалист НК',
    });
  });

  it('возвращает одну пустую строку-заготовку, если эксперты не заданы', () => {
    const merged = mergeExpertsWithParticipants([], []);
    expect(merged).toHaveLength(1);
    expect(merged[0].role).toBe('Ответственный эксперт');
  });
});

describe('epbConclusionFileName', () => {
  it('формирует безопасное имя DOCX-файла по номеру или названию', () => {
    expect(epbConclusionFileName('77/2026', 'Котёл')).toBe(
      'Заключение_ЭПБ_77_2026.docx'
    );
    expect(epbConclusionFileName('', 'Резервуар РВС-5000')).toBe(
      'Заключение_ЭПБ_Резервуар_РВС-5000.docx'
    );
  });
});

describe('generateEpbConclusionDocxBlob', () => {
  it('создаёт валидный OOXML .docx архив с титульной рамкой, колонтитулом стр. 2 и разделами 1.2, 1.3, 2, 3', async () => {
    const blob = await generateEpbConclusionDocxBlob({
      expertOrg: sampleExpertOrg,
      customerOrg: {
        name: 'Публичное акционерное общество «Севернефть»',
        shortName: 'ПАО «Севернефть»',
        legalForm: 'ПАО',
      },
      opo: {
        name: 'Площадка котельной № 2',
        regNumber: 'А01-01234-0005',
        hazardClass: 'III',
        address: 'г. Мурманск, промзона 4',
      },
      conclusionNumber: '45-ЭПБ/26',
      expertiseName: 'Котёл паровой ДЕ-10-14',
      expertiseType: 'ТУ',
      objectSerialNumber: 'SN-8891',
      objectUsageMode: 'operating',
      date: '2026-04-20',
      regNumber: '78-ТУ-04918-2026',
      orderNumber: '14-П',
      orderDate: '2026-04-01',
      experts: [
        {
          fullName: 'Петров П.П.',
          role: 'Ответственный эксперт',
          certificateType: 'Удостоверение',
          certificateNumber: 'ЭПБ-1001',
          attestationArea: 'Э11 ТУ',
          category: 'Первая',
          issuedAt: '2023-02-10',
          validUntil: '2028-02-10',
        },
        {
          fullName: 'Сидоров С.С.',
          role: 'Эксперт по ПБ',
          certificateType: 'Удостоверение',
          certificateNumber: 'ЭПБ-1002',
          attestationArea: 'Э11 ТУ',
          category: 'Вторая',
          issuedAt: '2024-06-15',
          validUntil: '2029-06-15',
        },
        {
          fullName: 'Козлов К.К.',
          role: 'Специалист НК',
          certificateNumber: 'НК-505',
        },
        {
          fullName: 'Морозов М.М.',
          role: 'Эксперт-металловед',
        },
      ],
    });

    const buffer = await blob.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    expect(zip.file('[Content_Types].xml')).not.toBeNull();
    expect(zip.file('_rels/.rels')).not.toBeNull();
    expect(zip.file('word/document.xml')).not.toBeNull();
    expect(zip.file('word/header2.xml')).not.toBeNull();
    expect(zip.file('word/footer2.xml')).not.toBeNull();
    expect(zip.file('word/_rels/document.xml.rels')).not.toBeNull();

    const docXml = await zip.file('word/document.xml')!.async('string');
    const hdrXml = await zip.file('word/header2.xml')!.async('string');
    const ftrXml = await zip.file('word/footer2.xml')!.async('string');

    // Page 1 frame & title metadata + XML escaping
    expect(docXml).toContain('<w:pgBorders w:offsetFrom="page">');
    expect(docXml).toContain('ЗАКЛЮЧЕНИЕ № 45-ЭПБ/26');
    expect(docXml).toContain('Котёл паровой ДЕ-10-14, зав. № SN-8891');
    expect(docXml).toContain('А01-01234-0005');
    expect(docXml).toContain('ПАО «Севернефть»');
    expect(docXml).toContain('«20» апреля 2026 г.');
    expect(docXml).toContain('Санкт-Петербург 2026 г.');

    // Section 1.2
    expect(docXml).toContain('1.2 Сведения об экспертной организации');
    expect(docXml).toContain('Л024-00109-78/00012345');
    expect(docXml).toContain('ЛНК-01-0456');

    // Section 1.3 with 4 experts (dynamic columns > 3)
    expect(docXml).toContain('1.3 Сведения об экспертах');
    expect(docXml).toContain('приказом № 14-П от 01.04.2026');
    expect(docXml).toContain('Петров П.П.');
    expect(docXml).toContain('Сидоров С.С.');
    expect(docXml).toContain('Козлов К.К.');
    expect(docXml).toContain('Морозов М.М.');

    // Sections 2 & 3
    expect(docXml).toContain('2. Наименование объекта экспертизы');
    expect(docXml).toContain('эксплуатируемый ПАО «Севернефть»');
    expect(docXml).toContain('3. Данные о заказчике');
    expect(docXml).toContain('Публичное акционерное общество «Севернефть»');
    expect(docXml).toContain('Организационно правовая форма');

    // Running header/footer on Section 2
    expect(hdrXml).toContain('Котёл паровой ДЕ-10-14, зав. № SN-8891');
    expect(hdrXml).toContain('ООО «ЦЭПБ»');
    expect(hdrXml).toContain('45-ЭПБ/26');
    expect(ftrXml).toContain('PAGE');
  });
});
