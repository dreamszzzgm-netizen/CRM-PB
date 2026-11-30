import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Expertise } from '../../types';
import {
  EMAIL_TEMPLATE_CATEGORY_BADGE,
  EMAIL_TEMPLATE_CATEGORY_LABELS,
  buildEmailTemplateContext,
  buildMailtoHref,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
} from '../../lib/email-templates';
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
} from 'lucide-react';

interface ExpertiseEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialExpertise?: Expertise | null;
}

interface RecipientOption {
  id: string;
  label: string;
  email: string;
  contactId?: string;
}

export const ExpertiseEmailModal: React.FC<ExpertiseEmailModalProps> = ({
  isOpen,
  onClose,
  initialExpertise,
}) => {
  const {
    expertises,
    organizations,
    hazardObjects,
    orgContacts,
    tasks,
    documents,
    emailTemplates,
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
  const [copied, setCopied] = useState(false);

  const selectedExpertise = useMemo(
    () => expertises.find((e) => e.id === selectedExpId) || null,
    [expertises, selectedExpId]
  );

  const selectedOrg = useMemo(
    () =>
      selectedExpertise
        ? organizations.find((o) => o.id === selectedExpertise.organizationId)
        : undefined,
    [organizations, selectedExpertise]
  );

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

  // Initialize state when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const expId = initialExpertise?.id || expertises[0]?.id || '';
    setSelectedExpId(expId);

    const tplId = emailTemplates[0]?.id || '';
    setSelectedTemplateId(tplId);
    setCustomValues({});
    setCopied(false);
  }, [isOpen, initialExpertise, expertises, emailTemplates]);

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

  const handleResetToTemplate = () => {
    if (!selectedTemplate) return;
    setCustomValues({});
    const rendered = renderEmailTemplate(selectedTemplate, renderContext);
    setSubject(rendered.subject);
    setBody(rendered.body);
  };

  const handleCopyFullEmail = async () => {
    const content = `Кому: ${recipientEmail || '—'}\nТема: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (selectedExpertise && selectedTemplate) {
        logEmailCompose({
          templateName: selectedTemplate.name,
          recipientEmail: recipientEmail.trim() || undefined,
          expertiseId: selectedExpertise.id,
          expertiseLabel:
            selectedExpertise.conclusionNumber || selectedExpertise.name,
          deliveryMethod: 'clipboard',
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
    if (!selectedExpertise || !selectedTemplate) return;
    logEmailCompose({
      templateName: selectedTemplate.name,
      recipientEmail: recipientEmail.trim() || undefined,
      expertiseId: selectedExpertise.id,
      expertiseLabel:
        selectedExpertise.conclusionNumber || selectedExpertise.name,
      deliveryMethod: 'mailto',
    });
    addToast({
      type: 'info',
      title: 'Открытие почтового клиента',
      message: recipientEmail.trim()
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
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
          {expertises.length === 0 ? (
            <div className="p-6 text-center text-sm text-[#345064] dark:text-slate-400">
              В CRM пока нет экспертиз для формирования письма.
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
                    Экспертиза ПБ
                  </label>
                  <select
                    value={selectedExpId}
                    onChange={(e) => setSelectedExpId(e.target.value)}
                    disabled={Boolean(initialExpertise)}
                    className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-75"
                  >
                    {expertises.map((exp) => {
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
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                  >
                    {emailTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        [{EMAIL_TEMPLATE_CATEGORY_LABELS[tpl.category]}] {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>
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
              disabled={!selectedExpertise}
              onClick={handleCopyFullEmail}
              icon={
                copied ? (
                  <Check className="w-3.5 h-3.5 text-[#159B72]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )
              }
            >
              {copied ? 'Скопировано' : 'Копировать письмо'}
            </PearlButton>

            {!isReadOnly && selectedExpertise && (
              <a
                href={mailtoHref}
                onClick={handleOpenMailto}
                className="pearl-btn pearl-btn-primary h-8 px-3 text-xs gap-1.5 rounded-lg inline-flex items-center no-underline"
              >
                <Send className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Открыть в почтовом клиенте</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
