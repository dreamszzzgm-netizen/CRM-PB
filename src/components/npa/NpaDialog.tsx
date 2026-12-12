import React, { useMemo, useRef, useState } from 'react';
import {
  X,
  FileText,
  Upload,
  Download,
  Eye,
  RefreshCw,
  GitBranch,
  History,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  Archive,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  NpaDocument,
  NpaFile,
  NpaRelation,
  NpaRelationType,
  NpaStatus,
} from '../../types';
import { PearlButton } from '../ui/pearl-button';
import { FileDropZone } from '../ui/file-drop-zone';
import { resolveEffectiveNpaStatus } from '../../lib/storage';

interface NpaDialogProps {
  initialDoc?: NpaDocument;
  canEdit: boolean;
  onClose: () => void;
  onOpenRelatedNpa: (doc: NpaDocument) => void;
}

type DialogTab = 'main' | 'files' | 'relations' | 'history';

const STATUS_LABELS: Record<NpaStatus, { label: string; badgeClass: string }> = {
  active: {
    label: 'Действует',
    badgeClass: 'bg-emerald-50/90 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  repealed: {
    label: 'Утратил силу',
    badgeClass: 'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
  replaced: {
    label: 'Заменён',
    badgeClass: 'bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
};

const RELATION_LABELS: Record<NpaRelationType, string> = {
  prev_edition: 'Предыдущая редакция',
  new_edition: 'Новая редакция',
  replaced_by: 'Заменяющий документ',
  repeals: 'Документ, утративший силу',
};

const FILE_ROLE_OPTIONS = ['Основная редакция', 'Приложение', 'Дополнительный материал'];

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export const NpaDialog: React.FC<NpaDialogProps> = ({
  initialDoc,
  canEdit,
  onClose,
  onOpenRelatedNpa,
}) => {
  const { npaDocuments, npaDictionaries, currentUser, createOrUpdateNpa, addToast } = useApp();
  const isNew = !initialDoc;
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<DialogTab>('main');
  const [docType, setDocType] = useState(initialDoc?.docType || npaDictionaries.docTypes[0] || 'ФНП');
  const [number, setNumber] = useState(initialDoc?.number || '');
  const [adoptedDate, setAdoptedDate] = useState(
    initialDoc?.adoptedDate || new Date().toISOString().split('T')[0]
  );
  const [fullTitle, setFullTitle] = useState(initialDoc?.fullTitle || '');
  const [shortTitle, setShortTitle] = useState(initialDoc?.shortTitle || '');
  const [issuingBody, setIssuingBody] = useState(initialDoc?.issuingBody || '');
  const [topic, setTopic] = useState(initialDoc?.topic || npaDictionaries.topics[0] || 'ОПО');
  const [effectiveDate, setEffectiveDate] = useState(
    initialDoc?.effectiveDate || new Date().toISOString().split('T')[0]
  );
  const [expiryDate, setExpiryDate] = useState(initialDoc?.expiryDate || '');
  const [status, setStatus] = useState<NpaStatus>(initialDoc?.status || 'active');
  const [statusManualOverride, setStatusManualOverride] = useState<boolean>(
    Boolean(initialDoc?.statusManualOverride)
  );
  const [officialSourceUrl, setOfficialSourceUrl] = useState(initialDoc?.officialSourceUrl || '');
  const [comment, setComment] = useState(initialDoc?.comment || '');
  const [files, setFiles] = useState<NpaFile[]>(initialDoc?.files || []);
  const [relations, setRelations] = useState<NpaRelation[]>(initialDoc?.relations || []);

  // File upload / replacement controls
  const [pendingFileRole, setPendingFileRole] = useState(FILE_ROLE_OPTIONS[0]);
  const [replacingFileId, setReplacingFileId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<NpaFile | null>(null);
  const uploadReaderRef = useRef<FileReader | null>(null);
  const [uploadState, setUploadState] = useState<{
    fileName: string;
    fileSize: number;
    progress: number;
    status: 'uploading' | 'complete' | 'error';
  } | null>(null);

  // Relation creation controls
  const [newRelType, setNewRelType] = useState<NpaRelationType>('replaced_by');
  const [newRelTargetId, setNewRelTargetId] = useState<string>('');
  const [newRelNote, setNewRelNote] = useState<string>('');

  const effectiveStatusPreview = useMemo(
    () =>
      resolveEffectiveNpaStatus({
        status,
        statusManualOverride,
        effectiveDate,
        expiryDate,
        relations,
      }),
    [status, statusManualOverride, effectiveDate, expiryDate, relations]
  );

  const otherNpas = useMemo(
    () => npaDocuments.filter((d) => d.id !== initialDoc?.id),
    [npaDocuments, initialDoc?.id]
  );

  const activeFiles = useMemo(() => files.filter((f) => !f.isArchived), [files]);
  const archivedFiles = useMemo(() => files.filter((f) => f.isArchived), [files]);

  const validateUploadedFile = (file: File): boolean => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['pdf', 'doc', 'docx'].includes(ext)) {
      addToast({
        type: 'error',
        title: 'Неподдерживаемый формат файла',
        message: 'Допускаются только файлы форматов PDF, DOC и DOCX',
      });
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      addToast({
        type: 'warning',
        title: 'Файл больше 5 МБ',
        message: 'В локальном режиме браузера крупные файлы могут сохраняться без двоичного содержимого',
      });
    }
    return true;
  };

  const readFileAsDataUrl = (file: File): Promise<string | null> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      uploadReaderRef.current = reader;
      setUploadState({
        fileName: file.name,
        fileSize: file.size,
        progress: 10,
        status: 'uploading',
      });

      reader.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(95, Math.max(15, Math.round((ev.loaded / ev.total) * 100)));
          setUploadState((prev) => (prev ? { ...prev, progress: pct } : prev));
        }
      };

      reader.onload = () => {
        uploadReaderRef.current = null;
        setUploadState({
          fileName: file.name,
          fileSize: file.size,
          progress: 100,
          status: 'complete',
        });
        resolve(String(reader.result || ''));
      };

      reader.onabort = () => {
        uploadReaderRef.current = null;
        setUploadState(null);
        resolve(null);
      };

      reader.onerror = () => {
        uploadReaderRef.current = null;
        setUploadState({
          fileName: file.name,
          fileSize: file.size,
          progress: 0,
          status: 'error',
        });
        addToast({
          type: 'error',
          title: 'Ошибка чтения файла',
          message: 'Не удалось прочитать электронный документ',
        });
        resolve(null);
      };

      reader.readAsDataURL(file);
    });

  const handleCancelUpload = () => {
    if (uploadReaderRef.current && uploadReaderRef.current.readyState === FileReader.LOADING) {
      uploadReaderRef.current.abort();
    } else {
      setUploadState(null);
    }
  };

  const handleAttachSelectedFile = async (file: File) => {
    if (!validateUploadedFile(file)) return;

    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;
    const newEntry: NpaFile = {
      id: `npaf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      dataUrl,
      uploadedAt: new Date().toISOString(),
      uploadedBy: currentUser.fullName,
      roleLabel: pendingFileRole,
      isArchived: false,
    };

    setFiles((prev) => [newEntry, ...prev]);
    addToast({
      type: 'info',
      title: 'Файл прикреплён к карточке',
      message: `${file.name} (статус актуальности подтверждается реквизитами НПА)`,
    });
  };

  const handleReplaceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = replacingFileId;
    setReplacingFileId(null);
    if (!file || !targetId || !validateUploadedFile(file)) return;

    const prevFile = files.find((f) => f.id === targetId);
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;
    const nowIso = new Date().toISOString();

    const newEntry: NpaFile = {
      id: `npaf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size: file.size,
      type: file.type || 'application/octet-stream',
      dataUrl,
      uploadedAt: nowIso,
      uploadedBy: currentUser.fullName,
      roleLabel: prevFile?.roleLabel || 'Основная редакция',
      isArchived: false,
    };

    setFiles((prev) => [
      newEntry,
      ...prev.map((f) =>
        f.id === targetId ? { ...f, isArchived: true, replacedAt: nowIso } : f
      ),
    ]);

    addToast({
      type: 'success',
      title: 'Файл обновлён с сохранением истории',
      message: `Предыдущая редакция «${prevFile?.name || ''}» перенесена в архив файлов`,
    });
  };

  const handleDownloadFile = (file: NpaFile) => {
    if (file.dataUrl) {
      const a = document.createElement('a');
      a.href = file.dataUrl;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    // Fallback metadata/reference text when demo seed file has no binary dataUrl
    const infoText = [
      `Документ НПА: ${fullTitle || shortTitle}`,
      `Номер: ${number} от ${adoptedDate}`,
      `Издавший орган: ${issuingBody}`,
      `Файл: ${file.name} (${file.roleLabel || 'Редакция'})`,
      `Официальный источник: ${officialSourceUrl || 'не указан'}`,
    ].join('\n');
    const blob = new Blob([infoText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file.name}.info.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAddRelation = () => {
    if (!newRelTargetId) {
      addToast({ type: 'warning', title: 'Выберите связанный НПА из списка' });
      return;
    }
    const duplicate = relations.some(
      (r) => r.type === newRelType && r.targetNpaId === newRelTargetId
    );
    if (duplicate) {
      addToast({ type: 'warning', title: 'Такая связь уже добавлена' });
      return;
    }
    const rel: NpaRelation = {
      id: `npar-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      type: newRelType,
      targetNpaId: newRelTargetId,
      note: newRelNote.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setRelations((prev) => [rel, ...prev]);
    setNewRelNote('');
    setNewRelTargetId('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!number.trim() || !fullTitle.trim() || !shortTitle.trim()) {
      addToast({
        type: 'error',
        title: 'Заполните обязательные поля',
        message: 'Номер, полное наименование и краткое наименование обязательны',
      });
      return;
    }

    try {
      createOrUpdateNpa({
        id: initialDoc?.id,
        docType,
        number: number.trim(),
        adoptedDate,
        fullTitle: fullTitle.trim(),
        shortTitle: shortTitle.trim(),
        issuingBody: issuingBody.trim(),
        topic,
        effectiveDate,
        expiryDate: expiryDate || undefined,
        status,
        statusManualOverride,
        officialSourceUrl: officialSourceUrl.trim() || undefined,
        files,
        comment: comment.trim() || undefined,
        relations,
      });
      onClose();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка сохранения НПА', message: err.message });
    }
  };

  const statusBadge = STATUS_LABELS[effectiveStatusPreview];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-2 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-none sm:rounded-2xl shadow-2xl w-full max-w-6xl h-full sm:h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                {docType}
              </span>
              <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${statusBadge.badgeClass}`}>
                {statusBadge.label}
              </span>
              {number && (
                <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300">
                  № {number}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
              {isNew ? 'Новый нормативно-правовой акт (НПА)' : shortTitle || initialDoc?.shortTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="px-5 pt-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto bg-white dark:bg-slate-900">
          {[
            { id: 'main' as DialogTab, label: 'Основные сведения', icon: <FileText className="w-3.5 h-3.5" /> },
            {
              id: 'files' as DialogTab,
              label: `Файлы и редакции (${files.length})`,
              icon: <Upload className="w-3.5 h-3.5" />,
            },
            {
              id: 'relations' as DialogTab,
              label: `Связи и замены (${relations.length})`,
              icon: <GitBranch className="w-3.5 h-3.5" />,
            },
            {
              id: 'history' as DialogTab,
              label: `История (${initialDoc?.history?.length || 0})`,
              icon: <History className="w-3.5 h-3.5" />,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'main' && (
            <>
              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  Актуальность документа определяется датами вступления/утраты силы, связями замены или подтверждением уполномоченного пользователя — наличие прикреплённого файла не делает НПА действующим автоматически.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Тип документа *
                  </label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    disabled={!canEdit}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    {npaDictionaries.docTypes.map((dt) => (
                      <option key={dt} value={dt}>
                        {dt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Номер документа *
                  </label>
                  <input
                    type="text"
                    value={number}
                    onChange={(e) => setNumber(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Например: 116-ФЗ или 420"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Дата принятия
                  </label>
                  <input
                    type="date"
                    value={adoptedDate}
                    onChange={(e) => setAdoptedDate(e.target.value)}
                    disabled={!canEdit}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Краткое наименование (в интерфейсе) *
                  </label>
                  <input
                    type="text"
                    value={shortTitle}
                    onChange={(e) => setShortTitle(e.target.value)}
                    disabled={!canEdit}
                    placeholder="ФНП № 420 «Правила проведения ЭПБ»"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Тематическое направление
                  </label>
                  <select
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={!canEdit}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  >
                    {npaDictionaries.topics.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Полное официальное наименование *
                </label>
                <textarea
                  rows={2}
                  value={fullTitle}
                  onChange={(e) => setFullTitle(e.target.value)}
                  disabled={!canEdit}
                  placeholder="Официальное наименование нормативно-правового акта..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Издавший орган
                  </label>
                  <input
                    type="text"
                    value={issuingBody}
                    onChange={(e) => setIssuingBody(e.target.value)}
                    disabled={!canEdit}
                    placeholder="Ростехнадзор / Правительство РФ"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Официальный источник (URL)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={officialSourceUrl}
                      onChange={(e) => setOfficialSourceUrl(e.target.value)}
                      disabled={!canEdit}
                      placeholder="http://pravo.gov.ru/..."
                      className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                    {officialSourceUrl && (
                      <a
                        href={officialSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 inline-flex items-center"
                        title="Открыть официальный источник"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Период действия и статус (п. 2.5) */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Дата вступления в силу
                    </label>
                    <input
                      type="date"
                      value={effectiveDate}
                      onChange={(e) => setEffectiveDate(e.target.value)}
                      disabled={!canEdit}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Дата утраты силы
                    </label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      disabled={!canEdit}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Статус актуальности
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as NpaStatus)}
                      disabled={!canEdit}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                    >
                      <option value="active">Действует</option>
                      <option value="repealed">Утратил силу</option>
                      <option value="replaced">Заменён</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={statusManualOverride}
                      onChange={(e) => setStatusManualOverride(e.target.checked)}
                      disabled={!canEdit}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Ручная корректировка статуса уполномоченным пользователем (игнорировать авторасчёт по датам/замене)
                  </label>

                  {effectiveStatusPreview !== status && !statusManualOverride && (
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      Итоговый статус с учётом дат/замены: {STATUS_LABELS[effectiveStatusPreview].label}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Комментарий и особенности применения
                </label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={!canEdit}
                  placeholder="Примечания экспертов, область применения..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              {initialDoc && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <div>Автор записи: <span className="font-semibold text-slate-700 dark:text-slate-300">{initialDoc.authorName}</span></div>
                  <div>Создано: <span className="font-semibold text-slate-700 dark:text-slate-300">{new Date(initialDoc.createdAt).toLocaleString('ru-RU')}</span></div>
                  <div>Обновлено: <span className="font-semibold text-slate-700 dark:text-slate-300">{new Date(initialDoc.updatedAt).toLocaleString('ru-RU')}</span></div>
                </div>
              )}
            </>
          )}

          {activeTab === 'files' && (
            <div className="space-y-4">
              {canEdit && (
                <>
                  <input
                    ref={replaceInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={handleReplaceFile}
                  />
                  <FileDropZone
                    accept=".pdf,.doc,.docx"
                    allowedMimeTypes={[
                      'application/pdf',
                      'application/msword',
                      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    ]}
                    maxSizeBytes={15 * 1024 * 1024}
                    onFilesSelected={(selected) => {
                      if (selected[0]) handleAttachSelectedFile(selected[0]);
                    }}
                    onReject={(_, reason) =>
                      addToast({
                        type: 'error',
                        title: 'Ошибка валидации файла',
                        message: reason,
                      })
                    }
                    upload={
                      uploadState
                        ? {
                            ...uploadState,
                            icon: <FileText className="h-8 w-8 text-blue-500" />,
                          }
                        : null
                    }
                    onCancelUpload={handleCancelUpload}
                    title="Перетащите PDF, DOC или DOCX сюда или нажмите для выбора"
                    description="Допускается хранение основной редакции, приложений и дополнительных материалов. При обновлении предыдущий файл сохраняется в истории."
                    dropzoneClassName="border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20"
                    headerActions={
                      <select
                        value={pendingFileRole}
                        onChange={(e) => setPendingFileRole(e.target.value)}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                      >
                        {FILE_ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    }
                  />
                </>
              )}

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Действующие файлы ({activeFiles.length})
                </h4>
                {activeFiles.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 dark:border-slate-800 rounded-xl">
                    Файлы к карточке НПА ещё не прикреплены.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activeFiles.map((f) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                {f.name}
                              </span>
                              {f.roleLabel && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                                  {f.roleLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {formatFileSize(f.size)} • загружен {new Date(f.uploadedAt).toLocaleDateString('ru-RU')} ({f.uploadedBy})
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <PearlButton
                            variant="secondary"
                            size="xs"
                            icon={<Eye className="w-3.5 h-3.5" />}
                            onClick={() => setPreviewFile(f)}
                          >
                            Просмотр
                          </PearlButton>
                          <PearlButton
                            variant="secondary"
                            size="xs"
                            icon={<Download className="w-3.5 h-3.5" />}
                            onClick={() => handleDownloadFile(f)}
                          >
                            Скачать
                          </PearlButton>
                          {canEdit && (
                            <PearlButton
                              variant="amber"
                              size="xs"
                              icon={<RefreshCw className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setReplacingFileId(f.id);
                                replaceInputRef.current?.click();
                              }}
                              title="Загрузить новую редакцию файла (старая останется в архиве)"
                            >
                              Обновить редакцию
                            </PearlButton>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {archivedFiles.length > 0 && (
                <div className="pt-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5" />
                    Архивные редакции файлов ({archivedFiles.length})
                  </h4>
                  <div className="space-y-2">
                    {archivedFiles.map((f) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3 opacity-85"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                            {f.name} <span className="text-[10px] text-amber-600">(предыдущая редакция)</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatFileSize(f.size)} • загружен {new Date(f.uploadedAt).toLocaleDateString('ru-RU')}
                            {f.replacedAt ? ` • заменён ${new Date(f.replacedAt).toLocaleDateString('ru-RU')}` : ''}
                          </div>
                        </div>
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          icon={<Download className="w-3.5 h-3.5" />}
                          onClick={() => handleDownloadFile(f)}
                        >
                          Скачать архив
                        </PearlButton>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {previewFile && (
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      Предпросмотр: {previewFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(null)}
                      className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Закрыть предпросмотр
                    </button>
                  </div>
                  {previewFile.dataUrl && previewFile.name.toLowerCase().endsWith('.pdf') ? (
                    <iframe
                      src={previewFile.dataUrl}
                      title={previewFile.name}
                      className="w-full h-80 rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                    />
                  ) : (
                    <div className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">
                        {fullTitle || shortTitle}
                      </div>
                      <div>Файл: {previewFile.name} ({formatFileSize(previewFile.size)})</div>
                      <div>Назначение: {previewFile.roleLabel || 'Основная редакция'}</div>
                      <div className="pt-1 text-slate-500">
                        Встроенный предпросмотр поддерживается для загруженных PDF-файлов. Для форматов DOC/DOCX воспользуйтесь кнопкой «Скачать».
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'relations' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Старые редакции и заменённые документы сохраняются в справочнике и остаются доступными для просмотра по ссылкам ниже. Удаление старой редакции не используется для актуализации.
                </span>
              </div>

              {canEdit && (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/30 space-y-2.5">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Добавить связь с другим документом НПА
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={newRelType}
                      onChange={(e) => setNewRelType(e.target.value as NpaRelationType)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    >
                      {(Object.keys(RELATION_LABELS) as NpaRelationType[]).map((rt) => (
                        <option key={rt} value={rt}>
                          {RELATION_LABELS[rt]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newRelTargetId}
                      onChange={(e) => setNewRelTargetId(e.target.value)}
                      className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    >
                      <option value="">Выберите связанный НПА...</option>
                      {otherNpas.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.docType} № {d.number} — {d.shortTitle}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newRelNote}
                      onChange={(e) => setNewRelNote(e.target.value)}
                      placeholder="Примечание к связи (необязательно)..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                    />
                    <PearlButton
                      variant="primary"
                      size="xs"
                      icon={<Plus className="w-3.5 h-3.5" />}
                      onClick={handleAddRelation}
                    >
                      Связать
                    </PearlButton>
                  </div>
                </div>
              )}

              {relations.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 dark:border-slate-800 rounded-xl">
                  Связанные редакции или заменяющие документы пока не указаны.
                </div>
              ) : (
                <div className="space-y-2">
                  {relations.map((rel) => {
                    const target = npaDocuments.find((d) => d.id === rel.targetNpaId);
                    return (
                      <div
                        key={rel.id}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                              {RELATION_LABELS[rel.type]}
                            </span>
                            {target && (
                              <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${STATUS_LABELS[target.status].badgeClass}`}>
                                {STATUS_LABELS[target.status].label}
                              </span>
                            )}
                          </div>
                          {target ? (
                            <button
                              type="button"
                              onClick={() => onOpenRelatedNpa(target)}
                              className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline text-left block"
                            >
                              {target.docType} № {target.number} — {target.shortTitle}
                            </button>
                          ) : (
                            <div className="mt-1 text-xs text-slate-400">Документ не найден</div>
                          )}
                          {rel.note && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {rel.note}
                            </div>
                          )}
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setRelations((prev) => prev.filter((r) => r.id !== rel.id))}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg shrink-0"
                            title="Удалить связь"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-2">
              {(!initialDoc?.history || initialDoc.history.length === 0) ? (
                <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 dark:border-slate-800 rounded-xl">
                  Запись ещё не создана. История появится после сохранения карточки.
                </div>
              ) : (
                initialDoc.history.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-start justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {entry.details}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Пользователь: {entry.userName}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                      {new Date(entry.timestamp).toLocaleString('ru-RU')}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {canEdit
              ? 'Все изменения карточки и файлов фиксируются в журнале аудита.'
              : 'Режим просмотра: редактирование НПА ограничено правами вашей роли.'}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PearlButton variant="secondary" size="sm" onClick={onClose}>
              {canEdit ? 'Отмена' : 'Закрыть'}
            </PearlButton>
            {canEdit && (
              <PearlButton variant="primary" size="sm" onClick={handleSubmit}>
                {isNew ? 'Добавить НПА' : 'Сохранить изменения'}
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
