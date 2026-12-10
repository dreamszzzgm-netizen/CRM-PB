import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STORAGE_KEYS,
  StorageConflictError,
  StorageWriteError,
  bulkDeleteExpertisesAndRegistry,
  bulkDeleteTasks,
  bulkUpdateExpertisesStatus,
  bulkUpdateTasksAssignee,
  bulkUpdateTasksStatus,
  createOrganizationsFromZepb,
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
  getZepbRegistry,
  importZepbRegistry,
  resetToDemoData,
  saveDocument,
  saveExpertise,
  saveHazardObject,
  saveOrganization,
  saveOrgContact,
  saveTask,
  setCurrentUser,
  subscribeStorage,
} from './storage';
import { INITIAL_ORGANIZATIONS, INITIAL_TASKS, INITIAL_USERS } from './mock-data';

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

  it('очищает ссылки на организацию и её объекты во всех связанных коллекциях', () => {
    const parent = saveOrganization({ name: 'ПАО «Холдинг»', inn: '7707083893' });
    const child = saveOrganization({
      name: 'ООО «Дочка»',
      inn: '7707083894',
      parentOrganizationId: parent.id,
    });
    const opo = saveHazardObject({ organizationId: parent.id, name: 'Площадка № 1' });
    const exp = saveExpertise({ organizationId: parent.id, name: 'ЭПБ здания' });
    const contact = saveOrgContact({ organizationId: parent.id, fullName: 'Иванов И.И.' });
    const task = saveTask({
      organizationId: parent.id,
      opoLinks: [{ id: 'link-1', taskId: '', opoId: opo.id, opoName: opo.name }],
      expertiseId: exp.id,
      title: 'Историческая задача',
      taskType: 'other',
    });

    storage.setItem(
      STORAGE_KEYS.PROJECTS,
      JSON.stringify([
        {
          id: 'proj-1',
          organizationId: parent.id,
          hazardObjectId: opo.id,
          name: 'Проект 1',
          status: 'active',
        },
      ])
    );
    storage.setItem(
      STORAGE_KEYS.CALENDAR_EVENTS,
      JSON.stringify([
        {
          id: 'cal-1',
          title: 'Выезд',
          organizationId: parent.id,
          hazardObjectId: opo.id,
        },
      ])
    );
    deleteOrganization(parent.id);

    expect(getOrganizations().find((o) => o.id === child.id)?.parentOrganizationId).toBeUndefined();
    expect(getOrgContacts(parent.id, true)).toHaveLength(0);
    const detachedTask = getTasks().find((t) => t.id === task.id);
    expect(detachedTask?.organizationId).toBe('');
    expect(detachedTask?.opoLinks).toEqual([]);
    expect(detachedTask?.expertiseId).toBeUndefined();

    const projects = JSON.parse(storage.getItem(STORAGE_KEYS.PROJECTS)!);
    expect(projects[0].organizationId).toBe('');
    expect(projects[0].hazardObjectId).toBeUndefined();
    expect(projects[0].status).toBe('cancelled');

    const calendarEvents = JSON.parse(storage.getItem(STORAGE_KEYS.CALENDAR_EVENTS)!);
    expect(calendarEvents[0].organizationId).toBeUndefined();
    expect(calendarEvents[0].hazardObjectId).toBeUndefined();

    expect(contact.id).toBeTruthy();
  });

  it('откатывает запись и не пишет ложный аудит при ошибке localStorage.setItem', () => {
    const existing = createOrganization();
    const orgsBefore = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    const logsBefore = storage.getItem(STORAGE_KEYS.AUDIT_LOGS);

    const origSetItem = storage.setItem.bind(storage);
    let failNext = true;
    storage.setItem = (key: string, value: string) => {
      if (failNext && key === STORAGE_KEYS.AUDIT_LOGS) {
        failNext = false;
        throw new Error('QuotaExceededError');
      }
      origSetItem(key, value);
    };

    expect(() =>
      saveOrganization({
        id: existing.id,
        name: 'Несохранённое имя',
        inn: existing.inn,
      })
    ).toThrow(StorageWriteError);

    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(orgsBefore);
    expect(storage.getItem(STORAGE_KEYS.AUDIT_LOGS)).toBe(logsBefore);
  });

  it('выбрасывает StorageConflictError при устаревшем expectedUpdatedAt и синхронизирует storage-события', () => {
    const created = createOrganization();
    const updatedInTab2 = saveOrganization({
      id: created.id,
      name: 'Обновлено во вкладке 2',
      inn: created.inn,
    });

    expect(() =>
      saveOrganization(
        {
          id: created.id,
          name: 'Конфликт из вкладки 1',
          inn: created.inn,
        },
        { expectedUpdatedAt: created.updatedAt }
      )
    ).toThrow(StorageConflictError);

    expect(getOrganizations()[0].name).toBe(updatedInTab2.name);

    const listeners = new Map<string, Set<EventListener>>();
    vi.stubGlobal('window', {
      addEventListener: (type: string, cb: EventListener) => {
        const set = listeners.get(type) || new Set();
        set.add(cb);
        listeners.set(type, set);
      },
      removeEventListener: (type: string, cb: EventListener) => {
        listeners.get(type)?.delete(cb);
      },
    });

    const onNotify = vi.fn();
    const unsubscribe = subscribeStorage(onNotify);
    for (const cb of listeners.get('storage') || []) {
      cb({ key: STORAGE_KEYS.ORGANIZATIONS } as StorageEvent);
      cb({ key: 'unrelated_key' } as StorageEvent);
    }
    expect(onNotify).toHaveBeenCalledTimes(1);
    unsubscribe();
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

  it('пакетно обновляет статусы экспертиз, пропускает совпадения, откатывается при сбое и защищено для viewer', () => {
    const org = createOrganization();
    const e1 = saveExpertise({
      organizationId: org.id,
      name: 'ЭПБ 1',
      status: 'in_progress',
    });
    const e2 = saveExpertise({
      organizationId: org.id,
      name: 'ЭПБ 2',
      status: 'approved',
    });
    const e3 = saveExpertise({
      organizationId: org.id,
      name: 'ЭПБ 3',
      status: 'registered',
    });

    const updated = bulkUpdateExpertisesStatus([e1.id, e2.id, e3.id], 'approved');
    expect(new Set(updated.map((e) => e.id))).toEqual(new Set([e1.id, e3.id]));
    expect(getExpertises().find((e) => e.id === e1.id)?.status).toBe('approved');
    expect(getExpertises().find((e) => e.id === e3.id)?.status).toBe('approved');

    // Rollback on write failure
    const expSnapshot = storage.getItem(STORAGE_KEYS.EXPERTISES);
    const logsSnapshot = storage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    const origSetItem = storage.setItem.bind(storage);
    let failNextAudit = true;
    storage.setItem = (key: string, value: string) => {
      if (failNextAudit && key === STORAGE_KEYS.AUDIT_LOGS) {
        failNextAudit = false;
        throw new Error('QuotaExceededError');
      }
      origSetItem(key, value);
    };

    expect(() => bulkUpdateExpertisesStatus([e1.id, e2.id], 'rejected')).toThrow(
      StorageWriteError
    );
    expect(storage.getItem(STORAGE_KEYS.EXPERTISES)).toBe(expSnapshot);
    expect(storage.getItem(STORAGE_KEYS.AUDIT_LOGS)).toBe(logsSnapshot);
    storage.setItem = origSetItem;

    // Viewer guard
    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });
    expect(() => bulkUpdateExpertisesStatus([e1.id], 'registered')).toThrow();
    expect(getExpertises().find((e) => e.id === e1.id)?.status).toBe('approved');
  });

  it('пакетно удаляет собственные экспертизы и импортированные записи ЗЭПБ с соблюдением прав viewer', () => {
    const org = createOrganization();
    const e1 = saveExpertise({ organizationId: org.id, name: 'ЭПБ удаляемая' });
    const e2 = saveExpertise({ organizationId: org.id, name: 'ЭПБ оставляемая' });

    importZepbRegistry(
      [
        {
          rowIndex: 4,
          status: 'new',
          data: {
            regNumber: '00-00-001/26',
            regDate: '2026-02-01',
            erulNumber: '111',
            applicant: org.name,
            applicantInnIp: '',
            applicantInnOrg: '0077012345',
            termUntil: '2031-02-01',
            zepbName: 'Импорт 1',
            expertiseObject: 'Резервуар 1',
            expertOrgName: 'ООО «Эксперт»',
            expertOrgInn: '0077998877',
            conclusionVerdict: 'Соответствует',
            conclusionNumber: 'ЭПБ-101',
            signingDate: '2026-01-25',
            exclusionDate: '',
          },
        },
        {
          rowIndex: 5,
          status: 'new',
          data: {
            regNumber: '00-00-002/26',
            regDate: '2026-02-02',
            erulNumber: '222',
            applicant: org.name,
            applicantInnIp: '',
            applicantInnOrg: '0077012345',
            termUntil: '2031-02-02',
            zepbName: 'Импорт 2',
            expertiseObject: 'Резервуар 2',
            expertOrgName: 'ООО «Эксперт»',
            expertOrgInn: '0077998877',
            conclusionVerdict: 'Соответствует',
            conclusionNumber: 'ЭПБ-102',
            signingDate: '2026-01-26',
            exclusionDate: '',
          },
        },
      ],
      'zepb.xlsx'
    );

    const imported = getZepbRegistry();
    const z1 = imported.find((r) => r.regNumber === '00-00-001/26')!;
    const z2 = imported.find((r) => r.regNumber === '00-00-002/26')!;

    const result = bulkDeleteExpertisesAndRegistry({
      expertiseIds: [e1.id],
      zepbRecordIds: [z1.id],
    });

    expect(result.deletedExpertiseIds).toEqual([e1.id]);
    expect(result.deletedZepbIds).toEqual([z1.id]);
    expect(getExpertises().map((e) => e.id)).toEqual([e2.id]);
    expect(getZepbRegistry().map((r) => r.id)).toEqual([z2.id]);

    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });
    expect(() =>
      bulkDeleteExpertisesAndRegistry({ expertiseIds: [e2.id], zepbRecordIds: [z2.id] })
    ).toThrow();
    expect(getExpertises()).toHaveLength(1);
    expect(getZepbRegistry()).toHaveLength(1);
  });

  it('пакетно создаёт организации из импортированных ЗЭПБ с дедупликацией по ИНН, защитой viewer и откатом', () => {
    const existing = saveOrganization({ inn: '0077012345', name: 'ООО «Уже Есть»' });

    const res = createOrganizationsFromZepb([
      {
        name: 'ООО «Дубль по ИНН»',
        inn: '0077012345',
        orgType: 'legal_entity',
      },
      {
        name: 'ООО «Новый Заказчик»',
        inn: '0099887766',
        orgType: 'legal_entity',
      },
      {
        name: 'ООО «Дубль Внутри Пакета»',
        inn: '0099887766',
        orgType: 'legal_entity',
      },
      {
        name: 'ИП Сидоров Сергей Сергеевич',
        inn: '770100220033',
        orgType: 'individual_entrepreneur',
      },
    ]);

    expect(res.created).toHaveLength(2);
    expect(res.skippedExisting).toBe(2);

    const orgs = getOrganizations();
    expect(orgs).toHaveLength(3);
    const createdLegal = orgs.find((o) => o.inn === '0099887766')!;
    expect(createdLegal.name).toBe('ООО «Новый Заказчик»');
    expect(createdLegal.orgType).toBe('legal_entity');
    expect(createdLegal.phone).toBe('');
    expect(createdLegal.email).toBe('');

    const createdIp = orgs.find((o) => o.inn === '770100220033')!;
    expect(createdIp.orgType).toBe('individual_entrepreneur');
    expect(getHazardObjects()).toHaveLength(0);
    expect(existing.id).toBeTruthy();

    // Проверка отката при ошибке записи
    const orgsBeforeFail = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    const logsBeforeFail = storage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    const origSetItem = storage.setItem.bind(storage);
    let failAudit = true;
    storage.setItem = (key: string, value: string) => {
      if (failAudit && key === STORAGE_KEYS.AUDIT_LOGS) {
        failAudit = false;
        throw new Error('QuotaExceededError');
      }
      origSetItem(key, value);
    };
    expect(() =>
      createOrganizationsFromZepb([
        { name: 'ООО «Откат»', inn: '1234567890', orgType: 'legal_entity' },
      ])
    ).toThrow(StorageWriteError);
    storage.setItem = origSetItem;
    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(orgsBeforeFail);
    expect(storage.getItem(STORAGE_KEYS.AUDIT_LOGS)).toBe(logsBeforeFail);

    // Проверка запрета для роли viewer
    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });
    expect(() =>
      createOrganizationsFromZepb([
        { name: 'ООО «Запрет»', inn: '1122334455', orgType: 'legal_entity' },
      ])
    ).toThrow();
    expect(getOrganizations()).toHaveLength(3);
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

  it('пакетно обновляет статус, заполняет completedAt при done и откатывается при ошибке записи', () => {
    const org = createOrganization();
    const t1 = saveTask({
      organizationId: org.id,
      title: 'Задача 1',
      taskType: 'other',
      status: 'new',
    });
    const t2 = saveTask({
      organizationId: org.id,
      title: 'Задача 2',
      taskType: 'other',
      status: 'in_progress',
    });

    const updated = bulkUpdateTasksStatus([t1.id, t2.id], 'done');
    expect(updated).toHaveLength(2);
    expect(getTaskById(t1.id)?.status).toBe('done');
    expect(getTaskById(t1.id)?.completedAt).toBeTruthy();
    expect(getTaskById(t2.id)?.completedBy).toBe(INITIAL_USERS[0].id);

    const reopened = bulkUpdateTasksStatus([t1.id], 'review');
    expect(reopened).toHaveLength(1);
    expect(getTaskById(t1.id)?.status).toBe('review');
    expect(getTaskById(t1.id)?.completedAt).toBeUndefined();

    // Simulate StorageWriteError on AUDIT_LOGS write -> TASKS must roll back cleanly
    const tasksSnapshot = storage.getItem(STORAGE_KEYS.TASKS);
    const logsSnapshot = storage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    const origSetItem = storage.setItem.bind(storage);
    let failNextAudit = true;
    storage.setItem = (key: string, value: string) => {
      if (failNextAudit && key === STORAGE_KEYS.AUDIT_LOGS) {
        failNextAudit = false;
        throw new Error('QuotaExceededError');
      }
      origSetItem(key, value);
    };

    expect(() => bulkUpdateTasksStatus([t1.id, t2.id], 'paused')).toThrow(StorageWriteError);
    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe(tasksSnapshot);
    expect(storage.getItem(STORAGE_KEYS.AUDIT_LOGS)).toBe(logsSnapshot);
    storage.setItem = origSetItem;
  });

  it('пакетно назначает исполнителя и удаляет выбранные задачи, соблюдая права viewer', () => {
    const org = createOrganization();
    const t1 = saveTask({
      organizationId: org.id,
      title: 'Задача А',
      taskType: 'other',
      assigneeId: INITIAL_USERS[0].id,
      assigneeIds: [INITIAL_USERS[0].id],
    });
    const t2 = saveTask({
      organizationId: org.id,
      title: 'Задача Б',
      taskType: 'other',
      assigneeId: INITIAL_USERS[0].id,
      assigneeIds: [INITIAL_USERS[0].id],
    });
    const t3 = saveTask({
      organizationId: org.id,
      title: 'Задача В',
      taskType: 'other',
      assigneeId: INITIAL_USERS[0].id,
    });

    const targetAssignee = INITIAL_USERS[1]?.id || 'user-2';
    const reassigned = bulkUpdateTasksAssignee([t1.id, t2.id], targetAssignee);
    expect(reassigned).toHaveLength(2);
    expect(getTaskById(t1.id)?.assigneeId).toBe(targetAssignee);
    expect(getTaskById(t1.id)?.headExecutorId).toBe(targetAssignee);
    expect(getTaskById(t1.id)?.assigneeIds).toContain(INITIAL_USERS[0].id);
    expect(getTaskById(t1.id)?.assigneeIds).toContain(targetAssignee);

    const deletedIds = bulkDeleteTasks([t1.id, t3.id]);
    expect(new Set(deletedIds)).toEqual(new Set([t1.id, t3.id]));
    expect(getTasks().map((t) => t.id)).toEqual([t2.id]);

    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });
    expect(() => bulkUpdateTasksStatus([t2.id], 'done')).toThrow();
    expect(() => bulkUpdateTasksAssignee([t2.id], INITIAL_USERS[0].id)).toThrow();
    expect(() => bulkDeleteTasks([t2.id])).toThrow();
    expect(getTasks()).toHaveLength(1);
  });
});

describe('ролевые проверки storage', () => {
  it('запрещает viewer базовые мутации организаций и задач и не меняет данные', () => {
    const org = saveOrganization({ name: 'Тестовая организация', inn: '7700000000' });
    const task = saveTask({ title: 'Тестовая задача', organizationId: org.id });
    const orgSnapshot = storage.getItem(STORAGE_KEYS.ORGANIZATIONS);
    const taskSnapshot = storage.getItem(STORAGE_KEYS.TASKS);

    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });

    expect(() => saveOrganization({ ...org, name: 'Изменено' })).toThrow(/режиме просмотра/);
    expect(() => deleteOrganization(org.id)).toThrow(/режиме просмотра/);
    expect(() => saveTask({ ...task, title: 'Изменено' })).toThrow(/режиме просмотра/);
    expect(() => deleteTask(task.id)).toThrow(/режиме просмотра/);

    expect(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)).toBe(orgSnapshot);
    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe(taskSnapshot);
  });
});

describe('resetToDemoData', () => {
  it('перезаписывает каждый объявленный ключ, включая ранее пропущенные', () => {
    const sentinel = JSON.stringify({ stale: true });
    for (const key of Object.values(STORAGE_KEYS)) {
      storage.setItem(key, sentinel);
    }

    resetToDemoData();

    for (const key of Object.values(STORAGE_KEYS)) {
      expect(storage.getItem(key)).not.toBe(sentinel);
      expect(storage.getItem(key)).not.toBeNull();
    }
    // Сравниваем сырые значения: геттеры пересчитывают производные счётчики
    // (expiredDocs / expiredExpertise) относительно текущей даты.
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.ORGANIZATIONS)!)).toEqual(
      INITIAL_ORGANIZATIONS
    );
    expect(JSON.parse(storage.getItem(STORAGE_KEYS.TASKS)!)).toEqual(INITIAL_TASKS);
    expect(getZepbRegistry()).toEqual([]);
    expect(getOrgContacts()).toEqual([]);
  });

  it('пишет запись аудита в той же атомарной пачке', () => {
    resetToDemoData();

    const [entry] = getAuditLogs();
    expect(entry?.action).toBe('reset');
    expect(entry?.entityType).toBe('storage');
    expect(entry?.entityId).toBe('demo-data');
  });

  it('не даёт viewer сбросить данные и не меняет хранилище', () => {
    const snapshot = storage.getItem(STORAGE_KEYS.TASKS);
    setCurrentUser({ ...INITIAL_USERS[0], id: 'viewer-test', role: 'viewer' });

    expect(() => resetToDemoData()).toThrow(/режиме просмотра/);
    expect(storage.getItem(STORAGE_KEYS.TASKS)).toBe(snapshot);
  });

  it('откатывает все ключи при отказе записи', () => {
    const before = new Map(
      Object.values(STORAGE_KEYS).map((key) => [key, storage.getItem(key)] as const)
    );
    const failingKey = Object.values(STORAGE_KEYS).at(-1)!;
    const originalSetItem = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      if (key === failingKey) throw new Error('quota exceeded');
      originalSetItem(key, value);
    };

    expect(() => resetToDemoData()).toThrow(StorageWriteError);
    for (const [key, value] of before) {
      expect(storage.getItem(key)).toBe(value);
    }
  });
});
