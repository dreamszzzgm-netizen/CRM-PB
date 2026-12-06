import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DocumentItem } from '../../types';
import { DOCUMENT_TYPE_SUGGESTIONS } from '../../lib/checklist-templates';
import { PearlButton } from '../ui/pearl-button';
import { FileDropZone, type UploadDropzoneItem } from '../ui/file-drop-zone';
import {
  AlertCircle,
  Building2,
  Check,
  Database,
  FileCheck2,
  FileText,
  FolderOpen,
  Link2,
  Shield,
  Upload,
  X,
} from 'lucide-react';

interface AddReceivedDocumentModalProps {
  isOpen: boolean;
  onClose: () => void;
  taskId?: string;
  organizationId: string;
  defaultOpoId?: string;
  alreadyLinkedDocIds?: string[];
  onDocumentLinked?: (doc: DocumentItem) => void;
}

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_INLINE_DATAURL_SIZE = 2 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ['png', 'pdf', 'doc', 'docx', 'xls', 'xlsx'];

const QUICK_DOC_TYPES = [
  'Паспорт технического устройства',
  'Сведения, характеризующие ОПО',
  'Лицензия Ростехнадзора на эксплуатацию ОПО',
  'Свидетельство о регистрации ОПО',
  'Договор с аварийно-спасательным формированием (ПАСФ)',
];

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
};

const readFileAsDataUrl = (file: File): Promise<string | undefined> =>
  new Promise((resolve) => {
    if (file.size > MAX_INLINE_DATAURL_SIZE) {
      resolve(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });

export const AddReceivedDocumentModal: React.FC<AddReceivedDocumentModalProps> = ({
  isOpen,
  onClose,
  taskId,
  organizationId,
  defaultOpoId = '',
  alreadyLinkedDocIds = [],
  onDocumentLinked,
}) => {
  const {
    organizations,
    hazardObjects,
    documents,
    registerTaskReceivedDocument,
    linkExistingDocumentToTask,
    createOrUpdateDoc,
    addToast,
  } = useApp();

  const [mode, setMode] = useState<'upload' | 'registry'>('upload');
  const [docType, setDocType] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number | undefined>(undefined);
  const [fileType, setFileType] = useState<string | undefined>(undefined);
  const [fileDataUrl, setFileDataUrl] = useState<string | undefined>(undefined);
  const [docDate, setDocDate] = useState(new Date().toISOString().split('T')[0]);
  const [docTerm, setDocTerm] = useState(5);
  const [selectedOpoId, setSelectedOpoId] = useState(defaultOpoId);
  const [uploadItem, setUploadItem] = useState<UploadDropzoneItem | null>(null);
  const [error, setError] = useState('');
  const [registrySearch, setRegistrySearch] = useState('');
  const abortedRef = useRef(false);

  const org = useMemo(
    () => organizations.find((o) => o.id === organizationId),
    [organizations, organizationId]
  );

  const orgOpos = useMemo(
    () => hazardObjects.filter((o) => o.organizationId === organizationId),
    [hazardObjects, organizationId]
  );

  const orgDocuments = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    return documents
      .filter((d) => d.organizationId === organizationId)
      .filter((d) => {
        if (!q) return true;
        return (
          d.docType.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q)
        );
      });
  }, [documents, organizationId, registrySearch]);

  useEffect(() => {
    if (!isOpen) return;
    setMode('upload');
    setDocType('');
    setFileName('');
    setFileSize(undefined);
    setFileType(undefined);
    setFileDataUrl(undefined);
    setDocDate(new Date().toISOString().split('T')[0]);
    setDocTerm(5);
    setSelectedOpoId(defaultOpoId || '');
    setUploadItem(null);
    setError('');
    setRegistrySearch('');
    abortedRef.current = false;
  }, [isOpen, defaultOpoId, organizationId]);

  if (!isOpen) return null;

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    const file = fileList ? Array.from(fileList)[0] : undefined;
    if (!file) return;

    setError('');
    abortedRef.current = false;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX, XLS, XLSX.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('Размер файла превышает допустимый лимит 50 МБ.');
      return;
    }

    setUploadItem({
      id: `rx-doc-${Date.now()}`,
      fileName: file.name,
      fileSize: file.size,
      progress: 40,
      status: 'uploading',
      icon: <FileText className="h-8 w-8 text-[#0358A1]" />,
    });

    const dataUrl = await readFileAsDataUrl(file);
    if (abortedRef.current) {
      setUploadItem(null);
      return;
    }

    setFileName(file.name);
    setFileSize(file.size);
    setFileType(file.type || ext.toUpperCase());
    setFileDataUrl(dataUrl);

    setUploadItem({
      id: `rx-doc-${Date.now()}`,
      fileName: file.name,
      fileSize: file.size,
      progress: 100,
      status: 'complete',
      icon: <FileText className="h-8 w-8 text-[#0358A1]" />,
    });
  };

  const handleCancelUpload = () => {
    abortedRef.current = true;
    setUploadItem(null);
    setFileName('');
    setFileSize(undefined);
    setFileType(undefined);
    setFileDataUrl(undefined);
  };

  const handleSubmitUpload = (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) {
      setError('Сначала выберите организацию в задаче');
      return;
    }
    if (!fileName.trim()) {
      setError('Выберите файл для регистрации в централизованном реестре');
      return;
    }
    const resolvedDocType = docType.trim() || 'Прочие документы';

    try {
      if (taskId) {
        const res = registerTaskReceivedDocument(taskId, {
          docType: resolvedDocType,
          fileName: fileName.trim(),
          fileSize,
          fileType,
          fileDataUrl,
          date: docDate,
          term: Number(docTerm) || 5,
          hazardObjectId: selectedOpoId || undefined,
        });
        onDocumentLinked?.(res.document);
      } else {
        const endDate = new Date(
          new Date(docDate).getTime() + (Number(docTerm) || 5) * 365 * 24 * 60 * 60 * 1000
        )
          .toISOString()
          .split('T')[0];

        const createdDoc = createOrUpdateDoc({
          organizationId,
          hazardObjectId: selectedOpoId || undefined,
          docType: resolvedDocType,
          fileName: fileName.trim(),
          fileSize,
          fileType,
          fileDataUrl,
          date: docDate,
          term: Number(docTerm) || 5,
          endDate,
          version: 1,
        });
        onDocumentLinked?.(createdDoc);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось зарегистрировать документ');
    }
  };

  const handlePickRegistryDoc = (doc: DocumentItem) => {
    try {
      if (taskId) {
        linkExistingDocumentToTask(taskId, doc.id);
      } else {
        addToast({
          type: 'success',
          title: 'Документ привязан к черновику задачи',
          message: doc.fileName,
        });
      }
      onDocumentLinked?.(doc);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось привязать документ');
    }
  };

  const selectedOpo = orgOpos.find((o) => o.id === selectedOpoId);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-xs animate-in fade-in sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-received-doc-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#DFE6ED] bg-white shadow-2xl animate-in zoom-in-95 duration-150 dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#DFE6ED] bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-blue-200/80 bg-blue-50 text-[#0358A1] dark:border-blue-800 dark:bg-blue-950/60 dark:text-sky-300">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="add-received-doc-title"
                className="text-base font-semibold text-[#15324B] dark:text-slate-100"
              >
                Добавить полученный документ
              </h3>
              <p className="mt-0.5 text-xs text-[#345064] dark:text-slate-400">
                Регистрация в централизованном реестре без дублирования хранения
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 rounded-lg p-0"
            aria-label="Закрыть"
          >
            <X className="relative z-10 h-4 w-4" />
          </button>
        </div>

        {/* Auto-linked context bar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#DFE6ED]/70 bg-[#F5F7FA] px-5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DFE6ED] bg-white px-2.5 py-1 text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <Building2 className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />
            <span className="text-[#345064] dark:text-slate-400">Организация:</span>
            <strong>{org?.name || 'Не выбрана'}</strong>
          </span>

          {selectedOpo && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-blue-200/80 bg-blue-50 px-2.5 py-1 text-[#0358A1] dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-sky-300">
              <Shield className="h-3.5 w-3.5" />
              <span>ОПО:</span>
              <strong>{selectedOpo.name}</strong>
            </span>
          )}
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-2 border-b border-[#DFE6ED]/70 px-5 pt-3 pb-2.5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('upload');
              setError('');
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'upload'
                ? 'bg-[#0358A1] text-white'
                : 'bg-[#F5F7FA] text-[#345064] hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Загрузить файл в реестр</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('registry');
              setError('');
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === 'registry'
                ? 'bg-[#0358A1] text-white'
                : 'bg-[#F5F7FA] text-[#345064] hover:bg-slate-200/70 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>Выбрать из реестра ({orgDocuments.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'upload' ? (
            <form id="received-doc-form" onSubmit={handleSubmitUpload} className="space-y-4">
              <FileDropZone
                multiple={false}
                accept=".png,.pdf,.doc,.docx,.xls,.xlsx"
                allowedMimeTypes={[
                  'image/png',
                  'application/pdf',
                  'application/msword',
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                  'application/vnd.ms-excel',
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                ]}
                maxSizeBytes={MAX_FILE_SIZE}
                onFilesSelected={handleFilesSelected}
                upload={uploadItem}
                onCancelUpload={handleCancelUpload}
                title="Выберите или перетащите полученный документ"
                description="PNG, PDF, DOC, DOCX, XLS, XLSX • До 50 МБ"
              />

              {fileName && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span className="truncate font-medium">{fileName}</span>
                    {fileSize ? (
                      <span className="shrink-0 opacity-75">({formatFileSize(fileSize)})</span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelUpload}
                    className="cursor-pointer rounded p-1 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                    title="Выбрать другой файл"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200">
                  Тип документа
                </label>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {QUICK_DOC_TYPES.map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => setDocType(quick)}
                      className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition-colors ${
                        docType === quick
                          ? 'border-[#0358A1] bg-[#0358A1] text-white'
                          : 'border-[#DFE6ED] bg-[#F5F7FA] text-[#345064] hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {quick}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  list="received-doc-type-suggestions"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  placeholder="Например: Паспорт технического устройства или Лицензия РТН"
                  className="h-9 w-full rounded-xl border border-[#DFE6ED] bg-white px-3 text-sm text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <datalist id="received-doc-type-suggestions">
                  {DOCUMENT_TYPE_SUGGESTIONS.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#15324B] dark:text-slate-200">
                    Привязка к ОПО
                  </label>
                  <select
                    value={selectedOpoId}
                    onChange={(e) => setSelectedOpoId(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">Общий документ организации</option>
                    {orgOpos.map((opo) => (
                      <option key={opo.id} value={opo.id}>
                        {opo.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#15324B] dark:text-slate-200">
                    Дата документа
                  </label>
                  <input
                    type="date"
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#15324B] dark:text-slate-200">
                    Срок действия (лет)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={docTerm}
                    onChange={(e) => setDocTerm(Number(e.target.value))}
                    className="h-9 w-full rounded-xl border border-[#DFE6ED] bg-white px-2.5 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                value={registrySearch}
                onChange={(e) => setRegistrySearch(e.target.value)}
                placeholder="Поиск по типу или названию файла в реестре организации..."
                className="h-9 w-full rounded-xl border border-[#DFE6ED] bg-white px-3 text-xs text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />

              {orgDocuments.length === 0 ? (
                <div className="rounded-xl border border-[#DFE6ED] bg-[#F5F7FA]/60 p-6 text-center text-xs text-[#345064] dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-400">
                  <FolderOpen className="mx-auto mb-2 h-6 w-6 opacity-60" />
                  Документы по выбранной организации в реестре не найдены
                </div>
              ) : (
                <div className="divide-y divide-[#DFE6ED]/70 overflow-hidden rounded-xl border border-[#DFE6ED] dark:divide-slate-800 dark:border-slate-800">
                  {orgDocuments.map((doc) => {
                    const isLinked = alreadyLinkedDocIds.includes(doc.id);
                    const opo = doc.hazardObjectId
                      ? orgOpos.find((o) => o.id === doc.hazardObjectId)
                      : undefined;

                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-3 bg-white px-3.5 py-2.5 dark:bg-slate-900"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#15324B] dark:text-slate-100">
                            {doc.docType}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#345064] dark:text-slate-400">
                            <span className="truncate">{doc.fileName}</span>
                            {opo && (
                              <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-[#0358A1] dark:bg-blue-950/60 dark:text-sky-300">
                                {opo.name}
                              </span>
                            )}
                            {doc.endDate && (
                              <span>
                                до {new Date(doc.endDate).toLocaleDateString('ru-RU')}
                              </span>
                            )}
                          </div>
                        </div>

                        {isLinked ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-[#0E7354] dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <Check className="h-3 w-3" />
                            Связан
                          </span>
                        ) : (
                          <PearlButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={() => handlePickRegistryDoc(doc)}
                            icon={<Link2 className="h-3 w-3" />}
                          >
                            Привязать
                          </PearlButton>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#DFE6ED] bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <PearlButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Закрыть
          </PearlButton>
          {mode === 'upload' && (
            <PearlButton
              type="submit"
              form="received-doc-form"
              variant="primary"
              size="sm"
              disabled={!fileName.trim()}
              icon={<Check className="h-3.5 w-3.5" />}
            >
              Сохранить в реестр и связать
            </PearlButton>
          )}
        </div>
      </div>
    </div>
  );
};
