import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DocumentLibraryItem,
  EmailTemplateAttachment,
  Expertise,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../../types';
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
  resolvePreferredRecipientEmail,
} from '../../lib/email-templates';
import {
  DOCUMENT_LIBRARY_CATEGORY_LABELS,
  countEmailTemplateTotalAttachments,
  getLibraryFileFormat,
  libraryItemToAttachment,
  resolveEmailTemplateAttachments,
} from '../../lib/document-library';
import { useDialogA11y } from '../../hooks/useDialogA11y';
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
  Users,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export interface ExpertiseBulkEmailTarget {
  key: string;
  label: string;
  expertise?: Expertise | null;
  registryRecord?: ZepbRegistryRecord | null;
  organization?: Organization | null;
  opo?: HazardObject | null;
  applicantName?: string;
}

interface ExpertiseEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialExpertise?: Expertise | null;
  initialOrganizationId?: string | null;
  bulkTargets?: ExpertiseBulkEmailTarget[] | null;
}

type BulkDispatchStatus = 'pending' | 'mailto' | 'eml';

interface BulkRecipientEntry {
  key: string;
  label: string;
  orgName: string;
  expertise?: Expertise | null;
  registryRecord?: ZepbRegistryRecord | null;
  organization?: Organization | null;
  opo?: HazardObject | null;
  email: string;
  included: boolean;
  dispatchStatus: BulkDispatchStatus;
  customSubject?: string;
  customBody?: string;
  customPlaceholderValues?: Record<string, string>;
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
  bulkTargets,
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
  const { containerRef } = useDialogA11y<HTMLDivElement>({ isOpen, onClose });

  const normalizedBulkTargets = useMemo(
    () => (Array.isArray(bulkTargets) ? bulkTargets : []),
    [bulkTargets]
  );
  const isBulkMode = normalizedBulkTargets.length > 1;
  const singleBulkTarget = normalizedBulkTargets.length === 1 ? normalizedBulkTargets[0] : null;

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
  const [bulkEntries, setBulkEntries] = useState<BulkRecipientEntry[]>([]);
  const [activeBulkKey, setActiveBulkKey] = useState<string>('');

  const extraFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeBulkEntry = useMemo(
    () =>
      isBulkMode
        ? bulkEntries.find((entry) => entry.key === activeBulkKey) || bulkEntries[0] || null
        : null,
    [isBulkMode, bulkEntries, activeBulkKey]
  );

  const selectedExpertise = useMemo(() => {
    if (isBulkMode) {
      return activeBulkEntry?.expertise || null;
    }
    if (singleBulkTarget?.expertise) {
      return singleBulkTarget.expertise;
    }
    if (singleBulkTarget && !singleBulkTarget.expertise) {
      return null;
    }
    return expertises.find((e) => e.id === selectedExpId) || null;
  }, [isBulkMode, activeBulkEntry, singleBulkTarget, expertises, selectedExpId]);

  const selectedRegistryRecord = useMemo(() => {
    if (isBulkMode) return activeBulkEntry?.registryRecord || null;
    return singleBulkTarget?.registryRecord || null;
  }, [isBulkMode, activeBulkEntry, singleBulkTarget]);

  const resolveOrgForTarget = (target: ExpertiseBulkEmailTarget): Organization | undefined => {
    if (target.organization) return target.organization;
    if (target.expertise?.organizationId) {
      const found = organizations.find((o) => o.id === target.expertise?.organizationId);
      if (found) return found;
    }
    const inn =
      target.registryRecord?.applicantInnOrg ||
      target.registryRecord?.applicantInnIp ||
      target.expertise?.applicantInn ||
      '';
    if (inn.trim()) {
      return organizations.find((o) => o.inn?.trim() === inn.trim());
    }
    return undefined;
  };

  const selectedOrg = useMemo(() => {
    if (isBulkMode) {
      return activeBulkEntry?.organization || undefined;
    }
    if (singleBulkTarget) {
      return resolveOrgForTarget(singleBulkTarget);
    }
    return selectedExpertise
      ? organizations.find((o) => o.id === selectedExpertise.organizationId)
      : initialOrganizationId
      ? organizations.find((o) => o.id === initialOrganizationId)
      : undefined;
  }, [
    isBulkMode,
    activeBulkEntry,
    singleBulkTarget,
    selectedExpertise,
    organizations,
    initialOrganizationId,
  ]);

  const hasComposeTarget = isBulkMode
    ? bulkEntries.length > 0
    : Boolean(selectedExpertise || selectedOrg || selectedRegistryRecord || singleBulkTarget);

  const selectedOpo = useMemo(() => {
    if (isBulkMode && activeBulkEntry?.opo) {
      return activeBulkEntry.opo;
    }
    if (!isBulkMode && singleBulkTarget?.opo) {
      return singleBulkTarget.opo;
    }
    return selectedExpertise?.hazardObjectId
      ? hazardObjects.find((h) => h.id === selectedExpertise.hazardObjectId)
      : undefined;
  }, [isBulkMode, activeBulkEntry, singleBulkTarget, hazardObjects, selectedExpertise]);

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

    if (isBulkMode) {
      const nextEntries: BulkRecipientEntry[] = normalizedBulkTargets.map((target) => {
        const resolvedOrg = resolveOrgForTarget(target);
        const preferred = resolvePreferredRecipientEmail({
          organization: resolvedOrg,
          orgContacts,
        });
        return {
          key: target.key,
          label: target.label,
          orgName:
            resolvedOrg?.name ||
            target.applicantName ||
            target.expertise?.applicantName ||
            target.registryRecord?.applicant ||
            'Организация не указана',
          expertise: target.expertise || null,
          registryRecord: target.registryRecord || null,
          organization: resolvedOrg || null,
          opo: target.opo || null,
          email: preferred.email,
          included: true,
          dispatchStatus: 'pending',
        };
      });
      setBulkEntries(nextEntries);
      setActiveBulkKey(nextEntries[0]?.key || '');
      setSelectedExpId(nextEntries[0]?.expertise?.id || '');
    } else {
      setBulkEntries([]);
      setActiveBulkKey('');
      const orgExp = initialOrganizationId
        ? expertises.find((e) => e.organizationId === initialOrganizationId)
        : undefined;
      const expId =
        singleBulkTarget?.expertise?.id ||
        initialExpertise?.id ||
        orgExp?.id ||
        (initialOrganizationId || singleBulkTarget ? '' : expertises[0]?.id || '');
      setSelectedExpId(expId);
    }

    const firstTemplate = emailTemplates[0] || null;
    setSelectedTemplateId(firstTemplate?.id || '');
    setDraftAttachments(
      resolveEmailTemplateAttachments(firstTemplate, documentLibrary)
    );
    setIsLibraryPickerOpen(false);
    setCustomValues({});
    setCopied(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialExpertise, initialOrganizationId, normalizedBulkTargets, emailTemplates, documentLibrary]);

  // Reset or restore custom overrides when switching template, expertise, or active bulk entry
  useEffect(() => {
    if (!isOpen) return;
    if (isBulkMode) {
      setCustomValues(activeBulkEntry?.customPlaceholderValues || {});
    } else {
      setCustomValues({});
    }
  }, [isOpen, isBulkMode, selectedExpId, activeBulkKey, selectedTemplateId]);

  // Auto-pick primary recipient when expertise/org changes (single mode)
  useEffect(() => {
    if (!isOpen || isBulkMode) return;
    if (recipientOptions.length > 0) {
      setRecipientEmail(recipientOptions[0].email);
      setSelectedContactId(recipientOptions[0].contactId || '');
    } else {
      setRecipientEmail('');
      setSelectedContactId('');
    }
  }, [isOpen, isBulkMode, selectedExpId, recipientOptions]);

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
        registryRecord: selectedRegistryRecord || undefined,
        organization: selectedOrg,
        opo: selectedOpo,
        contact: activeContact,
        manager: currentUser,
        tasks,
        documents,
      }),
    [
      selectedExpertise,
      selectedRegistryRecord,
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
    if (isBulkMode && activeBulkEntry) {
      setSubject(
        activeBulkEntry.customSubject !== undefined
          ? activeBulkEntry.customSubject
          : rendered.subject
      );
      setBody(
        activeBulkEntry.customBody !== undefined
          ? activeBulkEntry.customBody
          : rendered.body
      );
    } else {
      setSubject(rendered.subject);
      setBody(rendered.body);
    }
  }, [
    isOpen,
    isBulkMode,
    activeBulkEntry?.key,
    activeBulkEntry?.customSubject,
    activeBulkEntry?.customBody,
    selectedTemplate,
    renderContext,
    customValues,
  ]);

  const includedBulkEntries = useMemo(
    () => bulkEntries.filter((entry) => entry.included),
    [bulkEntries]
  );

  const bulkResolvedEmails = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const entry of includedBulkEntries) {
      const trimmed = entry.email.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(trimmed);
    }
    return list;
  }, [includedBulkEntries]);

  const sentBulkCount = useMemo(
    () => includedBulkEntries.filter((entry) => entry.dispatchStatus !== 'pending').length,
    [includedBulkEntries]
  );

  const activeBulkIndex = useMemo(() => {
    if (!isBulkMode || bulkEntries.length === 0) return -1;
    const idx = bulkEntries.findIndex((entry) => entry.key === activeBulkEntry?.key);
    return idx >= 0 ? idx : 0;
  }, [isBulkMode, bulkEntries, activeBulkEntry?.key]);

  if (!isOpen) return null;

  const handleSelectTemplate = (nextTemplateId: string) => {
    setSelectedTemplateId(nextTemplateId);
    setCustomValues({});
    if (isBulkMode) {
      setBulkEntries((prev) =>
        prev.map((entry) => ({
          ...entry,
          customSubject: undefined,
          customBody: undefined,
          customPlaceholderValues: undefined,
          dispatchStatus: 'pending',
        }))
      );
    }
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
    if (isBulkMode && activeBulkEntry) {
      setBulkEntries((prev) =>
        prev.map((entry) =>
          entry.key === activeBulkEntry.key
            ? {
                ...entry,
                customSubject: undefined,
                customBody: undefined,
                customPlaceholderValues: undefined,
              }
            : entry
        )
      );
    }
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
    const activeRecipient = isBulkMode
      ? activeBulkEntry?.email.trim() || bulkResolvedEmails.join(', ') || '—'
      : recipientEmail || '—';
    const content = `Кому: ${activeRecipient}\nТема: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (hasComposeTarget && selectedTemplate) {
        logEmailCompose({
          templateName: selectedTemplate.name,
          recipientEmail:
            activeRecipient !== '—' ? activeRecipient : undefined,
          expertiseId:
            (isBulkMode
              ? activeBulkEntry?.expertise?.id ||
                activeBulkEntry?.organization?.id ||
                activeBulkEntry?.key
              : selectedExpertise?.id || selectedOrg?.id) || '',
          expertiseLabel:
            (isBulkMode ? activeBulkEntry?.label : undefined) ||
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

  const resolveBulkEntryPayload = (entry: BulkRecipientEntry): { subject: string; body: string } => {
    if (!selectedTemplate) {
      return {
        subject: entry.customSubject ?? '',
        body: entry.customBody ?? '',
      };
    }
    const entryOrg = entry.organization || undefined;
    const entryOpo =
      entry.opo ||
      (entry.expertise?.hazardObjectId
        ? hazardObjects.find((h) => h.id === entry.expertise?.hazardObjectId)
        : undefined);
    const preferred = resolvePreferredRecipientEmail({
      organization: entryOrg,
      orgContacts,
    });
    const entryCtx = buildEmailTemplateContext({
      expertise: entry.expertise || undefined,
      registryRecord: entry.registryRecord || undefined,
      organization: entryOrg,
      opo: entryOpo,
      contact: preferred.contact,
      manager: currentUser,
      tasks,
      documents,
    });
    const rendered = renderEmailTemplate(
      selectedTemplate,
      entryCtx,
      entry.customPlaceholderValues ?? {}
    );
    return {
      subject: entry.customSubject !== undefined ? entry.customSubject : rendered.subject,
      body: entry.customBody !== undefined ? entry.customBody : rendered.body,
    };
  };

  const markBulkEntryStatus = (keys: string | string[], status: BulkDispatchStatus) => {
    const keySet = new Set(Array.isArray(keys) ? keys : [keys]);
    setBulkEntries((prev) =>
      prev.map((entry) => (keySet.has(entry.key) ? { ...entry, dispatchStatus: status } : entry))
    );
  };

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    if (isBulkMode && activeBulkEntry) {
      setBulkEntries((prev) =>
        prev.map((entry) =>
          entry.key === activeBulkEntry.key
            ? { ...entry, customSubject: nextSubject }
            : entry
        )
      );
    }
  };

  const handleBodyChange = (nextBody: string) => {
    setBody(nextBody);
    if (isBulkMode && activeBulkEntry) {
      setBulkEntries((prev) =>
        prev.map((entry) =>
          entry.key === activeBulkEntry.key ? { ...entry, customBody: nextBody } : entry
        )
      );
    }
  };

  const handleCustomPlaceholderChange = (tokenKey: string, value: string) => {
    const nextValues = { ...customValues, [tokenKey]: value };
    setCustomValues(nextValues);
    if (isBulkMode && activeBulkEntry) {
      setBulkEntries((prev) =>
        prev.map((entry) =>
          entry.key === activeBulkEntry.key
            ? {
                ...entry,
                customPlaceholderValues: nextValues,
                customSubject: undefined,
                customBody: undefined,
              }
            : entry
        )
      );
    }
  };

  const handleBulkToggleInclude = (key: string) => {
    setBulkEntries((prev) =>
      prev.map((entry) =>
        entry.key === key ? { ...entry, included: !entry.included } : entry
      )
    );
  };

  const handleBulkEmailChange = (key: string, nextEmail: string) => {
    setBulkEntries((prev) =>
      prev.map((entry) => (entry.key === key ? { ...entry, email: nextEmail } : entry))
    );
  };

  const handleToggleAllBulkIncluded = () => {
    const allIncluded = bulkEntries.length > 0 && bulkEntries.every((e) => e.included);
    setBulkEntries((prev) => prev.map((e) => ({ ...e, included: !allIncluded })));
  };

  const handleCopyBulkEmails = async () => {
    if (bulkResolvedEmails.length === 0) {
      addToast({
        type: 'warning',
        title: 'Нет заполненных адресов e-mail',
        message: 'Укажите e-mail хотя бы у одного получателя в списке',
      });
      return;
    }
    try {
      await navigator.clipboard.writeText(bulkResolvedEmails.join(', '));
      addToast({
        type: 'success',
        title: `Скопировано адресов: ${bulkResolvedEmails.length}`,
        message: bulkResolvedEmails.join(', '),
      });
    } catch {
      addToast({
        type: 'error',
        title: 'Не удалось скопировать адреса',
      });
    }
  };

  const handleDownloadSingleBulkEml = (entry: BulkRecipientEntry) => {
    if (!selectedTemplate) return;
    const payload =
      activeBulkEntry?.key === entry.key
        ? { subject, body }
        : resolveBulkEntryPayload(entry);
    const eml = buildEmlDraft({
      to: entry.email.trim(),
      from: currentUser.email,
      subject: payload.subject,
      body: payload.body,
      attachments: draftAttachments,
    });
    const baseName = (
      entry.expertise?.conclusionNumber ||
      entry.registryRecord?.regNumber ||
      entry.organization?.name ||
      entry.label ||
      'Письмо'
    )
      .replace(/[\\/:*?"<>|]+/g, '_')
      .slice(0, 60);

    const blob = new Blob([eml], { type: 'message/rfc822;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Черновик_${baseName}.eml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    markBulkEntryStatus(entry.key, 'eml');
    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: entry.email.trim() || undefined,
      expertiseId: entry.expertise?.id || entry.organization?.id || entry.key,
      expertiseLabel: entry.label,
      deliveryMethod: 'eml',
      attachmentsCount: draftAttachments.length,
    });
    addToast({
      type: 'success',
      title: `Скачан черновик .eml — ${entry.orgName}`,
      message: entry.email.trim() || 'Укажите получателя в почтовом клиенте',
    });
  };

  const handleOpenSingleBulkMailto = (
    e: React.MouseEvent<HTMLAnchorElement>,
    entry: BulkRecipientEntry
  ) => {
    if (!selectedTemplate || !entry.email.trim()) {
      e.preventDefault();
      addToast({
        type: 'warning',
        title: `Укажите e-mail для «${entry.orgName}»`,
        message: 'Заполните адрес получателя в строке выше перед открытием почтового клиента',
      });
      return;
    }

    markBulkEntryStatus(entry.key, 'mailto');
    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: entry.email.trim(),
      expertiseId: entry.expertise?.id || entry.organization?.id || entry.key,
      expertiseLabel: entry.label,
      deliveryMethod: 'mailto',
      attachmentsCount: draftAttachments.length,
    });
    addToast({
      type: 'info',
      title: `Персональное письмо: ${entry.email.trim()}`,
      message:
        draftAttachments.length > 0
          ? 'Вложения не передаются через mailto: — используйте кнопку скачивания .eml'
          : entry.label,
    });
  };

  const handleSendAndNextBulk = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!selectedTemplate || !activeBulkEntry) {
      e.preventDefault();
      return;
    }
    if (!activeBulkEntry.email.trim()) {
      e.preventDefault();
      addToast({
        type: 'warning',
        title: `Укажите e-mail для «${activeBulkEntry.orgName}»`,
        message: 'Заполните адрес или переключитесь на следующую запись в списке',
      });
      return;
    }

    const currentKey = activeBulkEntry.key;
    markBulkEntryStatus(currentKey, 'mailto');
    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: activeBulkEntry.email.trim(),
      expertiseId:
        activeBulkEntry.expertise?.id ||
        activeBulkEntry.organization?.id ||
        currentKey,
      expertiseLabel: activeBulkEntry.label,
      deliveryMethod: 'mailto',
      attachmentsCount: draftAttachments.length,
    });

    const nextPending =
      bulkEntries.find(
        (entry, idx) =>
          idx > activeBulkIndex && entry.included && entry.dispatchStatus === 'pending'
      ) ||
      bulkEntries.find(
        (entry) =>
          entry.key !== currentKey &&
          entry.included &&
          entry.dispatchStatus === 'pending'
      ) ||
      bulkEntries.find((entry, idx) => idx > activeBulkIndex && entry.included);

    if (nextPending) {
      setActiveBulkKey(nextPending.key);
    }

    addToast({
      type: 'info',
      title: `Открыто письмо для ${activeBulkEntry.email.trim()}`,
      message: nextPending
        ? `Переход к следующему получателю: ${nextPending.orgName}`
        : 'Все отмеченные получатели обработаны',
    });
  };

  const handleStepBulkRecipient = (delta: -1 | 1) => {
    if (bulkEntries.length <= 1) return;
    const nextIndex = (activeBulkIndex + delta + bulkEntries.length) % bulkEntries.length;
    setActiveBulkKey(bulkEntries[nextIndex].key);
  };

  const handleDownloadBulkEmlDrafts = () => {
    if (!selectedTemplate || includedBulkEntries.length === 0) return;
    const processedKeys: string[] = [];
    includedBulkEntries.forEach((entry, index) => {
      const payload =
        activeBulkEntry?.key === entry.key
          ? { subject, body }
          : resolveBulkEntryPayload(entry);

      const eml = buildEmlDraft({
        to: entry.email.trim(),
        from: currentUser.email,
        subject: payload.subject,
        body: payload.body,
        attachments: draftAttachments,
      });

      const baseName = (
        entry.expertise?.conclusionNumber ||
        entry.registryRecord?.regNumber ||
        entry.organization?.name ||
        entry.label ||
        `Письмо_${index + 1}`
      )
        .replace(/[\\/:*?"<>|]+/g, '_')
        .slice(0, 60);

      setTimeout(() => {
        const blob = new Blob([eml], { type: 'message/rfc822;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Черновик_${index + 1}_${baseName}.eml`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, index * 140);

      processedKeys.push(entry.key);
      logEmailCompose({
        templateName: selectedTemplate.name,
        recipientEmail: entry.email.trim() || undefined,
        expertiseId: entry.expertise?.id || entry.organization?.id || entry.key,
        expertiseLabel: entry.label,
        deliveryMethod: 'eml',
        attachmentsCount: draftAttachments.length,
      });
    });

    markBulkEntryStatus(processedKeys, 'eml');
    addToast({
      type: 'success',
      title: `Сформировано черновиков .eml: ${includedBulkEntries.length}`,
      message: 'Персональные письма с реквизитами каждой записи скачиваются',
    });
  };

  const handleOpenBulkMailto = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!selectedTemplate || bulkResolvedEmails.length === 0) {
      e.preventDefault();
      addToast({
        type: 'warning',
        title: 'Нет адресов e-mail для отправки',
        message: 'Заполните хотя бы один e-mail в списке получателей выше',
      });
      return;
    }
    const mailedEntries = includedBulkEntries.filter((entry) => entry.email.trim());
    markBulkEntryStatus(
      mailedEntries.map((entry) => entry.key),
      'mailto'
    );
    mailedEntries.forEach((entry) => {
      logEmailCompose({
        templateName: selectedTemplate.name,
        recipientEmail: entry.email.trim(),
        expertiseId: entry.expertise?.id || entry.organization?.id || entry.key,
        expertiseLabel: entry.label,
        deliveryMethod: 'mailto',
        attachmentsCount: draftAttachments.length,
      });
    });

    addToast({
      type: 'info',
      title: `Открытие почтового клиента (${bulkResolvedEmails.length} получ.)`,
      message:
        draftAttachments.length > 0
          ? 'Вложения не передаются через mailto: — для вложений используйте «Все .eml»'
          : 'Адреса добавлены в скрытую копию (BCC)',
    });
  };

  const mailtoHref = isBulkMode
    ? buildMailtoHref({
        bcc: bulkResolvedEmails,
        subject,
        body,
      })
    : buildMailtoHref({
        to: recipientEmail,
        subject,
        body,
      });

  const activePersonalMailtoHref =
    isBulkMode && activeBulkEntry
      ? buildMailtoHref({
          to: activeBulkEntry.email.trim(),
          subject,
          body,
        })
      : mailtoHref;

  const badgeCls = selectedTemplate
    ? EMAIL_TEMPLATE_CATEGORY_BADGE[selectedTemplate.category] ||
      EMAIL_TEMPLATE_CATEGORY_BADGE.general
    : EMAIL_TEMPLATE_CATEGORY_BADGE.general;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={
        isBulkMode
          ? 'Массовая отправка писем по выбранным записям'
          : 'Отправка письма клиенту по экспертизе'
      }
      onClick={onClose}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden focus:outline-none"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3 bg-[#F5F7FA] dark:bg-slate-800/60">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 flex items-center justify-center shrink-0">
              <Mail className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                {isBulkMode
                  ? `Массовая отправка писем (${bulkEntries.length})`
                  : 'Быстрый ответ клиенту по экспертизе ПБ'}
              </h2>
              <p className="text-xs text-[#345064] dark:text-slate-400 truncate">
                {isBulkMode
                  ? `Получателей с e-mail: ${bulkResolvedEmails.length} из ${includedBulkEntries.length} отмеченных`
                  : 'Автозаполнение реквизитов из карточки экспертизы и библиотеки e-mail шаблонов'}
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

              {/* Bulk Recipients Queue OR Single Expertise & Template selection */}
              {isBulkMode ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                      Шаблон e-mail письма для рассылки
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

                  <div className="rounded-lg border border-[#DFE6ED] dark:border-slate-700 overflow-hidden">
                    <div className="px-3.5 py-2 bg-[#F5F7FA] dark:bg-slate-800/70 border-b border-[#DFE6ED] dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#15324B] dark:text-slate-200 inline-flex items-center gap-1.5 tabular-nums">
                        <Users className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                        <span>
                          Получатели ({includedBulkEntries.length} из {bulkEntries.length}) · E-mail: {bulkResolvedEmails.length} · Подготовлено: {sentBulkCount}/{includedBulkEntries.length}
                        </span>
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleToggleAllBulkIncluded}
                          className="text-[11.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {bulkEntries.every((e) => e.included) ? 'Снять все' : 'Выбрать все'}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyBulkEmails}
                          className="text-[11.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          Копировать адреса ({bulkResolvedEmails.length})
                        </button>
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-slate-800 bg-white dark:bg-slate-900">
                      {bulkEntries.map((entry) => {
                        const isPreviewing = activeBulkEntry?.key === entry.key;
                        const entryPayload = isPreviewing
                          ? { subject, body }
                          : resolveBulkEntryPayload(entry);
                        const entryMailtoHref = buildMailtoHref({
                          to: entry.email.trim(),
                          subject: entryPayload.subject,
                          body: entryPayload.body,
                        });
                        return (
                          <div
                            key={entry.key}
                            className={`px-3 py-2 flex flex-col sm:flex-row sm:items-center gap-2 transition-colors ${
                              isPreviewing
                                ? 'bg-blue-50/70 dark:bg-sky-950/35'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={entry.included}
                                onChange={() => handleBulkToggleInclude(entry.key)}
                                aria-label={`Включить ${entry.label} в рассылку`}
                                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0358A1] shrink-0 cursor-pointer"
                              />
                              <button
                                type="button"
                                onClick={() => setActiveBulkKey(entry.key)}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                                title="Нажмите, чтобы просмотреть и отредактировать персональное письмо"
                              >
                                <div className="text-xs font-medium text-[#0F172A] dark:text-slate-100 truncate">
                                  {entry.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5 flex-wrap">
                                  <span className="truncate">{entry.orgName}</span>
                                  {isPreviewing && (
                                    <span className="text-[#0358A1] dark:text-sky-400 font-medium">
                                      · предпросмотр
                                    </span>
                                  )}
                                  {entry.dispatchStatus === 'mailto' && (
                                    <span className="text-[#0E7354] dark:text-emerald-400 font-medium">
                                      · открыто в почте
                                    </span>
                                  )}
                                  {entry.dispatchStatus === 'eml' && (
                                    <span className="text-[#0358A1] dark:text-sky-400 font-medium">
                                      · скачан .eml
                                    </span>
                                  )}
                                  {entry.dispatchStatus === 'pending' && !entry.email.trim() && (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium">
                                      · нет e-mail
                                    </span>
                                  )}
                                </div>
                              </button>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="email"
                                disabled={isReadOnly}
                                value={entry.email}
                                onChange={(e) => handleBulkEmailChange(entry.key, e.target.value)}
                                onFocus={() => setActiveBulkKey(entry.key)}
                                placeholder="email@company.ru"
                                aria-label={`E-mail для ${entry.label}`}
                                className="w-full sm:w-48 h-9 px-2.5 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] shrink-0"
                              />
                              {!isReadOnly && (
                                <>
                                  <a
                                    href={entryMailtoHref}
                                    onClick={(e) => handleOpenSingleBulkMailto(e, entry)}
                                    title={`Открыть персональное письмо для ${entry.orgName}`}
                                    aria-label={`Открыть персональное письмо для ${entry.label}`}
                                    className={`h-9 w-9 rounded-md border inline-flex items-center justify-center transition-colors shrink-0 ${
                                      entry.email.trim()
                                        ? 'bg-white dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#0358A1] dark:text-sky-300 hover:border-[#0358A1] hover:bg-blue-50/50 dark:hover:bg-sky-950/40'
                                        : 'bg-slate-50 dark:bg-slate-800/50 border-[#DFE6ED] dark:border-slate-700 text-slate-400 dark:text-slate-500 opacity-70'
                                    }`}
                                  >
                                    <Mail className="w-3.5 h-3.5" aria-hidden />
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSingleBulkEml(entry)}
                                    title={`Скачать персональный .eml для ${entry.orgName}`}
                                    aria-label={`Скачать персональный .eml для ${entry.label}`}
                                    className="h-9 w-9 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:border-[#0358A1] hover:text-[#0358A1] dark:hover:text-sky-300 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                  >
                                    <FileDown className="w-3.5 h-3.5" aria-hidden />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="px-3.5 py-2 bg-[#F5F7FA] dark:bg-slate-800/40 border-t border-[#DFE6ED] dark:border-slate-700 text-[11px] text-[#345064] dark:text-slate-400">
                      Для персональной подстановки реквизитов по каждой строке используйте «Отправить и далее», кнопки справа от адреса или «Все .eml». Кнопка BCC открывает одно общее письмо на все адреса.
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                      {singleBulkTarget && !singleBulkTarget.expertise
                        ? 'Выбранная запись'
                        : initialOrganizationId
                        ? 'Основание / Экспертиза ПБ'
                        : 'Экспертиза ПБ'}
                    </label>
                    {singleBulkTarget && !singleBulkTarget.expertise ? (
                      <div className="h-9 px-2.5 flex items-center bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 truncate">
                        {singleBulkTarget.label}
                      </div>
                    ) : (
                      <select
                        value={selectedExpId}
                        onChange={(e) => setSelectedExpId(e.target.value)}
                        disabled={Boolean(initialExpertise || singleBulkTarget?.expertise)}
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
                    )}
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
              )}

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

              {/* Recipient block (single mode only) */}
              {!isBulkMode && (
                <div className="p-3.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0358A1]" />
                      <span>
                        Клиент:{' '}
                        {selectedOrg?.name ||
                          selectedExpertise?.applicantName ||
                          selectedRegistryRecord?.applicant ||
                          singleBulkTarget?.applicantName ||
                          'Организация не указана'}
                      </span>
                    </span>
                    {(selectedOrg?.inn || selectedRegistryRecord?.applicantInnOrg) && (
                      <span className="font-mono text-[11px] text-[#345064] dark:text-slate-400">
                        ИНН {selectedOrg?.inn || selectedRegistryRecord?.applicantInnOrg}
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
              )}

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
                                  handleCustomPlaceholderChange(item.tokenKey, e.target.value)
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

              {/* Sequential preview bar in bulk mode */}
              {isBulkMode && activeBulkEntry && (
                <div className="px-3 py-2 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-semibold text-[#15324B] dark:text-slate-100 tabular-nums shrink-0">
                      Письмо {activeBulkIndex + 1} из {bulkEntries.length}
                    </span>
                    <span className="text-[#345064] dark:text-slate-300 truncate">
                      {activeBulkEntry.orgName}
                      {activeBulkEntry.email.trim()
                        ? ` (${activeBulkEntry.email.trim()})`
                        : ' (без e-mail)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStepBulkRecipient(-1)}
                      aria-label="Предыдущий получатель"
                      className="h-8 w-8 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-200 hover:border-[#0358A1] inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepBulkRecipient(1)}
                      aria-label="Следующий получатель"
                      className="h-8 w-8 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-200 hover:border-[#0358A1] inline-flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden />
                    </button>
                  </div>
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
                  onChange={(e) => handleSubjectChange(e.target.value)}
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
                  onChange={(e) => handleBodyChange(e.target.value)}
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
              isBulkMode ? (
                <>
                  <PearlButton
                    variant={draftAttachments.length > 0 ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={includedBulkEntries.length === 0}
                    onClick={handleDownloadBulkEmlDrafts}
                    icon={<FileDown className="w-3.5 h-3.5" />}
                  >
                    {`Все .eml (${includedBulkEntries.length})`}
                  </PearlButton>

                  <a
                    href={mailtoHref}
                    onClick={handleOpenBulkMailto}
                    className={`pearl-btn pearl-btn-secondary h-8 px-3 text-xs gap-1.5 rounded-lg inline-flex items-center no-underline ${
                      bulkResolvedEmails.length === 0 ? 'opacity-50' : ''
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">
                      {`BCC (${bulkResolvedEmails.length})`}
                    </span>
                  </a>

                  <a
                    href={activePersonalMailtoHref}
                    onClick={handleSendAndNextBulk}
                    className={`pearl-btn ${
                      draftAttachments.length > 0
                        ? 'pearl-btn-secondary'
                        : 'pearl-btn-primary'
                    } h-8 px-3 text-xs gap-1.5 rounded-lg inline-flex items-center no-underline ${
                      !activeBulkEntry?.email.trim() ? 'opacity-65' : ''
                    }`}
                  >
                    <Send className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">Отправить и далее</span>
                  </a>
                </>
              ) : (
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
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
