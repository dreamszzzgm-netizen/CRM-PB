import { describe, it, expect } from 'vitest';
import {
  buildOrgCalendarEntries,
  buildOrgContracts,
  buildOrgHistoryTimeline,
  canExportEpbConclusion,
  computeOrgDeleteImpact,
} from './org-hub';
import {
  AuditLog,
  CalendarEventItem,
  DocumentItem,
  Expertise,
  HazardObject,
  OrgContact,
  Organization,
  Task,
} from '../types';

const ts = '2025-01-10T09:00:00.000Z';

const mockOrg: Organization = {
  id: 'org-1',
  name: 'ООО «ПромСталь»',
  inn: '7701234567',
  address: 'г. Москва',
  contactPerson: 'Иванов И.И.',
  phone: '+7 (495) 000-00-00',
  email: 'info@promstal.ru',
  addedDate: '2025-01-10',
  allowNotifications: true,
  createdAt: ts,
  updatedAt: '2025-02-01T12:00:00.000Z',
};

const makeOpo = (overrides: Partial<HazardObject> & { id: string; organizationId: string; name: string }): HazardObject => ({
  address: 'Москва',
  regNumber: 'А01',
  hazardClass: 'II',
  createdAt: ts,
  updatedAt: ts,
  ...overrides,
});

const makeTask = (overrides: Partial<Task> & { id: string; title: string; organizationId: string }): Task => ({
  description: '',
  assigneeId: 'u1',
  assigneeIds: ['u1'],
  authorId: 'u1',
  createdAt: ts,
  updatedAt: ts,
  deadline: '2026-06-01',
  priority: 'medium',
  status: 'new',
  taskType: 'other',
  tags: [],
  checklist: [],
  ...overrides,
});

const makeDoc = (overrides: Partial<DocumentItem> & { id: string; organizationId: string; docType: string; fileName: string }): DocumentItem => ({
  date: '2025-01-15',
  term: 1,
  endDate: '2026-01-15',
  version: 1,
  createdAt: ts,
  updatedAt: ts,
  ...overrides,
});

describe('org-hub helpers', () => {
  it('computes accurate deletion impact counts and recommendation', () => {
    const opos: HazardObject[] = [
      makeOpo({ id: 'opo-1', organizationId: 'org-1', name: 'Цех №1', hazardClass: 'II' }),
      makeOpo({ id: 'opo-2', organizationId: 'org-2', name: 'Цех №2', hazardClass: 'III' }),
    ];
    const exps: Expertise[] = [
      {
        id: 'exp-1',
        organizationId: 'org-1',
        name: 'ЭПБ крана',
        type: 'ТУ',
        date: '2025-01-15',
        term: 5,
        endDate: '2030-01-15',
        expertName: 'Петров',
        verdict: 'Соответствует',
        status: 'approved',
        createdAt: ts,
        updatedAt: ts,
      },
    ];
    const docs: DocumentItem[] = [
      makeDoc({
        id: 'doc-1',
        organizationId: 'org-1',
        docType: 'Договор с ПАСФ',
        fileName: 'contract.pdf',
      }),
    ];
    const tasks: Task[] = [
      makeTask({
        id: 'task-1',
        title: 'Проверка',
        organizationId: 'org-1',
      }),
    ];
    const contacts: OrgContact[] = [
      {
        id: 'c-1',
        organizationId: 'org-1',
        fullName: 'Сидоров С.С.',
        contactType: 'chief_engineer',
        isPrimary: true,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'c-deleted',
        organizationId: 'org-1',
        fullName: 'Удалённый',
        contactType: 'other',
        isPrimary: false,
        createdAt: ts,
        updatedAt: ts,
        deletedAt: '2025-02-01T00:00:00.000Z',
      },
    ];

    const impact = computeOrgDeleteImpact({
      orgId: 'org-1',
      hazardObjects: opos,
      expertises: exps,
      documents: docs,
      tasks,
      orgContacts: contacts,
    });

    expect(impact.oposCount).toBe(1);
    expect(impact.expertisesCount).toBe(1);
    expect(impact.documentsCount).toBe(1);
    expect(impact.tasksCount).toBe(1);
    expect(impact.contactsCount).toBe(1);
    expect(impact.hasLinkedData).toBe(true);
    expect(impact.summaryText).toContain('ОПО: 1');
    expect(impact.summaryText).toContain('Архивировать');
  });

  it('aggregates organization contracts from tasks and contract documents', () => {
    const tasks: Task[] = [
      makeTask({
        id: 't-dogovor',
        title: 'Договор № 12-ЭПБ',
        taskType: 'dogovor',
        organizationId: 'org-1',
        priority: 'high',
        status: 'in_progress',
        deadline: '2026-06-01',
        createdAt: '2026-01-10T10:00:00.000Z',
      }),
      makeTask({
        id: 't-other',
        title: 'Обычная задача',
        taskType: 'other',
        organizationId: 'org-1',
        priority: 'low',
        status: 'new',
        createdAt: '2026-01-12T10:00:00.000Z',
      }),
    ];
    const docs: DocumentItem[] = [
      makeDoc({
        id: 'd-contract',
        organizationId: 'org-1',
        docType: 'Договор с ПАСФ',
        fileName: 'pasf_2026.pdf',
        date: '2026-02-01',
        term: 1,
        endDate: '2027-02-01',
      }),
      makeDoc({
        id: 'd-license',
        organizationId: 'org-1',
        docType: 'Лицензия Ростехнадзора',
        fileName: 'license.pdf',
        date: '2025-01-01',
        term: 5,
        endDate: '2030-01-01',
      }),
    ];

    const contracts = buildOrgContracts({
      orgId: 'org-1',
      tasks,
      documents: docs,
      now: new Date('2026-03-01T00:00:00Z'),
    });

    expect(contracts).toHaveLength(2);
    expect(contracts[0].kind).toBe('document');
    expect(contracts[1].kind).toBe('task');
    expect(contracts[1].isOverdue).toBe(false);
  });

  it('aggregates organization calendar events, task deadlines, documents, and expertises', () => {
    const events: CalendarEventItem[] = [
      {
        id: 'ev-1',
        title: 'Выезд на объект',
        date: '2026-03-10',
        eventType: 'visit',
        organizationId: 'org-1',
        createdById: 'u1',
        createdByName: 'admin',
        createdAt: '2026-03-01T10:00:00Z',
        updatedAt: '2026-03-01T10:00:00Z',
      },
    ];
    const tasks: Task[] = [
      makeTask({
        id: 't-1',
        title: 'Согласование отчёта',
        taskType: 'expertiza_pb',
        organizationId: 'org-1',
        priority: 'high',
        status: 'in_progress',
        deadline: '2026-02-20',
      }),
    ];

    const items = buildOrgCalendarEntries({
      orgId: 'org-1',
      calendarEvents: events,
      tasks,
      documents: [],
      expertises: [],
      now: new Date('2026-03-01T00:00:00Z'),
    });

    expect(items).toHaveLength(2);
    expect(items[0].urgency).toBe('overdue');
    expect(items[1].source).toBe('event');
    expect(items[1].urgency).toBe('soon');
  });

  it('aggregates audit logs across all linked organization entities chronologically', () => {
    const logs: AuditLog[] = [
      {
        id: 'log-1',
        userId: 'u1',
        username: 'admin',
        action: 'created',
        entityType: 'opo',
        entityId: 'opo-1',
        details: 'Добавлен ОПО «Котельная»',
        createdAt: '2026-02-10T10:00:00Z',
      },
      {
        id: 'log-other',
        userId: 'u1',
        username: 'admin',
        action: 'created',
        entityType: 'opo',
        entityId: 'opo-999',
        details: 'Чужой объект',
        createdAt: '2026-02-11T10:00:00Z',
      },
    ];

    const timeline = buildOrgHistoryTimeline({
      org: mockOrg,
      auditLogs: logs,
      hazardObjects: [
        makeOpo({ id: 'opo-1', organizationId: 'org-1', name: 'Котельная', hazardClass: 'III' }),
      ],
      expertises: [],
      documents: [],
      tasks: [],
      orgContacts: [],
      calendarEvents: [],
    });

    expect(timeline.map((item) => item.id)).toEqual([
      'log-1',
      'milestone-created-org-1',
    ]);
  });

  it('запрещает экспорт заключения ЭПБ роли viewer', () => {
    expect(canExportEpbConclusion('admin')).toBe(true);
    expect(canExportEpbConclusion('operator')).toBe(true);
    expect(canExportEpbConclusion('viewer')).toBe(false);
  });
});
