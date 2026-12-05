import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { DocumentLibraryItem, EmailTemplateAttachment, Expertise } from '../../types';
import {
  EMAIL_DRAFT_EXTRA_ATTACHMENT_MAX_SIZE,
  EMAIL_TEMPLATE_ACCEPTED_EXTENSIONS,
  EMAIL_TEMPLATE_CATEGORY_BADGE,
  EMAIL_TEMPLATE_CATEGORY_LABELS,
  buildEmailTemplateContext,
  buildEmlDraft,
  formatAttachmentSize,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
  buildMailtoHref,
} from '../../lib/email-templates';
import {
  DOCUMENT_LIBRARY_CATEGORY_LABELS,
  countEmailTemplateTotalAttachments,
  getLibraryFileFormat,
  libraryItemToAttachment,
  resolveEmailTemplateAttachments,
} from '../../lib/document-library';
import { MultiSelect, type MultiSelectOption } from '@/components/ui/multi-select';
import { PearlButton } from '../ui/pearl-button';
import {
  Mail,
  X,
  Copy,
  Check,
  Send,
  Building2,
  UserCheck,
  RotateCcw,
  AlertCircle,
  Sparkles,
  Paperclip,
  FileText,
  Download,
  Plus,
  Trash2,
  FileDown,
  FolderOpen,
} from 'lucide-react';

interface ExpertiseEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialExpertise?: Expertise | null;
  initialOrganizationId?: string | null;
}

interface RecipientOption {
  id: string;
  label: string;
  email: string;
  contactId?: string;
}

interface DraftAttachmentItem extends EmailTemplateAttachment {
  source: 'library' | 'template' | 'custom';
  libraryDocumentId?: string;
}

function readDraftFileAsDataUrl(file: File): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });
}

export const ExpertiseEmailModal: React.FC<ExpertiseEmailModalProps> = ({
  isOpen,
  onClose,
  initialExpertise,
  initialOrganizationId,
}) => {
  const {
    expertises,
    organizations,
    hazardObjects,
    orgContacts,
    tasks,
    documents,
    emailTemplates,
    documentLibrary,
    currentUser,
    addToast,
    logEmailCompose,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const [selectedExpId, setSelectedExpId] = useState<string>('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [recipientEmail, setRecipientEmail] = useState<string>('');
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [subject, setSubject] = useState<string>('');
  const [body, setBody] = useState<string>('');
  const [draftAttachments, setDraftAttachments] = useState<DraftAttachmentItem[]>([]);
  const [isLibraryPickerOpen, setIsLibraryPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedExpertise = useMemo(
    () => expertises.find((e) => e.id === selectedExpId) || null,
    [expertises, selectedExpId]
  );

  const selectedOrg = useMemo(
    () =>
      selectedExpertise
        ? organizations.find((o) => o.id === selectedExpertise.organizationId)
        : initialOrganizationId
        ? organizations.find((o) => o.id === initialOrganizationId)
        : undefined,
    [organizations, selectedExpertise, initialOrganizationId]
  );

  const hasComposeTarget = Boolean(selectedExpertise || selectedOrg);

  const selectedOpo = useMemo(
    () =>
      selectedExpertise?.hazardObjectId
        ? hazardObjects.find((h) => h.id === selectedExpertise.hazardObjectId)
        : undefined,
    [hazardObjects, selectedExpertise]
  );

  const orgContactList = useMemo(
    () =>
      selectedOrg
        ? orgContacts.filter((c) => c.organizationId === selectedOrg.id)
        : [],
    [orgContacts, selectedOrg]
  );

  const recipientOptions = useMemo<RecipientOption[]>(() => {
    const opts: RecipientOption[] = [];
    const seenEmails = new Set<string>();

    orgContactList.forEach((contact) => {
      const email = contact.email?.trim();
      if (email && !seenEmails.has(email.toLowerCase())) {
        seenEmails.add(email.toLowerCase());
        opts.push({
          id: `contact-${contact.id}`,
          label: `${contact.fullName}${contact.position ? ` (${contact.position})` : ''}`,
          email,
          contactId: contact.id,
        });
      }
    });

    if (selectedOrg?.email?.trim()) {
      const orgMail = selectedOrg.email.trim();
      if (!seenEmails.has(orgMail.toLowerCase())) {
        seenEmails.add(orgMail.toLowerCase());
        opts.push({
          id: `org-${selectedOrg.id}`,
          label: `Общий e-mail организации (${selectedOrg.name})`,
          email: orgMail,
        });
      }
    }

    return opts;
  }, [orgContactList, selectedOrg]);

  const selectedTemplate = useMemo(
    () =>
      emailTemplates.find((t) => t.id === selectedTemplateId) ||
      emailTemplates[0] ||
      null,
    [emailTemplates, selectedTemplateId]
  );

  const libraryMultiSelectOptions = useMemo<MultiSelectOption[]>(
    () =>
      documentLibrary.map((libDoc) => {
        const fmt = getLibraryFileFormat(libDoc.fileName, libDoc.fileType);
        return {
          value: libDoc.id,
          label: libDoc.name,
          badge: fmt,
          badgeClassName:
            fmt === 'PDF'
              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
              : 'bg-blue-100 text-[#0358A1] dark:bg-blue-950 dark:text-sky-300',
          description: `${DOCUMENT_LIBRARY_CATEGORY_LABELS[libDoc.category]} · ${libDoc.fileName} (${formatAttachmentSize(libDoc.fileSize)})`,
        };
      }),
    [documentLibrary]
  );

  const selectedLibraryDocIds = useMemo(
    () =>
      draftAttachments
        .map((att) => att.libraryDocumentId)
        .filter((id): id is string => Boolean(id)),
    [draftAttachments]
  );

  const handleLibraryDocIdsChange = (nextIds: string[]) => {
    const nextSet = new Set(nextIds);
    const libMap = new Map<string, DocumentLibraryItem>(
      documentLibrary.map((d) => [d.id, d] as const)
    );

    setDraftAttachments((prev) => {
      const nonLibrary = prev.filter((att) => att.source !== 'library');
      const existingLibById = new Map<string, DraftAttachmentItem>(
        prev
          .filter((att) => att.source === 'library' && att.libraryDocumentId)
          .map((att) => [att.libraryDocumentId!, att] as const)
      );

      const nextLibraryAttachments: DraftAttachmentItem[] = [];
      for (const libId of nextIds) {
        if (!nextSet.has(libId)) continue;
        const existing = existingLibById.get(libId);
        if (existing) {
          nextLibraryAttachments.push(existing);
          continue;
        }
        const libDoc = libMap.get(libId);
        if (libDoc) {
          nextLibraryAttachments.push({
            ...libraryItemToAttachment(libDoc),
            source: 'library',
          });
        }
      }

      return [...nextLibraryAttachments, ...nonLibrary];
    });
  };

  // Initialize state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const orgExp = initialOrganizationId
      ? expertises.find((e) => e.organizationId === initialOrganizationId)
      : undefined;
    const expId =
      initialExpertise?.id ||
      orgExp?.id ||
      (initialOrganizationId ? '' : expertises[0]?.id || '');
    setSelectedExpId(expId);

    const firstTemplate = emailTemplates[0] || null;
    setSelectedTemplateId(firstTemplate?.id || '');
    setDraftAttachments(
      resolveEmailTemplateAttachments(firstTemplate, documentLibrary)
    );
    setIsLibraryPickerOpen(false);
    setCustomValues({});
    setCopied(false);
  }, [isOpen, initialExpertise, initialOrganizationId, expertises, emailTemplates, documentLibrary]);

  // Reset custom overrides when switching template or expertise
  useEffect(() => {
    if (!isOpen) return;
    setCustomValues({});
  }, [isOpen, selectedExpId, selectedTemplateId]);

  // Auto-pick primary recipient when expertise/org changes
  useEffect(() => {
    if (!isOpen) return;
    if (recipientOptions.length > 0) {
      setRecipientEmail(recipientOptions[0].email);
      setSelectedContactId(recipientOptions[0].contactId || '');
    } else {
      setRecipientEmail('');
      setSelectedContactId('');
    }
  }, [isOpen, selectedExpId, recipientOptions]);

  const activeContact = useMemo(
    () =>
      orgContactList.find((c) => c.id === selectedContactId) ||
      orgContactList[0],
    [orgContactList, selectedContactId]
  );

  const renderContext = useMemo(
    () =>
      buildEmailTemplateContext({
        expertise: selectedExpertise || undefined,
        organization: selectedOrg,
        opo: selectedOpo,
        contact: activeContact,
        manager: currentUser,
        tasks,
        documents,
      }),
    [
      selectedExpertise,
      selectedOrg,
      selectedOpo,
      activeContact,
      currentUser,
      tasks,
      documents,
    ]
  );

  const inspectedPlaceholders = useMemo(() => {
    if (!selectedTemplate) return [];
    return inspectTemplatePlaceholders(
      selectedTemplate,
      renderContext,
      customValues
    );
  }, [selectedTemplate, renderContext, customValues]);

  // Re-render subject & body whenever template, context, or custom overrides change
  useEffect(() => {
    if (!isOpen || !selectedTemplate) return;
    const rendered = renderEmailTemplate(
      selectedTemplate,
      renderContext,
      customValues
    );
    setSubject(rendered.subject);
    setBody(rendered.body);
  }, [isOpen, selectedTemplate, renderContext, customValues]);

  if (!isOpen) return null;

  const handleSelectTemplate = (nextTemplateId: string) => {
    setSelectedTemplateId(nextTemplateId);
    const nextTpl =
      emailTemplates.find((t) => t.id === nextTemplateId) ||
      emailTemplates[0] ||
      null;
    const templateAtts = resolveEmailTemplateAttachments(nextTpl, documentLibrary);
    setDraftAttachments((prev) => [
      ...templateAtts,
      ...prev.filter((att) => att.source === 'custom'),
    ]);
  };

  const handleResetToTemplate = () => {
    if (!selectedTemplate) return;
    setCustomValues({});
    const rendered = renderEmailTemplate(selectedTemplate, renderContext);
    setSubject(rendered.subject);
    setBody(rendered.body);
    setDraftAttachments(
      resolveEmailTemplateAttachments(selectedTemplate, documentLibrary)
    );
  };

  const handleAddExtraFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = Array.from(e.target.files || []);
    e.target.value = '';
    if (isReadOnly || files.length === 0) return;

    const nowIso = new Date().toISOString();
    const added: DraftAttachmentItem[] = [];

    for (const file of files) {
      if (file.size > EMAIL_DRAFT_EXTRA_ATTACHMENT_MAX_SIZE) {
        addToast({
          type: 'error',
          title: `Файл «${file.name}» слишком большой`,
          message: `Максимальный размер вложения для черновика — ${formatAttachmentSize(
            EMAIL_DRAFT_EXTRA_ATTACHMENT_MAX_SIZE
          )}`,
        });
        continue;
      }
      const dataUrl = await readDraftFileAsDataUrl(file);
      if (!dataUrl) {
        addToast({
          type: 'error',
          title: `Не удалось прочитать файл «${file.name}»`,
        });
        continue;
      }
      added.push({
        id: `draft-att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        type: file.type || 'application/octet-stream',
        dataUrl,
        uploadedAt: nowIso,
        uploadedBy: currentUser.fullName,
        source: 'custom',
      });
    }

    if (added.length > 0) {
      setDraftAttachments((prev) => [...prev, ...added]);
    }
  };

  const handleRemoveDraftAttachment = (attId: string) => {
    if (isReadOnly) return;
    setDraftAttachments((prev) => prev.filter((a) => a.id !== attId));
  };

  const handleDownloadSingleAttachment = (att: DraftAttachmentItem) => {
    if (!att.dataUrl) {
      addToast({
        type: 'warning',
        title: 'Содержимое файла недоступно',
        message: 'Загрузите файл заново в настройках шаблона',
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

  const handleDownloadEmlDraft = () => {
    if (!hasComposeTarget || !selectedTemplate) return;
    const eml = buildEmlDraft({
      to: recipientEmail,
      from: currentUser.email,
      subject,
      body,
      attachments: draftAttachments,
    });
    const blob = new Blob([eml], { type: 'message/rfc822;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const baseName = (
      selectedExpertise?.conclusionNumber ||
      selectedExpertise?.name ||
      selectedOrg?.name ||
      'Черновик_письма'
    )
      .replace(/[\\/:*?"<>|]+/g, '_')
      .slice(0, 60);

    const a = document.createElement('a');
    a.href = url;
    a.download = `Черновик_${baseName}.eml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: recipientEmail.trim() || undefined,
      expertiseId: selectedExpertise?.id || selectedOrg?.id || '',
      expertiseLabel:
        selectedExpertise?.conclusionNumber ||
        selectedExpertise?.name ||
        selectedOrg?.name ||
        'Организация',
      deliveryMethod: 'eml',
      attachmentsCount: draftAttachments.length,
    });

    addToast({
      type: 'success',
      title:
        draftAttachments.length > 0
          ? `Черновик .eml с вложениями (${draftAttachments.length}) скачан`
          : 'Черновик .eml скачан',
      message:
        'Откройте файл в почтовом клиенте — получатель, тема, текст и вложения уже добавлены',
    });
  };

  const handleCopyFullEmail = async () => {
    const content = `Кому: ${recipientEmail || '—'}\nТема: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (hasComposeTarget && selectedTemplate) {
        logEmailCompose({
          templateName: selectedTemplate.name,
          recipientEmail: recipientEmail.trim() || undefined,
          expertiseId: selectedExpertise?.id || selectedOrg?.id || '',
          expertiseLabel:
            selectedExpertise?.conclusionNumber ||
            selectedExpertise?.name ||
            selectedOrg?.name ||
            'Организация',
          deliveryMethod: 'clipboard',
          attachmentsCount: draftAttachments.length,
        });
      }
      addToast({
        type: 'success',
        title: 'Письмо скопировано в буфер обмена',
        message: 'Вставьте готовый текст в почтовый клиент',
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      addToast({
        type: 'error',
        title: 'Не удалось скопировать письмо',
      });
    }
  };

  const handleOpenMailto = () => {
    if (!hasComposeTarget || !selectedTemplate) return;
    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: recipientEmail.trim() || undefined,
      expertiseId: selectedExpertise?.id || selectedOrg?.id || '',
      expertiseLabel:
        selectedExpertise?.conclusionNumber ||
        selectedExpertise?.name ||
        selectedOrg?.name ||
        'Организация',
      deliveryMethod: 'mailto',
      attachmentsCount: draftAttachments.length,
    });
    addToast({
      type: 'info',
      title: 'Открытие почтового клиента',
      message:
        draftAttachments.length > 0
          ? 'Вложения не передаются через mailto: — используйте «Скачать черновик (.eml)» или приложите файлы вручную'
          : recipientEmail.trim()
          ? `Получатель: ${recipientEmail.trim()}`
          : 'Укажите получателя в почтовом клиенте',
    });
  };

  const mailtoHref = buildMailtoHref({
    to: recipientEmail,
    subject,
    body,
  });

  const badgeCls = selectedTemplate
    ? EMAIL_TEMPLATE_CATEGORY_BADGE[selectedTemplate.category] ||
      EMAIL_TEMPLATE_CATEGORY_BADGE.general
    : EMAIL_TEMPLATE_CATEGORY_BADGE.general;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Отправка письма клиенту по экспертизе"
    >
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3 bg-[#F5F7FA] dark:bg-slate-800/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 flex items-center justify-center shrink-0">
              <Mail className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                Быстрый ответ клиенту по экспертизе ПБ
              </h2>
              <p className="text-xs text-[#345064] dark:text-slate-400 truncate">
                Автозаполнение реквизитов из карточки экспертизы и библиотеки e-mail шаблонов
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {!hasComposeTarget && expertises.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#345064] dark:text-slate-400">
              В CRM пока нет экспертиз или выбранной организации для формирования письма.
            </div>
          ) : (
            <>
              {isReadOnly && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    В режиме наблюдателя доступен просмотр и копирование сформированного текста без отправки.
                  </span>
                </div>
              )}

              {/* Expertise & Template selection */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    {initialOrganizationId ? 'Основание / Экспертиза ПБ' : 'Экспертиза ПБ'}
                  </label>
                  <select
                    value={selectedExpId}
                    onChange={(e) => setSelectedExpId(e.target.value)}
                    disabled={Boolean(initialExpertise)}
                    className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-75"
                  >
                    {initialOrganizationId && (
                      <option value="">
                        Общее письмо организации ({selectedOrg?.name || 'клиент'})
                      </option>
                    )}
                    {(initialOrganizationId
                      ? expertises.filter((exp) => exp.organizationId === initialOrganizationId)
                      : expertises
                    ).map((exp) => {
                      const org = organizations.find(
                        (o) => o.id === exp.organizationId
                      );
                      return (
                        <option key={exp.id} value={exp.id}>
                          {exp.conclusionNumber || 'б/н'} — {exp.name} (
                          {org?.name || exp.applicantName || 'Без организации'})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    Шаблон e-mail письма
                  </label>
                  <select
                    value={selectedTemplate?.id || ''}
                    onChange={(e) => handleSelectTemplate(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                  >
                    {emailTemplates.map((tpl) => {
                      const attCount = countEmailTemplateTotalAttachments(
                        tpl,
                        documentLibrary
                      );
                      return (
                        <option key={tpl.id} value={tpl.id}>
                          [{EMAIL_TEMPLATE_CATEGORY_LABELS[tpl.category]}] {tpl.name}
                          {attCount > 0 ? ` · ${attCount} влож.` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {/* Multiselect for attaching files from Document Library to the draft */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="email-draft-library-multiselect"
                    className="block text-xs font-semibold text-[#345064] dark:text-slate-300"
                  >
                    Файлы из библиотеки документов для черновика (DOCX, PDF)
                  </label>
                  {selectedTemplate && (selectedTemplate.libraryDocumentIds?.length || 0) > 0 && (
                    <span className="text-[11px] text-[#0358A1] dark:text-sky-300 font-medium">
                      По умолчанию из шаблона: {selectedTemplate.libraryDocumentIds?.length}
                    </span>
                  )}
                </div>
                <MultiSelect
                  id="email-draft-library-multiselect"
                  ariaLabel="Файлы из библиотеки документов для черновика"
                  options={libraryMultiSelectOptions}
                  value={selectedLibraryDocIds}
                  onChange={handleLibraryDocIdsChange}
                  disabled={isReadOnly}
                  placeholder={
                    documentLibrary.length === 0
                      ? 'Библиотека документов пуста (добавьте файлы в Настройках)...'
                      : 'Выберите типовые файлы (DOCX, PDF) для прикрепления к черновику...'
                  }
                  searchPlaceholder="Поиск файла в библиотеке..."
                  emptyText="В библиотеке пока нет загруженных файлов (добавьте DOCX/PDF в Настройках)"
                  maxVisibleBadges={3}
                />
              </div>

              {/* Selected template info */}
              {selectedTemplate && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${badgeCls}`}
                    >
                      {EMAIL_TEMPLATE_CATEGORY_LABELS[selectedTemplate.category]}
                    </span>
                    <span className="text-[#345064] dark:text-slate-300 truncate">
                      {selectedTemplate.description || selectedTemplate.name}
                    </span>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleResetToTemplate}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0358A1] dark:text-sky-300 hover:underline cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Перезаполнить из шаблона</span>
                    </button>
                  )}
                </div>
              )}

              {/* Recipient block */}
              <div className="p-3.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#0358A1]" />
                    <span>
                      Клиент:{' '}
                      {selectedOrg?.name ||
                        selectedExpertise?.applicantName ||
                        'Организация не указана'}
                    </span>
                  </span>
                  {selectedOrg?.inn && (
                    <span className="font-mono text-[11px] text-[#345064] dark:text-slate-400">
                      ИНН {selectedOrg.inn}
                    </span>
                  )}
                </div>

                {recipientOptions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {recipientOptions.map((opt) => {
                      const active =
                        recipientEmail.trim().toLowerCase() ===
                        opt.email.toLowerCase();
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setRecipientEmail(opt.email);
                            setSelectedContactId(opt.contactId || '');
                          }}
                          className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0358A1] text-white border-[#0358A1]'
                              : 'bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-200 border-[#DFE6ED] dark:border-slate-700 hover:border-[#0358A1]'
                          }`}
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>{opt.label}:</span>
                          <span className="font-mono">{opt.email}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                    E-mail получателя
                  </label>
                  <input
                    type="email"
                    disabled={isReadOnly}
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="client@company.ru"
                    className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Dynamic placeholders auto-fill & overrides */}
              {inspectedPlaceholders.length > 0 && (
                <div className="p-3 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#0358A1]" />
                      <span>Автоподстановка данных из CRM ({inspectedPlaceholders.length})</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {inspectedPlaceholders.map((item) => (
                      <span
                        key={item.tokenKey}
                        className={`text-[11px] px-2 py-0.5 rounded border ${
                          !item.isKnownCrmField && !customValues[item.tokenKey]
                            ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                            : item.needsInput
                            ? 'bg-white text-[#345064] border-[#DFE6ED] dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                        }`}
                      >
                        <span className="font-medium">{item.label}:</span>{' '}
                        <span className="font-semibold">
                          {item.value || 'не заполнено'}
                        </span>
                      </span>
                    ))}
                  </div>

                  {!isReadOnly &&
                    inspectedPlaceholders.some((p) => p.needsInput || Boolean(customValues[p.tokenKey])) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#DFE6ED] dark:border-slate-700">
                        {inspectedPlaceholders
                          .filter((p) => p.needsInput || Boolean(customValues[p.tokenKey]))
                          .map((item) => (
                            <div key={`input-${item.tokenKey}`}>
                              <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-300 mb-0.5">
                                {item.label}{' '}
                                <code className="text-[10px] text-[#0358A1] dark:text-sky-400">
                                  {item.token}
                                </code>
                              </label>
                              <input
                                type="text"
                                value={customValues[item.tokenKey] ?? ''}
                                onChange={(e) =>
                                  setCustomValues((prev) => ({
                                    ...prev,
                                    [item.tokenKey]: e.target.value,
                                  }))
                                }
                                placeholder={
                                  item.value && item.value !== '—'
                                    ? item.value
                                    : `Введите значение для ${item.label.toLowerCase()}...`
                                }
                                className="w-full h-8 px-2.5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                              />
                            </div>
                          ))}
                      </div>
                    )}
                </div>
              )}

              {/* Subject & Body */}
              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Тема письма
                </label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] font-medium text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Текст письма (можно скорректировать перед отправкой)
                </label>
                <textarea
                  rows={10}
                  disabled={isReadOnly}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full p-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] leading-relaxed text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              {/* Draft Attachments */}
              <div className="p-3.5 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#15324B] dark:text-slate-200">
                    <Paperclip className="w-3.5 h-3.5 text-[#0358A1]" />
                    <span>Вложения к черновику ({draftAttachments.length})</span>
                    {draftAttachments.some(
                      (a) => a.source === 'template' || a.source === 'library'
                    ) && (
                      <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                        Добавлены из шаблона
                      </span>
                    )}
                  </div>

                  {!isReadOnly && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {documentLibrary.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsLibraryPickerOpen((prev) => !prev)}
                          className={`inline-flex items-center gap-1 text-[11.5px] font-medium px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                            isLibraryPickerOpen
                              ? 'bg-[#0358A1] text-white border-[#0358A1]'
                              : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#0358A1] dark:text-sky-300 hover:border-[#0358A1]'
                          }`}
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          <span>Из библиотеки</span>
                        </button>
                      )}
                      <input
                        ref={extraFileInputRef}
                        type="file"
                        multiple
                        accept={EMAIL_TEMPLATE_ACCEPTED_EXTENSIONS}
                        onChange={handleAddExtraFiles}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => extraFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#0358A1] dark:text-sky-300 hover:border-[#0358A1] cursor-pointer transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Прикрепить файл</span>
                      </button>
                    </div>
                  )}
                </div>

                {isLibraryPickerOpen && documentLibrary.length > 0 && !isReadOnly && (
                  <div className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#15324B] dark:text-slate-200">
                      <span>Выберите документы из библиотеки (DOCX, PDF):</span>
                      <button
                        type="button"
                        onClick={() => setIsLibraryPickerOpen(false)}
                        className="text-[#345064] hover:text-[#15324B] dark:text-slate-400 cursor-pointer"
                      >
                        Свернуть
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                      {documentLibrary.map((libDoc) => {
                        const alreadyAdded = draftAttachments.some(
                          (a) => a.libraryDocumentId === libDoc.id
                        );
                        const fmt = getLibraryFileFormat(libDoc.fileName, libDoc.fileType);
                        return (
                          <button
                            key={libDoc.id}
                            type="button"
                            disabled={alreadyAdded}
                            onClick={() => {
                              if (alreadyAdded) return;
                              setDraftAttachments((prev) => [
                                ...prev,
                                {
                                  ...libraryItemToAttachment(libDoc),
                                  source: 'library',
                                },
                              ]);
                            }}
                            className={`text-left p-2 rounded border text-xs transition-colors ${
                              alreadyAdded
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 opacity-75 cursor-default'
                                : 'bg-[#F5F7FA] dark:bg-slate-800/50 border-[#DFE6ED] dark:border-slate-700 hover:border-[#0358A1] cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-medium text-[#15324B] dark:text-slate-100 truncate">
                                [{fmt}] {libDoc.name}
                              </span>
                              <span className="text-[10px] font-semibold text-[#0358A1] dark:text-sky-300 shrink-0">
                                {alreadyAdded ? 'Добавлен' : '+ Добавить'}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#345064] dark:text-slate-400 truncate mt-0.5">
                              {libDoc.fileName} · {formatAttachmentSize(libDoc.fileSize)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {draftAttachments.length === 0 ? (
                  <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
                    К выбранному шаблону не прикреплены типовые файлы. При необходимости добавьте документы из библиотеки, прикрепите файл вручную или настройте вложения в «Настройки → Шаблоны e-mail».
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {draftAttachments.map((att) => (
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
                                  {att.source === 'library'
                                    ? 'из библиотеки'
                                    : att.source === 'template'
                                    ? 'из шаблона'
                                    : 'вручную'}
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
                                onClick={() => handleDownloadSingleAttachment(att)}
                                title="Скачать отдельный файл"
                                className="p-1.5 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 text-[#0358A1] dark:text-sky-300 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDraftAttachment(att.id)}
                                title="Убрать вложение из этого черновика"
                                className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <p className="text-[11px] text-[#345064] dark:text-slate-400">
                      Чтобы открыть письмо в почтовом клиенте вместе с прикреплёнными файлами, нажмите <strong>«Скачать черновик (.eml)»</strong> (стандартная ссылка <code>mailto:</code> браузера передаёт только текст).
                    </p>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex flex-wrap items-center justify-between gap-2">
          <PearlButton variant="secondary" size="sm" onClick={onClose}>
            Закрыть
          </PearlButton>

          <div className="flex flex-wrap items-center gap-2">
            <PearlButton
              variant="secondary"
              size="sm"
              disabled={!hasComposeTarget}
              onClick={handleCopyFullEmail}
              icon={
                copied ? (
                  <Check className="w-3.5 h-3.5 text-[#0E7354]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )
              }
            >
              {copied ? 'Скопировано' : 'Копировать письмо'}
            </PearlButton>

            {!isReadOnly && hasComposeTarget && (
              <>
                <PearlButton
                  variant={draftAttachments.length > 0 ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={handleDownloadEmlDraft}
                  icon={<FileDown className="w-3.5 h-3.5" />}
                >
                  {draftAttachments.length > 0
                    ? `Скачать черновик (.eml · ${draftAttachments.length} влож.)`
                    : 'Скачать черновик (.eml)'}
                </PearlButton>

                <a
                  href={mailtoHref}
                  onClick={handleOpenMailto}
                  className={`pearl-btn ${
                    draftAttachments.length > 0
                      ? 'pearl-btn-secondary'
                      : 'pearl-btn-primary'
                  } h-8 px-3 text-xs gap-1.5 rounded-lg inline-flex items-center no-underline`}
                >
                  <Send className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">Открыть в почтовом клиенте</span>
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
