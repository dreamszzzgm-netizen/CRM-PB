import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  EmailTemplate,
  EmailTemplateAttachment,
  EmailTemplateCategory,
  EmailTemplateVersion,
} from '../../types';
import {
  EMAIL_PLACEHOLDERS,
  EMAIL_TEMPLATE_ACCEPTED_EXTENSIONS,
  EMAIL_TEMPLATE_ATTACHMENT_MAX_SIZE,
  EMAIL_TEMPLATE_CATEGORY_BADGE,
  EMAIL_TEMPLATE_CATEGORY_LABELS,
  buildEmailTemplateContext,
  buildEmlDraft,
  cloneTemplateAttachments,
  formatAttachmentSize,
  getEmailTemplateVersionDiff,
  getEmailTemplateVersions,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
} from '../../lib/email-templates';
import {
  DOCUMENT_LIBRARY_CATEGORY_LABELS,
  countEmailTemplateTotalAttachments,
  getLibraryFileFormat,
  resolveEmailTemplateAttachments,
} from '../../lib/document-library';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PearlButton } from '../ui/pearl-button';
import { FileDropZone } from '../ui/file-drop-zone';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import {
  Mail,
  Plus,
  Search,
  Copy,
  Trash2,
  Save,
  RotateCcw,
  Eye,
  Edit3,
  Sparkles,
  Check,
  Lock,
  Paperclip,
  FileText,
  Download,
  FolderOpen,
  History,
  GitCompare,
  Clock,
  User as UserIcon,
} from 'lucide-react';

interface TemplateDraft {
  id?: string;
  name: string;
  category: EmailTemplateCategory;
  description: string;
  subject: string;
  body: string;
  attachments: EmailTemplateAttachment[];
  libraryDocumentIds: string[];
  isDefault?: boolean;
}

const EMPTY_DRAFT: TemplateDraft = {
  name: '',
  category: 'general',
  description: '',
  subject: '',
  body: '',
  attachments: [],
  libraryDocumentIds: [],
  isDefault: false,
};

function toDraft(tpl: EmailTemplate): TemplateDraft {
  return {
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    description: tpl.description || '',
    subject: tpl.subject,
    body: tpl.body,
    attachments: cloneTemplateAttachments(tpl.attachments),
    libraryDocumentIds: [...(tpl.libraryDocumentIds || [])],
    isDefault: tpl.isDefault,
  };
}

function readFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

interface EmailTemplatesManagerProps {
  onOpenDocumentLibrary?: () => void;
}

export const EmailTemplatesManager: React.FC<EmailTemplatesManagerProps> = ({
  onOpenDocumentLibrary,
}) => {
  const {
    emailTemplates,
    documentLibrary,
    expertises,
    organizations,
    hazardObjects,
    orgContacts,
    tasks,
    documents,
    currentUser,
    addToast,
    createOrUpdateEmailTemplate,
    restoreEmailTemplateVersion,
    deleteEmailTemplate,
    resetEmailTemplates,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(
    () => emailTemplates[0]?.id || null
  );
  const [draft, setDraft] = useState<TemplateDraft>(() =>
    emailTemplates[0] ? toDraft(emailTemplates[0]) : EMPTY_DRAFT
  );
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [rightMode, setRightMode] = useState<'edit' | 'preview' | 'history'>('edit');
  const [versionComment, setVersionComment] = useState('');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [historyCompareMode, setHistoryCompareMode] = useState<'snapshot' | 'diff'>('snapshot');
  const [restoreTarget, setRestoreTarget] = useState<EmailTemplateVersion | null>(null);
  const [tokenStyle, setTokenStyle] = useState<'double_ru' | 'single_en'>('single_en');
  const [activeField, setActiveField] = useState<'subject' | 'body'>('body');
  const [variableSearch, setVariableSearch] = useState('');
  const [previewExpId, setPreviewExpId] = useState<string>(
    () => expertises[0]?.id || ''
  );
  const [copiedPreview, setCopiedPreview] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EmailTemplate | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const subjectInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeFieldRef = useRef<'subject' | 'body'>('body');
  const selectionRef = useRef<{
    subject: { start: number; end: number } | null;
    body: { start: number; end: number } | null;
  }>({ subject: null, body: null });

  const syncFieldSelection = (
    field: 'subject' | 'body',
    el: HTMLInputElement | HTMLTextAreaElement | null
  ) => {
    if (!el) return;
    const start =
      typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
    const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    selectionRef.current[field] = { start, end };
  };

  const libraryMultiSelectOptions = useMemo<MultiSelectOption[]>(
    () =>
      documentLibrary.map((doc) => ({
        value: doc.id,
        label: doc.name,
        badge: getLibraryFileFormat(doc.fileName, doc.fileType),
        description: `${DOCUMENT_LIBRARY_CATEGORY_LABELS[doc.category]} · ${doc.fileName} (${formatAttachmentSize(doc.fileSize)})`,
      })),
    [documentLibrary]
  );

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return emailTemplates.filter((tpl) => {
      if (categoryFilter !== 'all' && tpl.category !== categoryFilter) return false;
      if (!q) return true;
      return `${tpl.name} ${tpl.description || ''} ${tpl.subject} ${tpl.body}`
        .toLowerCase()
        .includes(q);
    });
  }, [emailTemplates, search, categoryFilter]);

  useEffect(() => {
    if (isCreatingNew) return;
    if (emailTemplates.length === 0) {
      setSelectedId(null);
      setDraft(EMPTY_DRAFT);
      return;
    }
    const active = emailTemplates.find((t) => t.id === selectedId);
    if (active) {
      setDraft(toDraft(active));
    } else {
      setSelectedId(emailTemplates[0].id);
      setDraft(toDraft(emailTemplates[0]));
    }
  }, [emailTemplates, selectedId, isCreatingNew]);

  useEffect(() => {
    if (!previewExpId && expertises.length > 0) {
      setPreviewExpId(expertises[0].id);
    }
  }, [expertises, previewExpId]);

  const activeTemplate = useMemo(
    () =>
      !isCreatingNew && selectedId
        ? emailTemplates.find((t) => t.id === selectedId) || null
        : null,
    [emailTemplates, selectedId, isCreatingNew]
  );

  const templateVersions = useMemo(
    () => (activeTemplate ? getEmailTemplateVersions(activeTemplate) : []),
    [activeTemplate]
  );

  const inspectedVersion = useMemo(
    () =>
      templateVersions.find((v) => v.id === selectedVersionId) ||
      templateVersions[0] ||
      null,
    [templateVersions, selectedVersionId]
  );

  const versionDiff = useMemo(
    () =>
      activeTemplate && inspectedVersion
        ? getEmailTemplateVersionDiff(inspectedVersion, activeTemplate)
        : null,
    [activeTemplate, inspectedVersion]
  );

  const handleSelectTemplate = (tpl: EmailTemplate) => {
    selectionRef.current = { subject: null, body: null };
    setIsCreatingNew(false);
    setSelectedId(tpl.id);
    setDraft(toDraft(tpl));
    setSelectedVersionId(null);
    setVersionComment('');
  };

  const handleStartNew = () => {
    if (isReadOnly) return;
    selectionRef.current = { subject: null, body: null };
    setIsCreatingNew(true);
    setSelectedId(null);
    setSelectedVersionId(null);
    setVersionComment('');
    setRightMode('edit');
    setDraft({
      ...EMPTY_DRAFT,
      subject: '{{наименование_эпб}} ({{организация}})',
      body: 'Здравствуйте, {{имя_клиента}}!\n\n\n\nС уважением,\n{{менеджер}}\n{{email_менеджера}}',
    });
  };

  const handleDuplicate = (tpl: EmailTemplate) => {
    if (isReadOnly) return;
    try {
      const saved = createOrUpdateEmailTemplate({
        name: `${tpl.name} (копия)`,
        category: tpl.category,
        description: tpl.description,
        subject: tpl.subject,
        body: tpl.body,
        attachments: cloneTemplateAttachments(tpl.attachments),
        libraryDocumentIds: [...(tpl.libraryDocumentIds || [])],
        isDefault: false,
      });
      setIsCreatingNew(false);
      setSelectedId(saved.id);
      setDraft(toDraft(saved));
      setRightMode('edit');
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Не удалось дублировать шаблон',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handleAttachTemplateFiles = async (files: File[]) => {
    if (isReadOnly || files.length === 0) return;
    const nowIso = new Date().toISOString();
    const added: EmailTemplateAttachment[] = [];

    for (const file of files) {
      if (file.size > EMAIL_TEMPLATE_ATTACHMENT_MAX_SIZE) {
        addToast({
          type: 'error',
          title: `Файл «${file.name}» слишком большой`,
          message: `Максимальный размер типового файла для шаблона — ${formatAttachmentSize(
            EMAIL_TEMPLATE_ATTACHMENT_MAX_SIZE
          )}`,
        });
        continue;
      }

      const dataUrl = await readFileAsDataUrl(file);
      if (!dataUrl) {
        addToast({
          type: 'error',
          title: `Не удалось прочитать файл «${file.name}»`,
        });
        continue;
      }

      added.push({
        id: `tpl-att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        dataUrl,
        uploadedAt: nowIso,
        uploadedBy: currentUser.fullName,
      });
    }

    if (added.length > 0) {
      setDraft((prev) => ({
        ...prev,
        attachments: [...prev.attachments, ...added],
      }));
      addToast({
        type: 'success',
        title:
          added.length === 1
            ? `Файл «${added[0].name}» добавлен в черновик шаблона`
            : `Добавлено файлов: ${added.length}`,
        message: 'Не забудьте нажать «Сохранить изменения»',
      });
    }
  };

  const handleRemoveAttachment = (attId: string) => {
    if (isReadOnly) return;
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== attId),
    }));
  };

  const handleDownloadAttachment = (att: EmailTemplateAttachment) => {
    if (!att.dataUrl) {
      addToast({
        type: 'warning',
        title: 'Содержимое файла недоступно',
        message: 'Загрузите файл заново для предпросмотра и вложения в письма',
      });
      return;
    }
    const a = document.createElement('a');
    a.href = att.dataUrl;
    a.download = att.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!draft.name.trim()) {
      addToast({ type: 'error', title: 'Укажите название шаблона' });
      return;
    }
    if (!draft.subject.trim()) {
      addToast({ type: 'error', title: 'Укажите тему письма' });
      return;
    }
    if (!draft.body.trim()) {
      addToast({ type: 'error', title: 'Заполните текст письма' });
      return;
    }

    try {
      const saved = createOrUpdateEmailTemplate({
        id: isCreatingNew ? undefined : draft.id,
        name: draft.name,
        category: draft.category,
        description: draft.description,
        subject: draft.subject,
        body: draft.body,
        attachments: cloneTemplateAttachments(draft.attachments),
        libraryDocumentIds: [...draft.libraryDocumentIds],
        isDefault: isCreatingNew ? false : draft.isDefault,
        versionComment: versionComment.trim() || undefined,
      });
      setIsCreatingNew(false);
      setSelectedId(saved.id);
      setDraft(toDraft(saved));
      setVersionComment('');
      setSelectedVersionId(null);
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Ошибка сохранения шаблона',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const handleInsertPlaceholder = (token: string) => {
    if (isReadOnly) return;
    const targetField = activeFieldRef.current;
    const el =
      targetField === 'subject' ? subjectInputRef.current : bodyTextareaRef.current;

    const fallbackText = targetField === 'subject' ? draft.subject : draft.body;
    const liveLength = el ? el.value.length : fallbackText.length;

    let start: number;
    let end: number;

    if (el && document.activeElement === el && typeof el.selectionStart === 'number') {
      start = el.selectionStart;
      end = el.selectionEnd ?? start;
    } else if (selectionRef.current[targetField]) {
      start = Math.min(selectionRef.current[targetField]!.start, liveLength);
      end = Math.min(selectionRef.current[targetField]!.end, liveLength);
    } else {
      start = liveLength;
      end = liveLength;
    }

    const safeStart = Math.max(0, Math.min(start, end));
    const safeEnd = Math.max(safeStart, Math.min(end, liveLength));
    const nextCursorPos = safeStart + token.length;

    selectionRef.current[targetField] = {
      start: nextCursorPos,
      end: nextCursorPos,
    };

    setDraft((prev) => {
      const currentText = targetField === 'subject' ? prev.subject : prev.body;
      const clampedStart = Math.min(safeStart, currentText.length);
      const clampedEnd = Math.min(safeEnd, currentText.length);
      const nextText =
        currentText.slice(0, clampedStart) + token + currentText.slice(clampedEnd);
      return targetField === 'subject'
        ? { ...prev, subject: nextText }
        : { ...prev, body: nextText };
    });

    if (el) {
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(nextCursorPos, nextCursorPos);
      });
    }
  };

  const previewExpertise = useMemo(
    () => expertises.find((e) => e.id === previewExpId) || expertises[0],
    [expertises, previewExpId]
  );

  const previewInspection = useMemo(() => {
    const org = previewExpertise
      ? organizations.find((o) => o.id === previewExpertise.organizationId)
      : organizations[0];
    const opo = previewExpertise?.hazardObjectId
      ? hazardObjects.find((h) => h.id === previewExpertise.hazardObjectId)
      : undefined;
    const contact = org
      ? orgContacts.find((c) => c.organizationId === org.id)
      : undefined;
    const ctx = buildEmailTemplateContext({
      expertise: previewExpertise,
      organization: org,
      opo,
      contact,
      manager: currentUser,
      tasks,
      documents,
    });
    return {
      rendered: renderEmailTemplate({ subject: draft.subject, body: draft.body }, ctx),
      placeholders: inspectTemplatePlaceholders(
        { subject: draft.subject, body: draft.body },
        ctx
      ),
    };
  }, [
    previewExpertise,
    organizations,
    hazardObjects,
    orgContacts,
    currentUser,
    tasks,
    documents,
    draft.subject,
    draft.body,
  ]);
  const previewRendered = previewInspection.rendered;

  const handleCopyPreview = async () => {
    const text = `Тема: ${previewRendered.subject}\n\n${previewRendered.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPreview(true);
      addToast({ type: 'success', title: 'Предпросмотр письма скопирован' });
      setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      addToast({ type: 'error', title: 'Не удалось скопировать текст' });
    }
  };

  const handleDownloadPreviewEml = () => {
    const resolvedAtts = resolveEmailTemplateAttachments(
      {
        attachments: draft.attachments,
        libraryDocumentIds: draft.libraryDocumentIds,
      },
      documentLibrary
    );
    const eml = buildEmlDraft({
      from: currentUser.email,
      subject: previewRendered.subject,
      body: previewRendered.body,
      attachments: resolvedAtts,
    });
    const blob = new Blob([eml], { type: 'message/rfc822;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (draft.name || 'email-draft')
      .replace(/[^\p{L}\p{N}_-]+/gu, '_')
      .slice(0, 60);
    a.href = url;
    a.download = `${safeName || 'email-draft'}.eml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    addToast({
      type: 'success',
      title: 'Черновик .eml сформирован',
      message:
        resolvedAtts.length > 0
          ? `Включено вложений: ${resolvedAtts.length}`
          : undefined,
    });
  };

  return (
    <div className="space-y-4">
      {/* Compact Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#15324B] dark:text-slate-100">
          <Mail className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
          <span className="font-semibold">
            Управление шаблонами e-mail ({emailTemplates.length})
          </span>
          <span className="hidden md:inline text-[#345064] dark:text-slate-400">
            · Переменные <code className="text-[#0358A1] dark:text-sky-400">{'{organization_name}'}</code>,{' '}
            <code className="text-[#0358A1] dark:text-sky-400">{'{date}'}</code> и вложения из библиотеки документов
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isReadOnly && (
            <>
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => setIsResetConfirmOpen(true)}
                icon={<RotateCcw className="w-3.5 h-3.5" />}
              >
                Сбросить шаблоны
              </PearlButton>
              <PearlButton
                variant="primary"
                size="sm"
                onClick={handleStartNew}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Новый шаблон
              </PearlButton>
            </>
          )}
        </div>
      </div>

      {isReadOnly && (
        <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-4 py-2.5 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-200">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Режим наблюдателя: доступно только чтение и предпросмотр шаблонов e-mail. Редактирование доступно администратору и оператору.
          </span>
        </div>
      )}

      {/* Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Template List */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="p-3 border-b border-[#DFE6ED] dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                Библиотека шаблонов ({filteredTemplates.length})
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#345064]/70" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Поиск шаблона..."
                  className="w-full h-8 pl-8 pr-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-8 px-2 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
              >
                <option value="all">Все категории</option>
                {(
                  Object.keys(EMAIL_TEMPLATE_CATEGORY_LABELS) as EmailTemplateCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {EMAIL_TEMPLATE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800 max-h-[620px] overflow-y-auto">
            {filteredTemplates.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#345064] dark:text-slate-400 space-y-2">
                <Mail className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
                <div>Шаблоны e-mail не найдены</div>
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const isSelected = !isCreatingNew && selectedId === tpl.id;
                const badgeCls =
                  EMAIL_TEMPLATE_CATEGORY_BADGE[tpl.category] ||
                  EMAIL_TEMPLATE_CATEGORY_BADGE.general;
                return (
                  <div
                    key={tpl.id}
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#E8EFF3]/70 dark:bg-blue-950/30 border-l-4 border-l-[#0358A1]'
                        : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badgeCls}`}
                          >
                            {EMAIL_TEMPLATE_CATEGORY_LABELS[tpl.category]}
                          </span>
                          {tpl.isDefault && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              Базовый
                            </span>
                          )}
                          <span
                            title="Текущая версия шаблона"
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300 border border-[#DFE6ED] dark:border-slate-700"
                          >
                            v{tpl.version || 1}
                          </span>
                          {(() => {
                            const totalAtt = countEmailTemplateTotalAttachments(
                              tpl,
                              documentLibrary
                            );
                            return totalAtt > 0 ? (
                              <span
                                title={`Прикреплённых типовых файлов: ${totalAtt}`}
                                className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 border border-blue-200 dark:border-blue-800"
                              >
                                <Paperclip className="w-2.5 h-2.5" />
                                <span>{totalAtt}</span>
                              </span>
                            ) : null;
                          })()}
                        </div>
                        <div className="font-semibold text-[13px] text-[#15324B] dark:text-slate-100 line-clamp-1">
                          {tpl.name}
                        </div>
                        {tpl.description && (
                          <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5 line-clamp-2">
                            {tpl.description}
                          </div>
                        )}
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                          Тема: {tpl.subject}
                        </div>
                      </div>

                      {!isReadOnly && (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleDuplicate(tpl)}
                            title="Дублировать шаблон"
                            className="p-1.5 rounded hover:bg-white dark:hover:bg-slate-700 text-[#345064] dark:text-slate-300 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tpl)}
                            title="Удалить шаблон"
                            className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Editor / Preview */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="p-3.5 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA]/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-[#15324B] dark:text-slate-100">
                {isCreatingNew
                  ? 'Новый шаблон e-mail'
                  : draft.id
                  ? 'Настройка шаблона письма'
                  : 'Выберите шаблон или создайте новый'}
              </span>
              {!isCreatingNew && activeTemplate && (
                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 border border-[#DFE6ED] dark:border-slate-700">
                  v{activeTemplate.version || 1}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setRightMode('edit')}
                className={`h-7 px-2.5 rounded flex items-center gap-1.5 font-medium cursor-pointer transition-colors ${
                  rightMode === 'edit'
                    ? 'bg-[#0358A1] text-white'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Редактор</span>
              </button>
              <button
                type="button"
                onClick={() => setRightMode('preview')}
                className={`h-7 px-2.5 rounded flex items-center gap-1.5 font-medium cursor-pointer transition-colors ${
                  rightMode === 'preview'
                    ? 'bg-[#0358A1] text-white'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Предпросмотр</span>
              </button>
              {!isCreatingNew && activeTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVersionId(null);
                    setRightMode('history');
                  }}
                  className={`h-7 px-2.5 rounded flex items-center gap-1.5 font-medium cursor-pointer transition-colors ${
                    rightMode === 'history'
                      ? 'bg-[#0358A1] text-white'
                      : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>История ({templateVersions.length})</span>
                </button>
              )}
            </div>
          </div>

          {rightMode === 'edit' ? (
            <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12">
              <div className="xl:col-span-8 p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    Название шаблона *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isReadOnly}
                    value={draft.name}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Например: Запрос исходных документов для ЭПБ"
                    className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    Сценарий / категория
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={draft.category}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        category: e.target.value as EmailTemplateCategory,
                      }))
                    }
                    className="w-full h-9 px-2.5 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                  >
                    {(
                      Object.keys(
                        EMAIL_TEMPLATE_CATEGORY_LABELS
                      ) as EmailTemplateCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {EMAIL_TEMPLATE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Краткое пояснение для менеджеров
                </label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Когда использовать этот шаблон..."
                  className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Тема письма *
                </label>
                <input
                  ref={subjectInputRef}
                  type="text"
                  required
                  disabled={isReadOnly}
                  value={draft.subject}
                  onFocus={(e) => {
                    activeFieldRef.current = 'subject';
                    setActiveField('subject');
                    syncFieldSelection('subject', e.currentTarget);
                  }}
                  onClick={(e) => syncFieldSelection('subject', e.currentTarget)}
                  onKeyUp={(e) => syncFieldSelection('subject', e.currentTarget)}
                  onSelect={(e) => syncFieldSelection('subject', e.currentTarget)}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    syncFieldSelection('subject', e.currentTarget);
                    setDraft((prev) => ({ ...prev, subject: value }));
                  }}
                  placeholder="Тема письма с переменными, например: Письмо для {organization_name} от {date}"
                  className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Текст письма *
                </label>
                <textarea
                  ref={bodyTextareaRef}
                  rows={12}
                  required
                  disabled={isReadOnly}
                  value={draft.body}
                  onFocus={(e) => {
                    activeFieldRef.current = 'body';
                    setActiveField('body');
                    syncFieldSelection('body', e.currentTarget);
                  }}
                  onClick={(e) => syncFieldSelection('body', e.currentTarget)}
                  onKeyUp={(e) => syncFieldSelection('body', e.currentTarget)}
                  onSelect={(e) => syncFieldSelection('body', e.currentTarget)}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    syncFieldSelection('body', e.currentTarget);
                    setDraft((prev) => ({ ...prev, body: value }));
                  }}
                  placeholder="Текст типового письма клиенту..."
                  className="w-full p-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] leading-relaxed text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              {/* Standard Template Attachments (Library + Direct Upload) */}
              <div className="p-3.5 bg-[#F5F7FA]/80 dark:bg-slate-800/40 border border-[#DFE6ED] dark:border-slate-700 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#0358A1]" />
                      <span>
                        Типовые вложения к шаблону (
                        {
                          resolveEmailTemplateAttachments(
                            {
                              attachments: draft.attachments,
                              libraryDocumentIds: draft.libraryDocumentIds,
                            },
                            documentLibrary
                          ).length
                        }
                        )
                      </span>
                    </div>
                    <p className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                      Выберите файлы из «Библиотеки документов» (DOCX, PDF) или загрузите локальные файлы — они автоматически добавятся в черновик письма.
                    </p>
                  </div>
                </div>

                {/* Picker from Document Library via MultiSelect */}
                <div className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-[#0358A1]" />
                      <span>Файлы из библиотеки документов ({documentLibrary.length})</span>
                    </div>
                    {onOpenDocumentLibrary && (
                      <button
                        type="button"
                        onClick={onOpenDocumentLibrary}
                        className="text-[11px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        Открыть библиотеку документов →
                      </button>
                    )}
                  </div>

                  {documentLibrary.length === 0 ? (
                    <div className="text-[11px] text-[#345064] dark:text-slate-400">
                      Библиотека документов пока пуста. Загрузите типовые DOCX и PDF файлы во вкладке «Библиотека документов», чтобы привязывать их к рассылкам без дублирования.
                    </div>
                  ) : (
                    <MultiSelect
                      ariaLabel="Файлы из библиотеки документов"
                      options={libraryMultiSelectOptions}
                      value={draft.libraryDocumentIds}
                      onChange={(nextIds) =>
                        setDraft((prev) => ({
                          ...prev,
                          libraryDocumentIds: nextIds,
                        }))
                      }
                      disabled={isReadOnly}
                      placeholder="Выберите файлы (DOCX, PDF) из библиотеки для вложения..."
                      searchPlaceholder="Поиск документа по названию или категории..."
                      emptyText="Документы не найдены"
                    />
                  )}
                </div>

                {/* Selected / attached files list */}
                {(() => {
                  const resolvedList = resolveEmailTemplateAttachments(
                    {
                      attachments: draft.attachments,
                      libraryDocumentIds: draft.libraryDocumentIds,
                    },
                    documentLibrary
                  );
                  if (resolvedList.length === 0) return null;
                  return (
                    <div className="space-y-1.5">
                      {resolvedList.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-medium text-[#15324B] dark:text-slate-100 truncate">
                                  {att.name}
                                </span>
                                <span
                                  className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                                    att.source === 'library'
                                      ? 'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800'
                                      : 'bg-[#F5F7FA] text-[#345064] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                                  }`}
                                >
                                  {att.source === 'library' ? 'из библиотеки' : 'файл шаблона'}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-[#345064] dark:text-slate-400">
                                {formatAttachmentSize(att.size)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {att.dataUrl && (
                              <button
                                type="button"
                                onClick={() => handleDownloadAttachment(att)}
                                title="Скачать файл"
                                className="p-1.5 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 text-[#0358A1] dark:text-sky-300 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (att.libraryDocumentId) {
                                    setDraft((prev) => ({
                                      ...prev,
                                      libraryDocumentIds: prev.libraryDocumentIds.filter(
                                        (id) => id !== att.libraryDocumentId
                                      ),
                                    }));
                                  } else {
                                    handleRemoveAttachment(att.id);
                                  }
                                }}
                                title="Убрать файл из шаблона"
                                className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {!isReadOnly && (
                  <FileDropZone
                    multiple
                    maxSizeBytes={EMAIL_TEMPLATE_ATTACHMENT_MAX_SIZE}
                    accept={EMAIL_TEMPLATE_ACCEPTED_EXTENSIONS}
                    onFilesSelected={handleAttachTemplateFiles}
                    onReject={(_rejected, reason) =>
                      addToast({
                        type: 'error',
                        title: 'Файл не добавлен',
                        message: reason,
                      })
                    }
                    title="Или перетащите индивидуальные файлы для этого шаблона"
                    description="PDF, DOCX, XLSX, ZIP · до 2 МБ на файл"
                    dropzoneClassName="p-3 bg-white dark:bg-slate-900"
                  />
                )}
              </div>

              {!isReadOnly && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-[#DFE6ED] dark:border-slate-800">
                  <div className="flex-1 flex items-center gap-2">
                    {isCreatingNew && emailTemplates.length > 0 && (
                      <PearlButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setIsCreatingNew(false);
                          handleSelectTemplate(emailTemplates[0]);
                        }}
                      >
                        Отмена
                      </PearlButton>
                    )}
                    <input
                      type="text"
                      value={versionComment}
                      onChange={(e) => setVersionComment(e.target.value)}
                      placeholder="Комментарий к версии (необязательно)..."
                      className="w-full h-8 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                    />
                  </div>
                  <PearlButton
                    type="submit"
                    variant="primary"
                    size="sm"
                    icon={<Save className="w-3.5 h-3.5" />}
                  >
                    {isCreatingNew ? 'Создать шаблон' : 'Сохранить изменения'}
                  </PearlButton>
                </div>
              )}
              </div>

              {/* Right Sidebar: Dynamic Variables */}
              <aside
                aria-label="Доступные переменные шаблона"
                className="xl:col-span-4 border-t xl:border-t-0 xl:border-l border-[#DFE6ED] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/60 p-3.5 space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
                      <span>Переменные</span>
                    </span>
                    <span className="text-[10.5px] text-[#345064] dark:text-slate-400">
                      Вставка в:{' '}
                      <strong className="text-[#0358A1] dark:text-sky-300">
                        {activeField === 'subject' ? 'Тема' : 'Текст'}
                      </strong>
                    </span>
                  </div>

                  <div className="inline-flex w-full items-center rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[10.5px]">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setTokenStyle('single_en')}
                      className={`flex-1 px-2 py-1 rounded font-mono text-center transition-colors cursor-pointer ${
                        tokenStyle === 'single_en'
                          ? 'bg-[#0358A1] text-white'
                          : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                      }`}
                    >
                      {'{organization_name}'}
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setTokenStyle('double_ru')}
                      className={`flex-1 px-2 py-1 rounded font-mono text-center transition-colors cursor-pointer ${
                        tokenStyle === 'double_ru'
                          ? 'bg-[#0358A1] text-white'
                          : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                      }`}
                    >
                      {'{{организация}}'}
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#345064]/70 pointer-events-none" />
                    <input
                      type="text"
                      value={variableSearch}
                      onChange={(e) => setVariableSearch(e.target.value)}
                      placeholder="Поиск переменной..."
                      className="w-full h-8 pl-8 pr-2.5 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[11.5px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                    />
                  </div>
                </div>

                <div className="space-y-3 xl:max-h-[680px] xl:overflow-y-auto pr-0.5">
                  {(
                    [
                      'Клиент и договор',
                      'Экспертиза и ОПО',
                      'Менеджер и дата',
                    ] as const
                  ).map((group) => {
                    const q = variableSearch.trim().toLowerCase();
                    const items = EMAIL_PLACEHOLDERS.filter((ph) => {
                      if (ph.group !== group) return false;
                      if (!q) return true;
                      const singleToken = `{${
                        ph.key === 'org_name'
                          ? 'organization_name'
                          : ph.key === 'current_date'
                            ? 'date'
                            : ph.key
                      }}`;
                      return `${ph.label} ${singleToken} ${ph.token}`
                        .toLowerCase()
                        .includes(q);
                    });
                    if (items.length === 0) return null;

                    return (
                      <div key={group} className="space-y-1.5">
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                          {group}
                        </div>
                        <div className="space-y-1">
                          {items.map((ph) => {
                            const insertToken =
                              tokenStyle === 'single_en'
                                ? `{${
                                    ph.key === 'org_name'
                                      ? 'organization_name'
                                      : ph.key === 'current_date'
                                        ? 'date'
                                        : ph.key
                                  }}`
                                : ph.token;
                            return (
                              <button
                                key={ph.key}
                                type="button"
                                disabled={isReadOnly}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleInsertPlaceholder(insertToken)}
                                title={`Вставить ${insertToken} в ${
                                  activeField === 'subject' ? 'тему письма' : 'текст письма'
                                }`}
                                className="w-full text-left px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 hover:border-[#0358A1] hover:bg-[#E8EFF3]/40 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed group"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11.5px] font-medium text-[#15324B] dark:text-slate-200 truncate">
                                    {ph.label}
                                  </span>
                                  <Plus className="w-3 h-3 text-[#345064]/60 group-hover:text-[#0358A1] shrink-0" />
                                </div>
                                <code className="block text-[10.5px] font-mono text-[#0358A1] dark:text-sky-400 truncate mt-0.5">
                                  {insertToken}
                                </code>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>
            </form>
          ) : rightMode === 'preview' ? (
            <div className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    Проверить подстановку на экспертизе CRM
                  </label>
                  <select
                    value={previewExpertise?.id || ''}
                    onChange={(e) => setPreviewExpId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                  >
                    {expertises.length === 0 ? (
                      <option value="">Нет экспертиз в базе CRM</option>
                    ) : (
                      expertises.map((exp) => {
                        const org = organizations.find(
                          (o) => o.id === exp.organizationId
                        );
                        return (
                          <option key={exp.id} value={exp.id}>
                            {exp.conclusionNumber || 'б/н'} — {exp.name} (
                            {org?.name || exp.applicantName || 'Без организации'})
                          </option>
                        );
                      })
                    )}
                  </select>
                </div>

                <div className="pt-5 flex items-center gap-2">
                  <PearlButton
                    variant="secondary"
                    size="sm"
                    onClick={handleCopyPreview}
                    icon={
                      copiedPreview ? (
                        <Check className="w-3.5 h-3.5 text-[#159B72]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    {copiedPreview ? 'Скопировано' : 'Копировать письмо'}
                  </PearlButton>
                  <PearlButton
                    variant="primary"
                    size="sm"
                    onClick={handleDownloadPreviewEml}
                    icon={<Download className="w-3.5 h-3.5" />}
                  >
                    Скачать .eml
                  </PearlButton>
                </div>
              </div>

              <div className="border border-[#DFE6ED] dark:border-slate-700 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-700 text-xs">
                  <span className="text-[#345064] dark:text-slate-400">Тема: </span>
                  <span className="font-semibold text-[#15324B] dark:text-slate-100">
                    {previewRendered.subject || '—'}
                  </span>
                </div>
                <div className="p-4 bg-white dark:bg-slate-900 text-[13px] leading-relaxed text-[#15324B] dark:text-slate-100 whitespace-pre-wrap min-h-[260px]">
                  {previewRendered.body || '—'}
                </div>
              </div>

              {(() => {
                const previewAtts = resolveEmailTemplateAttachments(
                  {
                    attachments: draft.attachments,
                    libraryDocumentIds: draft.libraryDocumentIds,
                  },
                  documentLibrary
                );
                if (previewAtts.length === 0) return null;
                return (
                  <div className="p-3 bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 rounded-lg space-y-2">
                    <div className="text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-[#0358A1]" />
                      <span>
                        Типовые вложения, которые добавятся в черновик ({previewAtts.length})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {previewAtts.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => handleDownloadAttachment(att)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11.5px] text-[#15324B] dark:text-slate-200 hover:border-[#0358A1] cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#0358A1]" />
                          <span className="font-medium truncate max-w-[220px]">
                            {att.name}
                          </span>
                          <span className="text-[10.5px] text-[#345064] dark:text-slate-400">
                            ({formatAttachmentSize(att.size)})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {previewInspection.placeholders.length > 0 && (
                <div className="p-3 bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 rounded-lg space-y-2">
                  <div className="text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200">
                    Подставленные плейсхолдеры ({previewInspection.placeholders.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {previewInspection.placeholders.map((item) => (
                      <span
                        key={item.tokenKey}
                        className={`text-[11px] px-2 py-0.5 rounded border ${
                          !item.isKnownCrmField
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                            : item.needsInput
                            ? 'bg-slate-100 text-[#345064] border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                        }`}
                      >
                        <code>{item.token}</code> →{' '}
                        <strong>
                          {item.isKnownCrmField
                            ? item.value || '—'
                            : 'заполняется в черновике'}
                        </strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 min-h-[420px]">
              {/* Version Timeline */}
              <div className="xl:col-span-5 border-b xl:border-b-0 xl:border-r border-[#DFE6ED] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900/50 divide-y divide-[#DFE6ED] dark:divide-slate-800 max-h-[680px] overflow-y-auto">
                <div className="px-3.5 py-2.5 bg-white dark:bg-slate-900 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#15324B] dark:text-slate-200">
                    Версии шаблона ({templateVersions.length})
                  </span>
                  <span className="text-[11px] text-[#345064] dark:text-slate-400">
                    Новые сверху
                  </span>
                </div>

                {templateVersions.map((ver, index) => {
                  const isCurrent = index === 0;
                  const isActiveInspection = inspectedVersion?.id === ver.id;
                  return (
                    <button
                      key={ver.id}
                      type="button"
                      onClick={() => setSelectedVersionId(ver.id)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isActiveInspection
                          ? 'bg-[#E8EFF3]/80 dark:bg-blue-950/35 border-l-4 border-l-[#0358A1]'
                          : 'hover:bg-white dark:hover:bg-slate-800/60 border-l-4 border-l-transparent'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-mono font-semibold text-[#0358A1] dark:text-sky-300">
                            v{ver.version}
                          </span>
                          {isCurrent && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                              Текущая
                            </span>
                          )}
                          {ver.restoredFromVersion !== undefined && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800">
                              из v{ver.restoredFromVersion}
                            </span>
                          )}
                        </div>
                        <span className="text-[10.5px] text-[#345064] dark:text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {new Date(ver.savedAt).toLocaleString('ru-RU', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </span>
                      </div>

                      <div className="text-xs font-medium text-[#15324B] dark:text-slate-100 mt-1 line-clamp-1">
                        {ver.name}
                      </div>

                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#345064] dark:text-slate-400">
                        <UserIcon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{ver.savedBy}</span>
                      </div>

                      {ver.comment && (
                        <div className="mt-1.5 text-[11px] text-[#345064] dark:text-slate-300 bg-white dark:bg-slate-800/80 border border-[#DFE6ED] dark:border-slate-700 rounded px-2 py-1">
                          {ver.comment}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Selected Version Inspector */}
              <div className="xl:col-span-7 p-4 space-y-4 max-h-[680px] overflow-y-auto">
                {inspectedVersion && activeTemplate ? (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#DFE6ED] dark:border-slate-800">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                            Версия v{inspectedVersion.version}
                          </span>
                          <span
                            className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded border ${
                              EMAIL_TEMPLATE_CATEGORY_BADGE[inspectedVersion.category] ||
                              EMAIL_TEMPLATE_CATEGORY_BADGE.general
                            }`}
                          >
                            {EMAIL_TEMPLATE_CATEGORY_LABELS[inspectedVersion.category]}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-1">
                          Сохранил: <strong className="text-[#15324B] dark:text-slate-200">{inspectedVersion.savedBy}</strong> ·{' '}
                          {new Date(inspectedVersion.savedAt).toLocaleString('ru-RU', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setHistoryCompareMode('snapshot')}
                            className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                              historyCompareMode === 'snapshot'
                                ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs'
                                : 'text-[#345064] dark:text-slate-400'
                            }`}
                          >
                            Содержимое
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryCompareMode('diff')}
                            className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors inline-flex items-center gap-1 ${
                              historyCompareMode === 'diff'
                                ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs'
                                : 'text-[#345064] dark:text-slate-400'
                            }`}
                          >
                            <GitCompare className="w-3 h-3" />
                            <span>Сравнение</span>
                          </button>
                        </div>

                        {!isReadOnly &&
                          (inspectedVersion.version !== (activeTemplate.version || 1) ||
                            versionDiff?.hasAnyChange) && (
                            <PearlButton
                              type="button"
                              variant="primary"
                              size="sm"
                              onClick={() => setRestoreTarget(inspectedVersion)}
                              icon={<RotateCcw className="w-3.5 h-3.5" />}
                            >
                              Восстановить v{inspectedVersion.version}
                            </PearlButton>
                          )}
                      </div>
                    </div>

                    {versionDiff && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {!versionDiff.hasAnyChange ? (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                            Совпадает с текущей активной версией (v{activeTemplate.version || 1})
                          </span>
                        ) : (
                          <>
                            <span className="text-[#345064] dark:text-slate-400 font-medium">
                              Отличия от текущей (v{activeTemplate.version || 1}):
                            </span>
                            {versionDiff.nameChanged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Название
                              </span>
                            )}
                            {versionDiff.categoryChanged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Категория
                              </span>
                            )}
                            {versionDiff.descriptionChanged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Описание
                              </span>
                            )}
                            {versionDiff.subjectChanged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Тема
                              </span>
                            )}
                            {versionDiff.bodyChanged && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Текст письма
                              </span>
                            )}
                            {(versionDiff.attachmentsChanged || versionDiff.libraryDocsChanged) && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
                                Вложения
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {historyCompareMode === 'snapshot' ? (
                      <div className="space-y-3">
                        <div className="border border-[#DFE6ED] dark:border-slate-700 rounded-lg overflow-hidden">
                          <div className="px-3.5 py-2 bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-700 text-xs space-y-1">
                            <div>
                              <span className="text-[#345064] dark:text-slate-400">Название: </span>
                              <span className="font-semibold text-[#15324B] dark:text-slate-100">
                                {inspectedVersion.name}
                              </span>
                            </div>
                            {inspectedVersion.description && (
                              <div>
                                <span className="text-[#345064] dark:text-slate-400">Описание: </span>
                                <span className="text-[#15324B] dark:text-slate-200">
                                  {inspectedVersion.description}
                                </span>
                              </div>
                            )}
                            <div>
                              <span className="text-[#345064] dark:text-slate-400">Тема: </span>
                              <span className="font-mono text-[#0358A1] dark:text-sky-300">
                                {inspectedVersion.subject}
                              </span>
                            </div>
                          </div>
                          <div className="p-3.5 bg-white dark:bg-slate-900 text-[12.5px] leading-relaxed text-[#15324B] dark:text-slate-100 whitespace-pre-wrap font-mono">
                            {inspectedVersion.body}
                          </div>
                        </div>

                        {(() => {
                          const verAtts = resolveEmailTemplateAttachments(
                            {
                              attachments: inspectedVersion.attachments,
                              libraryDocumentIds: inspectedVersion.libraryDocumentIds,
                            },
                            documentLibrary
                          );
                          if (verAtts.length === 0) return null;
                          return (
                            <div className="p-3 bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 rounded-lg space-y-1.5">
                              <div className="text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                                <Paperclip className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>Вложения в этой версии ({verAtts.length})</span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {verAtts.map((att) => (
                                  <span
                                    key={att.id}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px] text-[#15324B] dark:text-slate-200"
                                  >
                                    <FileText className="w-3 h-3 text-[#0358A1]" />
                                    <span className="truncate max-w-[180px]">{att.name}</span>
                                    <span className="text-[10px] text-[#345064] dark:text-slate-400">
                                      ({formatAttachmentSize(att.size)})
                                    </span>
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="border border-[#DFE6ED] dark:border-slate-700 rounded-lg overflow-hidden">
                            <div className="px-3 py-2 bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-700 text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200">
                              Выбранная версия (v{inspectedVersion.version})
                            </div>
                            <div className="p-3 space-y-2 text-xs">
                              <div>
                                <div className="text-[10.5px] font-semibold text-[#345064] dark:text-slate-400">
                                  Тема
                                </div>
                                <div className="font-mono text-[#15324B] dark:text-slate-100 mt-0.5 break-words">
                                  {inspectedVersion.subject}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10.5px] font-semibold text-[#345064] dark:text-slate-400">
                                  Текст
                                </div>
                                <div className="font-mono text-[11.5px] leading-relaxed text-[#15324B] dark:text-slate-100 whitespace-pre-wrap mt-0.5">
                                  {inspectedVersion.body}
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="border border-[#DFE6ED] dark:border-slate-700 rounded-lg overflow-hidden">
                            <div className="px-3 py-2 bg-emerald-50/70 dark:bg-emerald-950/30 border-b border-[#DFE6ED] dark:border-slate-700 text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200">
                              Текущая версия (v{activeTemplate.version || 1})
                            </div>
                            <div className="p-3 space-y-2 text-xs">
                              <div>
                                <div className="text-[10.5px] font-semibold text-[#345064] dark:text-slate-400">
                                  Тема
                                </div>
                                <div className="font-mono text-[#15324B] dark:text-slate-100 mt-0.5 break-words">
                                  {activeTemplate.subject}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10.5px] font-semibold text-[#345064] dark:text-slate-400">
                                  Текст
                                </div>
                                <div className="font-mono text-[11.5px] leading-relaxed text-[#15324B] dark:text-slate-100 whitespace-pre-wrap mt-0.5">
                                  {activeTemplate.body}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="py-12 text-center text-xs text-[#345064] dark:text-slate-400">
                    Выберите шаблон из списка слева для просмотра истории его версий.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Удалить шаблон e-mail?"
        message={`Шаблон «${deleteTarget?.name || ''}» будет удалён из библиотеки. Вы сможете восстановить типовые шаблоны позже кнопкой сброса.`}
        confirmText="Удалить"
        isDestructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteEmailTemplate(deleteTarget.id);
            if (selectedId === deleteTarget.id) {
              setSelectedId(null);
            }
          }
          setDeleteTarget(null);
        }}
      />

      {/* Reset Confirm Dialog */}
      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        title="Восстановить типовые шаблоны e-mail?"
        message="Текущий список шаблонов будет заменён на 5 базовых шаблонов для работы с экспертизами ПБ."
        confirmText="Восстановить"
        onCancel={() => setIsResetConfirmOpen(false)}
        onConfirm={() => {
          resetEmailTemplates();
          setIsCreatingNew(false);
          setSelectedId(null);
          setSelectedVersionId(null);
          setRightMode('edit');
          setIsResetConfirmOpen(false);
        }}
      />

      {/* Restore Version Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(restoreTarget && activeTemplate)}
        title={`Восстановить версию v${restoreTarget?.version || ''}?`}
        message={`Содержимое шаблона «${activeTemplate?.name || ''}» будет возвращено к версии v${
          restoreTarget?.version || ''
        }. Будет создана новая версия v${
          (activeTemplate?.version || 1) + 1
        }, а текущая версия сохранится в истории.`}
        confirmText="Восстановить версию"
        onCancel={() => setRestoreTarget(null)}
        onConfirm={() => {
          if (restoreTarget && activeTemplate) {
            try {
              const restored = restoreEmailTemplateVersion(
                activeTemplate.id,
                restoreTarget.id
              );
              setDraft(toDraft(restored));
              setSelectedVersionId(null);
              setRightMode('edit');
            } catch (error) {
              addToast({
                type: 'error',
                title: 'Не удалось восстановить версию',
                message: error instanceof Error ? error.message : String(error),
              });
            }
          }
          setRestoreTarget(null);
        }}
      />
    </div>
  );
};
