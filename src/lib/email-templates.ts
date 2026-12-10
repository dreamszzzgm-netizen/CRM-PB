import {
  DocumentItem,
  EmailTemplate,
  EmailTemplateAttachment,
  EmailTemplateCategory,
  EmailTemplateVersion,
  Expertise,
  HazardObject,
  OrgContact,
  Organization,
  Task,
  User,
  ZepbRegistryRecord,
} from '../types';

export const EMAIL_TEMPLATE_CATEGORY_LABELS: Record<EmailTemplateCategory, string> = {
  documents_request: 'Запрос документов',
  visit_notice: 'Уведомление о выезде',
  draft_ready: 'Проект заключения ЭПБ',
  rtn_registered: 'Регистрация в РТН',
  renewal_reminder: 'Продление срока ЭПБ',
  general: 'Общий ответ',
};

export const EMAIL_TEMPLATE_CATEGORY_BADGE: Record<EmailTemplateCategory, string> = {
  documents_request:
    'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800',
  visit_notice:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  draft_ready:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  rtn_registered:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  renewal_reminder:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  general:
    'bg-slate-100 text-[#345064] border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export interface EmailPlaceholderDef {
  token: string;
  key: keyof EmailRenderContext;
  label: string;
  group: 'Клиент и договор' | 'Экспертиза и ОПО' | 'Менеджер и дата';
  aliases?: string[];
}

export interface EmailRenderContext {
  org_name: string;
  org_inn: string;
  org_address: string;
  contact_name: string;
  client_email: string;
  client_phone: string;
  director: string;
  contract_number: string;
  contract_date: string;
  expertise_name: string;
  conclusion_number: string;
  reg_number: string;
  reg_date: string;
  end_date: string;
  opo_name: string;
  opo_reg_number: string;
  opo_hazard_class: string;
  verdict: string;
  expert_name: string;
  manager_name: string;
  manager_email: string;
  current_date: string;
}

export const EMAIL_PLACEHOLDERS: EmailPlaceholderDef[] = [
  {
    token: '{{имя_клиента}}',
    key: 'contact_name',
    label: 'Имя клиента / контакт',
    group: 'Клиент и договор',
    aliases: [
      'contact_name',
      'client_name',
      'имя_клиента',
      'контактное_лицо',
      'контакт',
      'contact.fullname',
    ],
  },
  {
    token: '{{организация}}',
    key: 'org_name',
    label: 'Организация',
    group: 'Клиент и договор',
    aliases: [
      'org_name',
      'organization_name',
      'organization',
      'company_name',
      'организация',
      'клиент',
      'наименование_организации',
      'org.name',
    ],
  },
  {
    token: '{{инн_клиента}}',
    key: 'org_inn',
    label: 'ИНН организации',
    group: 'Клиент и договор',
    aliases: ['org_inn', 'inn', 'инн_клиента', 'инн', 'инн_организации', 'org.inn'],
  },
  {
    token: '{{номер_договора}}',
    key: 'contract_number',
    label: 'Номер договора',
    group: 'Клиент и договор',
    aliases: ['contract_number', 'номер_договора', 'договор', 'contract.number'],
  },
  {
    token: '{{дата_договора}}',
    key: 'contract_date',
    label: 'Дата договора',
    group: 'Клиент и договор',
    aliases: ['contract_date', 'дата_договора', 'contract.date'],
  },
  {
    token: '{{email_клиента}}',
    key: 'client_email',
    label: 'E-mail клиента',
    group: 'Клиент и договор',
    aliases: ['client_email', 'email_клиента', 'org.email'],
  },
  {
    token: '{{телефон_клиента}}',
    key: 'client_phone',
    label: 'Телефон клиента',
    group: 'Клиент и договор',
    aliases: ['client_phone', 'телефон_клиента', 'телефон', 'org.phone'],
  },
  {
    token: '{{руководитель}}',
    key: 'director',
    label: 'Руководитель организации',
    group: 'Клиент и договор',
    aliases: ['director', 'руководитель', 'директор', 'org.director'],
  },
  {
    token: '{{адрес_клиента}}',
    key: 'org_address',
    label: 'Адрес организации',
    group: 'Клиент и договор',
    aliases: ['org_address', 'адрес_клиента', 'адрес', 'org.address'],
  },
  {
    token: '{{наименование_эпб}}',
    key: 'expertise_name',
    label: 'Наименование ЭПБ',
    group: 'Экспертиза и ОПО',
    aliases: ['expertise_name', 'наименование_эпб', 'экспертиза', 'expertise.name'],
  },
  {
    token: '{{номер_заключения}}',
    key: 'conclusion_number',
    label: '№ заключения ЭПБ',
    group: 'Экспертиза и ОПО',
    aliases: ['conclusion_number', 'номер_заключения', 'номер_эпб', 'expertise.number'],
  },
  {
    token: '{{рег_номер}}',
    key: 'reg_number',
    label: 'Рег. № РТН',
    group: 'Экспертиза и ОПО',
    aliases: ['reg_number', 'рег_номер', 'рег_номер_ртн', 'expertise.regnumber'],
  },
  {
    token: '{{дата_регистрации}}',
    key: 'reg_date',
    label: 'Дата регистрации РТН',
    group: 'Экспертиза и ОПО',
    aliases: ['reg_date', 'дата_регистрации', 'expertise.regdate'],
  },
  {
    token: '{{срок_действия}}',
    key: 'end_date',
    label: 'Срок действия ЭПБ',
    group: 'Экспертиза и ОПО',
    aliases: ['end_date', 'срок_действия', 'дата_окончания', 'expertise.enddate'],
  },
  {
    token: '{{опо}}',
    key: 'opo_name',
    label: 'Наименование ОПО',
    group: 'Экспертиза и ОПО',
    aliases: ['opo_name', 'опо', 'наименование_опо', 'объект', 'opo.name'],
  },
  {
    token: '{{рег_номер_опо}}',
    key: 'opo_reg_number',
    label: 'Рег. № ОПО',
    group: 'Экспертиза и ОПО',
    aliases: ['opo_reg_number', 'рег_номер_опо', 'opo.regnumber'],
  },
  {
    token: '{{класс_опо}}',
    key: 'opo_hazard_class',
    label: 'Класс опасности ОПО',
    group: 'Экспертиза и ОПО',
    aliases: ['opo_hazard_class', 'класс_опо', 'opo.hazardclass'],
  },
  {
    token: '{{вывод_заключения}}',
    key: 'verdict',
    label: 'Вывод заключения',
    group: 'Экспертиза и ОПО',
    aliases: ['verdict', 'вывод_заключения', 'expertise.verdict'],
  },
  {
    token: '{{эксперт}}',
    key: 'expert_name',
    label: 'Эксперт',
    group: 'Менеджер и дата',
    aliases: ['expert_name', 'эксперт', 'expertise.expertname'],
  },
  {
    token: '{{менеджер}}',
    key: 'manager_name',
    label: 'Менеджер (Вы)',
    group: 'Менеджер и дата',
    aliases: ['manager_name', 'менеджер', 'имя_менеджера', 'system.user'],
  },
  {
    token: '{{email_менеджера}}',
    key: 'manager_email',
    label: 'E-mail менеджера',
    group: 'Менеджер и дата',
    aliases: ['manager_email', 'email_менеджера'],
  },
  {
    token: '{{текущая_дата}}',
    key: 'current_date',
    label: 'Текущая дата',
    group: 'Менеджер и дата',
    aliases: ['current_date', 'date', 'today', 'текущая_дата', 'дата', 'system.date'],
  },
];

const TOKEN_ALIAS_MAP = new Map<string, keyof EmailRenderContext>();
const TOKEN_LABEL_MAP = new Map<string, string>();

for (const def of EMAIL_PLACEHOLDERS) {
  TOKEN_ALIAS_MAP.set(def.key, def.key);
  TOKEN_LABEL_MAP.set(def.key, def.label);
  for (const alias of def.aliases || []) {
    const normalized = normalizePlaceholderKey(alias);
    TOKEN_ALIAS_MAP.set(normalized, def.key);
    TOKEN_LABEL_MAP.set(normalized, def.label);
  }
}

export function normalizePlaceholderKey(rawKey: string): string {
  return rawKey.trim().toLowerCase().replace(/\s+/g, '_');
}

const PLACEHOLDER_REGEX = /\{\{\s*([\p{L}\p{N}_.-]+)\s*\}\}|\{\s*([\p{L}\p{N}_.-]+)\s*\}/gu;

function extractPlaceholderEntries(text: string): { key: string; rawToken: string }[] {
  if (!text) return [];
  const entries = new Map<string, string>();
  const matches = text.matchAll(PLACEHOLDER_REGEX);
  for (const m of matches) {
    const rawKey = m[1] || m[2];
    if (rawKey) {
      const normalized = normalizePlaceholderKey(rawKey);
      if (normalized && !entries.has(normalized)) {
        entries.set(normalized, m[0]);
      }
    }
  }
  return Array.from(entries.entries()).map(([key, rawToken]) => ({ key, rawToken }));
}

export function extractEmailPlaceholders(text: string): string[] {
  return extractPlaceholderEntries(text).map((entry) => entry.key);
}

export const INITIAL_EMAIL_TEMPLATES: EmailTemplate[] = [
  {
    id: 'email-tpl-docs-request',
    name: 'Запрос исходных документов для проведения ЭПБ',
    category: 'documents_request',
    description: 'Первичный запрос технической и эксплуатационной документации по ОПО у заказчика.',
    subject: 'Запрос документации по ЭПБ: {{наименование_эпб}} ({{организация}})',
    body: `Здравствуйте, {{имя_клиента}}!

Для начала работ по экспертизе промышленной безопасности «{{наименование_эпб}}» (договор: {{номер_договора}}, объект: {{опо}}) просим направить в ответном письме комплект исходных документов:
1. Паспорт технического устройства / строительную документацию (при наличии).
2. Свидетельство о регистрации ОПО и сведения, характеризующие ОПО.
3. Акты предыдущих обследований, ремонтов и экспертиз ПБ.
4. Эксплуатационную документацию (инструкции, журналы осмотров и ТО).

Ответственный эксперт по проекту: {{эксперт}}.
Если часть документов уже передавалась ранее, уточните, пожалуйста, в ответном письме.

С уважением,
{{менеджер}}
{{email_менеджера}}`,
    isDefault: true,
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
    authorName: 'Администратор системы',
  },
  {
    id: 'email-tpl-visit-notice',
    name: 'Согласование выезда эксперта на ОПО',
    category: 'visit_notice',
    description: 'Уведомление заказчика о планируемом выезде эксперта и перечне организационных вопросов.',
    subject: 'Выезд эксперта на объект {{опо}} — {{наименование_эпб}}',
    body: `Здравствуйте, {{имя_клиента}}!

Сообщаем о готовности к проведению натурного обследования объекта «{{опо}}» в рамках экспертизы «{{наименование_эпб}}» для {{организация}} (ИНН {{инн_клиента}}, договор {{номер_договора}}).

Со стороны экспертной организации на объект направляется эксперт: {{эксперт}}.
Просим подтвердить удобную дату и время допуска на площадку, а также указать контактное лицо для сопровождения и оформления пропусков.

С уважением,
{{менеджер}}
{{email_менеджера}}`,
    isDefault: true,
    createdAt: '2026-01-10T09:05:00Z',
    updatedAt: '2026-01-10T09:05:00Z',
    authorName: 'Администратор системы',
  },
  {
    id: 'email-tpl-draft-ready',
    name: 'Направление проекта заключения ЭПБ на согласование',
    category: 'draft_ready',
    description: 'Сопроводительное письмо при отправке проекта или подписанного заключения ЭПБ заказчику.',
    subject: 'Заключение ЭПБ № {{номер_заключения}} ({{организация}})',
    body: `Здравствуйте, {{имя_клиента}}!

Экспертиза промышленной безопасности «{{наименование_эпб}}» (объект: {{опо}}, договор: {{номер_договора}}) завершена.
Заключению присвоен номер № {{номер_заключения}}, ответственный эксперт: {{эксперт}}.

Просим ознакомиться с материалами заключения и подтвердить согласование реквизитов заявителя ({{организация}}, ИНН {{инн_клиента}}) для последующей подачи заявления о внесении в реестр заключений ЭПБ Ростехнадзора.

С уважением,
{{менеджер}}
{{email_менеджера}}`,
    isDefault: true,
    createdAt: '2026-01-10T09:10:00Z',
    updatedAt: '2026-01-10T09:10:00Z',
    authorName: 'Администратор системы',
  },
  {
    id: 'email-tpl-rtn-registered',
    name: 'Уведомление о внесении ЭПБ в реестр Ростехнадзора',
    category: 'rtn_registered',
    description: 'Информирование заказчика о регистрации заключения ЗЭПБ в реестре РТН с указанием реквизитов.',
    subject: 'Регистрация ЭПБ в реестре РТН: рег. № {{рег_номер}} ({{организация}})',
    body: `Здравствуйте, {{имя_клиента}}!

Рады сообщить, что заключение экспертизы промышленной безопасности № {{номер_заключения}} («{{наименование_эпб}}») внесено в реестр заключений ЭПБ Ростехнадзора.

Регистрационные данные:
• Заявитель: {{организация}} (ИНН {{инн_клиента}})
• Договор: {{номер_договора}}
• Объект: {{опо}}
• Регистрационный номер РТН: {{рег_номер}}
• Дата регистрации: {{дата_регистрации}}
• Срок дальнейшей безопасной эксплуатации до: {{срок_действия}}

Уведомление и копия заключения доступны для передачи. При необходимости оригиналов на бумажном носителе сообщите удобный способ получения.

С уважением,
{{менеджер}}
{{email_менеджера}}`,
    isDefault: true,
    createdAt: '2026-01-10T09:15:00Z',
    updatedAt: '2026-01-10T09:15:00Z',
    authorName: 'Администратор системы',
  },
  {
    id: 'email-tpl-renewal-reminder',
    name: 'Напоминание об истечении срока действия ЭПБ',
    category: 'renewal_reminder',
    description: 'Заблаговременное уведомление клиента о необходимости проведения повторной экспертизы ПБ.',
    subject: 'Напоминание о сроке действия ЭПБ № {{номер_заключения}} до {{срок_действия}}',
    body: `Здравствуйте, {{имя_клиента}}!

Напоминаем, что для организации {{организация}} (ИНН {{инн_клиента}}) подходит к завершению срок действия заключения ЭПБ № {{номер_заключения}} (рег. № РТН: {{рег_номер}}) по объекту «{{опо}}».
Дата окончания срока безопасной эксплуатации: {{срок_действия}}.

Рекомендуем заблаговременно запланировать проведение повторной экспертизы промышленной безопасности для исключения простоев и предписаний надзорных органов. Готовы подготовить коммерческое предложение и календарный план работ.

С уважением,
{{менеджер}}
{{email_менеджера}}`,
    isDefault: true,
    createdAt: '2026-01-10T09:20:00Z',
    updatedAt: '2026-01-10T09:20:00Z',
    authorName: 'Администратор системы',
  },
];

export function formatRuDateSafe(value?: string): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const clean = trimmed.split('T')[0];
  const parts = clean.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('ru-RU');
  }
  return trimmed;
}

function resolveContractInfo(params: {
  expertise?: Expertise;
  organization?: Organization;
  tasks?: Task[];
  documents?: DocumentItem[];
}): { number: string; date: string } {
  const { expertise, organization, tasks = [], documents = [] } = params;
  const orgId = organization?.id || expertise?.organizationId;

  // 1. Prefer a linked task or dogovor task for the same expertise / organization with an explicit contract number
  const linkedContractTask =
    (expertise
      ? tasks.find(
          (t) =>
            t.expertiseId === expertise.id &&
            t.taskType === 'dogovor' &&
            Boolean(t.expertiseNumber?.trim())
        )
      : undefined) ||
    (orgId
      ? tasks.find(
          (t) =>
            t.organizationId === orgId &&
            t.taskType === 'dogovor' &&
            Boolean(t.expertiseNumber?.trim())
        )
      : undefined);

  if (linkedContractTask?.expertiseNumber?.trim()) {
    return {
      number: linkedContractTask.expertiseNumber.trim(),
      date: formatRuDateSafe(
        linkedContractTask.expertiseDate || linkedContractTask.createdAt
      ),
    };
  }

  // 2. Fallback: check attached organization documents that represent a contract (excluding PASF contracts unless only match)
  if (orgId) {
    const contractDoc = documents.find((d) => {
      if (d.organizationId !== orgId) return false;
      const dt = d.docType.toLowerCase();
      return dt.includes('договор') && !dt.includes('пасф');
    });
    if (contractDoc) {
      const matchNum = contractDoc.fileName.match(/№\s*([А-ЯA-Z0-9/-]+)/i);
      return {
        number: matchNum?.[1] || contractDoc.fileName,
        date: formatRuDateSafe(contractDoc.date),
      };
    }
  }

  // 3. Fallback: if any dogovor task exists for the organization without an explicit number, surface its title/date instead of fabricating a number
  const unnamedContractTask = orgId
    ? tasks.find((t) => t.organizationId === orgId && t.taskType === 'dogovor')
    : undefined;
  if (unnamedContractTask) {
    return {
      number: 'не присвоен',
      date: formatRuDateSafe(
        unnamedContractTask.expertiseDate || unnamedContractTask.createdAt
      ),
    };
  }

  return { number: 'не указан', date: '—' };
}

export function buildEmailTemplateContext(params: {
  expertise?: Expertise;
  registryRecord?: ZepbRegistryRecord;
  organization?: Organization;
  opo?: HazardObject;
  contact?: OrgContact;
  manager?: User;
  tasks?: Task[];
  documents?: DocumentItem[];
}): EmailRenderContext {
  const { expertise, registryRecord, organization, opo, contact, manager, tasks, documents } =
    params;

  const orgName =
    organization?.name ||
    expertise?.applicantName ||
    registryRecord?.applicant ||
    '—';
  const orgInn =
    organization?.inn ||
    expertise?.applicantInn ||
    registryRecord?.applicantInnOrg ||
    registryRecord?.applicantInnIp ||
    '—';
  const orgAddress =
    organization?.actualAddress ||
    organization?.legalAddress ||
    organization?.address ||
    '—';
  const contactName =
    contact?.fullName ||
    organization?.contactPerson ||
    organization?.director ||
    'коллеги';

  const contract = resolveContractInfo({
    expertise,
    organization,
    tasks,
    documents,
  });

  return {
    org_name: orgName,
    org_inn: orgInn,
    org_address: orgAddress,
    contact_name: contactName,
    client_email:
      contact?.email ||
      organization?.email ||
      organization?.additionalEmail ||
      '—',
    client_phone: contact?.phone || organization?.phone || '—',
    director: organization?.director || '—',
    contract_number: contract.number,
    contract_date: contract.date,
    expertise_name:
      expertise?.name || registryRecord?.zepbName || '—',
    conclusion_number:
      expertise?.conclusionNumber || registryRecord?.regNumber || 'б/н',
    reg_number:
      expertise?.regNumber || registryRecord?.regNumber || 'не присвоен',
    reg_date: formatRuDateSafe(expertise?.regDate || registryRecord?.regDate),
    end_date: formatRuDateSafe(expertise?.endDate || registryRecord?.termUntil),
    opo_name:
      opo?.name ||
      expertise?.expertiseObject ||
      registryRecord?.expertiseObject ||
      expertise?.objectCategory ||
      '—',
    opo_reg_number: opo?.regNumber || '—',
    opo_hazard_class: opo?.hazardClass || '—',
    verdict:
      expertise?.verdict || registryRecord?.conclusionVerdict || '—',
    expert_name: expertise?.expertName || manager?.fullName || '—',
    manager_name: manager?.fullName || '',
    manager_email: manager?.email || '',
    current_date: new Date().toLocaleDateString('ru-RU'),
  };
}

export function resolvePreferredRecipientEmail(params: {
  organization?: Organization;
  orgContacts?: OrgContact[];
}): { email: string; contact?: OrgContact } {
  const { organization, orgContacts = [] } = params;
  const orgId = organization?.id;
  const scopedContacts = orgId
    ? orgContacts.filter((c) => c.organizationId === orgId)
    : [];
  const primaryWithEmail = scopedContacts.find(
    (c) => c.isPrimary && Boolean(c.email?.trim())
  );
  if (primaryWithEmail?.email?.trim()) {
    return { email: primaryWithEmail.email.trim(), contact: primaryWithEmail };
  }
  const anyWithEmail = scopedContacts.find((c) => Boolean(c.email?.trim()));
  if (anyWithEmail?.email?.trim()) {
    return { email: anyWithEmail.email.trim(), contact: anyWithEmail };
  }
  if (organization?.email?.trim()) {
    return { email: organization.email.trim() };
  }
  if (organization?.additionalEmail?.trim()) {
    return { email: organization.additionalEmail.trim() };
  }
  return { email: '' };
}

export function resolvePlaceholderValue(
  rawKey: string,
  context: EmailRenderContext,
  customValues?: Record<string, string>
): { matched: boolean; value: string; canonicalKey?: keyof EmailRenderContext } {
  const normalized = normalizePlaceholderKey(rawKey);
  if (customValues) {
    for (const [k, v] of Object.entries(customValues)) {
      if (normalizePlaceholderKey(k) === normalized && v !== undefined && v !== '') {
        return { matched: true, value: v };
      }
    }
  }

  const canonical = TOKEN_ALIAS_MAP.get(normalized);
  if (canonical && canonical in context) {
    return { matched: true, value: context[canonical], canonicalKey: canonical };
  }

  return { matched: false, value: '' };
}

export interface PlaceholderInspectionItem {
  tokenKey: string;
  token: string;
  label: string;
  value: string;
  isKnownCrmField: boolean;
  needsInput: boolean;
}

export function inspectTemplatePlaceholders(
  template: Pick<EmailTemplate, 'subject' | 'body'>,
  context: EmailRenderContext,
  customValues?: Record<string, string>
): PlaceholderInspectionItem[] {
  const entryMap = new Map<string, string>();
  for (const entry of [
    ...extractPlaceholderEntries(template.subject),
    ...extractPlaceholderEntries(template.body),
  ]) {
    if (!entryMap.has(entry.key)) {
      entryMap.set(entry.key, entry.rawToken);
    }
  }

  return Array.from(entryMap.entries()).map(([key, rawToken]) => {
    const resolved = resolvePlaceholderValue(key, context, customValues);
    const label = TOKEN_LABEL_MAP.get(key) || key;
    const needsInput =
      !resolved.matched ||
      resolved.value === 'не указан' ||
      resolved.value === 'не присвоен' ||
      resolved.value === '—';

    return {
      tokenKey: key,
      token: rawToken || `{{${key}}}`,
      label,
      value: resolved.matched ? resolved.value : '',
      isKnownCrmField: Boolean(resolved.canonicalKey),
      needsInput,
    };
  });
}

export function renderEmailTemplate(
  template: Pick<EmailTemplate, 'subject' | 'body'>,
  context: EmailRenderContext,
  customValues?: Record<string, string>
): { subject: string; body: string } {
  const replaceTokens = (text: string): string =>
    text.replace(
      PLACEHOLDER_REGEX,
      (match, doubleBraceKey: string | undefined, singleBraceKey: string | undefined) => {
        const key = doubleBraceKey || singleBraceKey || '';
        const resolved = resolvePlaceholderValue(key, context, customValues);
        return resolved.matched ? resolved.value : match;
      }
    );

  return {
    subject: replaceTokens(template.subject),
    body: replaceTokens(template.body),
  };
}

export function buildMailtoHref(params: {
  to?: string;
  bcc?: string | string[];
  subject: string;
  body: string;
}): string {
  const recipient = (params.to || '').trim();
  const rawBcc = Array.isArray(params.bcc)
    ? params.bcc
    : params.bcc
    ? params.bcc.split(/[,;]+/)
    : [];
  const seen = new Set<string>();
  const uniqueBcc: string[] = [];
  for (const item of rawBcc) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueBcc.push(trimmed);
  }

  const queryParts: string[] = [];
  if (uniqueBcc.length > 0) {
    queryParts.push(
      `bcc=${uniqueBcc.map((addr) => encodeURIComponent(addr)).join(',')}`
    );
  }
  if (params.subject.trim()) {
    queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  }
  if (params.body.trim()) {
    queryParts.push(`body=${encodeURIComponent(params.body)}`);
  }
  const query = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `mailto:${encodeURIComponent(recipient)}${query}`;
}

export const EMAIL_TEMPLATE_ATTACHMENT_MAX_SIZE = 2 * 1024 * 1024; // 2 МБ (для хранения в шаблонах localStorage)
export const EMAIL_DRAFT_EXTRA_ATTACHMENT_MAX_SIZE = 10 * 1024 * 1024; // 10 МБ для доп. вложений в черновике .eml
export const EMAIL_TEMPLATE_ACCEPTED_EXTENSIONS =
  '.pdf,.doc,.docx,.xls,.xlsx,.rtf,.txt,.png,.jpg,.jpeg,.zip';

export function formatAttachmentSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
}

export function cloneTemplateAttachments(
  attachments?: EmailTemplateAttachment[]
): EmailTemplateAttachment[] {
  if (!attachments || attachments.length === 0) return [];
  return attachments.map((att) => ({ ...att }));
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function utf8ToBase64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

function wrapBase64(base64: string, lineLength = 76): string {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return '';
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += lineLength) {
    lines.push(clean.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

function encodeRfc2047(text: string): string {
  const clean = sanitizeHeaderValue(text);
  if (!clean) return '';
  // eslint-disable-next-line no-control-regex
  if (/^[\x20-\x7E]*$/.test(clean) && !clean.includes('=?')) {
    return clean;
  }
  return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
}

function parseDataUrl(
  dataUrl?: string,
  fallbackType = 'application/octet-stream'
): { mimeType: string; base64: string } | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,(.+)$/i);
  if (match) {
    return {
      mimeType: match[1] || fallbackType,
      base64: match[2],
    };
  }
  return null;
}

export function buildEmlDraft(params: {
  to?: string;
  from?: string;
  subject: string;
  body: string;
  attachments?: EmailTemplateAttachment[];
}): string {
  const to = sanitizeHeaderValue(params.to || '');
  const from = sanitizeHeaderValue(params.from || '');
  const subject = encodeRfc2047(params.subject || 'Черновик письма');
  const normalizedBody = (params.body || '').replace(/\r?\n/g, '\r\n');
  const bodyBase64 = wrapBase64(utf8ToBase64(normalizedBody));

  const validAttachments = (params.attachments || [])
    .map((att) => {
      const parsed = parseDataUrl(
        att.dataUrl,
        att.type || 'application/octet-stream'
      );
      if (!parsed) return null;
      return {
        name: sanitizeHeaderValue(att.name || 'attachment'),
        mimeType: sanitizeHeaderValue(parsed.mimeType),
        base64: wrapBase64(parsed.base64),
      };
    })
    .filter((item): item is { name: string; mimeType: string; base64: string } =>
      Boolean(item)
    );

  const headers: string[] = [
    'X-Unsent: 1',
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
  ];
  if (from) headers.push(`From: ${from}`);
  if (to) headers.push(`To: ${to}`);
  headers.push(`Subject: ${subject}`);

  if (validAttachments.length === 0) {
    return [
      ...headers,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      bodyBase64,
      '',
    ].join('\r\n');
  }

  const boundary = `----=_PB_CRM_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 8)}`;

  const parts: string[] = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    bodyBase64,
  ];

  for (const att of validAttachments) {
    const encodedName = encodeRfc2047(att.name);
    parts.push(
      `--${boundary}`,
      `Content-Type: ${att.mimeType}; name="${encodedName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${encodedName}"`,
      '',
      att.base64
    );
  }

  parts.push(`--${boundary}--`, '');
  return parts.join('\r\n');
}

export const MAX_EMAIL_TEMPLATE_VERSIONS = 25;

export function createEmailTemplateVersionSnapshot(params: {
  version: number;
  name: string;
  category: EmailTemplateCategory;
  subject: string;
  body: string;
  description?: string;
  attachments?: EmailTemplateAttachment[];
  libraryDocumentIds?: string[];
  savedAt: string;
  savedBy: string;
  comment?: string;
  restoredFromVersion?: number;
}): EmailTemplateVersion {
  return {
    id: `tpl-ver-${params.version}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    version: params.version,
    name: params.name,
    category: params.category,
    subject: params.subject,
    body: params.body,
    description: params.description || undefined,
    attachments: cloneTemplateAttachments(params.attachments),
    libraryDocumentIds: Array.from(new Set((params.libraryDocumentIds || []).filter(Boolean))),
    savedAt: params.savedAt,
    savedBy: params.savedBy,
    comment: params.comment?.trim() || undefined,
    restoredFromVersion: params.restoredFromVersion,
  };
}

export function getEmailTemplateVersions(template: EmailTemplate): EmailTemplateVersion[] {
  if (template.versions && template.versions.length > 0) {
    return [...template.versions].sort((a, b) => b.version - a.version);
  }
  const baseVersion = template.version && template.version > 0 ? template.version : 1;
  return [
    {
      id: `${template.id}-v${baseVersion}`,
      version: baseVersion,
      name: template.name,
      category: template.category,
      subject: template.subject,
      body: template.body,
      description: template.description || undefined,
      attachments: cloneTemplateAttachments(template.attachments),
      libraryDocumentIds: [...(template.libraryDocumentIds || [])],
      savedAt: template.updatedAt || template.createdAt,
      savedBy: template.authorName,
      comment: template.isDefault ? 'Базовый шаблон' : 'Исходная версия',
    },
  ];
}

type EmailTemplateComparableFields = Pick<
  EmailTemplate,
  'name' | 'category' | 'description' | 'subject' | 'body' | 'attachments' | 'libraryDocumentIds'
>;

function normalizeAttachmentsSignature(attachments?: EmailTemplateAttachment[]): string {
  return JSON.stringify(
    (attachments || []).map((att) => ({
      id: att.id,
      name: att.name,
      size: att.size,
      type: att.type,
      dataUrl: att.dataUrl || '',
    }))
  );
}

function normalizeLibraryIdsSignature(ids?: string[]): string {
  return JSON.stringify(Array.from(new Set((ids || []).filter(Boolean))).sort());
}

export function getEmailTemplateVersionDiff(
  a: EmailTemplateComparableFields,
  b: EmailTemplateComparableFields
) {
  const nameChanged = a.name.trim() !== b.name.trim();
  const categoryChanged = a.category !== b.category;
  const descriptionChanged = (a.description || '').trim() !== (b.description || '').trim();
  const subjectChanged = a.subject.trim() !== b.subject.trim();
  const bodyChanged = a.body !== b.body;
  const attachmentsChanged =
    normalizeAttachmentsSignature(a.attachments) !==
    normalizeAttachmentsSignature(b.attachments);
  const libraryDocsChanged =
    normalizeLibraryIdsSignature(a.libraryDocumentIds) !==
    normalizeLibraryIdsSignature(b.libraryDocumentIds);

  return {
    nameChanged,
    categoryChanged,
    descriptionChanged,
    subjectChanged,
    bodyChanged,
    attachmentsChanged,
    libraryDocsChanged,
    hasAnyChange:
      nameChanged ||
      categoryChanged ||
      descriptionChanged ||
      subjectChanged ||
      bodyChanged ||
      attachmentsChanged ||
      libraryDocsChanged,
  };
}

export function hasEmailTemplateChanged(
  prev: EmailTemplateComparableFields,
  next: EmailTemplateComparableFields
): boolean {
  return getEmailTemplateVersionDiff(prev, next).hasAnyChange;
}
