import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  DocumentItem,
  EquipmentItem,
  Expertise,
  HazardObject,
  IntakeAuditRecord,
  Organization,
} from '../types';
import {
  applyConfirmedIntake,
  buildIntakeReviewItems,
  computeFileSha256,
  detectBatchContradictions,
  detectDocumentFormat,
  extractDocxPlainText,
  extractSpreadsheetPlainText,
  matchRecognizedAgainstCrm,
  normalizeDateString,
  normalizeExpertiseType,
  normalizeHazardClass,
  validateRussianInn,
  validateRussianKpp,
  validateRussianOgrn,
  type RecognizedDocumentPayload,
} from './document-intake';

function emptyField(value = '', sourceExcerpt = '') {
  return { value, sourceExcerpt };
}

function makeBasePayload(
  overrides?: Partial<RecognizedDocumentPayload>
): RecognizedDocumentPayload {
  return {
    detectedDocKind: 'Заключение ЭПБ',
    summary: 'Тестовое заключение ЭПБ',
    isScanOrImage: false,
    organization: {
      fullName: emptyField('ООО «ПромТехСервис»', 'Заказчик: ООО «ПромТехСервис»'),
      shortName: emptyField('ООО «ПТС»'),
      inn: emptyField('7707083893', 'ИНН 7707083893'),
      kpp: emptyField('773601001', 'КПП 773601001'),
      ogrn: emptyField('1027700132195', 'ОГРН 1027700132195'),
      legalAddress: emptyField('г. Москва, ул. Вавилова, д. 19'),
      actualAddress: emptyField(),
      director: emptyField('Петров П.П.'),
      directorPosition: emptyField('Генеральный директор'),
      phone: emptyField('+7 (495) 111-22-33'),
      email: emptyField('info@pts.ru'),
      contactPerson: emptyField(),
      bankName: emptyField(),
      bik: emptyField(),
      settlementAccount: emptyField(),
      correspondentAccount: emptyField(),
    },
    hazardObject: {
      name: emptyField('Котельная промышленная №1', 'ОПО Котельная промышленная №1'),
      regNumber: emptyField('А01-12490-0001', 'Рег. № А01-12490-0001'),
      hazardClass: emptyField('III класс', 'III класс опасности'),
      address: emptyField('г. Москва, Промзона 1'),
      operatingOrgName: emptyField('ООО «ПромТехСервис»'),
      operatingOrgInn: emptyField('7707083893'),
      additionalCharacteristics: emptyField('Котлы водогрейные КВ-ГМ-10'),
    },
    expertise: {
      objectType: emptyField('Технические устройства', 'Объект: технические устройства'),
      objectName: emptyField('Котёл водогрейный КВ-ГМ-10'),
      conclusionTitle: emptyField('Заключение ЭПБ котла КВ-ГМ-10'),
      conclusionNumber: emptyField('ЭПБ-2026-015', '№ ЭПБ-2026-015'),
      conclusionDate: emptyField('15.05.2026', 'от 15.05.2026'),
      validUntil: emptyField('15.05.2031', 'срок до 15.05.2031'),
      expertOrgName: emptyField('ООО «ЭкспертПБ»'),
      expertOrgInn: emptyField('7707083893'),
      experts: emptyField('Сидоров С.С.'),
      regNumber: emptyField('77-ТУ-00123-2026', 'Рег. № 77-ТУ-00123-2026'),
      regDate: emptyField('20.05.2026'),
      verdict: emptyField('Соответствует требованиям промышленной безопасности'),
    },
    document: {
      docType: emptyField('Заключение ЭПБ'),
      title: emptyField('Заключение ЭПБ котла КВ-ГМ-10'),
      docNumber: emptyField('ЭПБ-2026-015'),
      docDate: emptyField('15.05.2026'),
      organizationName: emptyField('ООО «ПромТехСервис»'),
      opoRef: emptyField('А01-12490-0001'),
      taskOrProjectHint: emptyField(),
      validUntil: emptyField('15.05.2031'),
      version: emptyField('1'),
    },
    equipment: [
      {
        name: emptyField('Котёл водогрейный КВ-ГМ-10'),
        equipmentType: emptyField('Котёл'),
        brandModel: emptyField('КВ-ГМ-10-150'),
        factoryNumber: emptyField('SN-99012', 'Зав. № SN-99012'),
        regNumber: emptyField('10445'),
        manufactureYear: emptyField('2018'),
        commissioningDate: emptyField('01.10.2018'),
        passportCharacteristics: emptyField('Мощность 11,6 МВт, давление 1,0 МПа'),
        exploitationHistoryNote: emptyField('Проведена ЭПБ № ЭПБ-2026-015'),
      },
    ],
    ...overrides,
  };
}

describe('document format detection, SHA-256 and office extraction', () => {
  it('detects supported document formats and stage-2 ZIP archives', () => {
    expect(detectDocumentFormat('scan.jpg', 'image/jpeg').isScanOrImage).toBe(true);
    expect(detectDocumentFormat('doc.pdf', 'application/pdf').isSupported).toBe(true);
    expect(detectDocumentFormat('list.xlsx').isSupported).toBe(true);
    expect(detectDocumentFormat('old.xls').isSupported).toBe(true);
    expect(detectDocumentFormat('contract.docx').isSupported).toBe(true);
    const zipInfo = detectDocumentFormat('pack.zip');
    expect(zipInfo.isSupported).toBe(false);
    expect(zipInfo.isArchiveStage2).toBe(true);
  });

  it('computes deterministic SHA-256 checksums', async () => {
    const bytes = new TextEncoder().encode('CRM-PB-SHA256-TEST');
    const hash1 = await computeFileSha256(bytes);
    const hash2 = await computeFileSha256(bytes);
    expect(hash1).toHaveLength(64);
    expect(hash1).toBe(hash2);
  });

  it('extracts plain text from DOCX XML preserving leading-zero INNs', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>Организация ООО Тест</w:t></w:r></w:p><w:p><w:r><w:t>ИНН 0274051582</w:t></w:r></w:p></w:body></w:document>'
    );
    const buf = await zip.generateAsync({ type: 'uint8array' });
    const text = await extractDocxPlainText(buf);
    expect(text).toContain('Организация ООО Тест');
    expect(text).toContain('ИНН 0274051582');
  });

  it('extracts tabular rows from XLSX spreadsheets preserving string values', () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Организация', 'ИНН'],
      ['ООО «Башнефть-Сервис»', '0274051582'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Реквизиты');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const text = extractSpreadsheetPlainText(out);
    expect(text).toContain('[Лист: Реквизиты]');
    expect(text).toContain('0274051582');
  });
});

describe('Level 1 format validation', () => {
  it('validates 10-digit and 12-digit Russian INNs with check digits and leading zeros', () => {
    expect(validateRussianInn('7707083893').status).toBe('valid');
    expect(validateRussianInn('0274051582')).toMatchObject({
      status: 'valid',
      normalizedValue: '0274051582',
    });
    expect(validateRussianInn('500100732259').status).toBe('valid');
    expect(validateRussianInn('7707083890').status).toBe('error');
    expect(validateRussianInn('12345').status).toBe('error');
    expect(validateRussianInn('770708389A').status).toBe('error');
  });

  it('validates KPP and OGRN/OGRNIP check digits', () => {
    expect(validateRussianKpp('773601001').status).toBe('valid');
    expect(validateRussianKpp('773601').status).toBe('error');

    expect(validateRussianOgrn('1027700132195').status).toBe('valid');
    expect(validateRussianOgrn('1027700132199').status).toBe('error');
    expect(validateRussianOgrn('304500116000157').status).toBe('valid');
    expect(validateRussianOgrn('304500116000150').status).toBe('error');
  });

  it('normalizes dates and rejects impossible calendar dates', () => {
    expect(normalizeDateString('15.05.2026')).toMatchObject({
      status: 'valid',
      normalizedValue: '2026-05-15',
    });
    expect(normalizeDateString('2026-05-15').status).toBe('valid');
    expect(normalizeDateString('31.02.2026').status).toBe('error');
    expect(normalizeDateString('2026-13-01').status).toBe('error');
  });

  it('maps hazard classes and expertise types to CRM dictionaries', () => {
    expect(normalizeHazardClass('III класс')).toMatchObject({ status: 'valid', normalizedValue: 'III' });
    expect(normalizeHazardClass('2').normalizedValue).toBe('II');
    expect(normalizeExpertiseType('Технические устройства')).toMatchObject({
      status: 'valid',
      normalizedValue: 'ТУ',
    });
  });
});

describe('Level 2 CRM matching, deduplication and batch contradictions', () => {
  const existingOrg: Organization = {
    id: 'org-1',
    name: 'ООО «ПромТехСервис»',
    inn: '7707083893',
    kpp: '773601001',
    director: 'Иванов Иван Иванович',
    phone: '+7 (495) 000-00-00',
    email: 'old@pts.ru',
    addedDate: '2025-01-01',
    allowNotifications: true,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  const existingOpo: HazardObject = {
    id: 'opo-1',
    organizationId: 'org-1',
    name: 'Котельная промышленная №1',
    address: 'г. Москва, Промзона 1',
    regNumber: 'А01-12490-0001',
    hazardClass: 'III',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  const existingExp: Expertise = {
    id: 'exp-1',
    organizationId: 'org-2', // Note: different org to test mismatch warning!
    name: 'Заключение ЭПБ',
    type: 'ТУ',
    date: '2026-05-15',
    term: 5,
    endDate: '2031-05-15',
    expertName: 'Сидоров С.С.',
    status: 'registered',
    regNumber: '77-ТУ-00123-2026',
    conclusionNumber: 'ЭПБ-2026-015',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  const existingDoc: DocumentItem = {
    id: 'doc-1',
    organizationId: 'org-1',
    docType: 'Заключение ЭПБ',
    fileName: 'epb_old.pdf',
    fileSha256: 'abc123dup',
    date: '2026-05-15',
    term: 5,
    endDate: '2031-05-15',
    version: 1,
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  const existingEq: EquipmentItem = {
    id: 'eq-1',
    organizationId: 'org-1',
    hazardObjectId: 'opo-1',
    name: 'Котёл водогрейный КВ-ГМ-10',
    factoryNumber: 'SN-99012',
    history: [],
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };

  it('matches entities by exact identifiers, detects SHA-256 duplicate, and warns on org mismatch', () => {
    const payload = makeBasePayload();
    const report = matchRecognizedAgainstCrm(payload, 'abc123dup', {
      organizations: [existingOrg],
      hazardObjects: [existingOpo],
      expertises: [existingExp],
      documents: [existingDoc],
      equipment: [existingEq],
    });

    expect(report.documentDuplicate?.id).toBe('doc-1');
    expect(report.organization.matched?.id).toBe('org-1');
    expect(report.hazardObject.matched?.id).toBe('opo-1');
    expect(report.expertise.matched?.id).toBe('exp-1');
    expect(report.expertiseOrgMismatchWarning).toContain('другой организации');
    expect(report.equipmentMatches[0]?.match.matched?.id).toBe('eq-1');
  });

  it('proposes candidates without auto-merging when INN is absent', () => {
    const payload = makeBasePayload();
    payload.organization.inn = emptyField('');
    payload.hazardObject.operatingOrgInn = emptyField('');

    const report = matchRecognizedAgainstCrm(payload, 'uniquehash', {
      organizations: [existingOrg],
      hazardObjects: [],
      expertises: [],
      documents: [],
      equipment: [],
    });

    expect(report.organization.matched).toBeNull();
    expect(report.organization.matchType).toBe('candidate_only');
    expect(report.organization.candidates).toHaveLength(1);
  });

  it('detects cross-document contradictions across a batch', () => {
    const docA = makeBasePayload();
    const docB = makeBasePayload();
    docB.organization.director = emptyField('Сидоров Алексей');
    docB.hazardObject.hazardClass = emptyField('II');

    const contradictions = detectBatchContradictions([
      { id: 'f1', fileName: 'file1.pdf', recognized: docA },
      { id: 'f2', fileName: 'file2.pdf', recognized: docB },
    ]);

    expect(contradictions.some((c) => c.fieldKey === 'director')).toBe(true);
    expect(contradictions.some((c) => c.fieldKey === 'hazardClass')).toBe(true);
  });
});

describe('Level 3 confirmation safety & persistence', () => {
  it('never auto-overwrites conflicting legally significant CRM values and records corrections', () => {
    const existingOrg: Organization = {
      id: 'org-1',
      name: 'ООО «ПромТехСервис»',
      inn: '7707083893',
      director: 'Иванов Иван Иванович',
      phone: '+7 (495) 000-00-00',
      email: 'old@pts.ru',
      addedDate: '2025-01-01',
      allowNotifications: true,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
    };

    const payload = makeBasePayload();
    const crm = {
      organizations: [existingOrg],
      hazardObjects: [],
      expertises: [],
      documents: [],
      equipment: [],
    };
    const matchReport = matchRecognizedAgainstCrm(payload, 'freshhash', crm);
    const reviewItems = buildIntakeReviewItems(payload, matchReport);

    const directorReview = reviewItems.find(
      (r) => r.entityType === 'organization' && r.fieldKey === 'director'
    );
    expect(directorReview?.conflictStatus).toBe('conflict_with_crm');
    expect(directorReview?.decision).toBe('rejected');
    expect(directorReview?.finalValue).toBe('Иванов Иван Иванович');

    const savedOrgs: Array<Record<string, unknown>> = [];
    const savedDocs: Array<Record<string, unknown>> = [];
    const savedAudit: IntakeAuditRecord[] = [];

    const result = applyConfirmedIntake(
      {
        fileName: 'epb.pdf',
        fileFormat: 'PDF',
        fileSize: 1024,
        fileType: 'application/pdf',
        fileSha256: 'freshhash',
        detectedDocKind: 'Заключение ЭПБ',
        reviewItems,
        matchedOrg: existingOrg,
        matchedOpo: null,
        matchedExpertise: null,
        matchedEquipmentByIndex: {},
        saveFlags: {
          organization: true,
          hazardObject: true,
          expertise: true,
          document: true,
          equipmentIndexes: [0],
        },
        targetTaskId: 'task-1',
        currentUserId: 'u1',
        currentUserName: 'Админ',
      },
      {
        saveOrganization: (o) => {
          savedOrgs.push(o);
          return { ...existingOrg, ...o } as Organization;
        },
        saveHazardObject: (opo) => ({
          id: 'opo-new',
          address: '',
          regNumber: '',
          hazardClass: 'III',
          createdAt: '',
          updatedAt: '',
          ...opo,
        }),
        saveExpertise: (exp) => ({
          id: 'exp-new',
          type: 'ТУ',
          date: '2026-05-15',
          term: 5,
          endDate: '2031-05-15',
          expertName: 'Админ',
          status: 'registered',
          createdAt: '',
          updatedAt: '',
          ...exp,
        }),
        saveDocument: (doc) => {
          savedDocs.push(doc);
          return {
            id: 'doc-new',
            date: '2026-05-15',
            term: 5,
            endDate: '2031-05-15',
            version: 1,
            createdAt: '',
            updatedAt: '',
            ...doc,
          };
        },
        saveEquipment: (eq) => ({
          id: 'eq-new',
          history: [],
          createdAt: '',
          updatedAt: '',
          ...eq,
        }),
        saveIntakeRecord: (rec) => {
          const entry: IntakeAuditRecord = {
            ...rec,
            id: 'intake-1',
            confirmedAt: new Date().toISOString(),
          };
          savedAudit.push(entry);
          return entry;
        },
      }
    );

    expect(savedOrgs[0].director).toBe('Иванов Иван Иванович');
    expect(result.savedEquipment).toHaveLength(1);
    expect(result.savedEquipment[0].history).toHaveLength(1);
    expect(savedDocs[0].fileSha256).toBe('freshhash');
    expect(savedDocs[0].sourceTaskId).toBe('task-1');
    expect(savedAudit).toHaveLength(1);
    expect(result.corrections.length).toBeGreaterThan(0);
  });

  it('skips creating a duplicate archive document when existingDuplicateDocument is present', () => {
    const existingOrg: Organization = {
      id: 'org-1',
      name: 'ООО «ПромТехСервис»',
      inn: '7707083893',
      phone: '',
      email: '',
      addedDate: '2025-01-01',
      allowNotifications: true,
      createdAt: '',
      updatedAt: '',
    };
    const existingDoc: DocumentItem = {
      id: 'doc-existing',
      organizationId: 'org-1',
      docType: 'Заключение ЭПБ',
      fileName: 'epb.pdf',
      fileSha256: 'duphash',
      date: '2026-05-15',
      term: 5,
      endDate: '2031-05-15',
      version: 1,
      createdAt: '',
      updatedAt: '',
    };

    const saveDocumentSpy = vi.fn();
    const result = applyConfirmedIntake(
      {
        fileName: 'epb.pdf',
        fileFormat: 'PDF',
        fileSize: 100,
        fileType: 'application/pdf',
        fileSha256: 'duphash',
        detectedDocKind: 'Заключение ЭПБ',
        reviewItems: [],
        matchedOrg: existingOrg,
        matchedOpo: null,
        matchedExpertise: null,
        matchedEquipmentByIndex: {},
        saveFlags: {
          organization: false,
          hazardObject: false,
          expertise: false,
          document: true,
          equipmentIndexes: [],
        },
        currentUserId: 'u1',
        currentUserName: 'Админ',
        existingDuplicateDocument: existingDoc,
      },
      {
        saveOrganization: () => existingOrg,
        saveHazardObject: (o) => o as HazardObject,
        saveExpertise: (e) => e as Expertise,
        saveDocument: saveDocumentSpy,
        saveEquipment: (eq) => eq as EquipmentItem,
        saveIntakeRecord: (r) => ({ ...r, id: 'i1', confirmedAt: '' }),
      }
    );

    expect(saveDocumentSpy).not.toHaveBeenCalled();
    expect(result.savedDocument?.id).toBe('doc-existing');
  });
});
