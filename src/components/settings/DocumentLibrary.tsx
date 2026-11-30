import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import JSZip from 'jszip';
import { useApp } from '../../context/AppContext';
import { DocumentLibraryCategory, DocumentLibraryItem } from '../../types';
import {
  DOCUMENT_LIBRARY_ACCEPTED_EXTENSIONS,
  DOCUMENT_LIBRARY_CATEGORY_BADGE,
  DOCUMENT_LIBRARY_CATEGORY_LABELS,
  DOCUMENT_LIBRARY_MAX_FILE_SIZE,
  defaultLibraryDocTitle,
  getLibraryFileFormat,
  isSupportedLibraryFile,
} from '../../lib/document-library';
import {
  EMAIL_TEMPLATE_CATEGORY_LABELS,
  formatAttachmentSize,
} from '../../lib/email-templates';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { FileDropZone } from '../ui/file-drop-zone';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { PearlButton } from '../ui/pearl-button';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  FolderOpen,
  Upload,
  Search,
  FileText,
  Download,
  Edit3,
  Trash2,
  Eye,
  X,
  Save,
  Lock,
  Mail,
  Paperclip,
  Plus,
  Loader2,
  FileCheck2,
  Link2,
} from 'lucide-react';

interface LibraryFormState {
  id?: string;
  name: string;
  category: DocumentLibraryCategory;
  description: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  dataUrl?: string;
}

const EMPTY_FORM: LibraryFormState = {
  name: '',
  category: 'contract_form',
  description: '',
  fileName: '',
  fileSize: 0,
  fileType: '',
  dataUrl: undefined,
};

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) return null;
  const base64 = dataUrl.slice(commaIndex + 1);
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function extractDocxPreviewParagraphs(dataUrl: string): Promise<string[]> {
  try {
    const bytes = dataUrlToUint8Array(dataUrl);
    if (!bytes) return [];
    const zip = await JSZip.loadAsync(bytes);
    const docFile = zip.file('word/document.xml');
    if (!docFile) return [];
    const xmlText = await docFile.async('string');
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
    const fallbackParagraphs =
      paragraphs.length > 0
        ? paragraphs
        : Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));

    const lines: string[] = [];
    for (const p of fallbackParagraphs) {
      const textNodes = Array.from(p.getElementsByTagName('w:t'));
      const fallbackNodes =
        textNodes.length > 0 ? textNodes : Array.from(p.getElementsByTagNameNS('*', 't'));
      const text = fallbackNodes
        .map((node) => node.textContent || '')
        .join('')
        .trim();
      if (text) {
        lines.push(text);
      }
    }
    return lines;
  } catch {
    return [];
  }
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  return getLibraryFileFormat(file.name) === 'PDF'
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
}

export const DocumentLibrary: React.FC = () => {
  const {
    documentLibrary,
    emailTemplates,
    currentUser,
    addToast,
    createOrUpdateLibraryDocument,
    deleteLibraryDocument,
    syncLibraryDocumentTemplates,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'PDF' | 'DOCX'>('all');

  // Upload form & simulated upload progress state
  const [isUploadFormOpen, setIsUploadFormOpen] = useState(true);
  const [uploadForm, setUploadForm] = useState<LibraryFormState>(EMPTY_FORM);
  const [uploadTemplateIds, setUploadTemplateIds] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const uploadTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState<LibraryFormState>(EMPTY_FORM);
  const [editTemplateIds, setEditTemplateIds] = useState<string[]>([]);

  // Quick template-link modal state
  const [linkingDoc, setLinkingDoc] = useState<DocumentLibraryItem | null>(null);
  const [linkingTemplateIds, setLinkingTemplateIds] = useState<string[]>([]);

  // Preview modal state (PDF & DOCX)
  const [previewItem, setPreviewItem] = useState<DocumentLibraryItem | null>(null);
  const [docxParagraphs, setDocxParagraphs] = useState<string[]>([]);
  const [isLoadingDocxPreview, setIsLoadingDocxPreview] = useState(false);

  // Delete confirm dialog state
  const [deleteTarget, setDeleteTarget] = useState<DocumentLibraryItem | null>(null);

  useEffect(() => {
    return () => {
      if (uploadTimerRef.current) {
        clearInterval(uploadTimerRef.current);
      }
    };
  }, []);

  const emailTemplateOptions = useMemo<MultiSelectOption[]>(
    () =>
      emailTemplates.map((tpl) => ({
        value: tpl.id,
        label: tpl.name,
        badge: EMAIL_TEMPLATE_CATEGORY_LABELS[tpl.category],
        description: tpl.subject,
      })),
    [emailTemplates]
  );

  const usageByDocId = useMemo(() => {
    const map = new Map<string, { id: string; name: string }[]>();
    for (const tpl of emailTemplates) {
      for (const libId of tpl.libraryDocumentIds || []) {
        const list = map.get(libId) || [];
        list.push({ id: tpl.id, name: tpl.name });
        map.set(libId, list);
      }
    }
    return map;
  }, [emailTemplates]);

  const stats = useMemo(() => {
    let pdfCount = 0;
    let docxCount = 0;
    let linkedCount = 0;
    for (const item of documentLibrary) {
      if (getLibraryFileFormat(item.fileName, item.fileType) === 'PDF') {
        pdfCount += 1;
      } else {
        docxCount += 1;
      }
      if ((usageByDocId.get(item.id)?.length || 0) > 0) {
        linkedCount += 1;
      }
    }
    return {
      total: documentLibrary.length,
      pdfCount,
      docxCount,
      linkedCount,
    };
  }, [documentLibrary, usageByDocId]);

  const filteredDocuments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documentLibrary.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      const fmt = getLibraryFileFormat(item.fileName, item.fileType);
      if (formatFilter !== 'all' && fmt !== formatFilter) return false;
      if (!q) return true;
      return `${item.name} ${item.fileName} ${item.description || ''} ${DOCUMENT_LIBRARY_CATEGORY_LABELS[item.category]}`
        .toLowerCase()
        .includes(q);
    });
  }, [documentLibrary, search, categoryFilter, formatFilter]);

  const validateAndSelectFile = async (file: File) => {
    if (!isSupportedLibraryFile(file)) {
      addToast({
        type: 'error',
        title: `Неподдерживаемый формат: «${file.name}»`,
        message: 'Разрешены только файлы форматов PDF и DOCX',
      });
      return;
    }
    if (file.size > DOCUMENT_LIBRARY_MAX_FILE_SIZE) {
      addToast({
        type: 'error',
        title: `Файл «${file.name}» слишком большой`,
        message: `Максимальный размер файла — ${formatAttachmentSize(
          DOCUMENT_LIBRARY_MAX_FILE_SIZE
        )}`,
      });
      return;
    }

    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) {
      addToast({ type: 'error', title: `Не удалось прочитать файл «${file.name}»` });
      return;
    }

    setUploadForm((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : defaultLibraryDocTitle(file.name),
      fileName: file.name,
      fileSize: file.size,
      fileType: inferMimeType(file),
      dataUrl,
    }));
  };

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragReject,
  } = useDropzone({
    multiple: false,
    maxSize: DOCUMENT_LIBRARY_MAX_FILE_SIZE,
    disabled: isReadOnly || isUploading,
    onDragEnter: () => undefined,
    onDragOver: () => undefined,
    onDragLeave: () => undefined,
    accept: {
      'application/pdf': ['.pdf'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
    },
    onDropAccepted: async (acceptedFiles) => {
      const file = acceptedFiles[0];
      if (!file || isReadOnly) return;
      await validateAndSelectFile(file);
    },
    onDropRejected: (rejections: FileRejection[]) => {
      if (rejections.length === 0) return;
      const first = rejections[0];
      const codes = new Set(first.errors.map((err) => err.code));
      if (codes.has('too-many-files')) {
        addToast({
          type: 'error',
          title: 'Можно выбрать только один файл',
          message: 'Перетащите один документ формата PDF или DOCX.',
        });
        return;
      }
      if (codes.has('file-too-large')) {
        addToast({
          type: 'error',
          title: `Файл «${first.file.name}» слишком большой`,
          message: `Максимальный размер файла — ${formatAttachmentSize(
            DOCUMENT_LIBRARY_MAX_FILE_SIZE
          )}`,
        });
        return;
      }
      if (codes.has('file-invalid-type')) {
        addToast({
          type: 'error',
          title: `Неподдерживаемый формат: «${first.file.name}»`,
          message: 'Разрешены только файлы форматов PDF и DOCX.',
        });
        return;
      }
      addToast({
        type: 'error',
        title: `Не удалось выбрать файл «${first.file.name}»`,
        message: first.errors[0]?.message || 'Проверьте формат и размер файла.',
      });
    },
  });

  const handleUploadFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || isUploading) return;

    if (!uploadForm.name.trim()) {
      addToast({ type: 'error', title: 'Укажите название документа' });
      return;
    }
    if (!uploadForm.fileName || !uploadForm.dataUrl) {
      addToast({ type: 'error', title: 'Выберите файл формата PDF или DOCX' });
      return;
    }

    if (uploadTimerRef.current) {
      clearInterval(uploadTimerRef.current);
    }

    setIsUploading(true);
    setUploadProgress(12);

    const payload = { ...uploadForm };
    const selectedTemplatesForUpload = [...uploadTemplateIds];
    let progress = 12;

    uploadTimerRef.current = setInterval(() => {
      progress = Math.min(100, progress + 22);
      setUploadProgress(progress);

      if (progress >= 100) {
        if (uploadTimerRef.current) {
          clearInterval(uploadTimerRef.current);
          uploadTimerRef.current = null;
        }
        try {
          const saved = createOrUpdateLibraryDocument({
            name: payload.name,
            category: payload.category,
            description: payload.description,
            fileName: payload.fileName,
            fileSize: payload.fileSize,
            fileType: payload.fileType,
            dataUrl: payload.dataUrl,
          });
          if (selectedTemplatesForUpload.length > 0) {
            syncLibraryDocumentTemplates(saved.id, selectedTemplatesForUpload);
          }
          setUploadForm(EMPTY_FORM);
          setUploadTemplateIds([]);
          addToast({
            type: 'success',
            title: 'Файл загружен и сохранён в системе',
            message:
              selectedTemplatesForUpload.length > 0
                ? `Документ «${payload.fileName}» добавлен и привязан к шаблонам (${selectedTemplatesForUpload.length}).`
                : `Документ «${payload.fileName}» добавлен в библиотеку.`,
          });
        } catch (error) {
          addToast({
            type: 'error',
            title: 'Не удалось сохранить документ',
            message: error instanceof Error ? error.message : String(error),
          });
        } finally {
          setIsUploading(false);
          setUploadProgress(0);
        }
      }
    }, 120);
  };

  const openEditModal = (item: DocumentLibraryItem) => {
    if (isReadOnly) return;
    setEditForm({
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      fileName: item.fileName,
      fileSize: item.fileSize,
      fileType: item.fileType,
      dataUrl: item.dataUrl,
    });
    setEditTemplateIds((usageByDocId.get(item.id) || []).map((t) => t.id));
    setIsEditModalOpen(true);
  };

  const openLinkingModal = (item: DocumentLibraryItem) => {
    if (isReadOnly) return;
    setLinkingDoc(item);
    setLinkingTemplateIds((usageByDocId.get(item.id) || []).map((t) => t.id));
  };

  const handleSaveLinksModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !linkingDoc) return;
    try {
      syncLibraryDocumentTemplates(linkingDoc.id, linkingTemplateIds);
      addToast({
        type: 'success',
        title: 'Связи с шаблонами e-mail обновлены',
        message: `Документ «${linkingDoc.name}» привязан к шаблонам: ${linkingTemplateIds.length}`,
      });
      setLinkingDoc(null);
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Не удалось обновить связи',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handleEditModalFileSelected = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (!isSupportedLibraryFile(file)) {
      addToast({
        type: 'error',
        title: `Неподдерживаемый формат: «${file.name}»`,
        message: 'В библиотеку загружаются только файлы DOCX и PDF',
      });
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) {
      addToast({ type: 'error', title: `Не удалось прочитать файл «${file.name}»` });
      return;
    }
    setEditForm((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : defaultLibraryDocTitle(file.name),
      fileName: file.name,
      fileSize: file.size,
      fileType: inferMimeType(file),
      dataUrl,
    }));
  };

  const handleSaveEditModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!editForm.name.trim()) {
      addToast({ type: 'error', title: 'Укажите название документа' });
      return;
    }
    if (!editForm.fileName || !editForm.dataUrl) {
      addToast({ type: 'error', title: 'Загрузите файл формата DOCX или PDF' });
      return;
    }

    try {
      const saved = createOrUpdateLibraryDocument({
        id: editForm.id,
        name: editForm.name,
        category: editForm.category,
        description: editForm.description,
        fileName: editForm.fileName,
        fileSize: editForm.fileSize,
        fileType: editForm.fileType,
        dataUrl: editForm.dataUrl,
      });
      syncLibraryDocumentTemplates(saved.id, editTemplateIds);
      setIsEditModalOpen(false);
      setEditForm(EMPTY_FORM);
      setEditTemplateIds([]);
      addToast({ type: 'success', title: 'Изменения документа сохранены' });
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Не удалось обновить документ',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handleOpenPreview = async (item: DocumentLibraryItem) => {
    setPreviewItem(item);
    setDocxParagraphs([]);

    if (getLibraryFileFormat(item.fileName, item.fileType) === 'DOCX' && item.dataUrl) {
      setIsLoadingDocxPreview(true);
      const paragraphs = await extractDocxPreviewParagraphs(item.dataUrl);
      setDocxParagraphs(paragraphs);
      setIsLoadingDocxPreview(false);
    }
  };

  const handleDownloadItem = (item: DocumentLibraryItem) => {
    if (!item.dataUrl) {
      addToast({
        type: 'warning',
        title: 'Содержимое файла недоступно',
        message: 'Загрузите файл заново через редактирование',
      });
      return;
    }
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = item.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const deleteUsageList = deleteTarget ? usageByDocId.get(deleteTarget.id) || [] : [];
  const previewFormat = previewItem
    ? getLibraryFileFormat(previewItem.fileName, previewItem.fileType)
    : null;

  return (
    <div className="space-y-4">

      {isReadOnly && (
        <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Режим наблюдателя: доступен только предпросмотр и скачивание документов. Загрузка и удаление доступны администратору и оператору.
          </span>
        </div>
      )}

      {/* Upload Form with File Input & Progress Bar */}
      {!isReadOnly && isUploadFormOpen && (
        <form
          onSubmit={handleUploadFormSubmit}
          className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-4 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />
              <h3 className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                Загрузка нового файла в библиотеку
              </h3>
            </div>
            <span className="text-[11px] text-[#345064] dark:text-slate-400">
              Форматы: PDF, DOCX · до 2 МБ
            </span>
          </div>

          {/* Drag-and-drop zone via react-dropzone */}
          <div
            {...getRootProps()}
            className={`rounded-lg border-2 border-dashed px-4 py-3 transition-colors outline-none ${
              isUploading
                ? 'opacity-60 cursor-not-allowed border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800/40'
                : isDragReject
                  ? 'cursor-copy border-rose-500 bg-rose-50/70 dark:border-rose-400 dark:bg-rose-950/30'
                  : isDragActive
                    ? 'cursor-copy border-[#0358A1] bg-[#E8EFF3]/70 dark:border-sky-400 dark:bg-sky-950/30'
                    : uploadForm.fileName
                      ? 'cursor-pointer border-emerald-400/80 bg-emerald-50/50 dark:border-emerald-700 dark:bg-emerald-950/20 hover:border-[#0358A1]'
                      : 'cursor-pointer border-[#C6D5E3] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800/50 hover:border-[#0358A1] hover:bg-[#F1F6FA] dark:hover:border-sky-500 dark:hover:bg-slate-800'
            }`}
          >
            <input {...getInputProps()} id="doc-library-file-input" />
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isDragReject
                      ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-300'
                      : uploadForm.fileName && !isDragActive
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-[#E8EFF3] text-[#0358A1] dark:bg-slate-700 dark:text-sky-300'
                  }`}
                >
                  {uploadForm.fileName && !isDragActive && !isDragReject ? (
                    <FileCheck2 className="w-4 h-4" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  {isDragReject ? (
                    <>
                      <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        Неподдерживаемый файл
                      </div>
                      <div className="text-[11px] text-rose-600 dark:text-rose-400">
                        Перетащите один файл формата PDF или DOCX размером до 2 МБ
                      </div>
                    </>
                  ) : isDragActive ? (
                    <>
                      <div className="text-xs font-semibold text-[#0358A1] dark:text-sky-300">
                        Отпустите файл, чтобы прикрепить его к форме
                      </div>
                      <div className="text-[11px] text-[#345064] dark:text-slate-400">
                        Будет автоматически заполнено название документа
                      </div>
                    </>
                  ) : uploadForm.fileName ? (
                    <>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15324B] dark:text-slate-100 truncate">
                        <span className="truncate">{uploadForm.fileName}</span>
                        <span className="text-[11px] font-normal text-[#345064] dark:text-slate-400 shrink-0">
                          ({formatAttachmentSize(uploadForm.fileSize)})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#345064] dark:text-slate-400">
                        Перетащите другой файл или нажмите сюда для замены
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                        Перетащите файл PDF или DOCX сюда
                      </div>
                      <div className="text-[11px] text-[#345064] dark:text-slate-400">
                        или нажмите на область, чтобы выбрать документ с компьютера
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                {uploadForm.fileName && !isUploading ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadForm((prev) => ({
                        ...prev,
                        fileName: '',
                        fileSize: 0,
                        fileType: '',
                        dataUrl: undefined,
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-[#345064] hover:text-rose-600 dark:text-slate-300 cursor-pointer"
                    title="Убрать выбранный файл"
                  >
                    <X className="w-3 h-3" />
                    Убрать
                  </button>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px] font-medium text-[#0358A1] dark:text-sky-300">
                    Выбрать файл
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label
                htmlFor="doc-library-name-input"
                className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1"
              >
                Название документа *
              </label>
              <input
                id="doc-library-name-input"
                type="text"
                disabled={isUploading}
                value={uploadForm.name}
                onChange={(e) =>
                  setUploadForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Например: Типовой договор ЭПБ"
                className="w-full h-9 px-3 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="doc-library-category-select"
                className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1"
              >
                Категория *
              </label>
              <select
                id="doc-library-category-select"
                disabled={isUploading}
                value={uploadForm.category}
                onChange={(e) =>
                  setUploadForm((prev) => ({
                    ...prev,
                    category: e.target.value as DocumentLibraryCategory,
                  }))
                }
                className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
              >
                {(
                  Object.keys(DOCUMENT_LIBRARY_CATEGORY_LABELS) as DocumentLibraryCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {DOCUMENT_LIBRARY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="doc-library-desc-input"
                className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1"
              >
                Комментарий для рассылок
              </label>
              <input
                id="doc-library-desc-input"
                type="text"
                disabled={isUploading}
                value={uploadForm.description}
                onChange={(e) =>
                  setUploadForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Для каких писем используется файл..."
                className="w-full h-9 px-3 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="doc-library-upload-templates"
              className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1"
            >
              Связать с шаблонами e-mail (необязательно)
            </label>
            <MultiSelect
              id="doc-library-upload-templates"
              ariaLabel="Связать документ с шаблонами e-mail"
              options={emailTemplateOptions}
              value={uploadTemplateIds}
              onChange={setUploadTemplateIds}
              disabled={isUploading}
              placeholder="Выберите шаблоны писем для автоприкрепления..."
              searchPlaceholder="Поиск шаблона e-mail..."
              emptyText="Шаблоны e-mail не найдены"
            />
          </div>

          {/* Simulated storage upload progress bar */}
          {isUploading && (
            <div className="space-y-1.5 pt-1" role="status" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-[#345064] dark:text-slate-300">
                <span className="flex items-center gap-1.5 font-medium">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0358A1]" />
                  Сохранение файла «{uploadForm.fileName}» в систему...
                </span>
                <span className="font-mono font-semibold text-[#0358A1] dark:text-sky-300">
                  {uploadProgress}%
                </span>
              </div>
              <Progress value={uploadProgress} className="h-2" />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {(uploadForm.fileName ||
              uploadForm.name ||
              uploadForm.description ||
              uploadTemplateIds.length > 0) &&
              !isUploading && (
              <PearlButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setUploadForm(EMPTY_FORM);
                  setUploadTemplateIds([]);
                }}
              >
                Сбросить
              </PearlButton>
            )}
            <PearlButton
              type="submit"
              variant="primary"
              size="sm"
              disabled={isUploading || !uploadForm.fileName}
              icon={
                isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )
              }
            >
              {isUploading ? 'Загрузка...' : 'Сохранить в библиотеку'}
            </PearlButton>
          </div>
        </form>
      )}

      {/* Summary & Filters with Upload Toggle Button */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] shrink-0">
          <span className="px-2 py-0.5 rounded bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 font-semibold text-[#15324B] dark:text-slate-100">
            Всего: {stats.total}
          </span>
          <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium">
            PDF: {stats.pdfCount}
          </span>
          <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-[#0358A1] dark:text-sky-300 font-medium">
            DOCX: {stats.docxCount}
          </span>
          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-medium inline-flex items-center gap-1">
            <Mail className="w-3 h-3" />
            <span>В рассылках: {stats.linkedCount}</span>
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-0 lg:max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#345064]/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по названию или файлу..."
              className="w-full h-8 pl-8 pr-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 px-2 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] sm:w-44"
          >
            <option value="all">Все категории</option>
            {(
              Object.keys(DOCUMENT_LIBRARY_CATEGORY_LABELS) as DocumentLibraryCategory[]
            ).map((cat) => (
              <option key={cat} value={cat}>
                {DOCUMENT_LIBRARY_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as 'all' | 'PDF' | 'DOCX')}
            className="h-8 px-2 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] sm:w-28"
          >
            <option value="all">Все форматы</option>
            <option value="PDF">Только PDF</option>
            <option value="DOCX">Только DOCX</option>
          </select>

          {!isReadOnly && (
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => setIsUploadFormOpen((prev) => !prev)}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              {isUploadFormOpen ? 'Скрыть форму' : 'Загрузить файл'}
            </PearlButton>
          )}
        </div>
      </div>

      {/* shadcn Table of Uploaded Files (PDF, DOCX) */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        {filteredDocuments.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <FolderOpen className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
            <div className="text-sm font-semibold text-[#15324B] dark:text-slate-200">
              {documentLibrary.length === 0
                ? 'Библиотека документов пока пуста'
                : 'Подходящие документы не найдены'}
            </div>
            <p className="text-xs text-[#345064] dark:text-slate-400 max-w-md mx-auto">
              {documentLibrary.length === 0
                ? 'Выберите файл PDF или DOCX в форме загрузки выше и нажмите «Сохранить в библиотеку».'
                : 'Попробуйте изменить поисковый запрос или сбросить фильтры по категории и формату.'}
            </p>
          </div>
        ) : (
          <Table className="text-xs">
            <TableHeader className="bg-[#F5F7FA] dark:bg-slate-800/80">
              <TableRow className="border-[#DFE6ED] dark:border-slate-800 hover:bg-transparent">
                <TableHead className="h-9 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  Формат
                </TableHead>
                <TableHead className="h-9 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  Документ
                </TableHead>
                <TableHead className="h-9 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  Категория
                </TableHead>
                <TableHead className="h-9 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  В шаблонах e-mail
                </TableHead>
                <TableHead className="h-9 px-4 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  Размер и дата
                </TableHead>
                <TableHead className="h-9 px-4 text-right text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  Действия
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {filteredDocuments.map((item) => {
                const fmt = getLibraryFileFormat(item.fileName, item.fileType);
                const catBadge =
                  DOCUMENT_LIBRARY_CATEGORY_BADGE[item.category] ||
                  DOCUMENT_LIBRARY_CATEGORY_BADGE.other;
                const usedInTemplates = usageByDocId.get(item.id) || [];

                return (
                  <TableRow
                    key={item.id}
                    className="border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA]/70 dark:hover:bg-slate-800/40"
                  >
                    <TableCell className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold text-[10.5px] border ${
                          fmt === 'PDF'
                            ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                            : 'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800'
                        }`}
                      >
                        <FileText className="w-3 h-3" />
                        <span>{fmt}</span>
                      </span>
                    </TableCell>

                    <TableCell className="py-3 px-4 min-w-[240px]">
                      <div className="font-semibold text-[13px] text-[#15324B] dark:text-slate-100">
                        {item.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#345064] dark:text-slate-400 mt-0.5 flex items-center gap-1">
                        <Paperclip className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-[300px]">{item.fileName}</span>
                      </div>
                      {item.description && (
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-1 line-clamp-2">
                          {item.description}
                        </div>
                      )}
                    </TableCell>

                    <TableCell className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded border ${catBadge}`}
                      >
                        {DOCUMENT_LIBRARY_CATEGORY_LABELS[item.category]}
                      </span>
                    </TableCell>

                    <TableCell className="py-3 px-4">
                      {usedInTemplates.length === 0 ? (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => openLinkingModal(item)}
                          className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded border border-dashed transition-colors ${
                            isReadOnly
                              ? 'text-slate-400 border-slate-300 cursor-default'
                              : 'text-[#0358A1] dark:text-sky-300 border-[#0358A1]/40 hover:bg-blue-50/70 dark:hover:bg-blue-950/30 cursor-pointer'
                          }`}
                        >
                          <Link2 className="w-3 h-3" />
                          <span>Привязать шаблоны</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => openLinkingModal(item)}
                          title={usedInTemplates.map((t) => t.name).join('\n')}
                          className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800 ${
                            isReadOnly
                              ? 'cursor-default'
                              : 'hover:bg-emerald-100/80 dark:hover:bg-emerald-950/80 cursor-pointer'
                          }`}
                        >
                          <Mail className="w-3 h-3" />
                          <span>Шаблонов: {usedInTemplates.length}</span>
                        </button>
                      )}
                    </TableCell>

                    <TableCell className="py-3 px-4 whitespace-nowrap text-[11px] text-[#345064] dark:text-slate-400">
                      <div className="font-medium text-[#15324B] dark:text-slate-200">
                        {formatAttachmentSize(item.fileSize)}
                      </div>
                      <div>
                        {new Date(item.updatedAt).toLocaleDateString('ru-RU')} ·{' '}
                        {item.authorName}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenPreview(item)}
                          title={`Предпросмотр ${fmt}`}
                          className="p-1.5 rounded hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#0358A1] dark:text-sky-300 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownloadItem(item)}
                          title="Скачать файл"
                          className="p-1.5 rounded hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#0358A1] dark:text-sky-300 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {!isReadOnly && (
                          <>
                            <button
                              type="button"
                              onClick={() => openLinkingModal(item)}
                              title="Связать с шаблонами e-mail"
                              className="p-1.5 rounded hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#0358A1] dark:text-sky-300 cursor-pointer"
                            >
                              <Link2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              title="Редактировать или заменить файл"
                              className="p-1.5 rounded hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#345064] dark:text-slate-300 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Удалить из библиотеки"
                              className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Edit / Replace File Modal */}
      {isEditModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Редактирование документа библиотеки"
        >
          <form
            onSubmit={handleSaveEditModal}
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-lg w-full shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center justify-between">
              <div className="font-semibold text-sm text-[#15324B] dark:text-slate-100">
                Редактирование документа библиотеки
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg"
                aria-label="Закрыть"
              >
                <X className="w-3.5 h-3.5 relative z-10" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Название документа *
                </label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder="Например: Типовой бланк договора на проведение ЭПБ"
                  className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Категория *
                </label>
                <select
                  value={editForm.category}
                  onChange={(e) =>
                    setEditForm((prev) => ({
                      ...prev,
                      category: e.target.value as DocumentLibraryCategory,
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                >
                  {(
                    Object.keys(
                      DOCUMENT_LIBRARY_CATEGORY_LABELS
                    ) as DocumentLibraryCategory[]
                  ).map((cat) => (
                    <option key={cat} value={cat}>
                      {DOCUMENT_LIBRARY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Описание / комментарий для менеджеров
                </label>
                <textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Для каких рассылок и писем используется этот файл..."
                  className="w-full p-2.5 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[12.5px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300">
                  Файл шаблона (DOCX или PDF) *
                </label>

                {editForm.fileName && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#0358A1] shrink-0" />
                      <span className="font-medium text-[#15324B] dark:text-slate-100 truncate">
                        {editForm.fileName}
                      </span>
                    </div>
                    <span className="text-[11px] text-[#345064] dark:text-slate-400 shrink-0">
                      {formatAttachmentSize(editForm.fileSize)}
                    </span>
                  </div>
                )}

                <FileDropZone
                  maxSizeBytes={DOCUMENT_LIBRARY_MAX_FILE_SIZE}
                  accept={DOCUMENT_LIBRARY_ACCEPTED_EXTENSIONS}
                  onFilesSelected={handleEditModalFileSelected}
                  onReject={(_files, reason) =>
                    addToast({
                      type: 'error',
                      title: 'Файл не выбран',
                      message: reason,
                    })
                  }
                  title="Нажмите или перетащите файл для замены"
                  description="Только .docx и .pdf · до 2 МБ"
                  dropzoneClassName="p-3"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Привязанные шаблоны e-mail
                </label>
                <MultiSelect
                  options={emailTemplateOptions}
                  value={editTemplateIds}
                  onChange={setEditTemplateIds}
                  placeholder="Выберите шаблоны e-mail..."
                  searchPlaceholder="Поиск шаблона e-mail..."
                  emptyText="Шаблоны e-mail не найдены"
                />
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center justify-end gap-2">
              <PearlButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsEditModalOpen(false)}
              >
                Отмена
              </PearlButton>
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить изменения
              </PearlButton>
            </div>
          </form>
        </div>
      )}

      {/* Email Template Linking Modal */}
      {linkingDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Связь документа с шаблонами e-mail"
        >
          <form
            onSubmit={handleSaveLinksModal}
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-lg w-full shadow-2xl overflow-visible"
          >
            <div className="px-5 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 rounded-t-xl flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="w-4 h-4 text-[#0358A1] shrink-0" />
                <div className="font-semibold text-sm text-[#15324B] dark:text-slate-100 truncate">
                  Связь документа с шаблонами e-mail
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLinkingDoc(null)}
                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg"
                aria-label="Закрыть"
              >
                <X className="w-3.5 h-3.5 relative z-10" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="px-3 py-2 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-xs">
                <div className="font-semibold text-[#15324B] dark:text-slate-100">
                  {linkingDoc.name}
                </div>
                <div className="text-[11px] font-mono text-[#345064] dark:text-slate-400 mt-0.5">
                  {linkingDoc.fileName} · {formatAttachmentSize(linkingDoc.fileSize)}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Выберите шаблоны e-mail (многоселектор)
                </label>
                <MultiSelect
                  options={emailTemplateOptions}
                  value={linkingTemplateIds}
                  onChange={setLinkingTemplateIds}
                  placeholder="Выберите шаблоны писем..."
                  searchPlaceholder="Поиск шаблона e-mail..."
                  emptyText="Шаблоны e-mail не найдены"
                  maxVisibleBadges={3}
                />
                <p className="text-[11px] text-[#345064] dark:text-slate-400 mt-1.5">
                  При создании черновика по выбранным шаблонам этот файл будет автоматически добавляться во вложения.
                </p>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 rounded-b-xl flex items-center justify-end gap-2">
              <PearlButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setLinkingDoc(null)}
              >
                Отмена
              </PearlButton>
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить связи
              </PearlButton>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal (PDF iframe / DOCX text or preview stub) */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Предпросмотр документа"
        >
          <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-4xl w-full h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded font-bold text-[10px] border ${
                      previewFormat === 'PDF'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                        : 'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800'
                    }`}
                  >
                    {previewFormat}
                  </span>
                  <div className="font-semibold text-sm text-[#15324B] dark:text-slate-100 truncate">
                    {previewItem.name}
                  </div>
                </div>
                <div className="text-[11px] font-mono text-[#345064] dark:text-slate-400 truncate mt-0.5">
                  {previewItem.fileName} · {formatAttachmentSize(previewItem.fileSize)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => handleDownloadItem(previewItem)}
                  icon={<Download className="w-3.5 h-3.5" />}
                >
                  Скачать
                </PearlButton>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                  aria-label="Закрыть"
                >
                  <X className="w-4 h-4 relative z-10" />
                </button>
              </div>
            </div>

            {previewFormat === 'PDF' && previewItem.dataUrl ? (
              <iframe
                src={previewItem.dataUrl}
                title={previewItem.name}
                className="flex-1 w-full bg-slate-100 dark:bg-slate-950"
              />
            ) : (
              <div className="flex-1 overflow-y-auto bg-[#F5F7FA] dark:bg-slate-950 p-6">
                {isLoadingDocxPreview ? (
                  <div className="h-full flex items-center justify-center gap-2 text-xs text-[#345064] dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0358A1]" />
                    <span>Чтение содержимого DOCX...</span>
                  </div>
                ) : docxParagraphs.length > 0 ? (
                  <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-8 shadow-xs space-y-3">
                    <div className="pb-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between text-[11px] text-[#345064] dark:text-slate-400">
                      <span>Предпросмотр документа DOCX</span>
                      <span>Абзацев: {docxParagraphs.length}</span>
                    </div>
                    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-[#15324B] dark:text-slate-100">
                      {docxParagraphs.map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="max-w-lg mx-auto bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-6 text-center space-y-3 mt-8">
                    <FileText className="w-10 h-10 mx-auto text-[#0358A1] dark:text-sky-400" />
                    <div className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                      Предпросмотр документа (демо-заглушка)
                    </div>
                    <p className="text-xs text-[#345064] dark:text-slate-400">
                      {previewItem.dataUrl
                        ? 'Для данного файла отображается информационная карточка предпросмотра. Скачайте оригинал, чтобы открыть документ с полным форматированием.'
                        : 'Бинарное содержимое файла недоступно.'}
                    </p>
                    <div className="text-[11px] text-[#345064] dark:text-slate-400 space-y-1 pt-1 bg-[#F5F7FA] dark:bg-slate-800/60 rounded-md p-3 border border-[#DFE6ED] dark:border-slate-700 text-left">
                      <div>
                        <strong>Название:</strong> {previewItem.name}
                      </div>
                      <div>
                        <strong>Файл:</strong> {previewItem.fileName}
                      </div>
                      <div>
                        <strong>Категория:</strong>{' '}
                        {DOCUMENT_LIBRARY_CATEGORY_LABELS[previewItem.category]}
                      </div>
                      <div>
                        <strong>Размер:</strong> {formatAttachmentSize(previewItem.fileSize)}
                      </div>
                      <div>
                        <strong>Автор:</strong> {previewItem.authorName}
                      </div>
                    </div>
                    {previewItem.dataUrl && (
                      <div className="pt-2">
                        <PearlButton
                          variant="primary"
                          size="sm"
                          onClick={() => handleDownloadItem(previewItem)}
                          icon={<Download className="w-3.5 h-3.5" />}
                        >
                          Скачать оригинал
                        </PearlButton>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Удалить документ из библиотеки?"
        message={
          deleteUsageList.length > 0
            ? `Документ «${deleteTarget?.name || ''}» используется в шаблонах e-mail (${deleteUsageList
                .map((t) => t.name)
                .join(', ')}). При удалении он будет отвязан от этих шаблонов.`
            : `Документ «${deleteTarget?.name || ''}» (${deleteTarget?.fileName || ''}) будет удалён из библиотеки.`
        }
        confirmText="Удалить"
        isDestructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteLibraryDocument(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};

export default DocumentLibrary;
