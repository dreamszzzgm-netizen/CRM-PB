import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEmailTemplateContext,
  buildEmlDraft,
  buildMailtoHref,
  cloneTemplateAttachments,
  getEmailTemplateVersionDiff,
  getEmailTemplateVersions,
  INITIAL_EMAIL_TEMPLATES,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
  resolvePreferredRecipientEmail,
} from './email-templates';
import {
  deleteEmailTemplate,
  getAuditLogs,
  getEmailTemplates,
  initStorage,
  recordEmailComposeAudit,
  resetEmailTemplatesToDefaults,
  restoreEmailTemplateVersion,
  saveEmailTemplate,
  setCurrentUser,
  STORAGE_KEYS,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import {
  Expertise,
  HazardObject,
  OrgContact,
  Organization,
  Task,
  ZepbRegistryRecord,
} from '../types';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();

  get length() {
    return this.map.size;
  }

  clear() {
    this.map.clear();
  }

  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.map.delete(key);
  }

  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  storage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
  storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('email template rendering and mailto formatting', () => {
  it('renders tokens from CRM entities without fabricating missing registry values', () => {
    const organization: Organization = {
      id: 'org-test',
      name: 'ООО «ПромЭнерго»',
      inn: '0077012345',
      kpp: '770101001',
      address: 'г. Москва',
      phone: '+7 (495) 000-00-00',
      email: 'info@promenergo.ru',
      director: 'Иванов И.И.',
      addedDate: '2026-01-01',
      allowNotifications: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const contact: OrgContact = {
      id: 'cnt-1',
      organizationId: 'org-test',
      fullName: 'Петров Пётр Петрович',
      position: 'Главный инженер',
      contactType: 'chief_engineer',
      email: 'petrov@promenergo.ru',
      isPrimary: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const opo: HazardObject = {
      id: 'opo-1',
      organizationId: 'org-test',
      name: 'Склад ГСМ № 2',
      regNumber: 'А01-00123-0001',
      hazardClass: 'III',
      address: 'г. Москва',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const expertise: Expertise = {
      id: 'exp-1',
      organizationId: 'org-test',
      hazardObjectId: 'opo-1',
      name: 'ЭПБ резервуаров склада ГСМ',
      type: 'ТУ',
      expertName: 'Сидоров С.С.',
      date: '2026-02-10',
      term: 5,
      endDate: '2031-02-10',
      conclusionNumber: 'ЭПБ-2026-014',
      status: 'approved',
      createdAt: '2026-02-10T00:00:00Z',
      updatedAt: '2026-02-10T00:00:00Z',
    };

    const ctx = buildEmailTemplateContext({
      expertise,
      organization,
      opo,
      contact,
      manager: INITIAL_USERS[0],
    });

    const rendered = renderEmailTemplate(
      {
        subject: 'Заключение {{conclusion_number}} для {{org_name}} (ИНН {{org_inn}})',
        body:
          'Здравствуйте, {{contact_name}}!\n' +
          'Объект: {{opo_name}}.\n' +
          'Рег. №: {{reg_number}}, дата рег.: {{reg_date}}, срок до: {{end_date}}.\n' +
          'Менеджер: {{manager_name}} ({{manager_email}}).',
      },
      ctx
    );

    expect(rendered.subject).toBe(
      'Заключение ЭПБ-2026-014 для ООО «ПромЭнерго» (ИНН 0077012345)'
    );
    expect(rendered.body).toContain('Здравствуйте, Петров Пётр Петрович!');
    expect(rendered.body).toContain('Объект: Склад ГСМ № 2.');
    expect(rendered.body).toContain('Рег. №: не присвоен, дата рег.: —, срок до: 10.02.2031.');
    expect(rendered.body).toContain(INITIAL_USERS[0].fullName);
  });

  it('resolves Russian dynamic placeholders ({{имя_клиента}}, {{номер_договора}}), contract tasks, and custom overrides', () => {
    const organization: Organization = {
      id: 'org-dyn',
      name: 'АО «СибНефть»',
      inn: '5406112233',
      phone: '+7 (383) 200-00-00',
      email: 'mail@sibneft.ru',
      director: 'Волков В.В.',
      addedDate: '2026-01-01',
      allowNotifications: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const contact: OrgContact = {
      id: 'cnt-dyn',
      organizationId: 'org-dyn',
      fullName: 'Соколова Анна Игоревна',
      contactType: 'pb_specialist',
      email: 'sokolova@sibneft.ru',
      isPrimary: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const contractTask: Task = {
      id: 'task-dogovor-1',
      title: 'Договор на проведение ЭПБ',
      description: 'Сопровождение ОПО',
      organizationId: 'org-dyn',
      assigneeId: INITIAL_USERS[0].id,
      assigneeIds: [INITIAL_USERS[0].id],
      authorId: INITIAL_USERS[0].id,
      createdAt: '2026-02-01T09:00:00Z',
      deadline: '2026-03-01T18:00:00Z',
      priority: 'medium',
      status: 'in_progress',
      taskType: 'dogovor',
      tags: ['Договор'],
      expertiseNumber: 'ДОГ-2026-018',
      expertiseDate: '2026-02-05',
      updatedAt: '2026-02-05T09:00:00Z',
    };

    const ctx = buildEmailTemplateContext({
      organization,
      contact,
      manager: INITIAL_USERS[0],
      tasks: [contractTask],
    });

    const template = {
      subject: 'По договору {{номер_договора}} для {{ org.name }}',
      body: 'Уважаемая {{имя_клиента}}! Договор № {{номер_договора}} от {{дата_договора}}. Выезд запланирован на {{дата_выезда}}.',
    };

    const inspectedBefore = inspectTemplatePlaceholders(template, ctx);
    expect(inspectedBefore.find((p) => p.tokenKey === 'имя_клиента')?.value).toBe(
      'Соколова Анна Игоревна'
    );
    expect(inspectedBefore.find((p) => p.tokenKey === 'номер_договора')?.value).toBe(
      'ДОГ-2026-018'
    );
    expect(inspectedBefore.find((p) => p.tokenKey === 'дата_выезда')?.needsInput).toBe(true);

    const rendered = renderEmailTemplate(template, ctx, {
      дата_выезда: '15.04.2026',
    });

    expect(rendered.subject).toBe('По договору ДОГ-2026-018 для АО «СибНефть»');
    expect(rendered.body).toBe(
      'Уважаемая Соколова Анна Игоревна! Договор № ДОГ-2026-018 от 05.02.2026. Выезд запланирован на 15.04.2026.'
    );
  });

  it('supports single-brace variables such as {organization_name} and {date}', () => {
    const organization: Organization = {
      id: 'org-single-brace',
      name: 'ООО «ЭнергоПром»',
      inn: '7702334455',
      phone: '+7 (495) 111-22-33',
      email: 'office@energoprom.ru',
      director: 'Смирнов С.С.',
      addedDate: '2026-01-01',
      allowNotifications: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const ctx = buildEmailTemplateContext({
      organization,
      manager: INITIAL_USERS[0],
    });

    const template = {
      subject: 'Уведомление для {organization_name} от {date}',
      body: 'Организация: {organization_name}, дата: {date}, ИНН: {inn}, менеджер: {{менеджер}}.',
    };

    const inspected = inspectTemplatePlaceholders(template, ctx);
    expect(inspected.find((p) => p.tokenKey === 'organization_name')?.token).toBe(
      '{organization_name}'
    );
    expect(inspected.find((p) => p.tokenKey === 'organization_name')?.value).toBe(
      'ООО «ЭнергоПром»'
    );
    expect(inspected.find((p) => p.tokenKey === 'date')?.token).toBe('{date}');
    expect(inspected.find((p) => p.tokenKey === 'date')?.value).toBe(ctx.current_date);

    const rendered = renderEmailTemplate(template, ctx);
    expect(rendered.subject).toBe(
      `Уведомление для ООО «ЭнергоПром» от ${ctx.current_date}`
    );
    expect(rendered.body).toContain('Организация: ООО «ЭнергоПром»');
    expect(rendered.body).toContain(`дата: ${ctx.current_date}`);
    expect(rendered.body).toContain('ИНН: 7702334455');
  });

  it('builds a properly URI-encoded mailto link', () => {
    const href = buildMailtoHref({
      to: 'client@example.ru',
      subject: 'Заключение ЭПБ № 12',
      body: 'Строка 1\nСтрока 2',
    });

    expect(href).toBe(
      `mailto:${encodeURIComponent('client@example.ru')}?subject=${encodeURIComponent(
        'Заключение ЭПБ № 12'
      )}&body=${encodeURIComponent('Строка 1\nСтрока 2')}`
    );
  });
});

describe('email templates storage CRUD and RBAC', () => {
  it('seeds initial templates on initStorage and supports create/update/delete/reset', () => {
    initStorage();
    const initial = getEmailTemplates();
    expect(initial.length).toBe(INITIAL_EMAIL_TEMPLATES.length);

    const created = saveEmailTemplate({
      name: 'Повторный запрос паспорта ТУ',
      category: 'documents_request',
      subject: 'Напоминание по документам: {{expertise_name}}',
      body: 'Добрый день, {{contact_name}}!',
    });

    expect(created.id).toBeTruthy();
    expect(getEmailTemplates().some((t) => t.id === created.id)).toBe(true);

    const updated = saveEmailTemplate({
      id: created.id,
      name: 'Повторный запрос паспорта ТУ (обн.)',
      category: 'documents_request',
      subject: created.subject,
      body: 'Обновлённый текст для {{org_name}}',
    });

    expect(updated.name).toBe('Повторный запрос паспорта ТУ (обн.)');
    expect(getEmailTemplates().length).toBe(INITIAL_EMAIL_TEMPLATES.length + 1);

    deleteEmailTemplate(created.id);
    expect(getEmailTemplates().some((t) => t.id === created.id)).toBe(false);

    // Modify list and verify reset restores defaults
    deleteEmailTemplate(INITIAL_EMAIL_TEMPLATES[0].id);
    expect(getEmailTemplates().length).toBe(INITIAL_EMAIL_TEMPLATES.length - 1);

    const restored = resetEmailTemplatesToDefaults();
    expect(restored.length).toBe(INITIAL_EMAIL_TEMPLATES.length);
    expect(getEmailTemplates().length).toBe(INITIAL_EMAIL_TEMPLATES.length);
  });

  it('allows operator to manage templates and blocks viewer from mutating templates or audit logs', () => {
    initStorage();
    const operator = INITIAL_USERS.find((u) => u.role === 'operator')!;
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;

    setCurrentUser(operator);
    const created = saveEmailTemplate({
      name: 'Шаблон менеджера-оператора',
      category: 'general',
      subject: 'Ответ по ЭПБ {{conclusion_number}}',
      body: 'Текст письма',
    });
    expect(created.name).toBe('Шаблон менеджера-оператора');

    recordEmailComposeAudit({
      templateName: created.name,
      recipientEmail: 'client@corp.ru',
      expertiseId: 'exp-1',
      expertiseLabel: 'ЭПБ-01',
      deliveryMethod: 'mailto',
    });
    const auditBeforeViewer = getAuditLogs().length;

    setCurrentUser(viewer);
    const countBefore = getEmailTemplates().length;

    expect(() =>
      saveEmailTemplate({
        name: 'Недопустимый шаблон',
        category: 'general',
        subject: 'Тема',
        body: 'Текст',
      })
    ).toThrow(/просмотра/i);

    expect(() => deleteEmailTemplate(created.id)).toThrow(/просмотра/i);
    expect(() => resetEmailTemplatesToDefaults()).toThrow(/просмотра/i);

    recordEmailComposeAudit({
      templateName: created.name,
      recipientEmail: 'client@corp.ru',
      expertiseId: 'exp-1',
      expertiseLabel: 'ЭПБ-01',
      deliveryMethod: 'clipboard',
    });

    expect(getEmailTemplates().length).toBe(countBefore);
    expect(getAuditLogs().length).toBe(auditBeforeViewer);
  });

  it('persists template attachments and generates multipart .eml drafts with embedded files', () => {
    initStorage();

    const samplePdfDataUrl =
      'data:application/pdf;base64,' + btoa('%PDF-1.4 sample contract form');
    const saved = saveEmailTemplate({
      name: 'Запрос документов с бланком договора',
      category: 'documents_request',
      subject: 'Договор и запрос для {{org_name}}',
      body: 'Здравствуйте! Во вложении типовой бланк договора.',
      attachments: [
        {
          id: 'att-contract-1',
          name: 'Бланк_договора_ЭПБ.pdf',
          size: 32,
          type: 'application/pdf',
          dataUrl: samplePdfDataUrl,
          uploadedAt: '2026-03-01T10:00:00Z',
          uploadedBy: 'Администратор',
        },
      ],
    });

    const loaded = getEmailTemplates().find((t) => t.id === saved.id);
    expect(loaded?.attachments?.length).toBe(1);
    expect(loaded?.attachments?.[0].name).toBe('Бланк_договора_ЭПБ.pdf');

    const cloned = cloneTemplateAttachments(loaded?.attachments);
    expect(cloned.length).toBe(1);
    expect(cloned[0]).not.toBe(loaded?.attachments?.[0]);

    const eml = buildEmlDraft({
      to: 'client@example.ru',
      from: 'manager@pb-crm.ru',
      subject: 'Договор и запрос для ООО «ПромЭнерго»',
      body: 'Здравствуйте!\nВо вложении типовой бланк договора.',
      attachments: cloned,
    });

    expect(eml).toContain('X-Unsent: 1');
    expect(eml).toContain('To: client@example.ru');
    expect(eml).toContain('Content-Type: multipart/mixed; boundary="');
    expect(eml).toContain('Content-Disposition: attachment; filename="=?UTF-8?B?');
    expect(eml).toContain('Content-Transfer-Encoding: base64');

    const emlNoAtt = buildEmlDraft({
      to: 'client@example.ru',
      subject: 'Plain draft',
      body: 'Body text',
      attachments: [],
    });
    expect(emlNoAtt).toContain('Content-Type: text/plain; charset="UTF-8"');
    expect(emlNoAtt).not.toContain('multipart/mixed');

    recordEmailComposeAudit({
      templateName: saved.name,
      recipientEmail: 'client@example.ru',
      expertiseId: 'exp-1',
      expertiseLabel: 'ЭПБ-01',
      deliveryMethod: 'eml',
      attachmentsCount: 1,
    });
    const latestAudit = getAuditLogs()[0];
    expect(latestAudit.action).toBe('email_draft_downloaded');
    expect(latestAudit.details).toContain('вложений: 1');
  });

  it('tracks version history on create/update, skips no-op saves, and restores previous versions non-destructively', () => {
    initStorage();
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;

    // Seeded template without explicit versions still exposes v1 fallback and preserves v1 on first edit
    const seeded = getEmailTemplates()[0];
    expect(getEmailTemplateVersions(seeded)).toHaveLength(1);
    const updatedSeeded = saveEmailTemplate({
      id: seeded.id,
      name: seeded.name,
      category: seeded.category,
      subject: `${seeded.subject} [ред.]`,
      body: seeded.body,
      versionComment: 'Добавлена пометка в тему',
    });
    expect(updatedSeeded.version).toBe(2);
    expect(getEmailTemplateVersions(updatedSeeded).map((v) => v.version)).toEqual([2, 1]);

    // Create new template -> v1
    const v1 = saveEmailTemplate({
      name: 'Версионируемый шаблон',
      category: 'documents_request',
      subject: 'Запрос v1 для {organization_name}',
      body: 'Первая версия текста от {date}',
      libraryDocumentIds: ['lib-doc-1'],
    });
    expect(v1.version).toBe(1);
    expect(v1.versions?.length).toBe(1);

    // No-op save without changes or comment keeps version at 1
    const noOp = saveEmailTemplate({
      id: v1.id,
      name: 'Версионируемый шаблон',
      category: 'documents_request',
      subject: 'Запрос v1 для {organization_name}',
      body: 'Первая версия текста от {date}',
      libraryDocumentIds: ['lib-doc-1'],
    });
    expect(noOp.version).toBe(1);
    expect(noOp.versions?.length).toBe(1);

    // Update content -> v2
    const v2 = saveEmailTemplate({
      id: v1.id,
      name: 'Версионируемый шаблон (ред. 2)',
      category: 'documents_request',
      subject: 'Запрос v2 для {organization_name}',
      body: 'Обновлённый текст от {date}',
      libraryDocumentIds: ['lib-doc-1', 'lib-doc-2'],
      versionComment: 'Расширен список вложений',
    });
    expect(v2.version).toBe(2);
    const versionsBeforeRestore = getEmailTemplateVersions(v2);
    expect(versionsBeforeRestore.map((v) => v.version)).toEqual([2, 1]);
    expect(versionsBeforeRestore[0].comment).toBe('Расширен список вложений');

    const v1Snapshot = versionsBeforeRestore.find((v) => v.version === 1)!;
    const diff = getEmailTemplateVersionDiff(v1Snapshot, v2);
    expect(diff.hasAnyChange).toBe(true);
    expect(diff.subjectChanged).toBe(true);
    expect(diff.bodyChanged).toBe(true);
    expect(diff.libraryDocsChanged).toBe(true);

    // Restore v1 -> creates v3 with v1 content, keeping v2 in history
    const restored = restoreEmailTemplateVersion(v2.id, v1Snapshot.id);
    expect(restored.version).toBe(3);
    expect(restored.subject).toBe('Запрос v1 для {organization_name}');
    expect(restored.body).toBe('Первая версия текста от {date}');
    expect(restored.libraryDocumentIds).toEqual(['lib-doc-1']);
    expect(restored.versions?.map((v) => v.version)).toEqual([3, 2, 1]);
    expect(restored.versions?.[0].restoredFromVersion).toBe(1);

    // Viewer cannot restore versions
    setCurrentUser(viewer);
    expect(() => restoreEmailTemplateVersion(v2.id, v1Snapshot.id)).toThrow(/просмотра/i);
  });

  it('resolvePreferredRecipientEmail выбирает основной контакт, затем общий и дополнительный email организации', () => {
    const org: Organization = {
      id: 'org-bulk',
      name: 'ООО «Промтест»',
      inn: '7701234567',
      address: 'г. Москва',
      contactPerson: 'Иванов',
      phone: '+79990001122',
      email: 'info@promtest.ru',
      additionalEmail: 'reserve@promtest.ru',
      addedDate: '2026-01-01',
      allowNotifications: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const secondary: OrgContact = {
      id: 'c-1',
      organizationId: 'org-bulk',
      fullName: 'Петров П.П.',
      contactType: 'pb_specialist',
      email: 'petrov@promtest.ru',
      isPrimary: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };
    const primary: OrgContact = {
      id: 'c-2',
      organizationId: 'org-bulk',
      fullName: 'Сидорова А.В.',
      contactType: 'director',
      email: 'director@promtest.ru',
      isPrimary: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    expect(
      resolvePreferredRecipientEmail({ organization: org, orgContacts: [secondary, primary] }).email
    ).toBe('director@promtest.ru');
    expect(
      resolvePreferredRecipientEmail({ organization: org, orgContacts: [secondary] }).email
    ).toBe('petrov@promtest.ru');
    expect(
      resolvePreferredRecipientEmail({ organization: org, orgContacts: [] }).email
    ).toBe('info@promtest.ru');
    expect(
      resolvePreferredRecipientEmail({
        organization: { ...org, email: '' },
        orgContacts: [],
      }).email
    ).toBe('reserve@promtest.ru');
  });

  it('buildMailtoHref формирует скрытую копию (bcc) без дублей и buildEmailTemplateContext берёт данные из ЗЭПБ', () => {
    const href = buildMailtoHref({
      bcc: ['a@test.ru', 'A@test.ru', 'b@test.ru', ' '],
      subject: 'Уведомление ЭПБ',
      body: 'Добрый день',
    });
    expect(href).toContain('mailto:?bcc=a%40test.ru,b%40test.ru');
    expect(href).toContain('subject=');

    const zepb: ZepbRegistryRecord = {
      id: 'zepb-1',
      regNumber: '77-ТУ-00999-2026',
      regDate: '2026-02-01',
      erulNumber: 'ЕРУЛ-1',
      applicant: 'ООО «Заказчик ЗЭПБ»',
      applicantInnIp: '',
      applicantInnOrg: '7709998877',
      termUntil: '2031-02-01',
      zepbName: 'ЭПБ котла парового',
      expertiseObject: 'Котёл ДКВр-10',
      expertOrgName: 'ООО «Эксперт»',
      expertOrgInn: '7701112233',
      conclusionVerdict: 'Соответствует требованиям',
      conclusionNumber: '77-ТУ-00999-2026',
      signingDate: '2026-01-25',
      exclusionDate: '',
      importedAt: '2026-02-02T00:00:00Z',
      updatedAt: '2026-02-02T00:00:00Z',
    };
    const ctx = buildEmailTemplateContext({ registryRecord: zepb });
    expect(ctx.org_name).toBe('ООО «Заказчик ЗЭПБ»');
    expect(ctx.org_inn).toBe('7709998877');
    expect(ctx.reg_number).toBe('77-ТУ-00999-2026');
    expect(ctx.opo_name).toBe('Котёл ДКВр-10');
  });
});

