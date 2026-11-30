import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { EmailTemplate, EmailTemplateCategory } from '../../types';
import {
  EMAIL_PLACEHOLDERS,
  EMAIL_TEMPLATE_CATEGORY_BADGE,
  EMAIL_TEMPLATE_CATEGORY_LABELS,
  buildEmailTemplateContext,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
} from '../../lib/email-templates';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PearlButton } from '../ui/pearl-button';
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
} from 'lucide-react';

interface TemplateDraft {
  id?: string;
  name: string;
  category: EmailTemplateCategory;
  description: string;
  subject: string;
  body: string;
  isDefault?: boolean;
}

const EMPTY_DRAFT: TemplateDraft = {
  name: '',
  category: 'general',
  description: '',
  subject: '',
  body: '',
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
    isDefault: tpl.isDefault,
  };
}

export const EmailTemplatesManager: React.FC = () => {
  const {
    emailTemplates,
    expertises,
    organizations,
    hazardObjects,
    orgContacts,
    tasks,
    documents,
    currentUser,
    addToast,
    createOrUpdateEmailTemplate,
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
  const [rightMode, setRightMode] = useState<'edit' | 'preview'>('edit');
  const [previewExpId, setPreviewExpId] = useState<string>(
    () => expertises[0]?.id || ''
  );
  const [copiedPreview, setCopiedPreview] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EmailTemplate | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  const subjectInputRef = useRef<HTMLInputElement | null>(null);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeFieldRef = useRef<'subject' | 'body'>('body');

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

  const handleSelectTemplate = (tpl: EmailTemplate) => {
    setIsCreatingNew(false);
    setSelectedId(tpl.id);
    setDraft(toDraft(tpl));
  };

  const handleStartNew = () => {
    if (isReadOnly) return;
    setIsCreatingNew(true);
    setSelectedId(null);
    setRightMode('edit');
    setDraft({
      ...EMPTY_DRAFT,
      subject: '{{наименование_эпб}} ({{организация}})',
      body: 'Здравствуйте, {{имя_клиента}}!\n\n\n\nС уважением,\n{{менеджер}}\n{{email_менеджера}}',
    });
  };

  const handleDuplicate = (tpl: EmailTemplate) => {
    if (isReadOnly) return;
    const saved = createOrUpdateEmailTemplate({
      name: `${tpl.name} (копия)`,
      category: tpl.category,
      description: tpl.description,
      subject: tpl.subject,
      body: tpl.body,
      isDefault: false,
    });
    setIsCreatingNew(false);
    setSelectedId(saved.id);
    setDraft(toDraft(saved));
    setRightMode('edit');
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

    const saved = createOrUpdateEmailTemplate({
      id: isCreatingNew ? undefined : draft.id,
      name: draft.name,
      category: draft.category,
      description: draft.description,
      subject: draft.subject,
      body: draft.body,
      isDefault: isCreatingNew ? false : draft.isDefault,
    });
    setIsCreatingNew(false);
    setSelectedId(saved.id);
    setDraft(toDraft(saved));
  };

  const handleInsertPlaceholder = (token: string) => {
    if (isReadOnly) return;
    const targetField = activeFieldRef.current;

    if (targetField === 'subject') {
      const input = subjectInputRef.current;
      if (input && typeof input.selectionStart === 'number') {
        const start = input.selectionStart;
        const end = input.selectionEnd ?? start;
        const nextVal =
          draft.subject.slice(0, start) + token + draft.subject.slice(end);
        setDraft((prev) => ({ ...prev, subject: nextVal }));
        requestAnimationFrame(() => {
          input.focus();
          const pos = start + token.length;
          input.setSelectionRange(pos, pos);
        });
      } else {
        setDraft((prev) => ({ ...prev, subject: `${prev.subject}${token}` }));
      }
      return;
    }

    const textarea = bodyTextareaRef.current;
    if (textarea && typeof textarea.selectionStart === 'number') {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd ?? start;
      const nextVal =
        draft.body.slice(0, start) + token + draft.body.slice(end);
      setDraft((prev) => ({ ...prev, body: nextVal }));
      requestAnimationFrame(() => {
        textarea.focus();
        const pos = start + token.length;
        textarea.setSelectionRange(pos, pos);
      });
    } else {
      setDraft((prev) => ({ ...prev, body: `${prev.body}${token}` }));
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

  return (
    <div className="space-y-4">
      {/* Info banner */}
      <div className="bg-[#E8EFF3]/70 dark:bg-blue-950/30 border border-[#DFE6ED] dark:border-blue-800/50 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#15324B] dark:text-blue-200">
        <div className="flex items-start gap-2.5">
          <Mail className="w-4 h-4 text-[#0358A1] dark:text-blue-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              Шаблоны e-mail писем для быстрой работы с клиентами по экспертизам ПБ
            </div>
            <p className="text-[12px] text-[#345064] dark:text-blue-300/90 mt-0.5">
              Настраивайте типовые ответы (запрос документов, согласование выезда, направление заключения, регистрация в РТН, продление срока) и подставляйте реквизиты из карточки ЭПБ в один клик.
            </p>
          </div>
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
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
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
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
          <div className="p-3.5 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-[#F5F7FA]/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-[#15324B] dark:text-slate-100">
                {isCreatingNew
                  ? 'Новый шаблон e-mail'
                  : draft.id
                  ? 'Настройка шаблона письма'
                  : 'Выберите шаблон или создайте новый'}
              </span>
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-xs">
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
            </div>
          </div>

          {rightMode === 'edit' ? (
            <form onSubmit={handleSave} className="p-4 space-y-4">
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
                  onFocus={() => {
                    activeFieldRef.current = 'subject';
                  }}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, subject: e.target.value }))
                  }
                  placeholder="Тема письма с подстановками, например: Заключение ЭПБ № {{conclusion_number}}"
                  className="w-full h-9 px-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              {/* Placeholders helper */}
              <div className="p-3 bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 rounded-lg space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] font-semibold text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#0358A1]" />
                    <span>Динамические плейсхолдеры CRM (нажмите, чтобы вставить в тему или текст)</span>
                  </span>
                  <span className="text-[11px] text-[#345064] dark:text-slate-400">
                    Поддерживаются и произвольные теги вида <code className="text-[#0358A1] dark:text-sky-400">{'{{поле}}'}</code>
                  </span>
                </div>
                <div className="space-y-2">
                  {(
                    [
                      'Клиент и договор',
                      'Экспертиза и ОПО',
                      'Менеджер и дата',
                    ] as const
                  ).map((group) => (
                    <div key={group} className="space-y-1">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        {group}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {EMAIL_PLACEHOLDERS.filter((ph) => ph.group === group).map((ph) => (
                          <button
                            key={ph.key}
                            type="button"
                            disabled={isReadOnly}
                            onClick={() => handleInsertPlaceholder(ph.token)}
                            title={`Вставить ${ph.token}`}
                            className="text-[11px] px-2 py-1 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:border-[#0358A1] hover:text-[#0358A1] dark:hover:text-sky-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <span className="font-medium">{ph.label}</span>{' '}
                            <code className="text-[10px] text-[#0358A1] dark:text-sky-400">
                              {ph.token}
                            </code>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1">
                  Текст письма *
                </label>
                <textarea
                  ref={bodyTextareaRef}
                  rows={11}
                  required
                  disabled={isReadOnly}
                  value={draft.body}
                  onFocus={() => {
                    activeFieldRef.current = 'body';
                  }}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, body: e.target.value }))
                  }
                  placeholder="Текст типового письма клиенту..."
                  className="w-full p-3 bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] leading-relaxed text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1] disabled:opacity-60"
                />
              </div>

              {!isReadOnly && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DFE6ED] dark:border-slate-800">
                  <div className="flex items-center gap-2">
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
            </form>
          ) : (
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

                <div className="pt-5">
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
          setIsResetConfirmOpen(false);
        }}
      />
    </div>
  );
};
