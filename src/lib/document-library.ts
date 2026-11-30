import {
  DocumentLibraryCategory,
  DocumentLibraryItem,
  EmailTemplate,
  EmailTemplateAttachment,
} from '../types';

export const DOCUMENT_LIBRARY_CATEGORY_LABELS: Record<DocumentLibraryCategory, string> = {
  contract_form: 'Бланки договоров',
  regulation: 'Регламенты и положения',
  checklist_memo: 'Памятки и чек-листы',
  application_form: 'Заявления и опросные листы',
  commercial_offer: 'КП и прайс-листы',
  other: 'Прочие документы',
};

export const DOCUMENT_LIBRARY_CATEGORY_BADGE: Record<DocumentLibraryCategory, string> = {
  contract_form:
    'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800',
  regulation:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  checklist_memo:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  application_form:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  commercial_offer:
    'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  other:
    'bg-slate-100 text-[#345064] border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const DOCUMENT_LIBRARY_MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 МБ
export const DOCUMENT_LIBRARY_ACCEPTED_EXTENSIONS = '.pdf,.docx';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/x-pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream',
]);

export function isSupportedLibraryFile(file: { name: string; type?: string }): boolean {
  const lower = file.name.trim().toLowerCase();
  const hasSupportedExt = lower.endsWith('.pdf') || lower.endsWith('.docx');
  if (!hasSupportedExt) return false;
  const mime = (file.type || '').trim().toLowerCase();
  if (!mime) return true;
  return ALLOWED_MIME_TYPES.has(mime);
}

export function getLibraryFileFormat(fileName: string, fileType?: string): 'PDF' | 'DOCX' {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf') || (fileType || '').toLowerCase().includes('pdf')) {
    return 'PDF';
  }
  return 'DOCX';
}

export function defaultLibraryDocTitle(fileName: string): string {
  return fileName.replace(/\.(pdf|docx)$/i, '').replace(/[_]+/g, ' ').trim() || fileName;
}

export interface ResolvedTemplateAttachment extends EmailTemplateAttachment {
  source: 'library' | 'template';
  libraryDocumentId?: string;
}

export function libraryItemToAttachment(item: DocumentLibraryItem): ResolvedTemplateAttachment {
  return {
    id: `lib-${item.id}`,
    libraryDocumentId: item.id,
    name: item.fileName,
    size: item.fileSize,
    type:
      item.fileType ||
      (getLibraryFileFormat(item.fileName) === 'PDF'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    dataUrl: item.dataUrl,
    uploadedAt: item.updatedAt,
    uploadedBy: item.authorName,
    source: 'library',
  };
}

export function resolveEmailTemplateAttachments(
  template: Pick<EmailTemplate, 'attachments' | 'libraryDocumentIds'> | null | undefined,
  documentLibrary: DocumentLibraryItem[]
): ResolvedTemplateAttachment[] {
  if (!template) return [];

  const libMap = new Map(documentLibrary.map((item) => [item.id, item]));
  const result: ResolvedTemplateAttachment[] = [];
  const seenKeys = new Set<string>();

  for (const libId of template.libraryDocumentIds || []) {
    const libDoc = libMap.get(libId);
    if (!libDoc) continue;
    const key = `lib:${libDoc.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    result.push(libraryItemToAttachment(libDoc));
  }

  for (const att of template.attachments || []) {
    const key = `att:${att.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    result.push({
      ...att,
      source: 'template',
    });
  }

  return result;
}

export function countEmailTemplateTotalAttachments(
  template: Pick<EmailTemplate, 'attachments' | 'libraryDocumentIds'>,
  documentLibrary: DocumentLibraryItem[]
): number {
  const libIds = new Set(documentLibrary.map((d) => d.id));
  const linkedCount = (template.libraryDocumentIds || []).filter((id) =>
    libIds.has(id)
  ).length;
  return linkedCount + (template.attachments?.length || 0);
}
