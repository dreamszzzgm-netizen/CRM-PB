import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  countEmailTemplateTotalAttachments,
  defaultLibraryDocTitle,
  getLibraryFileFormat,
  isSupportedLibraryFile,
  libraryItemToAttachment,
  resolveEmailTemplateAttachments,
} from './document-library';
import { buildEmlDraft } from './email-templates';
import {
  deleteDocumentLibraryItem,
  getAuditLogs,
  getDocumentLibrary,
  getEmailTemplates,
  initStorage,
  saveDocumentLibraryItem,
  saveEmailTemplate,
  setCurrentUser,
  STORAGE_KEYS,
  syncLibraryDocumentTemplateLinks,
} from './storage';
import { INITIAL_USERS } from './mock-data';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  storage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
  storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('document-library helpers', () => {
  it('validates supported PDF and DOCX extensions and tolerates empty browser mime types', () => {
    expect(isSupportedLibraryFile({ name: 'Бланк_договора.pdf', type: 'application/pdf' })).toBe(true);
    expect(
      isSupportedLibraryFile({
        name: 'Регламент_ЭПБ.DOCX',
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
    ).toBe(true);
    expect(isSupportedLibraryFile({ name: 'Заявление_без_mime.docx', type: '' })).toBe(true);

    expect(isSupportedLibraryFile({ name: 'notes.txt', type: 'text/plain' })).toBe(false);
    expect(isSupportedLibraryFile({ name: 'legacy.doc', type: 'application/msword' })).toBe(false);
    expect(isSupportedLibraryFile({ name: 'script.exe', type: 'application/x-msdownload' })).toBe(
      false
    );
  });

  it('extracts file format and human-friendly default title from file name', () => {
    expect(getLibraryFileFormat('contract.pdf')).toBe('PDF');
    expect(getLibraryFileFormat('checklist.docx')).toBe('DOCX');
    expect(getLibraryFileFormat('file.bin', 'application/pdf')).toBe('PDF');

    expect(defaultLibraryDocTitle('Бланк_договора_ЭПБ_2026.docx')).toBe(
      'Бланк договора ЭПБ 2026'
    );
    expect(defaultLibraryDocTitle('Регламент.PDF')).toBe('Регламент');
  });
});

describe('document library storage CRUD, RBAC and email template integration', () => {
  it('saves, updates, validates format, and enforces RBAC on document library items', () => {
    initStorage();
    expect(getDocumentLibrary()).toEqual([]);

    const pdfDataUrl = 'data:application/pdf;base64,' + btoa('%PDF-1.4 contract');
    const docxDataUrl =
      'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,' +
      btoa('PK-docx-content');

    const createdPdf = saveDocumentLibraryItem({
      name: 'Типовой договор ЭПБ ТУ',
      category: 'contract_form',
      description: 'Бланк договора для заказчиков ОПО',
      fileName: 'Бланк_договора_ЭПБ.pdf',
      fileSize: 1024,
      fileType: 'application/pdf',
      dataUrl: pdfDataUrl,
    });

    const createdDocx = saveDocumentLibraryItem({
      name: 'Регламент подготовки документации',
      category: 'regulation',
      fileName: 'Регламент_ЭПБ.docx',
      fileSize: 2048,
      fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      dataUrl: docxDataUrl,
    });

    expect(getDocumentLibrary()).toHaveLength(2);
    expect(createdPdf.authorName).toBe(INITIAL_USERS[0].fullName);

    const updatedPdf = saveDocumentLibraryItem({
      id: createdPdf.id,
      name: 'Типовой договор ЭПБ ТУ (ред. 2026)',
      category: 'contract_form',
      fileName: 'Бланк_договора_ЭПБ_2026.pdf',
      fileSize: 1200,
      fileType: 'application/pdf',
      dataUrl: pdfDataUrl,
    });
    expect(updatedPdf.name).toBe('Типовой договор ЭПБ ТУ (ред. 2026)');
    expect(getDocumentLibrary()).toHaveLength(2);

    // Reject unsupported extension
    expect(() =>
      saveDocumentLibraryItem({
        name: 'Неверный формат',
        category: 'other',
        fileName: 'archive.zip',
        fileSize: 100,
        fileType: 'application/zip',
      })
    ).toThrow(/DOCX или PDF/i);

    // Operator can upload; viewer is blocked
    const operator = INITIAL_USERS.find((u) => u.role === 'operator')!;
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;

    setCurrentUser(operator);
    const opDoc = saveDocumentLibraryItem({
      name: 'Памятка для ОПО',
      category: 'checklist_memo',
      fileName: 'Памятка.pdf',
      fileSize: 512,
      fileType: 'application/pdf',
    });
    expect(opDoc.id).toBeTruthy();

    setCurrentUser(viewer);
    expect(() =>
      saveDocumentLibraryItem({
        name: 'Запрещённый документ',
        category: 'other',
        fileName: 'doc.pdf',
        fileSize: 100,
        fileType: 'application/pdf',
      })
    ).toThrow(/просмотра/i);
    expect(() => deleteDocumentLibraryItem(createdDocx.id)).toThrow(/просмотра/i);

    const logs = getAuditLogs();
    expect(logs.some((l) => l.entityType === 'document_library' && l.action === 'created')).toBe(
      true
    );
  });

  it('links library documents to email templates, resolves attachments into .eml drafts, and cascades deletion', () => {
    initStorage();

    const pdfDataUrl = 'data:application/pdf;base64,' + btoa('%PDF-1.4 library contract');
    const docxDataUrl =
      'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,' +
      btoa('PK-library-docx');

    const libContract = saveDocumentLibraryItem({
      name: 'Бланк договора',
      category: 'contract_form',
      fileName: 'Договор_шаблон.docx',
      fileSize: 150,
      fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      dataUrl: docxDataUrl,
    });

    const libReg = saveDocumentLibraryItem({
      name: 'Регламент обследования',
      category: 'regulation',
      fileName: 'Регламент_обследования.pdf',
      fileSize: 240,
      fileType: 'application/pdf',
      dataUrl: pdfDataUrl,
    });

    const directAttDataUrl = 'data:application/pdf;base64,' + btoa('%PDF-1.4 direct');
    const tpl = saveEmailTemplate({
      name: 'Рассылка с бланком договора и регламентом',
      category: 'documents_request',
      subject: 'Пакет документов для {{org_name}}',
      body: 'Во вложении бланк договора и регламент.',
      libraryDocumentIds: [libContract.id, libReg.id, libContract.id], // deduplicated
      attachments: [
        {
          id: 'tpl-direct-1',
          name: 'Доп_памятка.pdf',
          size: 80,
          type: 'application/pdf',
          dataUrl: directAttDataUrl,
          uploadedAt: '2026-03-01T10:00:00Z',
        },
      ],
    });

    expect(tpl.libraryDocumentIds).toEqual([libContract.id, libReg.id]);

    const currentLibrary = getDocumentLibrary();
    expect(countEmailTemplateTotalAttachments(tpl, currentLibrary)).toBe(3);

    const resolved = resolveEmailTemplateAttachments(tpl, currentLibrary);
    expect(resolved).toHaveLength(3);
    expect(resolved[0].source).toBe('library');
    expect(resolved[0].libraryDocumentId).toBe(libContract.id);
    expect(resolved[1].source).toBe('library');
    expect(resolved[2].source).toBe('template');

    const converted = libraryItemToAttachment(libReg);
    expect(converted.name).toBe('Регламент_обследования.pdf');
    expect(converted.source).toBe('library');

    const eml = buildEmlDraft({
      to: 'client@example.ru',
      subject: 'Пакет документов',
      body: 'Во вложении файлы.',
      attachments: resolved,
    });

    expect(eml).toContain('Content-Type: multipart/mixed; boundary="');
    expect(eml).toContain(btoa('PK-library-docx'));
    expect(eml).toContain(btoa('%PDF-1.4 library contract'));
    expect(eml).toContain(btoa('%PDF-1.4 direct'));

    // Deleting a document from library must remove its ID from linked email templates
    deleteDocumentLibraryItem(libContract.id);

    expect(getDocumentLibrary().some((d) => d.id === libContract.id)).toBe(false);
    const updatedTpl = getEmailTemplates().find((t) => t.id === tpl.id)!;
    expect(updatedTpl.libraryDocumentIds).toEqual([libReg.id]);
    expect(countEmailTemplateTotalAttachments(updatedTpl, getDocumentLibrary())).toBe(2);
  });

  it('syncs library document links across multiple email templates from Document Library and enforces RBAC', () => {
    initStorage();

    const doc = saveDocumentLibraryItem({
      name: 'Опросный лист ОПО',
      category: 'application_form',
      fileName: 'Опросный_лист.docx',
      fileSize: 512,
      fileType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    const templates = getEmailTemplates();
    const firstId = templates[0].id;
    const secondId = templates[1].id;

    // Link document to two email templates
    const changed1 = syncLibraryDocumentTemplateLinks(doc.id, [firstId, secondId]);
    expect(changed1).toBe(2);

    const afterLink = getEmailTemplates();
    expect(afterLink.find((t) => t.id === firstId)?.libraryDocumentIds).toContain(doc.id);
    expect(afterLink.find((t) => t.id === secondId)?.libraryDocumentIds).toContain(doc.id);

    // Unlink from first template, keep on second
    const changed2 = syncLibraryDocumentTemplateLinks(doc.id, [secondId]);
    expect(changed2).toBe(1);

    const afterUnlink = getEmailTemplates();
    expect(afterUnlink.find((t) => t.id === firstId)?.libraryDocumentIds).not.toContain(doc.id);
    expect(afterUnlink.find((t) => t.id === secondId)?.libraryDocumentIds).toContain(doc.id);

    // Viewer cannot alter template links
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;
    setCurrentUser(viewer);
    expect(() => syncLibraryDocumentTemplateLinks(doc.id, [])).toThrow(/просмотра/i);
  });
});
