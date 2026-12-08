import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addTaskComment,
  cloneTask,
  deleteTaskComment,
  getAuditLogs,
  getDocuments,
  getTaskById,
  getTaskComments,
  linkExistingDocumentToTask,
  registerTaskReceivedDocument,
  saveDocument,
  saveTask,
  setAllTaskChecklistItems,
  setCurrentUser,
  setTaskArchived,
  setTaskWaiting,
  STORAGE_KEYS,
  toggleTaskChecklistItem,
  unlinkDocumentFromTask,
  updateTaskChecklistItem,
  updateTaskComment,
} from './storage';
import { INITIAL_USERS } from './mock-data';
import {
  TASK_TYPE_DEFAULT_PRESETS,
  getDisplayTaskDescription,
  shouldAutoCreateChecklist,
  shouldShowTaskTypeKicker,
} from './checklist-templates';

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
  storage.setItem(STORAGE_KEYS.TASKS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.COMMENTS, JSON.stringify([]));
  storage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify([]));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('task workflow, archive, waiting, checklist stamping, and comments', () => {
  it('skips auto-creating checklist for simple task types while keeping it for complex ones', () => {
    expect(shouldAutoCreateChecklist('dogovor')).toBe(false);
    expect(shouldAutoCreateChecklist('consultation')).toBe(false);
    expect(shouldAutoCreateChecklist('other')).toBe(false);
    expect(shouldAutoCreateChecklist('expertiza_pb')).toBe(true);

    const simpleTask = saveTask({
      title: 'Подготовить договор',
      organizationId: 'org-1',
      taskType: 'dogovor',
    });
    expect(simpleTask.checklist || []).toHaveLength(0);
    expect(simpleTask.checklists || []).toHaveLength(0);

    const expertiseTask = saveTask({
      title: 'Провести ЭПБ',
      organizationId: 'org-1',
      taskType: 'expertiza_pb',
    });
    expect((expertiseTask.checklist || []).length).toBeGreaterThan(0);
  });

  it('tracks completedAt/completedBy/completedByName and clears them upon reopening', () => {
    const admin = INITIAL_USERS[0];
    const task = saveTask({
      title: 'Аудит ПБ',
      organizationId: 'org-1',
      taskType: 'audit_pb',
      status: 'in_progress',
    });
    expect(task.completedAt).toBeUndefined();

    const completed = saveTask({
      ...task,
      status: 'done',
    });
    expect(completed.completedAt).toBeTruthy();
    expect(completed.completedBy).toBe(admin.id);
    expect(completed.completedByName).toBe(admin.fullName);

    const reopened = saveTask({
      ...completed,
      status: 'in_progress',
    });
    expect(reopened.completedAt).toBeUndefined();
    expect(reopened.completedBy).toBeUndefined();
    expect(reopened.completedByName).toBeUndefined();

    const logs = getAuditLogs().filter((l) => l.entityId === task.id);
    expect(logs.some((l) => l.details.includes('повторно открыта'))).toBe(true);
  });

  it('supports independent waiting flag with reason and archived state', () => {
    const task = saveTask({
      title: 'Декларация ПБ',
      organizationId: 'org-1',
      taskType: 'declaration_pb',
      status: 'in_progress',
    });

    const waitingTask = setTaskWaiting(task.id, true, 'Ожидаем исходные данные');
    expect(waitingTask?.isWaiting).toBe(true);
    expect(waitingTask?.waitingReason).toBe('Ожидаем исходные данные');
    expect(waitingTask?.waitingUpdatedAt).toBeTruthy();
    expect(waitingTask?.status).toBe('in_progress');

    const clearedWaiting = setTaskWaiting(task.id, false);
    expect(clearedWaiting?.isWaiting).toBe(false);
    expect(clearedWaiting?.waitingReason).toBeUndefined();

    const archived = setTaskArchived(task.id, true);
    expect(archived?.archived).toBe(true);
    expect(archived?.archivedAt).toBeTruthy();
    expect(archived?.archivedBy).toBe(INITIAL_USERS[0].id);

    const restored = setTaskArchived(task.id, false);
    expect(restored?.archived).toBe(false);
    expect(restored?.archivedAt).toBeUndefined();
  });

  it('clones task into a clean new draft with unchecked checklist items', () => {
    const source = saveTask({
      title: 'ПМЛА котельной',
      organizationId: 'org-1',
      taskType: 'pmla',
      status: 'done',
      priority: 'high',
      isWaiting: true,
      waitingReason: 'Ожидаем согласование',
      archived: true,
      checklist: [
        {
          id: 'step-1',
          taskId: '',
          text: 'Сбор документов',
          isChecked: true,
          checkedAt: '2026-01-01T10:00:00.000Z',
          checkedBy: INITIAL_USERS[0].id,
          checkedByName: INITIAL_USERS[0].fullName,
          sortOrder: 1,
        },
      ],
    });

    const copy = cloneTask(source.id);
    expect(copy).toBeDefined();
    expect(copy?.id).not.toBe(source.id);
    expect(copy?.title).toBe('ПМЛА котельной (копия)');
    expect(copy?.status).toBe('new');
    expect(copy?.completedAt).toBeUndefined();
    expect(copy?.archived).toBe(false);
    expect(copy?.isWaiting).toBe(false);
    expect(copy?.checklist).toHaveLength(1);
    expect(copy?.checklist?.[0].isChecked).toBe(false);
    expect(copy?.checklist?.[0].checkedBy).toBeUndefined();
    expect(copy?.checklist?.[0].checkedByName).toBeUndefined();
  });

  it('stamps and clears checkedBy/checkedByName on checklist toggles and updates', () => {
    const operator = INITIAL_USERS.find((u) => u.role === 'operator') || INITIAL_USERS[0];
    setCurrentUser(operator);

    const task = saveTask({
      title: 'Проверка чек-листа',
      organizationId: 'org-1',
      taskType: 'expertiza_pb',
      checklist: [
        { id: 'c1', taskId: '', text: 'Пункт 1', isChecked: false, sortOrder: 1 },
        { id: 'c2', taskId: '', text: 'Пункт 2', isChecked: false, sortOrder: 2 },
      ],
    });

    const toggled = toggleTaskChecklistItem(task.id, 'c1');
    expect(toggled?.checklist?.[0].checkedBy).toBe(operator.id);
    expect(toggled?.checklist?.[0].checkedByName).toBe(operator.fullName);

    const untoggled = toggleTaskChecklistItem(task.id, 'c1');
    expect(untoggled?.checklist?.[0].checkedBy).toBeUndefined();
    expect(untoggled?.checklist?.[0].checkedByName).toBeUndefined();

    const updated = updateTaskChecklistItem(task.id, 'c2', { isChecked: true });
    expect(updated?.checklist?.[1].checkedBy).toBe(operator.id);
    expect(updated?.checklist?.[1].checkedByName).toBe(operator.fullName);

    setAllTaskChecklistItems(task.id, true);
    expect(getTaskById(task.id)?.checklist?.every((i) => i.checkedBy === operator.id)).toBe(true);

    setAllTaskChecklistItems(task.id, false);
    expect(getTaskById(task.id)?.checklist?.every((i) => !i.checkedBy)).toBe(true);
  });

  it('supports comment mentions, editing and deletion by author or admin only', () => {
    const admin = INITIAL_USERS.find((u) => u.role === 'admin')!;
    const operators = INITIAL_USERS.filter((u) => u.role === 'operator');
    const operator = operators[0];
    const otherOperator = operators[1];
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;

    setCurrentUser(operator);
    const comm = addTaskComment('task-1', `Нужно проверить @${admin.fullName}`, [admin.id]);
    expect(comm.mentions).toEqual([admin.id]);

    const edited = updateTaskComment(comm.id, 'Обновлённый комментарий', []);
    expect(edited?.text).toBe('Обновлённый комментарий');
    expect(edited?.updatedAt).toBeTruthy();

    // Another non-admin user cannot edit or delete
    if (otherOperator) {
      setCurrentUser(otherOperator);
      expect(() => updateTaskComment(comm.id, 'Чужая правка')).toThrow();
      expect(() => deleteTaskComment(comm.id)).toThrow();
    }

    // Viewer cannot add, edit, or delete
    setCurrentUser(viewer);
    expect(() => addTaskComment('task-1', 'От наблюдателя')).toThrow();
    expect(() => updateTaskComment(comm.id, 'Правка наблюдателя')).toThrow();
    expect(() => deleteTaskComment(comm.id)).toThrow();

    // Admin can edit and delete operator's comment
    setCurrentUser(admin);
    const adminEdited = updateTaskComment(comm.id, 'Админская правка');
    expect(adminEdited?.text).toBe('Админская правка');
    expect(adminEdited?.authorId).toBe(operator.id);
    expect(deleteTaskComment(comm.id)).toBe(true);
    expect(getTaskComments('task-1')).toHaveLength(0);
  });

  it('registers received document into centralized registry with automatic org & OPO linking', () => {
    const task = saveTask({
      title: 'Провести ЭПБ котла',
      organizationId: 'org-42',
      taskType: 'expertiza_pb',
      opoLinks: [
        {
          id: 'lnk-1',
          taskId: '',
          opoId: 'opo-77',
          opoName: 'Котельная № 1',
        },
      ],
    });

    const res = registerTaskReceivedDocument(task.id, {
      docType: 'Паспорт технического устройства',
      fileName: 'passport_kotel.pdf',
      fileSize: 204800,
      fileType: 'application/pdf',
      date: '2026-12-01',
      term: 3,
    });

    expect(res.document.organizationId).toBe('org-42');
    expect(res.document.hazardObjectId).toBe('opo-77');
    expect(res.document.sourceTaskId).toBe(task.id);
    expect(res.document.docType).toBe('Паспорт технического устройства');
    expect(res.document.fileName).toBe('passport_kotel.pdf');
    expect(res.task.linkedDocumentIds).toEqual([res.document.id]);

    // Verify stored in centralized registry without duplicating
    const registryDocs = getDocuments();
    expect(registryDocs).toHaveLength(1);
    expect(registryDocs[0].id).toBe(res.document.id);

    // Link another existing document from centralized registry, then unlink without deleting from registry
    const existingDoc = saveDocument({
      organizationId: 'org-42',
      hazardObjectId: 'opo-77',
      docType: 'Лицензия Ростехнадзора на эксплуатацию ОПО',
      fileName: 'license_rtn.pdf',
    });
    const linked = linkExistingDocumentToTask(task.id, existingDoc.id);
    expect(linked?.linkedDocumentIds).toEqual([res.document.id, existingDoc.id]);

    const unlinked = unlinkDocumentFromTask(task.id, res.document.id);
    expect(unlinked?.linkedDocumentIds).toEqual([existingDoc.id]);
    expect(getDocuments()).toHaveLength(2);

    // Viewer cannot register or link/unlink documents
    const viewer = INITIAL_USERS.find((u) => u.role === 'viewer')!;
    setCurrentUser(viewer);
    expect(() =>
      registerTaskReceivedDocument(task.id, {
        docType: 'Прочие документы',
        fileName: 'test.pdf',
      })
    ).toThrow();
    expect(() => linkExistingDocumentToTask(task.id, res.document.id)).toThrow();
    expect(() => unlinkDocumentFromTask(task.id, existingDoc.id)).toThrow();
  });

  it('suppresses boilerplate descriptions and redundant type kickers while keeping custom notes', () => {
    // New preset descriptions are empty by default
    expect(TASK_TYPE_DEFAULT_PRESETS.passport_pb.description).toBe('');

    // Legacy boilerplate description is hidden
    expect(
      getDisplayTaskDescription({
        taskType: 'passport_pb',
        title: 'Разработка Паспорта безопасности ОПО',
        description: 'Подготовка и согласование Паспорта безопасности опасного производственного объекта',
      })
    ).toBe('');

    // Exact match with title is hidden
    expect(
      getDisplayTaskDescription({
        taskType: 'expertiza_pb',
        title: 'Провести ЭПБ котла',
        description: 'Провести ЭПБ котла!',
      })
    ).toBe('');

    // Custom expert notes are preserved
    expect(
      getDisplayTaskDescription({
        taskType: 'passport_pb',
        title: 'Разработка Паспорта безопасности ОПО',
        description: 'Учесть корпус № 3 и приложить актуализированную схему промплощадки.',
      })
    ).toBe('Учесть корпус № 3 и приложить актуализированную схему промплощадки.');

    // Type kicker hidden when title already matches preset title or includes type label
    expect(
      shouldShowTaskTypeKicker({
        taskType: 'passport_pb',
        title: 'Разработка Паспорта безопасности ОПО',
      })
    ).toBe(false);

    // Type kicker shown when title specifies concrete object
    expect(
      shouldShowTaskTypeKicker({
        taskType: 'expertiza_pb',
        title: 'Провести ЭПБ парового котла ДКВР-10/13 ст. №2',
      })
    ).toBe(true);
  });
});
