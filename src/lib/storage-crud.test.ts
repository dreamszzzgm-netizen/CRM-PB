import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEYS,
  deleteDocument,
  deleteExpertise,
  deleteHazardObject,
  deleteOrganization,
  deleteOrgContact,
  deleteTask,
  getAuditLogs,
  getDocuments,
  getExpertises,
  getHazardObjects,
  getOrgContacts,
  getOrganizations,
  getTaskById,
  getTasks,
  saveDocument,
  saveExpertise,
  saveHazardObject,
  saveOrganization,
  saveOrgContact,
  saveTask,
  setCurrentUser,
} from './storage';
import { INITIAL_USERS } from './mock-data';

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

const EMPTY_KEYS = [
  STORAGE_KEYS.ORGANIZATIONS,
  STORAGE_KEYS.ORG_CONTACTS,
  STORAGE_KEYS.HAZARD_OBJECTS,
  STORAGE_KEYS.DOCUMENTS,
  STORAGE_KEYS.EXPERTISES,
  STORAGE_KEYS.TASKS,
  STORAGE_KEYS.PROJECTS,
  STORAGE_KEYS.PROJECT_TEMPLATES,
  STORAGE_KEYS.AUDIT_LOGS,
];

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  for (const key of EMPTY_KEYS) {
    storage.setItem(key, '[]');
  }
  setCurrentUser(INITIAL_USERS[0]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function latestAudit() {
  return getAuditLogs()[0];
}

function createOrganization() {
  return saveOrganization({ name: 'ООО «Тестовая организация»', inn: '0077012345' });
}

describe('CRUD организаций', () => {
  it('создаёт организацию с дефолтами и сохраняет ИНН строкой', () => {
    const org = createOrganization();

    expect(org.id).toMatch(/^org-/);
    expect(org.inn).toBe('0077012345');
    expect(typeof org.inn).toBe('string');
    expect(org.orgType).toBe('legal_entity');
    expect(org.archived).toBe(false);
    expect(org.addedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getOrganizations()).toHaveLength(1);
    expect(latestAudit()).toMatchObject({
      action: 'created',
      entityType: 'organization',
      entityId: org.id,
    });
  });

  it('обновляет организацию, сохраняя createdAt и неуказанные поля', () => {
    const created = saveOrganization({
      name: 'ООО «Тестовая организация»',
      inn: '0077012345',
      shortName: 'Тестовая',
      phone: '+7 (495) 000-00-00',
    });

    const updated = saveOrganization({
      id: created.id,
      name: 'ООО «Тестовая организация 2»',
      inn: created.inn,
      phone: '+7 (495) 111-11-11',
    });

    expect(updated.shortName).toBe('Тестовая');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(updated.phone).toBe('+7 (495) 111-11-11');
    expect(getOrganizations()).toHaveLength(1);
    expect(latestAudit().action).toBe('updated');
  });

  it('удаляет организацию каскадно, но не трогает задачи', () => {
    const org = createOrganization();
    const opo = saveHazardObject({ organizationId: org.id, name: 'Площадка № 1' });
    const doc = saveDocument({
      organizationId: org.id,
      docType: 'Паспорт',
      fileName: 'passport.pdf',
    });
    const expertise = saveExpertise({ organizationId: org.id, name: 'ЭПБ резервуара' });
    const task = saveTask({
      organizationId: org.id,
      title: 'Проверить документы',
      taskType: 'other',
    });

    deleteOrganization(org.id);

    expect(getOrganizations()).toHaveLength(0);
    expect(getHazardObjects().some((item) => item.id === opo.id)).toBe(false);
    expect(getDocuments().some((item) => item.id === doc.id)).toBe(false);
    expect(getExpertises().some((item) => item.id === expertise.id)).toBe(false);
    expect(getTasks().some((item) => item.id === task.id)).toBe(true);
    expect(latestAudit()).toMatchObject({
      action: 'deleted',
      entityType: 'organization',
      entityId: org.id,
    });
  });
});

describe('CRUD контактов организации', () => {
  it('оставляет только один основной контакт в организации', () => {
    const org = createOrganization();
    const first = saveOrgContact({
      organizationId: org.id,
      fullName: 'Иванов Иван Иванович',
      isPrimary: true,
    });
    const second = saveOrgContact({
      organizationId: org.id,
      fullName: 'Петров Пётр Петрович',
      isPrimary: true,
    });

    const contacts = getOrgContacts(org.id);
    expect(contacts).toHaveLength(2);
    expect(contacts.find((item) => item.id === first.id)?.isPrimary).toBe(false);
    expect(contacts.find((item) => item.id === second.id)?.isPrimary).toBe(true);
  });

  it('мягко удаляет контакт и показывает его только с includeDeleted', () => {
    const org = createOrganization();
    const contact = saveOrgContact({
      organizationId: org.id,
      fullName: 'Иванов Иван Иванович',
      isPrimary: true,
    });

    deleteOrgContact(contact.id);

    expect(getOrgContacts(org.id)).toHaveLength(0);
    const archived = getOrgContacts(org.id, true);
    expect(archived).toHaveLength(1);
    expect(archived[0].deletedAt).toBeTruthy();
    expect(latestAudit().action).toBe('deleted');
  });

  it('обновляет контакт, сохраняя createdAt и незаполненные поля', () => {
    const org = createOrganization();
    const created = saveOrgContact({
      organizationId: org.id,
      fullName: 'Иванов Иван Иванович',
      position: 'Главный инженер',
      phone: '+7 (495) 000-00-00',
    });

    const updated = saveOrgContact({
      id: created.id,
      organizationId: org.id,
      fullName: 'Иванов И. И.',
      email: 'ivanov@example.ru',
    });

    expect(updated.position).toBe('Главный инженер');
    expect(updated.phone).toBe('+7 (495) 000-00-00');
    expect(updated.email).toBe('ivanov@example.ru');
    expect(updated.createdAt).toBe(created.createdAt);
    expect(getOrgContacts(org.id)).toHaveLength(1);
  });
});

describe('CRUD ОПО', () => {
  it('создаёт ОПО с классом III по умолчанию', () => {
    const org = createOrganization();
    const opo = saveHazardObject({ organizationId: org.id, name: 'Площадка № 1' });

    expect(opo.id).toMatch(/^opo-/);
    expect(opo.hazardClass).toBe('III');
    expect(opo.regNumber).toBe('');
    expect(opo.address).toBe('');
    expect(latestAudit()).toMatchObject({
      action: 'created',
      entityType: 'hazard_object',
      entityId: opo.id,
    });
  });

  it('обновляет ОПО без дублирования и сохраняет заводской номер', () => {
    const org = createOrganization();
    const created = saveHazardObject({
      organizationId: org.id,
      name: 'Площадка № 1',
      regNumber: 'А01-00001',
      factoryNumber: 'F-001',
    });

    const updated = saveHazardObject({
      id: created.id,
      organizationId: org.id,
      name: 'Площадка № 1 (обновлена)',
      regNumber: created.regNumber,
      factoryNumber: created.factoryNumber,
      hazardClass: created.hazardClass,
    });

    expect(updated.factoryNumber).toBe('F-001');
    expect(updated.regNumber).toBe('А01-00001');
    expect(getHazardObjects()).toHaveLength(1);
    expect(latestAudit().action).toBe('updated');
  });

  it('удаляет ОПО и пишет аудит', () => {
    const org = createOrganization();
    const opo = saveHazardObject({ organizationId: org.id, name: 'Площадка № 1' });

    deleteHazardObject(opo.id);

    expect(getHazardObjects()).toHaveLength(0);
    expect(latestAudit()).toMatchObject({
      action: 'deleted',
      entityType: 'hazard_object',
      entityId: opo.id,
    });
  });
});

describe('CRUD документов', () => {
  it('создаёт документ с дефолтными сроком, версией и путём', () => {
    const org = createOrganization();
    const doc = saveDocument({
      organizationId: org.id,
      docType: 'Паспорт',
      fileName: 'passport.pdf',
      fileDataUrl: 'data:application/pdf;base64,AAAA',
    });

    expect(doc.id).toMatch(/^doc-/);
    expect(doc.term).toBe(5);
    expect(doc.version).toBe(1);
    expect(doc.filePath).toBe('/uploads/passport.pdf');
    expect(doc.fileSize).toBeGreaterThan(0);
    expect(doc.endDate > doc.date).toBe(true);
    expect(doc.fileDataUrl).toBe('data:application/pdf;base64,AAAA');
    expect(latestAudit()).toMatchObject({
      action: 'created',
      entityType: 'document',
      entityId: doc.id,
    });
  });

  it('обновляет документ без дублирования и сохраняет идентификатор', () => {
    const org = createOrganization();
    const created = saveDocument({
      organizationId: org.id,
      docType: 'Паспорт',
      fileName: 'passport.pdf',
    });

    const updated = saveDocument({
      ...created,
      fileName: 'passport-2026.pdf',
      term: 3,
      endDate: '2030-01-01',
    });

    expect(updated.id).toBe(created.id);
    expect(updated.fileName).toBe('passport-2026.pdf');
    expect(updated.term).toBe(3);
    expect(getDocuments()).toHaveLength(1);
    expect(latestAudit().action).toBe('updated');
  });

  it('удаляет документ и пишет аудит', () => {
    const org = createOrganization();
    const doc = saveDocument({
      organizationId: org.id,
      docType: 'Паспорт',
      fileName: 'passport.pdf',
    });

    deleteDocument(doc.id);

    expect(getDocuments()).toHaveLength(0);
    expect(latestAudit()).toMatchObject({
      action: 'deleted',
      entityType: 'document',
      entityId: doc.id,
    });
  });
});

describe('CRUD экспертиз', () => {
  it('создаёт экспертизу с дефолтами и сохраняет номера строками', () => {
    const org = createOrganization();
    const expertise = saveExpertise({
      organizationId: org.id,
      name: 'ЭПБ резервуара',
      regNumber: '0001',
      conclusionNumber: 'ЭПБ-0001',
    });

    expect(expertise.id).toMatch(/^exp-/);
    expect(expertise.type).toBe('ТУ');
    expect(expertise.term).toBe(5);
    expect(expertise.status).toBe('in_progress');
    expect(expertise.expertName).toBe(INITIAL_USERS[0].fullName);
    expect(expertise.regNumber).toBe('0001');
    expect(expertise.conclusionNumber).toBe('ЭПБ-0001');
    expect(latestAudit()).toMatchObject({
      action: 'created',
      entityType: 'expertise',
      entityId: expertise.id,
    });
  });

  it('обновляет экспертизу, сохраняя номера, участников и createdAt', () => {
    const org = createOrganization();
    const created = saveExpertise({
      organizationId: org.id,
      name: 'ЭПБ резервуара',
      regNumber: '0001',
      conclusionNumber: 'ЭПБ-0001',
      participants: [
        {
          id: 'participant-1',
          fullName: 'Сидоров С. С.',
          role: 'Эксперт',
          certificateNumber: 'СЕРТ-001',
        },
      ],
    });

    const updated = saveExpertise({
      id: created.id,
      organizationId: org.id,
      name: 'ЭПБ резервуара (обновлена)',
    });

    expect(updated.regNumber).toBe('0001');
    expect(updated.conclusionNumber).toBe('ЭПБ-0001');
    expect(updated.participants).toEqual(created.participants);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(getExpertises()).toHaveLength(1);
    expect(latestAudit().action).toBe('updated');
  });

  it('удаляет экспертизу и пишет аудит', () => {
    const org = createOrganization();
    const expertise = saveExpertise({ organizationId: org.id, name: 'ЭПБ резервуара' });

    deleteExpertise(expertise.id);

    expect(getExpertises()).toHaveLength(0);
    expect(latestAudit()).toMatchObject({
      action: 'deleted',
      entityType: 'expertise',
      entityId: expertise.id,
    });
  });
});

describe('CRUD задач', () => {
  it('создаёт задачу с чек-листом из шаблона и привязывает пункты к taskId', () => {
    const org = createOrganization();
    const task = saveTask({
      organizationId: org.id,
      title: 'Провести ЭПБ',
      taskType: 'expertiza_pb',
    });

    expect(task.status).toBe('new');
    expect(task.priority).toBe('medium');
    expect(task.assigneeId).toBe(INITIAL_USERS[0].id);
    expect(task.checklist?.length).toBeGreaterThan(0);
    expect(task.checklist?.every((item) => item.taskId === task.id)).toBe(true);
    expect(task.checklist?.map((item) => item.sortOrder)).toEqual(
      task.checklist?.map((_, index) => index + 1)
    );
    expect(latestAudit()).toMatchObject({
      action: 'created',
      entityType: 'task',
      entityId: task.id,
    });
  });

  it('привязывает явно переданный чек-лист к созданной задаче', () => {
    const org = createOrganization();
    const task = saveTask({
      organizationId: org.id,
      title: 'Задача с чек-листом',
      taskType: 'other',
      checklist: [
        {
          id: 'checklist-1',
          taskId: '',
          text: 'Первый шаг',
          isChecked: false,
          sortOrder: 1,
        },
      ],
    });

    expect(task.checklist).toHaveLength(1);
    expect(task.checklist?.[0].taskId).toBe(task.id);
  });

  it('обновляет задачу, сохраняя проектную привязку и зависимости', () => {
    const org = createOrganization();
    const created = saveTask({
      organizationId: org.id,
      title: 'Задача проекта',
      taskType: 'other',
      projectId: 'project-1',
      projectStageId: 'stage-1',
      dependsOnTaskIds: ['task-predecessor'],
    });

    const updated = saveTask({
      id: created.id,
      organizationId: org.id,
      title: 'Задача проекта (обновлена)',
    });

    expect(updated.projectId).toBe('project-1');
    expect(updated.projectStageId).toBe('stage-1');
    expect(updated.dependsOnTaskIds).toEqual(['task-predecessor']);
    expect(updated.createdAt).toBe(created.createdAt);
    expect(getTaskById(created.id)?.title).toBe('Задача проекта (обновлена)');
    expect(getTasks()).toHaveLength(1);
  });

  it('удаляет задачу и пишет аудит', () => {
    const org = createOrganization();
    const task = saveTask({
      organizationId: org.id,
      title: 'Удаляемая задача',
      taskType: 'other',
    });

    deleteTask(task.id);

    expect(getTasks()).toHaveLength(0);
    expect(getAuditLogs().some((log) => log.action === 'deleted' && log.entityId === task.id)).toBe(
      true
    );
  });
});
