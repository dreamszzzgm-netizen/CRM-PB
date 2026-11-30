import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildEmailTemplateContext,
  buildMailtoHref,
  INITIAL_EMAIL_TEMPLATES,
  inspectTemplatePlaceholders,
  renderEmailTemplate,
} from './email-templates';
import {
  deleteEmailTemplate,
  getAuditLogs,
  getEmailTemplates,
  initStorage,
  recordEmailComposeAudit,
  resetEmailTemplatesToDefaults,
  saveEmailTemplate,
  setCurrentUser,
  STORAGE_KEYS,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import { Expertise, HazardObject, OrgContact, Organization, Task } from '../types';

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
});
