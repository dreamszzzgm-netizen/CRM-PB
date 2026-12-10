import {
  Organization,
  HazardObject,
  DocumentItem,
  Expertise,
  Task,
  User,
  ExpertiseNumbering,
  NomenclatureCounters,
  ProjectTemplate,
  Project,
  ProjectStage,
  ProjectStatus,
  TaskType,
  TaskStatus,
  AuditLog,
  NotificationSettings,
  ImportReport,
  TaskChecklistItem,
  TaskAttachment,
  TaskComment,
  TaskHistoryItem,
  ZepbRegistryRecord,
  UiConfigState,
  OrgContact,
  NpaDocument,
  NpaDictionaries,
  NpaFile,
  NpaHistoryEntry,
  NpaStatus,
  NomenclatureItem,
  NomenclatureHistoryEntry,
  DocxTemplate,
  CalendarEventItem,
  TaskTypeCalendarColors,
  EmailTemplate,
  DocumentLibraryCategory,
  DocumentLibraryItem,
  ExpertOrgProfile,
  ExpertOrgEmployee,
  UserNotification,
  IntakeAuditRecord,
  ExpertiseType,
  ExpertiseStatusVerdict,
  CrmReferenceDictionaries,
  OpoAutoFillRule,
  ReferenceDictionaryKey,
} from '../types';
import {
  INITIAL_REFERENCE_DICTIONARIES,
  deduplicateDictionaryList,
  hasDictionaryValue,
  normalizeDictionaryComparisonKey,
  normalizeDictionaryValue,
  normalizeReferenceDictionaries,
} from './reference-dictionaries';
import {
  computeNextExpertiseConclusionNumber,
  extractMaxEpbSequenceForYear,
} from './nomenclature-pick';
import { EXPERTISE_STATUS_OPTIONS } from './expertise-draft';
import { buildAssigneePatch } from './task-bulk';
import { normalizeInnInput, type ZepbOrgCreateInput } from './zepb-org-sync';
import {
  INITIAL_USERS,
  INITIAL_ORGANIZATIONS,
  INITIAL_HAZARD_OBJECTS,
  INITIAL_DOCUMENTS,
  INITIAL_EXPERTISES,
  INITIAL_TASKS,
  INITIAL_EXPERTISE_NUMBERING,
  INITIAL_AUDIT_LOGS,
  INITIAL_NOTIFICATION_SETTINGS,
} from './mock-data';
import { PREDEFINED_PROJECT_TEMPLATES } from './project-templates';
import {
  DEFAULT_CHECKLIST_TEMPLATES,
  TASK_STATUS_META,
  shouldAutoCreateChecklist,
} from './checklist-templates';
import {
  addDaysToDateKey,
  buildProjectDependencies,
  buildProjectStages,
  buildProjectTaskPlan,
  calculateProjectPlannedEndDate,
  canActivateTask,
  deriveProjectStatus,
  generateProjectNumber,
  getProjectTasks,
  parseDateKey,
  type ProjectTaskPlanOverride,
} from './project-management';
import { getDefaultUiConfig, mergeUiConfig } from './ui-config';
import {
  INITIAL_NPA_DICTIONARIES,
  INITIAL_NPA_DOCS,
  INITIAL_NOMENCLATURE_ITEMS,
  INITIAL_DOCX_TEMPLATES,
} from './npa-nomenclature-seed';
import { getDefaultTaskTypeColors, normalizeTaskTypeColors } from './calendar-colors';
import {
  INITIAL_EMAIL_TEMPLATES,
  MAX_EMAIL_TEMPLATE_VERSIONS,
  createEmailTemplateVersionSnapshot,
  getEmailTemplateVersions,
  hasEmailTemplateChanged,
} from './email-templates';
import {
  DEFAULT_CHECKLIST_GROUP_ID,
  DEFAULT_CHECKLIST_GROUP_TITLE,
  normalizeTaskChecklists,
  createChecklistGroupInState,
  renameChecklistGroupInState,
  deleteChecklistGroupInState,
  addChecklistItemInState,
  reorderChecklistItemInGroup,
  appendTemplateStepsToChecklist,
} from './task-checklists';
import {
  canDeleteTaskComment,
  canEditTaskComment,
  getTaskNotificationRecipients,
} from './task-comments';

export const STORAGE_KEYS = {
  USERS: 'pb_users_v1',
  ORGANIZATIONS: 'pb_organizations_v1',
  ORG_CONTACTS: 'pb_org_contacts_v1',
  HAZARD_OBJECTS: 'pb_hazard_objects_v1',
  DOCUMENTS: 'pb_documents_v1',
  EXPERTISES: 'pb_expertises_v1',
  TASKS: 'pb_tasks_v1',
  PROJECTS: 'pb_projects_v1',
  COMMENTS: 'pb_comments_v1',
  HISTORY: 'pb_history_v1',
  NUMBERING: 'pb_numbering_v1',
  PROJECT_TEMPLATES: 'pb_project_templates_v1',
  AUDIT_LOGS: 'pb_audit_logs_v1',
  SETTINGS: 'pb_settings_v1',
  IMPORT_REPORTS: 'pb_import_reports_v1',
  ZEPB_REGISTRY: 'pb_zepb_registry_v1',
  UI_CONFIG: 'pb_ui_config_v1',
  CURRENT_USER: 'pb_current_user_v1',
  NPA_DOCS: 'pb_npa_docs_v1',
  NPA_DICTIONARIES: 'pb_npa_dictionaries_v1',
  NOMENCLATURE_ITEMS: 'pb_nomenclature_items_v1',
  DOCX_TEMPLATES: 'pb_docx_templates_v1',
  CALENDAR_EVENTS: 'pb_calendar_events_v1',
  CALENDAR_TASK_COLORS: 'pb_calendar_task_colors_v1',
  EMAIL_TEMPLATES: 'pb_email_templates_v1',
  DOCUMENT_LIBRARY: 'pb_document_library_v1',
  EXPERT_ORG_PROFILE: 'pb_expert_org_profile_v1',
  EXPERT_ORG_EMPLOYEES: 'pb_expert_org_employees_v1',
  NOTIFICATIONS: 'pb_notifications_v1',
  INTAKE_HISTORY: 'pb_intake_history_v1',
  REFERENCE_DICTIONARIES: 'pb_reference_dictionaries_v1',
};

export class StorageWriteError extends Error {
  readonly key: string;
  readonly causeError?: unknown;

  constructor(key: string, causeError?: unknown) {
    const detail = causeError instanceof Error ? causeError.message : String(causeError || '');
    super(
      `Не удалось сохранить данные в хранилище браузера (${key})${detail ? `: ${detail}` : ''}`
    );
    this.name = 'StorageWriteError';
    this.key = key;
    this.causeError = causeError;
  }
}

export class StorageConflictError extends Error {
  readonly entityType: string;
  readonly entityId: string;

  constructor(entityType: string, entityId: string, message?: string) {
    super(
      message ||
        'Запись была изменена в другой вкладке. Обновите данные перед повторным сохранением.'
    );
    this.name = 'StorageConflictError';
    this.entityType = entityType;
    this.entityId = entityId;
  }
}

// Event emitter for storage updates (including cross-tab browser storage events)
type Listener = () => void;
const listeners: Set<Listener> = new Set();
const KNOWN_STORAGE_KEYS = new Set<string>(Object.values(STORAGE_KEYS));
let windowStorageHandler: ((event: StorageEvent) => void) | null = null;

const notifyListeners = () => {
  listeners.forEach((l) => l());
};

const ensureCrossTabSubscription = () => {
  if (
    windowStorageHandler ||
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function'
  ) {
    return;
  }
  windowStorageHandler = (event: StorageEvent) => {
    if (event.key === null || KNOWN_STORAGE_KEYS.has(event.key)) {
      notifyListeners();
    }
  };
  window.addEventListener('storage', windowStorageHandler);
};

const cleanupCrossTabSubscription = () => {
  if (
    !windowStorageHandler ||
    listeners.size > 0 ||
    typeof window === 'undefined' ||
    typeof window.removeEventListener !== 'function'
  ) {
    return;
  }
  window.removeEventListener('storage', windowStorageHandler);
  windowStorageHandler = null;
};

export const subscribeStorage = (listener: Listener) => {
  listeners.add(listener);
  ensureCrossTabSubscription();
  return () => {
    listeners.delete(listener);
    cleanupCrossTabSubscription();
  };
};

function getStored<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(item);
  } catch {
    return fallback;
  }
}

function setStored<T>(key: string, data: T) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    notifyListeners();
  } catch (e) {
    console.error(`Storage error writing key ${key}:`, e);
    throw new StorageWriteError(key, e);
  }
}

function writeStorageBatch(entries: Array<{ key: string; value: unknown }>) {
  if (entries.length === 0) return;
  const snapshot = new Map<string, string | null>();
  for (const entry of entries) {
    if (!snapshot.has(entry.key)) {
      snapshot.set(entry.key, localStorage.getItem(entry.key));
    }
  }

  let currentKey = entries[0].key;
  try {
    for (const entry of entries) {
      currentKey = entry.key;
      localStorage.setItem(entry.key, JSON.stringify(entry.value));
    }
    notifyListeners();
  } catch (error) {
    for (const [key, previous] of snapshot.entries()) {
      try {
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
      } catch {
        // Preserve original write failure if rollback also fails
      }
    }
    console.error(`Storage batch error writing key ${currentKey}:`, error);
    throw new StorageWriteError(currentKey, error);
  }
}

function appendAuditEntry(
  logs: AuditLog[],
  log: Omit<AuditLog, 'id' | 'createdAt'>
): AuditLog[] {
  const newLog: AuditLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    ...log,
    createdAt: new Date().toISOString(),
  };
  return [newLog, ...logs.slice(0, 199)];
}

/**
 * Applies a validated backup snapshot to every known storage key.
 * Unknown keys are ignored by the caller; a failed write restores the previous values.
 */
export const applyBackupData = (data: Record<string, unknown>) => {
  const keys = Object.values(STORAGE_KEYS);
  const snapshot = new Map<string, string | null>();

  for (const key of keys) {
    snapshot.set(key, localStorage.getItem(key));
  }

  try {
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(data, key)) continue;
      localStorage.setItem(key, JSON.stringify(data[key]));
    }
    notifyListeners();
  } catch (error) {
    // Best-effort rollback: localStorage has no transactions, but restoring the
    // snapshot keeps a partial write from leaving the user with mixed data.
    for (const key of keys) {
      try {
        const previous = snapshot.get(key) ?? null;
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
      } catch {
        // Preserve the original error; rollback cannot be guaranteed if the
        // browser keeps rejecting writes.
      }
    }
    notifyListeners();
    throw error;
  }
};

// Initial storage bootstrap
export function initStorage() {
  if (!localStorage.getItem(STORAGE_KEYS.ORGANIZATIONS)) {
    localStorage.setItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(INITIAL_ORGANIZATIONS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.USERS)) {
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(INITIAL_USERS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.HAZARD_OBJECTS)) {
    localStorage.setItem(STORAGE_KEYS.HAZARD_OBJECTS, JSON.stringify(INITIAL_HAZARD_OBJECTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.DOCUMENTS)) {
    localStorage.setItem(STORAGE_KEYS.DOCUMENTS, JSON.stringify(INITIAL_DOCUMENTS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.EXPERTISES)) {
    localStorage.setItem(STORAGE_KEYS.EXPERTISES, JSON.stringify(INITIAL_EXPERTISES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.TASKS)) {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(INITIAL_TASKS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.PROJECTS)) {
    localStorage.setItem(STORAGE_KEYS.PROJECTS, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NUMBERING)) {
    localStorage.setItem(STORAGE_KEYS.NUMBERING, JSON.stringify(INITIAL_EXPERTISE_NUMBERING));
  }
  if (!localStorage.getItem(STORAGE_KEYS.PROJECT_TEMPLATES)) {
    localStorage.setItem(STORAGE_KEYS.PROJECT_TEMPLATES, JSON.stringify(PREDEFINED_PROJECT_TEMPLATES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS)) {
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(INITIAL_AUDIT_LOGS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.SETTINGS)) {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(INITIAL_NOTIFICATION_SETTINGS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CURRENT_USER)) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.UI_CONFIG)) {
    localStorage.setItem(STORAGE_KEYS.UI_CONFIG, JSON.stringify(getDefaultUiConfig()));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NPA_DICTIONARIES)) {
    localStorage.setItem(STORAGE_KEYS.NPA_DICTIONARIES, JSON.stringify(INITIAL_NPA_DICTIONARIES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NPA_DOCS)) {
    localStorage.setItem(STORAGE_KEYS.NPA_DOCS, JSON.stringify(INITIAL_NPA_DOCS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NOMENCLATURE_ITEMS)) {
    localStorage.setItem(STORAGE_KEYS.NOMENCLATURE_ITEMS, JSON.stringify(INITIAL_NOMENCLATURE_ITEMS));
  }
  if (!localStorage.getItem(STORAGE_KEYS.DOCX_TEMPLATES)) {
    localStorage.setItem(STORAGE_KEYS.DOCX_TEMPLATES, JSON.stringify(INITIAL_DOCX_TEMPLATES));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CALENDAR_EVENTS)) {
    localStorage.setItem(STORAGE_KEYS.CALENDAR_EVENTS, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.CALENDAR_TASK_COLORS)) {
    localStorage.setItem(
      STORAGE_KEYS.CALENDAR_TASK_COLORS,
      JSON.stringify(getDefaultTaskTypeColors())
    );
  }
  if (!localStorage.getItem(STORAGE_KEYS.EMAIL_TEMPLATES)) {
    localStorage.setItem(
      STORAGE_KEYS.EMAIL_TEMPLATES,
      JSON.stringify(INITIAL_EMAIL_TEMPLATES)
    );
  }
  if (!localStorage.getItem(STORAGE_KEYS.DOCUMENT_LIBRARY)) {
    localStorage.setItem(STORAGE_KEYS.DOCUMENT_LIBRARY, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.EXPERT_ORG_PROFILE)) {
    localStorage.setItem(STORAGE_KEYS.EXPERT_ORG_PROFILE, JSON.stringify(DEFAULT_EXPERT_ORG_PROFILE));
  }
  if (!localStorage.getItem(STORAGE_KEYS.EXPERT_ORG_EMPLOYEES)) {
    localStorage.setItem(STORAGE_KEYS.EXPERT_ORG_EMPLOYEES, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS)) {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.INTAKE_HISTORY)) {
    localStorage.setItem(STORAGE_KEYS.INTAKE_HISTORY, JSON.stringify([]));
  }
  if (!localStorage.getItem(STORAGE_KEYS.REFERENCE_DICTIONARIES)) {
    localStorage.setItem(
      STORAGE_KEYS.REFERENCE_DICTIONARIES,
      JSON.stringify(INITIAL_REFERENCE_DICTIONARIES)
    );
  }

  const migrationKey = 'pb_migration_checklist_epb_v1';
  if (!localStorage.getItem(migrationKey)) {
    try {
      const rawTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
      if (rawTasks) {
        const parsedTasks = JSON.parse(rawTasks) as Task[];
        const removedTexts = new Set([
          'Неразрушающий контроль (УЗК, МК, ПВК)',
          'Поверочные прочностные расчеты и оценка остаточного ресурса',
        ]);
        const updatedTasks = parsedTasks.map((task) => {
          if (task.taskType !== 'expertiza_pb' || !Array.isArray(task.checklist)) {
            return task;
          }
          const filteredChecklist = task.checklist
            .filter((item) => !removedTexts.has(item.text))
            .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
          return { ...task, checklist: filteredChecklist };
        });
        localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updatedTasks));
      }
      localStorage.setItem(migrationKey, '1');
    } catch {
      // Ignore malformed stored tasks
    }
  }

  const otherMigrationKey = 'pb_migration_checklist_other_v1';
  if (!localStorage.getItem(otherMigrationKey)) {
    try {
      const rawTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
      if (rawTasks) {
        const parsedTasks = JSON.parse(rawTasks) as Task[];
        const legacyOtherTexts = new Set([
          'Определение сценариев возможных аварий и зон действия поражающих факторов',
          'Расчет количества сил и средств для локализации аварий',
          'Разработка порядка оповещения и взаимодействия оперативных служб',
          'Согласование проекта ПМЛА с профессиональным аварийно-спасательным формированием (ПАСФ)',
          'Утверждение руководителем эксплуатирующей организации',
          'Ввод в действие и передача на ОПО',
          'Аудит системы управления промышленной безопасностью (СУПБ)',
          'Проверка наличия и сроков действия разрешительной документации',
          'Проверка аттестации ИТР и рабочего персонала по правилам безопасности',
          'Осмотр технического состояния оборудования и предохранительных устройств',
          'Формирование отчета с перечнем выявленных нарушений и рекомендаций',
          'Составление плана корректирующих мероприятий',
          'Идентификация ОПО и сбор исходных данных по технологии',
          'Анализ опасностей и оценка риска аварий на ОПО',
          'Разработка расчетно-пояснительной записки и информационного листа',
          'Оформление проекта Декларации ПБ по установленной форме',
          'Проведение экспертизы промышленной безопасности Декларации',
          'Направление в Федеральную службу по экологическому, технологическому и атомному надзору',
          'Сбор сведений об объекте и прилегающих территориях',
          'Оценка показателей степени риска ЧС для персонала и населения',
          'Разработка структурных разделов паспорта безопасности',
          'Разработка ситуационных планов и схем эвакуации',
          'Согласование с территориальными органами МЧС России',
          'Анализ структуры предприятия и действующих локальных актов',
          'Определение обязанностей и прав службы производственного контроля',
          'Разработка регламента проведения внутренних проверок',
          'Разработка формы отчетности в территориальный орган Ростехнадзора',
          'Утверждение генеральным директором и введение в действие',
          'Определение максимально возможных объемов разливов нефти и нефтепродуктов',
          'Моделирование динамики растекания нефтепродуктов',
          'Определение состава собственных и привлекаемых сил спасателей',
          'Разработка тактических планов ликвидации последствий разливов',
          'Согласование в органах МЧС и Росприроднадзора',
          'Получение реквизитов и ТЗ от заказчика',
          'Расчет сметной стоимости и сроков выполнения работ',
          'Составление проекта договора и приложений',
          'Юридическое согласование',
          'Подписание со стороны исполнителя и заказчика',
          'Контроль внесения предоплаты',
          'Анализ запроса заказчика по требованиям Ростехнадзора',
          'Подбор нормативно-правовых актов (ФНП, 116-ФЗ)',
          'Проведение консультации / ВКС',
          'Подготовка письменного ответа со ссылками на нормативы',
          'Постановка задачи и определение ответственных',
          'Выполнение основных работ',
          'Контроль качества результата',
          'Финальное согласование и закрытие задачи',
        ]);
        const updatedTasks = parsedTasks.map((task) => {
          if (task.taskType === 'expertiza_pb') return task;
          const current = Array.isArray(task.checklist) ? task.checklist : [];
          const usesLegacy =
            current.length === 0 || current.every((item) => legacyOtherTexts.has(item.text));
          if (!usesLegacy) return task;

          const checkedCount = current.filter((item) => item.isChecked).length;
          const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[task.taskType] || DEFAULT_CHECKLIST_TEMPLATES.other;
          const nextChecklist: TaskChecklistItem[] = templateSteps.map((text, idx) => ({
            id: `cl-${task.id}-${idx + 1}`,
            taskId: task.id,
            text,
            isChecked: idx < checkedCount,
            sortOrder: idx + 1,
          }));
          return { ...task, checklist: nextChecklist };
        });
        localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(updatedTasks));
      }
      localStorage.setItem(otherMigrationKey, '1');
    } catch {
      // Ignore malformed stored tasks
    }
  }

  const epbNomenclatureMigrationKey = 'pb_migration_nomenclature_epb_types_v1';
  if (!localStorage.getItem(epbNomenclatureMigrationKey)) {
    try {
      const rawNom = localStorage.getItem(STORAGE_KEYS.NOMENCLATURE_ITEMS);
      if (rawNom) {
        const parsedNom = JSON.parse(rawNom) as NomenclatureItem[];
        if (Array.isArray(parsedNom)) {
          const existingIds = new Set(parsedNom.map((n) => n.id));
          const existingIndexes = new Set(
            parsedNom.map((n) => n.index.trim().toLowerCase())
          );
          const toAdd = INITIAL_NOMENCLATURE_ITEMS.filter(
            (seed) =>
              seed.taskType === 'expertiza_pb' &&
              !existingIds.has(seed.id) &&
              !existingIndexes.has(seed.index.trim().toLowerCase())
          );
          if (toAdd.length > 0) {
            localStorage.setItem(
              STORAGE_KEYS.NOMENCLATURE_ITEMS,
              JSON.stringify([...parsedNom, ...toAdd])
            );
          }
        }
      }
      localStorage.setItem(epbNomenclatureMigrationKey, '1');
    } catch {
      // Ignore malformed stored nomenclature
    }
  }

  const epbThroughNumberingMigrationKey = 'pb_migration_epb_through_numbering_v1';
  if (!localStorage.getItem(epbThroughNumberingMigrationKey)) {
    try {
      const rawNom = localStorage.getItem(STORAGE_KEYS.NOMENCLATURE_ITEMS);
      if (rawNom) {
        const parsedNom = JSON.parse(rawNom) as NomenclatureItem[];
        if (Array.isArray(parsedNom)) {
          const currentYear = new Date().getFullYear();
          const existingNumbers: string[] = [];
          try {
            const rawExp = localStorage.getItem(STORAGE_KEYS.EXPERTISES);
            if (rawExp) {
              const exps = JSON.parse(rawExp) as Expertise[];
              exps.forEach((e) => {
                if (e.conclusionNumber) existingNumbers.push(e.conclusionNumber);
              });
            }
          } catch {
            // Ignore malformed expertises
          }
          try {
            const rawTasks = localStorage.getItem(STORAGE_KEYS.TASKS);
            if (rawTasks) {
              const tks = JSON.parse(rawTasks) as Task[];
              tks.forEach((t) => {
                if (t.expertiseNumber) existingNumbers.push(t.expertiseNumber);
              });
            }
          } catch {
            // Ignore malformed tasks
          }

          const maxSeq = extractMaxEpbSequenceForYear(existingNumbers, currentYear);
          const nextThroughSeq = Math.max(1, maxSeq + 1);
          const migratedNom = parsedNom.map((item) => {
            if (item.taskType !== 'expertiza_pb') return item;
            const onlySeedHistory = !item.history || item.history.length <= 1;
            return {
              ...item,
              nextSequence: nextThroughSeq,
              usedCount: onlySeedHistory && maxSeq === 0 ? 0 : item.usedCount,
            };
          });
          localStorage.setItem(
            STORAGE_KEYS.NOMENCLATURE_ITEMS,
            JSON.stringify(migratedNom)
          );
        }
      }
      localStorage.setItem(epbThroughNumberingMigrationKey, '1');
    } catch {
      // Ignore malformed stored nomenclature
    }
  }
}

// Current User management
export const getCurrentUser = (): User => {
  return getStored<User>(STORAGE_KEYS.CURRENT_USER, INITIAL_USERS[0]);
};

export const setCurrentUser = (user: User) => {
  setStored(STORAGE_KEYS.CURRENT_USER, user);
};

export const getUsers = (): User[] => {
  return getStored<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
};

// ==================== ORGANIZATIONS ====================
export const getOrganizations = (): Organization[] => {
  const orgs = getStored<Organization[]>(STORAGE_KEYS.ORGANIZATIONS, INITIAL_ORGANIZATIONS);
  const opos = getHazardObjects();
  const docs = getDocuments();
  const exps = getExpertises();
  const now = new Date();

  // Enrich with dynamic counters
  return orgs.map((org) => {
    const orgOpos = opos.filter((o) => o.organizationId === org.id);
    const orgDocs = docs.filter((d) => d.organizationId === org.id);
    const orgExps = exps.filter((e) => e.organizationId === org.id);

    const expiredDocs = orgDocs.filter((d) => d.endDate && new Date(d.endDate) < now).length;
    const expiredExpertise = orgExps.filter((e) => e.endDate && new Date(e.endDate) < now).length;

    return {
      ...org,
      opoCount: orgOpos.length,
      expiredDocs,
      expiredExpertise,
    };
  });
};

export const getOrganizationById = (id: string): Organization | undefined => {
  return getOrganizations().find((o) => o.id === id);
};

export const saveOrganization = (
  org: Partial<Organization> & { name: string; inn: string },
  options?: { expectedUpdatedAt?: string }
): Organization => {
  const list = getOrganizations();
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять организации');
  }
  const isNew = !org.id;
  const existing = !isNew ? list.find((item) => item.id === org.id) : undefined;

  if (options?.expectedUpdatedAt && existing && existing.updatedAt !== options.expectedUpdatedAt) {
    throw new StorageConflictError(
      'organization',
      existing.id,
      'Организация была изменена в другой вкладке. Обновите карточку и повторите сохранение.'
    );
  }

  const newOrg: Organization = {
    id: org.id || `org-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name: org.name,
    shortName: org.shortName !== undefined ? org.shortName : existing?.shortName,
    legalForm: org.legalForm !== undefined ? org.legalForm : (existing?.legalForm || ''),
    inn: org.inn,
    phone: org.phone !== undefined ? org.phone : (existing?.phone || ''),
    responsiblePhone: org.responsiblePhone !== undefined ? org.responsiblePhone : existing?.responsiblePhone,
    email: org.email !== undefined ? org.email : (existing?.email || ''),
    additionalEmail: org.additionalEmail !== undefined ? org.additionalEmail : existing?.additionalEmail,
    address: org.address !== undefined ? org.address : (existing?.address || ''),
    contactPerson: org.contactPerson !== undefined ? org.contactPerson : (existing?.contactPerson || ''),
    orgType: org.orgType !== undefined ? org.orgType : (existing?.orgType || 'legal_entity'),
    kpp: org.kpp !== undefined ? org.kpp : (existing?.kpp || ''),
    ogrn: org.ogrn !== undefined ? org.ogrn : (existing?.ogrn || ''),
    ogrnip: org.ogrnip !== undefined ? org.ogrnip : (existing?.ogrnip || ''),
    legalAddress: org.legalAddress !== undefined ? org.legalAddress : (existing?.legalAddress || ''),
    actualAddress: org.actualAddress !== undefined ? org.actualAddress : (existing?.actualAddress || ''),
    homeAddress: org.homeAddress !== undefined ? org.homeAddress : (existing?.homeAddress || ''),
    director: org.director !== undefined ? org.director : (existing?.director || ''),
    directorPosition: org.directorPosition !== undefined ? org.directorPosition : (existing?.directorPosition || ''),
    bankDetails: org.bankDetails !== undefined ? org.bankDetails : existing?.bankDetails,
    parentOrganizationId: org.parentOrganizationId !== undefined ? org.parentOrganizationId : existing?.parentOrganizationId,
    archived: org.archived !== undefined ? org.archived : (existing?.archived || false),
    addedDate: org.addedDate || existing?.addedDate || new Date().toISOString().split('T')[0],
    allowNotifications: org.allowNotifications !== undefined ? org.allowNotifications : (existing?.allowNotifications ?? true),
    createdAt: org.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: (() => {
      const nowIso = new Date().toISOString();
      if (existing?.updatedAt && nowIso <= existing.updatedAt) {
        const prevMs = Date.parse(existing.updatedAt);
        return Number.isFinite(prevMs)
          ? new Date(prevMs + 1).toISOString()
          : `${existing.updatedAt}-1`;
      }
      return nowIso;
    })(),
  };

  const updatedList = isNew
    ? [newOrg, ...list]
    : list.map((item) => (item.id === newOrg.id ? newOrg : item));

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'organization',
    entityId: newOrg.id,
    details: `${isNew ? 'Добавлена' : 'Обновлена'} организация «${newOrg.name}» (ИНН: ${newOrg.inn})`,
  });

  writeStorageBatch([
    { key: STORAGE_KEYS.ORGANIZATIONS, value: updatedList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  return newOrg;
};

export const createOrganizationsFromZepb = (
  candidates: ReadonlyArray<ZepbOrgCreateInput>
): { created: Organization[]; skippedExisting: number; skippedInvalid: number } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может добавлять организации');
  }

  const existing = getOrganizations();
  const seenInns = new Set(
    existing.map((org) => normalizeInnInput(org.inn)).filter(Boolean)
  );

  const nowIso = new Date().toISOString();
  const todayStr = nowIso.split('T')[0];
  const created: Organization[] = [];
  let skippedExisting = 0;
  let skippedInvalid = 0;
  let nextLogs = getAuditLogs();

  candidates.forEach((candidate, idx) => {
    const name = (candidate.name || '').trim();
    const inn = normalizeInnInput(candidate.inn);
    const orgType =
      candidate.orgType === 'individual_entrepreneur'
        ? 'individual_entrepreneur'
        : 'legal_entity';
    const expectedLen = orgType === 'individual_entrepreneur' ? 12 : 10;

    if (!name || !new RegExp(`^\\d{${expectedLen}}$`).test(inn)) {
      skippedInvalid += 1;
      return;
    }

    if (seenInns.has(inn)) {
      skippedExisting += 1;
      return;
    }
    seenInns.add(inn);

    const newOrg: Organization = {
      id: `org-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      inn,
      orgType,
      legalForm: '',
      phone: '',
      email: '',
      address: '',
      contactPerson: '',
      kpp: '',
      ogrn: '',
      ogrnip: '',
      legalAddress: '',
      actualAddress: '',
      homeAddress: '',
      director: '',
      directorPosition: '',
      archived: false,
      addedDate: todayStr,
      allowNotifications: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    created.push(newOrg);
    nextLogs = appendAuditEntry(nextLogs, {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'created',
      entityType: 'organization',
      entityId: newOrg.id,
      details: `Добавлена организация «${newOrg.name}» (ИНН: ${newOrg.inn}) из реестра ЗЭПБ`,
    });
  });

  if (created.length > 0) {
    writeStorageBatch([
      { key: STORAGE_KEYS.ORGANIZATIONS, value: [...created, ...existing] },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  }

  return { created, skippedExisting, skippedInvalid };
};

export const deleteOrganization = (id: string) => {
  const list = getOrganizations();
  const org = list.find((o) => o.id === id);
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять организации');
  }
  const nowIso = new Date().toISOString();

  // 1. Remove organization and clear dangling parentOrganizationId on child orgs
  const updatedList = list
    .filter((item) => item.id !== id)
    .map((item) =>
      item.parentOrganizationId === id
        ? { ...item, parentOrganizationId: undefined, updatedAt: nowIso }
        : item
    );

  // 2. Cascade delete OPOs, Documents, Expertises, and OrgContacts
  const allOpos = getHazardObjects();
  const deletedOpoIds = new Set(
    allOpos.filter((o) => o.organizationId === id).map((o) => o.id)
  );
  const opos = allOpos.filter((o) => o.organizationId !== id);

  const docs = getDocuments().filter((d) => d.organizationId !== id);

  const allExps = getExpertises();
  const deletedExpertiseIds = new Set(
    allExps.filter((e) => e.organizationId === id).map((e) => e.id)
  );
  const exps = allExps.filter((e) => e.organizationId !== id);

  const updates: Array<{ key: string; value: unknown }> = [
    { key: STORAGE_KEYS.ORGANIZATIONS, value: updatedList },
    { key: STORAGE_KEYS.HAZARD_OBJECTS, value: opos },
    { key: STORAGE_KEYS.DOCUMENTS, value: docs },
    { key: STORAGE_KEYS.EXPERTISES, value: exps },
  ];

  if (localStorage.getItem(STORAGE_KEYS.ORG_CONTACTS) !== null) {
    const contacts = getStored<OrgContact[]>(STORAGE_KEYS.ORG_CONTACTS, []).filter(
      (c) => c.organizationId !== id
    );
    updates.push({ key: STORAGE_KEYS.ORG_CONTACTS, value: contacts });
  }

  // 3. Preserve Tasks for history while clearing dangling org/OPO/expertise references
  if (localStorage.getItem(STORAGE_KEYS.TASKS) !== null) {
    const tasks = getStored<Task[]>(STORAGE_KEYS.TASKS, []);
    let changed = false;
    const nextTasks = tasks.map((task) => {
      const hasOrgRef = task.organizationId === id;
      const hasOpoRef = (task.opoLinks || []).some((l) => Boolean(l.opoId && deletedOpoIds.has(l.opoId)));
      const hasExpRef = Boolean(task.expertiseId && deletedExpertiseIds.has(task.expertiseId));
      if (!hasOrgRef && !hasOpoRef && !hasExpRef) return task;
      changed = true;
      return {
        ...task,
        organizationId: hasOrgRef ? '' : task.organizationId,
        opoLinks: hasOpoRef
          ? (task.opoLinks || []).filter((l) => !(l.opoId && deletedOpoIds.has(l.opoId)))
          : task.opoLinks,
        expertiseId: hasExpRef ? undefined : task.expertiseId,
        updatedAt: nowIso,
      };
    });
    if (changed) {
      updates.push({ key: STORAGE_KEYS.TASKS, value: nextTasks });
    }
  }

  // 5. Detach and cancel active Projects linked to deleted organization or its OPOs
  if (localStorage.getItem(STORAGE_KEYS.PROJECTS) !== null) {
    const projects = getStored<Project[]>(STORAGE_KEYS.PROJECTS, []);
    let changed = false;
    const nextProjects = projects.map((project) => {
      const hasOrgRef = project.organizationId === id;
      const hasOpoRef = Boolean(project.hazardObjectId && deletedOpoIds.has(project.hazardObjectId));
      if (!hasOrgRef && !hasOpoRef) return project;
      changed = true;
      const shouldCancel =
        hasOrgRef && project.status !== 'completed' && project.status !== 'cancelled';
      return {
        ...project,
        organizationId: hasOrgRef ? '' : project.organizationId,
        hazardObjectId: hasOpoRef ? undefined : project.hazardObjectId,
        status: shouldCancel ? ('cancelled' as const) : project.status,
        cancelReason: shouldCancel ? 'Организация удалена' : project.cancelReason,
        updatedAt: nowIso,
      };
    });
    if (changed) {
      updates.push({ key: STORAGE_KEYS.PROJECTS, value: nextProjects });
    }
  }

  // 6. Detach CalendarEvents referencing the deleted organization or its objects
  if (localStorage.getItem(STORAGE_KEYS.CALENDAR_EVENTS) !== null) {
    const events = getStored<Array<CalendarEventItem & { hazardObjectId?: string }>>(
      STORAGE_KEYS.CALENDAR_EVENTS,
      []
    );
    let changed = false;
    const nextEvents = events.map((ev) => {
      const hasOrgRef = ev.organizationId === id;
      const hasOpoRef = Boolean(ev.hazardObjectId && deletedOpoIds.has(ev.hazardObjectId));
      if (!hasOrgRef && !hasOpoRef) return ev;
      changed = true;
      return {
        ...ev,
        organizationId: hasOrgRef ? undefined : ev.organizationId,
        hazardObjectId: hasOpoRef ? undefined : ev.hazardObjectId,
        updatedAt: nowIso,
      };
    });
    if (changed) {
      updates.push({ key: STORAGE_KEYS.CALENDAR_EVENTS, value: nextEvents });
    }
  }

  if (org) {
    const nextLogs = appendAuditEntry(getAuditLogs(), {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'organization',
      entityId: id,
      details: `Удалена организация «${org.name}» и связанные ОПО/документы/контакты`,
    });
    updates.push({ key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs });
  }

  writeStorageBatch(updates);
};

// ==================== ORGANIZATION ARCHIVE / ORG CONTACTS ====================
export const setOrganizationArchived = (id: string, archived: boolean) => {
  const list = getOrganizations();
  const org = list.find((o) => o.id === id);
  if (!org) return;
  const currentUser = getCurrentUser();
  const updated = { ...org, archived, updatedAt: new Date().toISOString() };
  const updatedList = list.map((item) => (item.id === id ? updated : item));
  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: archived ? 'archived' : 'restored',
    entityType: 'organization',
    entityId: id,
    details: archived
      ? `Организация «${org.name}» помещена в архив`
      : `Организация «${org.name}» восстановлена из архива`,
  });
  writeStorageBatch([
    { key: STORAGE_KEYS.ORGANIZATIONS, value: updatedList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);
};

export const getOrgContacts = (orgId?: string, includeDeleted = false): OrgContact[] => {
  let all = getStored<OrgContact[]>(STORAGE_KEYS.ORG_CONTACTS, []);
  if (orgId) all = all.filter((c) => c.organizationId === orgId);
  if (!includeDeleted) all = all.filter((c) => !c.deletedAt);
  return all;
};

export const saveOrgContact = (
  contact: Partial<OrgContact> & { organizationId: string; fullName: string }
): OrgContact => {
  const list = getStored<OrgContact[]>(STORAGE_KEYS.ORG_CONTACTS, []);
  const isNew = !contact.id;
  const existing = !isNew ? list.find((item) => item.id === contact.id) : undefined;
  const now = new Date().toISOString();
  const currentUser = getCurrentUser();
  const org = getOrganizationById(contact.organizationId);
  const orgName = org?.name || contact.organizationId;

  const newContact: OrgContact = {
    id: contact.id || `contact-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    organizationId: contact.organizationId,
    fullName: contact.fullName,
    position: contact.position !== undefined ? contact.position : (existing?.position || ''),
    phone: contact.phone !== undefined ? contact.phone : (existing?.phone || ''),
    email: contact.email !== undefined ? contact.email : (existing?.email || ''),
    contactType: contact.contactType !== undefined ? contact.contactType : (existing?.contactType || 'other'),
    isPrimary: contact.isPrimary !== undefined ? contact.isPrimary : (existing?.isPrimary || false),
    deletedAt: contact.deletedAt !== undefined ? contact.deletedAt : existing?.deletedAt,
    createdAt: contact.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  let nextList = isNew ? [newContact, ...list] : list.map((item) => (item.id === newContact.id ? newContact : item));

  // Основной контакт может быть только один: снимаем флаг с остальных контактов той же организации
  if (newContact.isPrimary && !newContact.deletedAt) {
    nextList = nextList.map((item) =>
      item.id !== newContact.id && item.organizationId === newContact.organizationId && item.isPrimary && !item.deletedAt
        ? { ...item, isPrimary: false, updatedAt: now }
        : item
    );
  }

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'org_contact',
    entityId: newContact.id,
    details: `${isNew ? 'Добавлен' : 'Обновлён'} контакт «${newContact.fullName}» организации «${orgName}»`,
  });

  writeStorageBatch([
    { key: STORAGE_KEYS.ORG_CONTACTS, value: nextList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);
  return newContact;
};

export const deleteOrgContact = (id: string) => {
  const list = getStored<OrgContact[]>(STORAGE_KEYS.ORG_CONTACTS, []);
  const contact = list.find((c) => c.id === id);
  if (!contact) return;
  const now = new Date().toISOString();
  const currentUser = getCurrentUser();
  const nextList = list.map((c) =>
    c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c
  );
  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: 'deleted',
    entityType: 'org_contact',
    entityId: id,
    details: `Контакт «${contact.fullName}» перемещён в архив (мягкое удаление)`,
  });
  writeStorageBatch([
    { key: STORAGE_KEYS.ORG_CONTACTS, value: nextList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);
};

// ==================== HAZARD OBJECTS (ОПО) ====================
export const getHazardObjects = (): HazardObject[] => {
  return getStored<HazardObject[]>(STORAGE_KEYS.HAZARD_OBJECTS, INITIAL_HAZARD_OBJECTS);
};

export const getHazardObjectsByOrg = (orgId: string): HazardObject[] => {
  return getHazardObjects().filter((o) => o.organizationId === orgId);
};

export const saveHazardObject = (opo: Partial<HazardObject> & { organizationId: string; name: string }): HazardObject => {
  const list = getHazardObjects();
  const currentUser = getCurrentUser();
  const isNew = !opo.id;
  const existing = !isNew ? list.find((o) => o.id === opo.id) : undefined;

  const item: HazardObject = {
    id: opo.id || `opo-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    organizationId: opo.organizationId,
    name: opo.name,
    address: opo.address || '',
    regNumber: opo.regNumber || '',
    factoryNumber: opo.factoryNumber !== undefined ? opo.factoryNumber : existing?.factoryNumber,
    hazardClass: opo.hazardClass || 'III',
    technicalDevices:
      opo.technicalDevices !== undefined
        ? opo.technicalDevices
        : existing?.technicalDevices,
    buildingsStructures:
      opo.buildingsStructures !== undefined
        ? opo.buildingsStructures
        : existing?.buildingsStructures,
    characterizingInfo:
      opo.characterizingInfo !== undefined
        ? opo.characterizingInfo
        : existing?.characterizingInfo,
    createdAt: opo.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const updatedList = isNew
    ? [item, ...list]
    : list.map((o) => (o.id === item.id ? item : o));

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'hazard_object',
    entityId: item.id,
    details: `${isNew ? 'Добавлен' : 'Обновлен'} ОПО «${item.name}» (Класс ${item.hazardClass})`,
  });

  writeStorageBatch([
    { key: STORAGE_KEYS.HAZARD_OBJECTS, value: updatedList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  return item;
};

export const deleteHazardObject = (id: string) => {
  const list = getHazardObjects();
  const item = list.find((o) => o.id === id);
  const currentUser = getCurrentUser();

  const updates: Array<{ key: string; value: unknown }> = [
    { key: STORAGE_KEYS.HAZARD_OBJECTS, value: list.filter((o) => o.id !== id) },
  ];

  if (item) {
    updates.push({
      key: STORAGE_KEYS.AUDIT_LOGS,
      value: appendAuditEntry(getAuditLogs(), {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'hazard_object',
        entityId: id,
        details: `Удален ОПО «${item.name}»`,
      }),
    });
  }

  writeStorageBatch(updates);
};

// ==================== DOCUMENTS ====================
export const getDocuments = (): DocumentItem[] => {
  return getStored<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS);
};

export const getDocumentsByOrg = (orgId: string): DocumentItem[] => {
  return getDocuments().filter((d) => d.organizationId === orgId);
};

export const saveDocument = (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }): DocumentItem => {
  const list = getDocuments();
  const currentUser = getCurrentUser();
  const isNew = !doc.id;
  const existing = !isNew ? list.find((d) => d.id === doc.id) : undefined;

  const item: DocumentItem = {
    id: doc.id || `doc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    organizationId: doc.organizationId,
    hazardObjectId: doc.hazardObjectId !== undefined ? doc.hazardObjectId : existing?.hazardObjectId,
    docType: doc.docType,
    title: doc.title !== undefined ? doc.title : existing?.title,
    docNumber: doc.docNumber !== undefined ? doc.docNumber : existing?.docNumber,
    fileName: doc.fileName,
    filePath: doc.filePath || existing?.filePath || `/uploads/${doc.fileName}`,
    fileSize: doc.fileSize ?? existing?.fileSize ?? 1024 * 1024 * 2,
    fileType: doc.fileType || existing?.fileType || 'application/pdf',
    fileDataUrl: doc.fileDataUrl !== undefined ? doc.fileDataUrl : existing?.fileDataUrl,
    fileSha256: doc.fileSha256 !== undefined ? doc.fileSha256 : existing?.fileSha256,
    date: doc.date || existing?.date || new Date().toISOString().split('T')[0],
    term: doc.term ?? existing?.term ?? 5,
    endDate: doc.endDate || existing?.endDate || new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    version: doc.version ?? existing?.version ?? 1,
    sourceTaskId: doc.sourceTaskId !== undefined ? doc.sourceTaskId : existing?.sourceTaskId,
    projectId: doc.projectId !== undefined ? doc.projectId : existing?.projectId,
    intakeRecordId: doc.intakeRecordId !== undefined ? doc.intakeRecordId : existing?.intakeRecordId,
    createdAt: doc.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'document',
    entityId: item.id,
    details: `${isNew ? 'Загружен' : 'Обновлен'} документ «${item.docType}» (${item.fileName})`,
  });

  const updatedList = isNew
    ? [item, ...list]
    : list.map((d) => (d.id === item.id ? item : d));

  let savedItem = item;
  try {
    writeStorageBatch([
      { key: STORAGE_KEYS.DOCUMENTS, value: updatedList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  } catch (err) {
    if (!item.fileDataUrl) throw err;
    // Fallback if browser storage quota is exceeded by large file data URL
    const itemWithoutData: DocumentItem = { ...item, fileDataUrl: undefined };
    savedItem = itemWithoutData;
    const fallbackList = isNew
      ? [itemWithoutData, ...list]
      : list.map((d) => (d.id === itemWithoutData.id ? itemWithoutData : d));
    writeStorageBatch([
      { key: STORAGE_KEYS.DOCUMENTS, value: fallbackList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  }

  return savedItem;
};

export const deleteDocument = (id: string) => {
  const list = getDocuments();
  const item = list.find((d) => d.id === id);
  const currentUser = getCurrentUser();

  const updates: Array<{ key: string; value: unknown }> = [
    { key: STORAGE_KEYS.DOCUMENTS, value: list.filter((d) => d.id !== id) },
  ];

  if (item) {
    updates.push({
      key: STORAGE_KEYS.AUDIT_LOGS,
      value: appendAuditEntry(getAuditLogs(), {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'document',
        entityId: id,
        details: `Удален документ «${item.docType}»`,
      }),
    });
  }

  writeStorageBatch(updates);
};

// ==================== EXPERTISES ====================
export const getExpertises = (): Expertise[] => {
  return getStored<Expertise[]>(STORAGE_KEYS.EXPERTISES, INITIAL_EXPERTISES);
};

export const getExpertisesByOrg = (orgId: string): Expertise[] => {
  return getExpertises().filter((e) => e.organizationId === orgId);
};

export const saveExpertise = (exp: Partial<Expertise> & { organizationId: string; name: string }): Expertise => {
  const list = getExpertises();
  const currentUser = getCurrentUser();
  const isNew = !exp.id;
  const existing = !isNew ? list.find((e) => e.id === exp.id) : undefined;

  const item: Expertise = {
    id: exp.id || `exp-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    organizationId: exp.organizationId,
    hazardObjectId: exp.hazardObjectId !== undefined ? exp.hazardObjectId : existing?.hazardObjectId,
    name: exp.name,
    type: exp.type || existing?.type || 'ТУ',
    date: exp.date || existing?.date || new Date().toISOString().split('T')[0],
    term: exp.term || existing?.term || 5,
    endDate: exp.endDate || existing?.endDate || new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    expertName: exp.expertName || existing?.expertName || currentUser.fullName,
    expertNames: exp.expertNames !== undefined ? exp.expertNames : existing?.expertNames,
    importKey: exp.importKey !== undefined ? exp.importKey : existing?.importKey,
    status: exp.status || existing?.status || 'in_progress',
    regNumber: exp.regNumber !== undefined ? exp.regNumber : existing?.regNumber,
    regDate: exp.regDate !== undefined ? exp.regDate : existing?.regDate,
    conclusionNumber: exp.conclusionNumber !== undefined ? exp.conclusionNumber : existing?.conclusionNumber,
    verdict: exp.verdict !== undefined ? exp.verdict : (existing?.verdict || ''),
    expertiseObject: exp.expertiseObject !== undefined ? exp.expertiseObject : existing?.expertiseObject,
    objectPurpose: exp.objectPurpose !== undefined ? exp.objectPurpose : existing?.objectPurpose,
    expertOrgInn: exp.expertOrgInn !== undefined ? exp.expertOrgInn : existing?.expertOrgInn,
    regionalOffice: exp.regionalOffice !== undefined ? exp.regionalOffice : existing?.regionalOffice,
    attachedDocuments: exp.attachedDocuments !== undefined ? exp.attachedDocuments : existing?.attachedDocuments,
    applicantInn: exp.applicantInn !== undefined ? exp.applicantInn : existing?.applicantInn,
    applicantName: exp.applicantName !== undefined ? exp.applicantName : existing?.applicantName,
    objectCategory: exp.objectCategory !== undefined ? exp.objectCategory : existing?.objectCategory,
    fileName: exp.fileName !== undefined ? exp.fileName : existing?.fileName,
    fileSize: exp.fileSize !== undefined ? exp.fileSize : existing?.fileSize,
    fileType: exp.fileType !== undefined ? exp.fileType : existing?.fileType,
    fileDataUrl: exp.fileDataUrl !== undefined ? exp.fileDataUrl : existing?.fileDataUrl,
    nomenclatureId: exp.nomenclatureId !== undefined ? exp.nomenclatureId : existing?.nomenclatureId,
    nomenclatureIndex: exp.nomenclatureIndex !== undefined ? exp.nomenclatureIndex : existing?.nomenclatureIndex,
    participants: exp.participants !== undefined ? exp.participants : existing?.participants,
    orderNumber: exp.orderNumber !== undefined ? exp.orderNumber : existing?.orderNumber,
    orderDate: exp.orderDate !== undefined ? exp.orderDate : existing?.orderDate,
    objectSerialNumber: exp.objectSerialNumber !== undefined ? exp.objectSerialNumber : existing?.objectSerialNumber,
    objectUsageMode: exp.objectUsageMode !== undefined ? exp.objectUsageMode : existing?.objectUsageMode,
    createdAt: exp.createdAt || existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'expertise',
    entityId: item.id,
    details: `${isNew ? 'Создана' : 'Обновлена'} экспертиза ПБ «${item.name}» (№ ${item.conclusionNumber || 'б/н'})`,
  });

  const updatedList = isNew
    ? [item, ...list]
    : list.map((e) => (e.id === item.id ? item : e));

  let savedItem = item;
  try {
    writeStorageBatch([
      { key: STORAGE_KEYS.EXPERTISES, value: updatedList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  } catch (err) {
    if (!item.fileDataUrl) throw err;
    const itemWithoutData: Expertise = { ...item, fileDataUrl: undefined };
    savedItem = itemWithoutData;
    const fallbackList = isNew
      ? [itemWithoutData, ...list]
      : list.map((e) => (e.id === itemWithoutData.id ? itemWithoutData : e));
    writeStorageBatch([
      { key: STORAGE_KEYS.EXPERTISES, value: fallbackList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  }

  return savedItem;
};

export const deleteExpertise = (id: string) => {
  const list = getExpertises();
  const item = list.find((e) => e.id === id);
  const currentUser = getCurrentUser();
  const remainingList = list.filter((e) => e.id !== id);

  const updates: Array<{ key: string; value: unknown }> = [
    { key: STORAGE_KEYS.EXPERTISES, value: remainingList },
  ];

  if (item) {
    const match = (item.conclusionNumber || '')
      .trim()
      .match(/^(\d+)\/\d{2}-[А-ЯA-Z0-9]+-(\d{4})$/i);
    if (match) {
      const deletedSeq = Number(match[1]);
      const deletedYear = Number(match[2]);
      if (deletedYear === new Date().getFullYear()) {
        const nomList = getNomenclatureItems();
        const activeEpb = nomList.filter(
          (n) => n.taskType === 'expertiza_pb' && n.status === 'active'
        );
        if (activeEpb.length > 0) {
          const currentSharedNext = Math.max(
            1,
            ...activeEpb.map((n) => n.nextSequence || 1)
          );
          if (deletedSeq + 1 === currentSharedNext) {
            const remainingNumbers = [
              ...remainingList.map((e) => e.conclusionNumber || ''),
              ...getTasks().map((t) => t.expertiseNumber || ''),
            ];
            const maxRemainingSeq = extractMaxEpbSequenceForYear(
              remainingNumbers,
              deletedYear
            );
            const rolledBackNext = Math.max(1, maxRemainingSeq + 1);
            updates.push({
              key: STORAGE_KEYS.NOMENCLATURE_ITEMS,
              value: nomList.map((n) =>
                n.taskType === 'expertiza_pb' && n.status === 'active'
                  ? { ...n, nextSequence: rolledBackNext }
                  : n
              ),
            });
          }
        }
      }
    }

    updates.push({
      key: STORAGE_KEYS.AUDIT_LOGS,
      value: appendAuditEntry(getAuditLogs(), {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'expertise',
        entityId: id,
        details: `Удалена экспертиза «${item.name}»`,
      }),
    });
  }

  writeStorageBatch(updates);
};

export const bulkUpdateExpertisesStatus = (
  ids: string[],
  status: ExpertiseStatusVerdict
): Expertise[] => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять экспертизы');
  }
  const idSet = new Set(ids.filter(Boolean));
  if (idSet.size === 0) return [];

  const list = getExpertises();
  const nowIso = new Date().toISOString();
  const updatedExpertises: Expertise[] = [];
  let nextLogs = getAuditLogs();
  const statusLabels = new Map(EXPERTISE_STATUS_OPTIONS.map((opt) => [opt.value, opt.label]));
  const nextLabel = statusLabels.get(status) || status;

  const nextList = list.map((exp) => {
    if (!idSet.has(exp.id) || exp.status === status) return exp;
    const prevLabel = statusLabels.get(exp.status) || exp.status;
    const updated: Expertise = {
      ...exp,
      status,
      updatedAt: nowIso,
    };
    updatedExpertises.push(updated);
    nextLogs = appendAuditEntry(nextLogs, {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'updated',
      entityType: 'expertise',
      entityId: updated.id,
      details: `Обновлена экспертиза ПБ «${updated.name}» (статус: ${prevLabel} → ${nextLabel})`,
    });
    return updated;
  });

  if (updatedExpertises.length === 0) return [];

  writeStorageBatch([
    { key: STORAGE_KEYS.EXPERTISES, value: nextList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  return updatedExpertises;
};

export const bulkDeleteExpertisesAndRegistry = (params: {
  expertiseIds: string[];
  zepbRecordIds: string[];
}): { deletedExpertiseIds: string[]; deletedZepbIds: string[] } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять экспертизы и записи реестра');
  }

  const expIdSet = new Set(params.expertiseIds.filter(Boolean));
  const zepbIdSet = new Set(params.zepbRecordIds.filter(Boolean));
  if (expIdSet.size === 0 && zepbIdSet.size === 0) {
    return { deletedExpertiseIds: [], deletedZepbIds: [] };
  }

  const expList = getExpertises();
  const deletedExpertises = expList.filter((e) => expIdSet.has(e.id));
  const remainingExpertises = expList.filter((e) => !expIdSet.has(e.id));

  const zepbList = getZepbRegistry();
  const deletedZepb = zepbList.filter((r) => zepbIdSet.has(r.id));
  const remainingZepb = zepbList.filter((r) => !zepbIdSet.has(r.id));

  if (deletedExpertises.length === 0 && deletedZepb.length === 0) {
    return { deletedExpertiseIds: [], deletedZepbIds: [] };
  }

  const updates: Array<{ key: string; value: unknown }> = [];
  let nextLogs = getAuditLogs();

  if (deletedExpertises.length > 0) {
    updates.push({ key: STORAGE_KEYS.EXPERTISES, value: remainingExpertises });

    const currentYear = new Date().getFullYear();
    const deletedSeqsInCurrentYear = deletedExpertises
      .map((item) =>
        (item.conclusionNumber || '')
          .trim()
          .match(/^(\d+)\/\d{2}-[А-ЯA-Z0-9]+-(\d{4})$/i)
      )
      .filter((match): match is RegExpMatchArray => Boolean(match && Number(match[2]) === currentYear))
      .map((match) => Number(match[1]));

    if (deletedSeqsInCurrentYear.length > 0) {
      const nomList = getNomenclatureItems();
      const activeEpb = nomList.filter(
        (n) => n.taskType === 'expertiza_pb' && n.status === 'active'
      );
      if (activeEpb.length > 0) {
        const currentSharedNext = Math.max(
          1,
          ...activeEpb.map((n) => n.nextSequence || 1)
        );
        const maxDeletedSeq = Math.max(...deletedSeqsInCurrentYear);
        if (maxDeletedSeq + 1 === currentSharedNext) {
          const remainingNumbers = [
            ...remainingExpertises.map((e) => e.conclusionNumber || ''),
            ...getTasks().map((t) => t.expertiseNumber || ''),
          ];
          const maxRemainingSeq = extractMaxEpbSequenceForYear(remainingNumbers, currentYear);
          const rolledBackNext = Math.max(1, maxRemainingSeq + 1);
          updates.push({
            key: STORAGE_KEYS.NOMENCLATURE_ITEMS,
            value: nomList.map((n) =>
              n.taskType === 'expertiza_pb' && n.status === 'active'
                ? { ...n, nextSequence: rolledBackNext }
                : n
            ),
          });
        }
      }
    }

    for (const item of deletedExpertises) {
      nextLogs = appendAuditEntry(nextLogs, {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'expertise',
        entityId: item.id,
        details: `Удалена экспертиза «${item.name}»`,
      });
    }
  }

  if (deletedZepb.length > 0) {
    updates.push({ key: STORAGE_KEYS.ZEPB_REGISTRY, value: remainingZepb });
    for (const rec of deletedZepb) {
      nextLogs = appendAuditEntry(nextLogs, {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'zepb_registry',
        entityId: rec.id,
        details: `Удалена запись реестра ЗЭПБ ${rec.regNumber}`,
      });
    }
  }

  updates.push({ key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs });
  writeStorageBatch(updates);

  return {
    deletedExpertiseIds: deletedExpertises.map((e) => e.id),
    deletedZepbIds: deletedZepb.map((r) => r.id),
  };
};

// ==================== NUMBERING ====================
export const getNumberingList = (): ExpertiseNumbering[] => {
  return getStored<ExpertiseNumbering[]>(STORAGE_KEYS.NUMBERING, INITIAL_EXPERTISE_NUMBERING);
};

export const generateNextNumber = (type: string = 'ЭПБ'): string => {
  const list = getNumberingList();
  const item = list.find((n) => n.expertiseType.toUpperCase() === type.toUpperCase());
  const year = new Date().getFullYear();
  let prefix = `${type}-${year}-`;
  let current = 1;

  if (item) {
    prefix = item.prefix || `${type}-${year}-`;
    current = item.currentNumber;
    // Increment counter
    const updatedList = list.map((n) =>
      n.id === item.id ? { ...n, currentNumber: current + 1, updatedAt: new Date().toISOString() } : n
    );
    setStored(STORAGE_KEYS.NUMBERING, updatedList);
  } else {
    const newItem: ExpertiseNumbering = {
      id: Date.now(),
      expertiseType: type,
      prefix,
      currentNumber: 2,
      updatedAt: new Date().toISOString(),
    };
    setStored(STORAGE_KEYS.NUMBERING, [...list, newItem]);
  }

  const numStr = current < 10 ? `0${current}` : `${current}`;
  return `${prefix}${numStr}`;
};

export const saveNumberingItem = (item: ExpertiseNumbering) => {
  const list = getNumberingList();
  const updated = list.map((n) => (n.id === item.id ? { ...item, updatedAt: new Date().toISOString() } : n));
  setStored(STORAGE_KEYS.NUMBERING, updated);
};

export const getNomenclatureCounters = (): NomenclatureCounters => {
  const list = getNumberingList();
  const getVal = (type: string, def: number) => list.find((n) => n.expertiseType.toUpperCase() === type.toUpperCase())?.currentNumber || def;
  return {
    expertizaNumber: getVal('ЭПБ', 5),
    pmlaNumber: getVal('ПМЛА', 3),
    auditNumber: getVal('АУДИТ', 2),
    declarationNumber: getVal('ДЕКЛ', 1),
    contractNumber: getVal('ДОГ', 12),
  };
};

export const saveNomenclatureCounters = (counters: NomenclatureCounters) => {
  const list = getNumberingList();
  const updateOrAdd = (type: string, val: number, prefix: string) => {
    const existing = list.find((n) => n.expertiseType.toUpperCase() === type.toUpperCase());
    if (existing) {
      existing.currentNumber = val;
      existing.updatedAt = new Date().toISOString();
    } else {
      list.push({
        id: Date.now() + Math.floor(Math.random() * 1000),
        expertiseType: type,
        prefix,
        currentNumber: val,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const year = new Date().getFullYear();
  updateOrAdd('ЭПБ', counters.expertizaNumber, `ЭПБ-${year}-`);
  updateOrAdd('ПМЛА', counters.pmlaNumber, `ПМЛА-${year}-`);
  updateOrAdd('АУДИТ', counters.auditNumber, `АУДИТ-${year}-`);
  updateOrAdd('ДЕКЛ', counters.declarationNumber, `ДЕКЛ-${year}-`);
  updateOrAdd('ДОГ', counters.contractNumber, `ДОГ-${year}-`);

  setStored(STORAGE_KEYS.NUMBERING, [...list]);
};

// ==================== TASKS ====================
export const getTasks = (): Task[] => {
  return getStored<Task[]>(STORAGE_KEYS.TASKS, INITIAL_TASKS);
};

export const getTaskById = (id: string): Task | undefined => {
  return getTasks().find((t) => t.id === id);
};

export const saveTask = (taskData: Partial<Task> & { title: string; organizationId: string }): Task => {
  const list = getTasks();
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять задачи');
  }
  const isNew = !taskData.id;
  const existingTask = !isNew ? list.find((t) => t.id === taskData.id) : undefined;

  let checklist = taskData.checklist !== undefined ? taskData.checklist : existingTask?.checklist;
  let checklists = taskData.checklists !== undefined ? taskData.checklists : existingTask?.checklists;
  const resolvedTaskType = taskData.taskType || existingTask?.taskType || 'expertiza_pb';
  // If new task and neither checklist nor checklists provided, auto-load template only for complex/expertise task types
  if (
    isNew &&
    (!checklist || checklist.length === 0) &&
    (!checklists || checklists.length === 0) &&
    shouldAutoCreateChecklist(resolvedTaskType)
  ) {
    const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[resolvedTaskType] || [];
    checklist = templateSteps.map((stepText, idx) => ({
      id: `cl-${Date.now()}-${idx}`,
      taskId: '',
      checklistId: DEFAULT_CHECKLIST_GROUP_ID,
      text: stepText,
      isChecked: false,
      sortOrder: idx + 1,
    }));
    if (templateSteps.length > 0) {
      checklists = [
        {
          id: DEFAULT_CHECKLIST_GROUP_ID,
          title: DEFAULT_CHECKLIST_GROUP_TITLE,
          sortOrder: 1,
        },
      ];
    }
  }

  const taskId = taskData.id || `task-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;

  // Bind checklist items to taskId and normalize groups
  if (checklist || checklists) {
    const normalized = normalizeTaskChecklists(checklists, checklist);
    checklists = normalized.groups.length > 0 ? normalized.groups : undefined;
    checklist = normalized.items.map((item) => ({ ...item, taskId }));
  }

  const nowIso = new Date().toISOString();
  const nextStatus = taskData.status || existingTask?.status || 'new';
  const wasDone = existingTask?.status === 'done';
  const isNowDone = nextStatus === 'done';

  let completedAt = existingTask?.completedAt;
  let completedBy = existingTask?.completedBy;
  let completedByName = existingTask?.completedByName;
  if (isNowDone && !wasDone) {
    completedAt = taskData.completedAt || nowIso;
    completedBy = taskData.completedBy || currentUser.id;
    completedByName = taskData.completedByName || currentUser.fullName;
  } else if (!isNowDone && wasDone) {
    completedAt = undefined;
    completedBy = undefined;
    completedByName = undefined;
  } else if (taskData.completedAt !== undefined) {
    completedAt = taskData.completedAt;
    completedBy = taskData.completedBy ?? completedBy;
    completedByName = taskData.completedByName ?? completedByName;
  }

  const nextIsWaiting =
    taskData.isWaiting !== undefined ? taskData.isWaiting : existingTask?.isWaiting;
  const nextWaitingReason = nextIsWaiting
    ? (taskData.waitingReason !== undefined ? taskData.waitingReason : existingTask?.waitingReason)
    : undefined;
  const waitingChanged =
    Boolean(nextIsWaiting) !== Boolean(existingTask?.isWaiting) ||
    (Boolean(nextIsWaiting) && nextWaitingReason !== existingTask?.waitingReason);
  const nextWaitingUpdatedAt = waitingChanged
    ? nowIso
    : taskData.waitingUpdatedAt !== undefined
      ? taskData.waitingUpdatedAt
      : existingTask?.waitingUpdatedAt;

  const nextArchived =
    taskData.archived !== undefined ? taskData.archived : (existingTask?.archived || false);
  const nextArchivedAt = nextArchived
    ? (taskData.archivedAt || existingTask?.archivedAt || nowIso)
    : undefined;
  const nextArchivedBy = nextArchived
    ? (taskData.archivedBy || existingTask?.archivedBy || currentUser.id)
    : undefined;

  const item: Task = {
    id: taskId,
    title: taskData.title,
    description: taskData.description || '',
    organizationId: taskData.organizationId,
    assigneeId: taskData.assigneeId || existingTask?.assigneeId || currentUser.id,
    assigneeIds:
      taskData.assigneeIds && taskData.assigneeIds.length > 0
        ? taskData.assigneeIds
        : existingTask?.assigneeIds && existingTask.assigneeIds.length > 0
          ? existingTask.assigneeIds
          : [taskData.assigneeId || existingTask?.assigneeId || currentUser.id],
    headExecutorId:
      taskData.headExecutorId || taskData.assigneeId || existingTask?.headExecutorId || existingTask?.assigneeId || currentUser.id,
    authorId: taskData.authorId || existingTask?.authorId || currentUser.id,
    createdAt: taskData.createdAt || existingTask?.createdAt || nowIso,
    deadline:
      taskData.deadline ||
      existingTask?.deadline ||
      new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    reminder: taskData.reminder !== undefined ? taskData.reminder : existingTask?.reminder,
    priority: taskData.priority || existingTask?.priority || 'medium',
    status: nextStatus,
    taskType: resolvedTaskType,
    expertiseId: taskData.expertiseId !== undefined ? taskData.expertiseId : existingTask?.expertiseId,
    tags: taskData.tags !== undefined ? taskData.tags : (existingTask?.tags || []),
    templateTasks: taskData.templateTasks !== undefined ? taskData.templateTasks : existingTask?.templateTasks,
    isTemplateBased: taskData.isTemplateBased ?? existingTask?.isTemplateBased ?? false,
    expertiseStatus: taskData.expertiseStatus || existingTask?.expertiseStatus || 'planned',
    expertiseNumber: taskData.expertiseNumber !== undefined ? taskData.expertiseNumber : existingTask?.expertiseNumber,
    expertiseDate: taskData.expertiseDate !== undefined ? taskData.expertiseDate : existingTask?.expertiseDate,
    plannedVisitDate: taskData.plannedVisitDate !== undefined ? taskData.plannedVisitDate : existingTask?.plannedVisitDate,
    registryNumber: taskData.registryNumber !== undefined ? taskData.registryNumber : existingTask?.registryNumber,
    registryDate: taskData.registryDate !== undefined ? taskData.registryDate : existingTask?.registryDate,
    fileUrl: taskData.fileUrl !== undefined ? taskData.fileUrl : existingTask?.fileUrl,
    fileName: taskData.fileName !== undefined ? taskData.fileName : existingTask?.fileName,
    attachments: taskData.attachments !== undefined ? taskData.attachments : (existingTask?.attachments || []),
    linkedDocumentIds:
      taskData.linkedDocumentIds !== undefined
        ? Array.from(new Set(taskData.linkedDocumentIds))
        : (existingTask?.linkedDocumentIds || []),
    predecessorId: taskData.predecessorId !== undefined ? taskData.predecessorId : existingTask?.predecessorId,
    dependsOnTaskIds:
      taskData.dependsOnTaskIds !== undefined
        ? taskData.dependsOnTaskIds
        : existingTask?.dependsOnTaskIds,
    projectId:
      taskData.projectId !== undefined ? taskData.projectId : existingTask?.projectId,
    projectStageId:
      taskData.projectStageId !== undefined
        ? taskData.projectStageId
        : existingTask?.projectStageId,
    projectTemplateId:
      taskData.projectTemplateId !== undefined ? taskData.projectTemplateId : existingTask?.projectTemplateId,
    nomenclatureId:
      taskData.nomenclatureId !== undefined ? taskData.nomenclatureId : existingTask?.nomenclatureId,
    nomenclatureIndex:
      taskData.nomenclatureIndex !== undefined ? taskData.nomenclatureIndex : existingTask?.nomenclatureIndex,
    updatedAt: nowIso,
    completedAt,
    completedBy,
    completedByName,
    isWaiting: nextIsWaiting,
    waitingReason: nextWaitingReason,
    waitingUpdatedAt: nextWaitingUpdatedAt,
    archived: nextArchived,
    archivedAt: nextArchivedAt,
    archivedBy: nextArchivedBy,
    checklists,
    checklist,
    opoLinks: taskData.opoLinks !== undefined ? taskData.opoLinks : (existingTask?.opoLinks || []),
  };

  const updatedList = isNew
    ? [item, ...list]
    : list.map((t) => (t.id === item.id ? item : t));

  let auditDetails = `${isNew ? 'Создана' : 'Обновлена'} задача «${item.title}»`;
  if (existingTask) {
    const changeNotes: string[] = [];
    if (existingTask.status !== item.status) {
      const prevLabel = TASK_STATUS_META[existingTask.status]?.label || existingTask.status;
      const nextLabel = TASK_STATUS_META[item.status]?.label || item.status;
      changeNotes.push(
        existingTask.status === 'done'
          ? `повторно открыта (${prevLabel} → ${nextLabel})`
          : `статус: ${prevLabel} → ${nextLabel}`
      );
    }
    if (existingTask.assigneeId !== item.assigneeId) {
      const nextUser = getUsers().find((u) => u.id === item.assigneeId);
      changeNotes.push(`ответственный: ${nextUser?.fullName || item.assigneeId}`);
    }
    if (
      (existingTask.deadline || '').split('T')[0] !== (item.deadline || '').split('T')[0] &&
      item.deadline
    ) {
      changeNotes.push(`срок: ${new Date(item.deadline).toLocaleDateString('ru-RU')}`);
    }
    if (Boolean(existingTask.isWaiting) !== Boolean(item.isWaiting)) {
      changeNotes.push(
        item.isWaiting
          ? `ожидание включено${item.waitingReason ? ` (${item.waitingReason})` : ''}`
          : 'ожидание снято'
      );
    } else if (item.isWaiting && existingTask.waitingReason !== item.waitingReason) {
      changeNotes.push(`причина ожидания: ${item.waitingReason || 'не указана'}`);
    }
    if (Boolean(existingTask.archived) !== Boolean(item.archived)) {
      changeNotes.push(item.archived ? 'помещена в архив' : 'восстановлена из архива');
    }
    if (changeNotes.length > 0) {
      auditDetails = `${auditDetails} (${changeNotes.join('; ')})`;
    }
  }

  const nextLogs = appendAuditEntry(getAuditLogs(), {
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'task',
    entityId: item.id,
    details: auditDetails,
  });

  let savedItem = item;
  const hasAttachmentData = (item.attachments || []).some((att) => Boolean(att.dataUrl));
  try {
    writeStorageBatch([
      { key: STORAGE_KEYS.TASKS, value: updatedList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  } catch (err) {
    if (!hasAttachmentData) throw err;
    const itemWithoutFileData: Task = {
      ...item,
      attachments: (item.attachments || []).map((att) => ({
        ...att,
        dataUrl: undefined,
      })),
    };
    savedItem = itemWithoutFileData;
    const fallbackList = isNew
      ? [itemWithoutFileData, ...list]
      : list.map((t) => (t.id === itemWithoutFileData.id ? itemWithoutFileData : t));
    writeStorageBatch([
      { key: STORAGE_KEYS.TASKS, value: fallbackList },
      { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
    ]);
  }

  if (savedItem.projectId) {
    syncProjectTaskGates(savedItem.projectId);
    recomputeProjectStatus(savedItem.projectId);
    logProjectTaskEvent(savedItem.projectId, savedItem, isNew ? 'task_added' : 'task_updated');
  }

  return savedItem;
};

export const deleteTask = (id: string) => {
  const list = getTasks();
  const item = list.find((t) => t.id === id);
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять задачи');
  }

  const updates: Array<{ key: string; value: unknown }> = [
    { key: STORAGE_KEYS.TASKS, value: list.filter((t) => t.id !== id) },
  ];

  if (item) {
    updates.push({
      key: STORAGE_KEYS.AUDIT_LOGS,
      value: appendAuditEntry(getAuditLogs(), {
        userId: currentUser.id,
        username: currentUser.username,
        action: 'deleted',
        entityType: 'task',
        entityId: id,
        details: `Удалена задача «${item.title}»`,
      }),
    });
  }

  writeStorageBatch(updates);

  if (item && item.projectId) {
    removeTaskFromProject(item.projectId, item.id);
    recomputeProjectStatus(item.projectId);
    logProjectTaskEvent(item.projectId, item, 'task_deleted');
  }
};

export const bulkUpdateTasksStatus = (ids: string[], status: TaskStatus): Task[] => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять задачи');
  }
  const idSet = new Set(ids.filter(Boolean));
  if (idSet.size === 0) return [];

  const list = getTasks();
  const nowIso = new Date().toISOString();
  const updatedTasks: Task[] = [];
  const affectedProjectIds = new Set<string>();
  let nextLogs = getAuditLogs();

  const nextList = list.map((task) => {
    if (!idSet.has(task.id) || task.status === status) return task;

    const wasDone = task.status === 'done';
    const isNowDone = status === 'done';
    let completedAt = task.completedAt;
    let completedBy = task.completedBy;
    let completedByName = task.completedByName;

    if (isNowDone && !wasDone) {
      completedAt = nowIso;
      completedBy = currentUser.id;
      completedByName = currentUser.fullName;
    } else if (!isNowDone && wasDone) {
      completedAt = undefined;
      completedBy = undefined;
      completedByName = undefined;
    }

    const updatedTask: Task = {
      ...task,
      status,
      updatedAt: nowIso,
      completedAt,
      completedBy,
      completedByName,
    };

    updatedTasks.push(updatedTask);
    if (updatedTask.projectId) {
      affectedProjectIds.add(updatedTask.projectId);
    }

    const prevLabel = TASK_STATUS_META[task.status]?.label || task.status;
    const nextLabel = TASK_STATUS_META[status]?.label || status;
    const statusNote = wasDone
      ? `повторно открыта (${prevLabel} → ${nextLabel})`
      : `статус: ${prevLabel} → ${nextLabel}`;

    nextLogs = appendAuditEntry(nextLogs, {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'updated',
      entityType: 'task',
      entityId: updatedTask.id,
      details: `Обновлена задача «${updatedTask.title}» (${statusNote})`,
    });

    return updatedTask;
  });

  if (updatedTasks.length === 0) return [];

  writeStorageBatch([
    { key: STORAGE_KEYS.TASKS, value: nextList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  for (const projectId of affectedProjectIds) {
    syncProjectTaskGates(projectId);
    recomputeProjectStatus(projectId);
  }
  for (const task of updatedTasks) {
    if (task.projectId) {
      logProjectTaskEvent(task.projectId, task, 'task_updated');
    }
  }

  return updatedTasks;
};

export const bulkUpdateTasksAssignee = (ids: string[], assigneeId: string): Task[] => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять задачи');
  }
  const trimmedAssigneeId = assigneeId.trim();
  const idSet = new Set(ids.filter(Boolean));
  if (!trimmedAssigneeId || idSet.size === 0) return [];

  const list = getTasks();
  const nextUser = getUsers().find((u) => u.id === trimmedAssigneeId);
  const nowIso = new Date().toISOString();
  const updatedTasks: Task[] = [];
  let nextLogs = getAuditLogs();

  const nextList = list.map((task) => {
    if (!idSet.has(task.id)) return task;
    if (task.assigneeId === trimmedAssigneeId && task.headExecutorId === trimmedAssigneeId) {
      return task;
    }

    const patch = buildAssigneePatch(task, trimmedAssigneeId);
    const updatedTask: Task = {
      ...task,
      ...patch,
      updatedAt: nowIso,
    };

    updatedTasks.push(updatedTask);
    nextLogs = appendAuditEntry(nextLogs, {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'updated',
      entityType: 'task',
      entityId: updatedTask.id,
      details: `Обновлена задача «${updatedTask.title}» (ответственный: ${nextUser?.fullName || trimmedAssigneeId})`,
    });

    return updatedTask;
  });

  if (updatedTasks.length === 0) return [];

  writeStorageBatch([
    { key: STORAGE_KEYS.TASKS, value: nextList },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  for (const task of updatedTasks) {
    if (task.projectId) {
      logProjectTaskEvent(task.projectId, task, 'task_updated');
    }
  }

  return updatedTasks;
};

export const bulkDeleteTasks = (ids: string[]): string[] => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять задачи');
  }
  const idSet = new Set(ids.filter(Boolean));
  if (idSet.size === 0) return [];

  const list = getTasks();
  const deletedTasks = list.filter((t) => idSet.has(t.id));
  if (deletedTasks.length === 0) return [];

  const remainingTasks = list.filter((t) => !idSet.has(t.id));
  let nextLogs = getAuditLogs();

  for (const task of deletedTasks) {
    nextLogs = appendAuditEntry(nextLogs, {
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'task',
      entityId: task.id,
      details: `Удалена задача «${task.title}»`,
    });
  }

  writeStorageBatch([
    { key: STORAGE_KEYS.TASKS, value: remainingTasks },
    { key: STORAGE_KEYS.AUDIT_LOGS, value: nextLogs },
  ]);

  const affectedProjectIds = new Set<string>();
  for (const task of deletedTasks) {
    if (task.projectId) {
      removeTaskFromProject(task.projectId, task.id);
      affectedProjectIds.add(task.projectId);
    }
  }
  for (const projectId of affectedProjectIds) {
    recomputeProjectStatus(projectId);
  }
  for (const task of deletedTasks) {
    if (task.projectId) {
      logProjectTaskEvent(task.projectId, task, 'task_deleted');
    }
  }

  return deletedTasks.map((t) => t.id);
};

export const toggleTaskChecklistItem = (taskId: string, itemId: string): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять подзадачи');
  }
  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist) return undefined;

  const updatedChecklist = task.checklist.map((item) => {
    if (item.id === itemId) {
      const isChecked = !item.isChecked;
      return {
        ...item,
        isChecked,
        checkedAt: isChecked ? new Date().toISOString() : undefined,
        checkedBy: isChecked ? currentUser.id : undefined,
        checkedByName: isChecked ? currentUser.fullName : undefined,
      };
    }
    return item;
  });

  const updatedTask: Task = {
    ...task,
    checklist: updatedChecklist,
    updatedAt: new Date().toISOString(),
  };

  const updatedList = list.map((t) => (t.id === taskId ? updatedTask : t));
  setStored(STORAGE_KEYS.TASKS, updatedList);
  return updatedTask;
};

export const setAllTaskChecklistItems = (
  taskId: string,
  isChecked: boolean,
  checklistId?: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять подзадачи');
  }
  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist) return undefined;

  const nowIso = new Date().toISOString();
  const updatedChecklist = task.checklist.map((item) => {
    if (checklistId && (item.checklistId || DEFAULT_CHECKLIST_GROUP_ID) !== checklistId) {
      return item;
    }
    return {
      ...item,
      isChecked,
      checkedAt: isChecked ? item.checkedAt || nowIso : undefined,
      checkedBy: isChecked ? item.checkedBy || currentUser.id : undefined,
      checkedByName: isChecked ? item.checkedByName || currentUser.fullName : undefined,
    };
  });

  const updatedTask: Task = {
    ...task,
    checklist: updatedChecklist,
    updatedAt: nowIso,
  };

  const updatedList = list.map((t) => (t.id === taskId ? updatedTask : t));
  setStored(STORAGE_KEYS.TASKS, updatedList);
  return updatedTask;
};

export const addTaskChecklistGroup = (
  taskId: string,
  input: { title: string; presetItems?: string[] }
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может добавлять чек-листы');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const next = createChecklistGroupInState(task.checklists, task.checklist, {
    title: input.title,
    taskId,
    presetItems: input.presetItems,
  });

  const updatedTask: Task = {
    ...task,
    checklists: next.groups,
    checklist: next.items,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Добавлен чек-лист «${next.createdGroup.title}» в задачу «${task.title}»`,
  });

  return updatedTask;
};

export const renameTaskChecklistGroup = (
  taskId: string,
  groupId: string,
  title: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может переименовывать чек-листы');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const next = renameChecklistGroupInState(task.checklists, task.checklist, groupId, title);
  const updatedTask: Task = {
    ...task,
    checklists: next.groups,
    checklist: next.items,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  return updatedTask;
};

export const deleteTaskChecklistGroup = (
  taskId: string,
  groupId: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять чек-листы');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const removedGroup = (task.checklists || []).find((g) => g.id === groupId);
  const next = deleteChecklistGroupInState(task.checklists, task.checklist, groupId);
  const updatedTask: Task = {
    ...task,
    checklists: next.groups,
    checklist: next.items,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Удалён чек-лист «${removedGroup?.title || DEFAULT_CHECKLIST_GROUP_TITLE}» из задачи «${task.title}»`,
  });

  return updatedTask;
};

export const addTaskChecklistItem = (
  taskId: string,
  input: { text: string; assigneeId?: string; dueDate?: string; checklistId?: string }
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может добавлять подзадачи');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const next = addChecklistItemInState(task.checklists, task.checklist, {
    ...input,
    taskId,
  });

  const updatedTask: Task = {
    ...task,
    checklists: next.groups,
    checklist: next.items,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Добавлена подзадача «${next.createdItem.text}» в задачу «${task.title}»`,
  });

  return updatedTask;
};

export const updateTaskChecklistItem = (
  taskId: string,
  itemId: string,
  patch: Partial<Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>>
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может редактировать подзадачи');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist) return undefined;

  const nowIso = new Date().toISOString();
  let found = false;

  const updatedChecklist = task.checklist.map((item) => {
    if (item.id !== itemId) return item;
    found = true;

    const nextText = patch.text !== undefined ? patch.text.trim() : item.text;
    if (!nextText) {
      throw new Error('Текст подзадачи не может быть пустым');
    }
    const nextChecked = patch.isChecked !== undefined ? patch.isChecked : item.isChecked;
    const nextCheckedAt =
      patch.isChecked !== undefined
        ? nextChecked
          ? item.checkedAt || nowIso
          : undefined
        : item.checkedAt;
    const nextCheckedBy =
      patch.isChecked !== undefined
        ? nextChecked
          ? item.checkedBy || currentUser.id
          : undefined
        : item.checkedBy;
    const nextCheckedByName =
      patch.isChecked !== undefined
        ? nextChecked
          ? item.checkedByName || currentUser.fullName
          : undefined
        : item.checkedByName;

    return {
      ...item,
      text: nextText,
      isChecked: nextChecked,
      checkedAt: nextCheckedAt,
      checkedBy: nextCheckedBy,
      checkedByName: nextCheckedByName,
      checklistId: patch.checklistId !== undefined ? patch.checklistId : item.checklistId,
      assigneeId: patch.assigneeId !== undefined ? patch.assigneeId || undefined : item.assigneeId,
      dueDate:
        patch.dueDate !== undefined
          ? patch.dueDate
            ? patch.dueDate.split('T')[0]
            : undefined
          : item.dueDate,
    };
  });

  if (!found) return undefined;

  const updatedTask: Task = {
    ...task,
    checklist: updatedChecklist,
    updatedAt: nowIso,
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  return updatedTask;
};

export const deleteTaskChecklistItem = (taskId: string, itemId: string): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять подзадачи');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist) return undefined;

  const target = task.checklist.find((item) => item.id === itemId);
  if (!target) return undefined;

  const updatedChecklist = task.checklist
    .filter((item) => item.id !== itemId)
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

  const updatedTask: Task = {
    ...task,
    checklist: updatedChecklist,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Удалена подзадача «${target.text}» из задачи «${task.title}»`,
  });

  return updatedTask;
};

export const reorderTaskChecklistItem = (
  taskId: string,
  itemId: string,
  direction: 'up' | 'down'
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять порядок подзадач');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist || task.checklist.length < 2) return undefined;

  const itemExists = task.checklist.some((i) => i.id === itemId);
  if (!itemExists) return undefined;

  const reindexed = reorderChecklistItemInGroup(task.checklist, itemId, direction);

  const updatedTask: Task = {
    ...task,
    checklist: reindexed,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  return updatedTask;
};

export const appendTemplateChecklistItems = (
  taskId: string,
  checklistId?: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может добавлять шаблонные подзадачи');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const next = appendTemplateStepsToChecklist(
    task.checklists,
    task.checklist,
    task.taskType,
    taskId,
    checklistId
  );
  if (next.addedCount === 0) return task;

  const updatedTask: Task = {
    ...task,
    checklists: next.groups,
    checklist: next.items,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Добавлены типовые подзадачи (${next.addedCount} шт.) в задачу «${task.title}»`,
  });

  return updatedTask;
};

export const clearCompletedChecklistItems = (
  taskId: string,
  checklistId?: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять подзадачи');
  }

  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task || !task.checklist) return undefined;

  const remaining = task.checklist
    .filter((item) => {
      if (checklistId && (item.checklistId || DEFAULT_CHECKLIST_GROUP_ID) !== checklistId) {
        return true;
      }
      return !item.isChecked;
    })
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

  const removedCount = task.checklist.length - remaining.length;
  if (removedCount === 0) return task;

  const updatedTask: Task = {
    ...task,
    checklist: remaining,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Удалены выполненные подзадачи (${removedCount} шт.) из задачи «${task.title}»`,
  });

  return updatedTask;
};


export const cloneTask = (taskId: string): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может копировать задачи');
  }
  const source = getTaskById(taskId);
  if (!source) return undefined;

  const now = Date.now();
  const sourceDeadlineTime = source.deadline ? new Date(source.deadline).getTime() : 0;
  const nextDeadline =
    sourceDeadlineTime > now
      ? source.deadline
      : new Date(now + 14 * 24 * 60 * 60 * 1000).toISOString();

  const clonedChecklists = source.checklists?.map((group) => ({ ...group }));
  const clonedChecklist = source.checklist?.map((item, idx) => ({
    ...item,
    id: `cl-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: '',
    isChecked: false,
    checkedAt: undefined,
    checkedBy: undefined,
    checkedByName: undefined,
  }));

  const clonedOpoLinks = source.opoLinks?.map((link, idx) => ({
    ...link,
    id: `lnk-${now}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: '',
  }));

  const cloned = saveTask({
    title: `${source.title} (копия)`,
    description: source.description,
    organizationId: source.organizationId,
    assigneeId: source.assigneeId,
    assigneeIds: [...(source.assigneeIds || [source.assigneeId])],
    headExecutorId: source.headExecutorId || source.assigneeId,
    authorId: currentUser.id,
    deadline: nextDeadline,
    priority: source.priority,
    status: 'new',
    taskType: source.taskType,
    tags: [...(source.tags || [])],
    nomenclatureId: source.nomenclatureId,
    nomenclatureIndex: source.nomenclatureIndex,
    projectId: source.projectId,
    checklists: clonedChecklists,
    checklist: clonedChecklist,
    opoLinks: clonedOpoLinks,
    archived: false,
    isWaiting: false,
  });

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'cloned',
    entityType: 'task',
    entityId: cloned.id,
    details: `Создана копия задачи «${source.title}» → «${cloned.title}»`,
  });

  return cloned;
};

export const setTaskArchived = (taskId: string, archived: boolean): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может архивировать задачи');
  }
  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const nowIso = new Date().toISOString();
  const updatedTask: Task = {
    ...task,
    archived,
    archivedAt: archived ? nowIso : undefined,
    archivedBy: archived ? currentUser.id : undefined,
    updatedAt: nowIso,
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: archived ? 'archived' : 'restored',
    entityType: 'task',
    entityId: taskId,
    details: archived
      ? `Задача «${task.title}» помещена в архив`
      : `Задача «${task.title}» восстановлена из архива`,
  });

  return updatedTask;
};

export const setTaskWaiting = (
  taskId: string,
  isWaiting: boolean,
  waitingReason?: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять статус ожидания');
  }
  const list = getTasks();
  const task = list.find((t) => t.id === taskId);
  if (!task) return undefined;

  const nowIso = new Date().toISOString();
  const normalizedReason = isWaiting
    ? waitingReason?.trim() || 'Ожидаем документы от заказчика'
    : undefined;

  const updatedTask: Task = {
    ...task,
    isWaiting,
    waitingReason: normalizedReason,
    waitingUpdatedAt: nowIso,
    updatedAt: nowIso,
  };

  setStored(
    STORAGE_KEYS.TASKS,
    list.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: isWaiting
      ? `Включено ожидание по задаче «${task.title}»: ${normalizedReason}`
      : `Снято ожидание по задаче «${task.title}»`,
  });

  return updatedTask;
};

export interface RegisterTaskReceivedDocumentInput {
  docType: string;
  fileName: string;
  fileSize?: number;
  fileType?: string;
  fileDataUrl?: string;
  date?: string;
  term?: number;
  hazardObjectId?: string;
}

export const registerTaskReceivedDocument = (
  taskId: string,
  input: RegisterTaskReceivedDocumentInput
): { document: DocumentItem; task: Task } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может регистрировать документы');
  }

  const tasks = getTasks();
  const task = tasks.find((t) => t.id === taskId);
  if (!task) {
    throw new Error('Задача не найдена');
  }

  const trimmedType = input.docType.trim();
  const trimmedFileName = input.fileName.trim();
  if (!trimmedType || !trimmedFileName) {
    throw new Error('Укажите тип документа и выберите файл');
  }

  const autoOpoId = task.opoLinks?.find((link) => Boolean(link.opoId))?.opoId;
  const resolvedOpoId =
    input.hazardObjectId !== undefined ? input.hazardObjectId || undefined : autoOpoId;

  const docDate = input.date || new Date().toISOString().split('T')[0];
  const term = Math.max(1, Math.min(20, Number(input.term) || 5));
  const baseDate = new Date(docDate);
  const endDate = Number.isNaN(baseDate.getTime())
    ? new Date(Date.now() + term * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
    : new Date(baseDate.getTime() + term * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  const document = saveDocument({
    organizationId: task.organizationId,
    hazardObjectId: resolvedOpoId,
    docType: trimmedType,
    fileName: trimmedFileName,
    fileSize: input.fileSize,
    fileType: input.fileType,
    fileDataUrl: input.fileDataUrl,
    date: docDate,
    term,
    endDate,
    version: 1,
    sourceTaskId: task.id,
  });

  const nextLinkedIds = Array.from(new Set([...(task.linkedDocumentIds || []), document.id]));
  const updatedTask: Task = {
    ...task,
    linkedDocumentIds: nextLinkedIds,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    tasks.map((t) => (t.id === task.id ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: task.id,
    details: `Получен и зарегистрирован документ «${document.docType}» (${document.fileName})`,
  });

  return { document, task: updatedTask };
};

export const linkExistingDocumentToTask = (
  taskId: string,
  documentId: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может привязывать документы');
  }
  const tasks = getTasks();
  const task = tasks.find((t) => t.id === taskId);
  const doc = getDocuments().find((d) => d.id === documentId);
  if (!task || !doc) return undefined;

  const nextLinkedIds = Array.from(new Set([...(task.linkedDocumentIds || []), doc.id]));
  const updatedTask: Task = {
    ...task,
    linkedDocumentIds: nextLinkedIds,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    tasks.map((t) => (t.id === taskId ? updatedTask : t))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'task',
    entityId: taskId,
    details: `Привязан документ из реестра «${doc.docType}» (${doc.fileName})`,
  });

  return updatedTask;
};

export const unlinkDocumentFromTask = (
  taskId: string,
  documentId: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может отвязывать документы');
  }
  const tasks = getTasks();
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return undefined;

  const nextLinkedIds = (task.linkedDocumentIds || []).filter((id) => id !== documentId);
  const updatedTask: Task = {
    ...task,
    linkedDocumentIds: nextLinkedIds,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.TASKS,
    tasks.map((t) => (t.id === taskId ? updatedTask : t))
  );

  return updatedTask;
};

// ==================== COMMENTS & NOTIFICATIONS ====================
export const getUserNotifications = (userId?: string): UserNotification[] => {
  const targetUserId = userId || getCurrentUser().id;
  const all = getStored<UserNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  return all
    .filter((n) => n.recipientId === targetUserId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

export const markNotificationAsRead = (notificationId: string): UserNotification | undefined => {
  const all = getStored<UserNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  let updatedItem: UserNotification | undefined;
  const next = all.map((n) => {
    if (n.id === notificationId) {
      updatedItem = n.isRead ? n : { ...n, isRead: true, readAt: new Date().toISOString() };
      return updatedItem;
    }
    return n;
  });
  if (updatedItem) {
    setStored(STORAGE_KEYS.NOTIFICATIONS, next);
  }
  return updatedItem;
};

export const markAllNotificationsAsRead = (userId?: string): void => {
  const targetUserId = userId || getCurrentUser().id;
  const all = getStored<UserNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  const now = new Date().toISOString();
  let changed = false;
  const next = all.map((n) => {
    if (n.recipientId === targetUserId && !n.isRead) {
      changed = true;
      return { ...n, isRead: true, readAt: now };
    }
    return n;
  });
  if (changed) {
    setStored(STORAGE_KEYS.NOTIFICATIONS, next);
  }
};

const dispatchTaskCommentNotifications = (params: {
  comment: TaskComment;
  notifyUsers: boolean;
  previousMentionIds?: string[];
}): UserNotification[] => {
  const { comment, notifyUsers, previousMentionIds = [] } = params;
  const tasks = getStored<Task[]>(STORAGE_KEYS.TASKS, []);
  const task = tasks.find((t) => t.id === comment.taskId);
  const prevSet = new Set(previousMentionIds);
  const newMentions = (comment.mentions || []).filter((id) => !prevSet.has(id));

  const { mentionIds, participantIds } = getTaskNotificationRecipients(
    task,
    comment.authorId,
    newMentions,
    notifyUsers
  );

  if (mentionIds.length === 0 && participantIds.length === 0) {
    return [];
  }

  const taskLabel = task?.title ? `«${task.title}»` : `задаче`;
  const snippetSource = comment.text.trim();
  const snippet =
    snippetSource.length > 90
      ? `${snippetSource.slice(0, 87)}...`
      : snippetSource ||
        (comment.attachments && comment.attachments.length > 0
          ? `прикреплён файл: ${comment.attachments.map((a) => a.name).join(', ')}`
          : '');
  const now = new Date().toISOString();

  const created: UserNotification[] = [
    ...mentionIds.map((recipientId) => ({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipientId,
      senderId: comment.authorId,
      senderName: comment.authorName,
      type: 'task_mention' as const,
      title: 'Упоминание в комментарии',
      message: `${comment.authorName} упомянул(а) вас в задаче ${taskLabel}${snippet ? `: «${snippet}»` : ''}`,
      taskId: comment.taskId,
      commentId: comment.id,
      createdAt: now,
      isRead: false,
    })),
    ...participantIds.map((recipientId) => ({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipientId,
      senderId: comment.authorId,
      senderName: comment.authorName,
      type: 'task_comment' as const,
      title: 'Новый комментарий к задаче',
      message: `${comment.authorName} добавил(а) комментарий в задаче ${taskLabel}${snippet ? `: «${snippet}»` : ''}`,
      taskId: comment.taskId,
      commentId: comment.id,
      createdAt: now,
      isRead: false,
    })),
  ];

  const existing = getStored<UserNotification[]>(STORAGE_KEYS.NOTIFICATIONS, []);
  setStored(STORAGE_KEYS.NOTIFICATIONS, [...created, ...existing].slice(0, 200));

  const users = getUsers();
  const recipientNames = created
    .map((n) => users.find((u) => u.id === n.recipientId)?.fullName || n.recipientId)
    .join(', ');

  logAudit({
    userId: comment.authorId,
    username: comment.authorName,
    action: 'comment_notify',
    entityType: 'task',
    entityId: comment.taskId,
    details: `Направлено уведомлений (${created.length}) по комментарию: ${recipientNames}`,
  });

  return created;
};

export const getTaskComments = (taskId: string): TaskComment[] => {
  const comments = getStored<TaskComment[]>(STORAGE_KEYS.COMMENTS, []);
  return comments
    .filter((c) => c.taskId === taskId)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
};

export const addTaskComment = (
  taskId: string,
  text: string,
  mentions?: string[],
  options?: { attachments?: TaskAttachment[]; notifyUsers?: boolean }
): TaskComment => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может оставлять комментарии');
  }
  const trimmed = text.trim();
  const attachments = options?.attachments?.length ? options.attachments : undefined;
  if (!trimmed && !attachments) {
    throw new Error('Текст комментария не может быть пустым');
  }
  const comments = getStored<TaskComment[]>(STORAGE_KEYS.COMMENTS, []);
  const notifyUsers = Boolean(options?.notifyUsers);

  const comment: TaskComment = {
    id: `comm-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    taskId,
    authorId: currentUser.id,
    authorName: currentUser.fullName,
    text: trimmed,
    createdAt: new Date().toISOString(),
    mentions: mentions && mentions.length > 0 ? Array.from(new Set(mentions)) : undefined,
    attachments,
    notifyUsers: notifyUsers || undefined,
  };

  setStored(STORAGE_KEYS.COMMENTS, [...comments, comment]);

  if ((comment.mentions && comment.mentions.length > 0) || notifyUsers) {
    dispatchTaskCommentNotifications({
      comment,
      notifyUsers,
    });
  }

  return comment;
};

export const updateTaskComment = (
  commentId: string,
  text: string,
  mentions?: string[],
  options?: { attachments?: TaskAttachment[] }
): TaskComment | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может редактировать комментарии');
  }
  const comments = getStored<TaskComment[]>(STORAGE_KEYS.COMMENTS, []);
  const target = comments.find((c) => c.id === commentId);
  if (!target) return undefined;
  if (!canEditTaskComment(target, currentUser)) {
    throw new Error('Редактировать комментарий может только его автор или администратор');
  }

  const trimmed = text.trim();
  const nextAttachments =
    options?.attachments !== undefined
      ? options.attachments.length > 0
        ? options.attachments
        : undefined
      : target.attachments;

  if (!trimmed && !nextAttachments) {
    throw new Error('Текст комментария не может быть пустым');
  }

  const previousMentions = target.mentions || [];
  const nextMentions =
    mentions !== undefined
      ? mentions.length > 0
        ? Array.from(new Set(mentions))
        : undefined
      : target.mentions;

  const updated: TaskComment = {
    ...target,
    text: trimmed,
    mentions: nextMentions,
    attachments: nextAttachments,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.COMMENTS,
    comments.map((c) => (c.id === commentId ? updated : c))
  );

  if (updated.mentions && updated.mentions.length > 0) {
    dispatchTaskCommentNotifications({
      comment: updated,
      notifyUsers: false,
      previousMentionIds: previousMentions,
    });
  }

  return updated;
};

export const deleteTaskComment = (commentId: string): boolean => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять комментарии');
  }
  const comments = getStored<TaskComment[]>(STORAGE_KEYS.COMMENTS, []);
  const target = comments.find((c) => c.id === commentId);
  if (!target) return false;
  if (!canDeleteTaskComment(target, currentUser)) {
    throw new Error('Удалить комментарий может только его автор или администратор');
  }

  setStored(
    STORAGE_KEYS.COMMENTS,
    comments.filter((c) => c.id !== commentId)
  );
  return true;
};

// ==================== PROJECT TEMPLATES ====================
export const getProjectTemplates = (): ProjectTemplate[] => {
  return getStored<ProjectTemplate[]>(STORAGE_KEYS.PROJECT_TEMPLATES, PREDEFINED_PROJECT_TEMPLATES);
};

export const applyProjectTemplate = (templateId: string, orgId: string, assigneeId?: string): Task[] => {
  const templates = getProjectTemplates();
  const template = templates.find((t) => t.id === templateId);
  const currentUser = getCurrentUser();
  const org = getOrganizationById(orgId);
  if (!template || !org) return [];

  const createdTasks: Task[] = [];
  const taskMap = new Map<number, string>(); // index to id

  template.tasks.forEach((tmplTask, index) => {
    const taskId = `task-${Date.now()}-${index}-${Math.random().toString(36).substr(2, 6)}`;
    taskMap.set(index, taskId);

    const deadlineDate = new Date();
    deadlineDate.setDate(deadlineDate.getDate() + tmplTask.daysToDeadline);

    const predecessorId = tmplTask.predecessorIndex !== undefined ? taskMap.get(tmplTask.predecessorIndex) : undefined;
    const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[tmplTask.taskType] || [];
    const checklist: TaskChecklistItem[] = templateSteps.map((stepText, idx) => ({
      id: `cl-${taskId}-${idx}`,
      taskId,
      text: stepText,
      isChecked: false,
      sortOrder: idx + 1,
    }));

    const newTask: Task = {
      id: taskId,
      title: `${tmplTask.title} — ${org.name}`,
      description: tmplTask.description || `Создано в рамках проекта «${template.name}»`,
      organizationId: orgId,
      assigneeId: assigneeId || currentUser.id,
      assigneeIds: [assigneeId || currentUser.id],
      headExecutorId: assigneeId || currentUser.id,
      authorId: currentUser.id,
      createdAt: new Date().toISOString(),
      deadline: deadlineDate.toISOString(),
      priority: tmplTask.priority,
      status: 'new',
      taskType: tmplTask.taskType,
      tags: ['Проект', template.name.slice(0, 20)],
      isTemplateBased: true,
      projectTemplateId: template.id,
      predecessorId,
      expertiseStatus: 'planned',
      checklist,
      opoLinks: [],
      updatedAt: new Date().toISOString(),
    };

    createdTasks.push(newTask);
  });

  const currentTasks = getTasks();
  setStored(STORAGE_KEYS.TASKS, [...createdTasks, ...currentTasks]);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'template_applied',
    entityType: 'project',
    entityId: template.id,
    details: `Применен шаблон «${template.name}» для ${org.name}, создано задач: ${createdTasks.length}`,
  });

  return createdTasks;
};

// ==================== PROJECTS ====================
export interface CreateProjectTaskOverride extends ProjectTaskPlanOverride {}

export interface CreateProjectInput {
  mode: 'manual' | 'template';
  name?: string;
  description?: string;
  organizationId: string;
  hazardObjectId?: string;
  taskType?: TaskType;
  templateId?: string;
  managerId: string;
  assigneeIds?: string[];
  startDate: string;
  plannedEndDate?: string;
  overrides?: Record<number, CreateProjectTaskOverride>;
  creationKey?: string;
}

const PROJECT_DATE_SUFFIX = 'T12:00:00.000Z';

const buildChecklistForTask = (taskId: string, taskType: TaskType): TaskChecklistItem[] =>
  (DEFAULT_CHECKLIST_TEMPLATES[taskType] || []).map((stepText, idx) => ({
    id: `cl-${taskId}-${idx}`,
    taskId,
    text: stepText,
    isChecked: false,
    sortOrder: idx + 1,
  }));

const buildTaskDeadline = (dateKey: string): string =>
  `${dateKey}${PROJECT_DATE_SUFFIX}`;

export const getProjects = (): Project[] => {
  return getStored<Project[]>(STORAGE_KEYS.PROJECTS, []);
};

export const getProjectById = (id: string): Project | undefined =>
  getProjects().find((project) => project.id === id);

export const createProject = (
  input: CreateProjectInput
): { project: Project; tasks: Task[]; created: boolean } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может создавать проекты');
  }

  const existingProjects = getProjects();
  if (input.creationKey) {
    const existing = existingProjects.find(
      (project) => project.creationKey === input.creationKey
    );
    if (existing) {
      return {
        project: existing,
        tasks: getTasks().filter((task) => task.projectId === existing.id),
        created: false,
      };
    }
  }

  const organization = getOrganizationById(input.organizationId);
  if (!organization) throw new Error('Не выбрана организация проекта');
  const manager = getUsers().find((user) => user.id === input.managerId);
  if (!manager) throw new Error('Не выбран руководитель проекта');
  if (!parseDateKey(input.startDate)) throw new Error('Некорректная дата начала проекта');

  const template =
    input.mode === 'template' && input.templateId
      ? getProjectTemplates().find((item) => item.id === input.templateId)
      : undefined;
  if (input.mode === 'template' && !template) {
    throw new Error('Шаблон проекта не найден');
  }

  const projectName = (input.name || template?.name || '').trim();
  if (!projectName) throw new Error('Укажите наименование проекта');

  const nowIso = new Date().toISOString();
  const projectId = `project-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const projectNumber = generateProjectNumber(existingProjects);
  const plan = template
    ? buildProjectTaskPlan({
        template,
        startDate: input.startDate,
        defaultAssigneeId: input.managerId,
        overrides: input.overrides,
      })
    : [];

  const taskIdsByTemplateIndex: Record<number, string> = {};
  const createdTasks: Task[] = plan.map((item, index) => {
    const taskId = `task-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`;
    taskIdsByTemplateIndex[item.templateIndex] = taskId;
    const dependencyTaskIds = item.dependsOnTemplateIndexes
      .map((dependencyIndex) => taskIdsByTemplateIndex[dependencyIndex])
      .filter(Boolean);
    const assigneeId = item.assigneeId || input.managerId;
    const assigneeIds = Array.from(new Set([assigneeId, ...(input.assigneeIds || [])]));
    const hazardObject = input.hazardObjectId
      ? getHazardObjects().find((item) => item.id === input.hazardObjectId)
      : undefined;

    return {
      id: taskId,
      title: item.title,
      description:
        item.description || `Создано в рамках проекта «${projectName}»`,
      organizationId: input.organizationId,
      assigneeId,
      assigneeIds,
      headExecutorId: input.managerId,
      authorId: currentUser.id,
      createdAt: nowIso,
      deadline: buildTaskDeadline(item.plannedDate),
      priority: item.priority,
      status: dependencyTaskIds.length > 0 ? 'waiting' : 'new',
      taskType: item.taskType,
      tags: ['Проект', projectNumber],
      isTemplateBased: Boolean(template),
      expertiseStatus: 'planned',
      projectId,
      projectStageId: `stage-${projectId}-${index + 1}`,
      projectTemplateId: template?.id,
      predecessorId: dependencyTaskIds[0],
      dependsOnTaskIds: dependencyTaskIds,
      checklist: buildChecklistForTask(taskId, item.taskType),
      opoLinks: hazardObject
        ? [
            {
              id: `lnk-${taskId}-opo`,
              taskId,
              opoId: hazardObject.id,
              opoName: hazardObject.name,
              isManual: false,
            },
          ]
        : [],
      updatedAt: nowIso,
    };
  });

  const stages = buildProjectStages(projectId, plan, taskIdsByTemplateIndex).map(
    (stage, index) => ({
      ...stage,
      status: index === 0 ? 'active' : stage.status,
    })
  );
  const dependencies = buildProjectDependencies(projectId, plan, taskIdsByTemplateIndex);
  const plannedEndDate =
    input.plannedEndDate ||
    calculateProjectPlannedEndDate(plan) ||
    addDaysToDateKey(input.startDate, 14);

  const project: Project = {
    id: projectId,
    number: projectNumber,
    name: projectName,
    description: input.description || template?.description || '',
    organizationId: input.organizationId,
    hazardObjectId: input.hazardObjectId || undefined,
    taskType: input.taskType,
    templateId: template?.id,
    templateName: template?.name,
    managerId: input.managerId,
    assigneeIds: Array.from(new Set([input.managerId, ...(input.assigneeIds || [])])),
    startDate: input.startDate,
    plannedEndDate,
    status: 'new',
    creationKey: input.creationKey,
    stages,
    dependencies,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  setStored(STORAGE_KEYS.PROJECTS, [project, ...existingProjects]);
  setStored(STORAGE_KEYS.TASKS, [...createdTasks, ...getTasks()]);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'created',
    entityType: 'project',
    entityId: project.id,
    details: `Создан проект «${project.name}» (${project.number}), задач: ${createdTasks.length}${
      template ? `, шаблон: «${template.name}»` : ''
    }`,
  });

  return { project, tasks: createdTasks, created: true };
};

export const updateProject = (
  projectId: string,
  patch: Partial<Project>,
  options?: { reason?: string }
): Project => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять проекты');
  }

  const projects = getProjects();
  const existing = projects.find((project) => project.id === projectId);
  if (!existing) throw new Error('Проект не найден');

  const nextStatus = patch.status || existing.status;
  const statusChanged = nextStatus !== existing.status;
  const reason = (
    options?.reason ||
    patch.pauseReason ||
    patch.cancelReason ||
    (nextStatus === existing.status
      ? existing.pauseReason || existing.cancelReason
      : '') ||
    ''
  ).trim();

  if (nextStatus === 'paused' && !reason) {
    throw new Error('Укажите причину приостановки проекта');
  }
  if (nextStatus === 'cancelled' && !reason) {
    throw new Error('Укажите причину отмены проекта');
  }

  if (nextStatus === 'completed') {
    const progress = getProjectTasks(existing, getTasks());
    const mandatoryIds = new Set(
      existing.stages.filter((stage) => stage.isMandatory).flatMap((stage) => stage.taskIds)
    );
    const mandatory = progress.filter((task) => mandatoryIds.has(task.id));
    if (mandatory.some((task) => task.status !== 'done')) {
      throw new Error('Нельзя завершить проект: не все обязательные этапы выполнены');
    }
  }

  const nowIso = new Date().toISOString();
  const next: Project = {
    ...existing,
    ...patch,
    id: existing.id,
    number: existing.number,
    createdAt: existing.createdAt,
    status: nextStatus,
    stages: patch.stages || existing.stages,
    dependencies: patch.dependencies || existing.dependencies,
    pauseReason:
      nextStatus === 'paused'
        ? reason
        : nextStatus === 'in_progress'
        ? undefined
        : patch.pauseReason ?? existing.pauseReason,
    cancelReason:
      nextStatus === 'cancelled' ? reason : patch.cancelReason ?? existing.cancelReason,
    actualEndDate:
      nextStatus === 'completed'
        ? patch.actualEndDate || nowIso.slice(0, 10)
        : nextStatus === 'in_progress' || nextStatus === 'new'
        ? undefined
        : patch.actualEndDate ?? existing.actualEndDate,
    updatedAt: nowIso,
  };

  setStored(
    STORAGE_KEYS.PROJECTS,
    projects.map((project) => (project.id === projectId ? next : project))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: statusChanged ? 'status_changed' : 'updated',
    entityType: 'project',
    entityId: projectId,
    details: statusChanged
      ? `Проект «${next.name}»: статус «${existing.status}» → «${next.status}»${
          reason ? `, причина: ${reason}` : ''
        }`
      : `Обновлены параметры проекта «${next.name}»`,
    changes: statusChanged ? { status: next.status, reason } : undefined,
  });

  return next;
};

export const setProjectStatus = (
  projectId: string,
  status: ProjectStatus,
  reason?: string
): Project => updateProject(projectId, { status }, { reason });

const syncProjectStages = (project: Project, tasks: Task[]): Project => {
  let changed = false;
  const stages = project.stages.map((stage) => {
    if (stage.status === 'skipped') return stage;
    const stageTasks = tasks.filter((task) => stage.taskIds.includes(task.id));
    if (stageTasks.length === 0) return stage;
    const allDone = stageTasks.every((task) => task.status === 'done');
    const hasActive = stageTasks.some(
      (task) => task.status === 'in_progress' || task.status === 'review'
    );
    const hasReady = stageTasks.some((task) => task.status === 'new');
    const allWaiting = stageTasks.every((task) => task.status === 'waiting');
    const nextStatus: ProjectStage['status'] = allDone
      ? 'completed'
      : hasActive
      ? 'active'
      : allWaiting
      ? 'pending'
      : hasReady
      ? 'ready'
      : 'pending';
    if (nextStatus === stage.status) return stage;
    changed = true;
    return {
      ...stage,
      status: nextStatus,
      completedAt: nextStatus === 'completed' ? stage.completedAt || new Date().toISOString() : undefined,
    };
  });
  return changed ? { ...project, stages, updatedAt: new Date().toISOString() } : project;
};

export const recomputeProjectStatus = (projectId: string): Project | undefined => {
  const projects = getProjects();
  const project = projects.find((item) => item.id === projectId);
  if (!project || project.status === 'paused' || project.status === 'cancelled') {
    return project;
  }

  const tasks = getTasks();
  const derived = deriveProjectStatus(project, tasks);
  const withStages = syncProjectStages(project, getProjectTasks(project, tasks));
  const next: Project = {
    ...withStages,
    status: derived,
    actualEndDate:
      derived === 'completed'
        ? project.actualEndDate || new Date().toISOString().slice(0, 10)
        : undefined,
    updatedAt:
      derived !== project.status || withStages !== project
        ? new Date().toISOString()
        : project.updatedAt,
  };

  if (derived !== project.status || withStages !== project) {
    setStored(
      STORAGE_KEYS.PROJECTS,
      projects.map((item) => (item.id === projectId ? next : item))
    );
    if (derived !== project.status) {
      const currentUser = getCurrentUser();
      logAudit({
        userId: currentUser.id,
        username: currentUser.username,
        action: 'status_auto_changed',
        entityType: 'project',
        entityId: projectId,
        details: `Проект «${project.name}»: статус автоматически изменён «${project.status}» → «${derived}»`,
      });
    }
  }

  return next;
};

export const syncProjectTaskGates = (projectId: string): void => {
  const project = getProjectById(projectId);
  if (!project || project.status === 'paused' || project.status === 'cancelled') return;

  const tasks = getTasks();
  const projectTasks = getProjectTasks(project, tasks);
  let changed = 0;
  const updated = tasks.map((task) => {
    if (task.projectId !== projectId) return task;
    const dependencies = task.dependsOnTaskIds || [];
    if (dependencies.length === 0) return task;
    const allDone = dependencies.every((dependencyId) => {
      const dependency = projectTasks.find((item) => item.id === dependencyId);
      return dependency?.status === 'done';
    });
    if (allDone && task.status === 'waiting') {
      changed += 1;
      return { ...task, status: 'new' as const, updatedAt: new Date().toISOString() };
    }
    if (!allDone && task.status === 'new') {
      changed += 1;
      return { ...task, status: 'waiting' as const, updatedAt: new Date().toISOString() };
    }
    return task;
  });

  if (changed > 0) {
    setStored(STORAGE_KEYS.TASKS, updated);
    const currentUser = getCurrentUser();
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'tasks_unblocked',
      entityType: 'project',
      entityId: projectId,
      details: `Проект «${project.name}»: обновлены состояния ожидания задач (${changed})`,
    });
  }
};

const logProjectTaskEvent = (
  projectId: string,
  task: Task,
  action: 'task_added' | 'task_updated' | 'task_deleted'
): void => {
  const currentUser = getCurrentUser();
  const labels: Record<typeof action, string> = {
    task_added: 'Добавлена задача',
    task_updated: 'Изменена задача',
    task_deleted: 'Удалена задача',
  };
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action,
    entityType: 'project',
    entityId: projectId,
    details: `${labels[action]} «${task.title}»`,
  });
};

const removeTaskFromProject = (projectId: string, taskId: string): void => {
  const projects = getProjects();
  const project = projects.find((item) => item.id === projectId);
  if (!project) return;
  const next: Project = {
    ...project,
    stages: project.stages.map((stage) => ({
      ...stage,
      taskIds: stage.taskIds.filter((id) => id !== taskId),
    })),
    dependencies: project.dependencies.filter(
      (dependency) => dependency.taskId !== taskId && dependency.dependsOnTaskId !== taskId
    ),
    updatedAt: new Date().toISOString(),
  };
  setStored(
    STORAGE_KEYS.PROJECTS,
    projects.map((item) => (item.id === projectId ? next : item))
  );
};

export const addProjectTask = (
  projectId: string,
  taskData: Partial<Task> & { title: string; organizationId: string }
): Task => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может добавлять задачи');
  }
  const project = getProjectById(projectId);
  if (!project) throw new Error('Проект не найден');

  const taskId = `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const stageId = `stage-${projectId}-${project.stages.length + 1}`;
  const deadlineDate = taskData.deadline
    ? taskData.deadline.slice(0, 10)
    : addDaysToDateKey(project.startDate, 14);
  const nextProject: Project = {
    ...project,
    stages: [
      ...project.stages,
      {
        id: stageId,
        projectId,
        title: taskData.title,
        description: taskData.description,
        order: project.stages.length + 1,
        isMandatory: true,
        taskIds: [taskId],
        plannedStartDate: deadlineDate,
        plannedEndDate: deadlineDate,
        status: 'active',
      },
    ],
    plannedEndDate:
      deadlineDate > project.plannedEndDate ? deadlineDate : project.plannedEndDate,
    updatedAt: new Date().toISOString(),
  };

  setStored(
    STORAGE_KEYS.PROJECTS,
    getProjects().map((item) => (item.id === projectId ? nextProject : item))
  );

  const saved = saveTask({
    ...taskData,
    id: taskId,
    projectId,
    projectStageId: stageId,
    deadline: buildTaskDeadline(deadlineDate),
    status: taskData.status || 'new',
    checklist:
      taskData.checklist && taskData.checklist.length > 0
        ? taskData.checklist
        : buildChecklistForTask(taskId, taskData.taskType || 'other'),
  });

  recomputeProjectStatus(projectId);
  logProjectTaskEvent(projectId, saved, 'task_added');
  return saved;
};

export const reorderProjectStages = (
  projectId: string,
  stageId: string,
  direction: 'up' | 'down'
): Project | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять этапы');
  }
  const projects = getProjects();
  const project = projects.find((item) => item.id === projectId);
  if (!project) return undefined;

  const sorted = [...project.stages].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((stage) => stage.id === stageId);
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || targetIndex < 0 || targetIndex >= sorted.length) return project;

  const [moved] = sorted.splice(index, 1);
  sorted.splice(targetIndex, 0, moved);
  const stages = sorted.map((stage, idx) => ({ ...stage, order: idx + 1 }));
  const next: Project = { ...project, stages, updatedAt: new Date().toISOString() };

  setStored(
    STORAGE_KEYS.PROJECTS,
    projects.map((item) => (item.id === projectId ? next : item))
  );
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'stages_reordered',
    entityType: 'project',
    entityId: projectId,
    details: `Проект «${project.name}»: изменён порядок этапов`,
  });
  return next;
};

export const activateProjectStage = (
  projectId: string,
  stageId: string
): Task | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может активировать этапы');
  }
  const project = getProjectById(projectId);
  if (!project) return undefined;
  const stage = project.stages.find((item) => item.id === stageId);
  if (!stage) return undefined;
  const tasks = getTasks();
  const task = tasks.find((item) => stage.taskIds.includes(item.id));
  if (!task || !canActivateTask(project, task, tasks)) return undefined;

  const updated = tasks.map((item) =>
    item.id === task.id
      ? { ...item, status: 'new' as const, updatedAt: new Date().toISOString() }
      : item
  );
  setStored(STORAGE_KEYS.TASKS, updated);
  recomputeProjectStatus(projectId);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'stage_activated',
    entityType: 'project',
    entityId: projectId,
    details: `Проект «${project.name}»: активирован этап «${stage.title}»`,
  });
  return updated.find((item) => item.id === task.id);
};

export const skipProjectStage = (
  projectId: string,
  stageId: string,
  skipped: boolean
): Project | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять этапы');
  }
  const projects = getProjects();
  const project = projects.find((item) => item.id === projectId);
  if (!project) return undefined;
  const stage = project.stages.find((item) => item.id === stageId);
  if (!stage || stage.isMandatory) return project;

  const tasks = getTasks();
  const updatedTasks = tasks.map((task) => {
    if (!stage.taskIds.includes(task.id)) return task;
    if (skipped && task.status !== 'done' && task.status !== 'cancelled') {
      return { ...task, status: 'cancelled' as const, updatedAt: new Date().toISOString() };
    }
    if (!skipped && task.status === 'cancelled') {
      return {
        ...task,
        status: (task.dependsOnTaskIds || []).length > 0 ? ('waiting' as const) : ('new' as const),
        updatedAt: new Date().toISOString(),
      };
    }
    return task;
  });

  const next: Project = {
    ...project,
    stages: project.stages.map((item) =>
      item.id === stageId
        ? { ...item, status: skipped ? 'skipped' : 'pending', completedAt: undefined }
        : item
    ),
    updatedAt: new Date().toISOString(),
  };

  setStored(STORAGE_KEYS.TASKS, updatedTasks);
  setStored(
    STORAGE_KEYS.PROJECTS,
    projects.map((item) => (item.id === projectId ? next : item))
  );
  recomputeProjectStatus(projectId);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: skipped ? 'stage_skipped' : 'stage_returned',
    entityType: 'project',
    entityId: projectId,
    details: `Проект «${project.name}»: этап «${stage.title}» ${
      skipped ? 'пропущен' : 'возвращён в работу'
    }`,
  });
  return next;
};

// ==================== AUDIT & SETTINGS ====================
export const getAuditLogs = (): AuditLog[] => {
  return getStored<AuditLog[]>(STORAGE_KEYS.AUDIT_LOGS, INITIAL_AUDIT_LOGS);
};

export const logAudit = (log: Omit<AuditLog, 'id' | 'createdAt'>) => {
  const logs = getAuditLogs();
  const newLog: AuditLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    ...log,
    createdAt: new Date().toISOString(),
  };
  setStored(STORAGE_KEYS.AUDIT_LOGS, [newLog, ...logs.slice(0, 199)]);
};

export const getNotificationSettings = (): NotificationSettings => {
  return getStored<NotificationSettings>(STORAGE_KEYS.SETTINGS, INITIAL_NOTIFICATION_SETTINGS);
};

export const saveNotificationSettings = (settings: NotificationSettings) => {
  setStored(STORAGE_KEYS.SETTINGS, settings);
  const currentUser = getCurrentUser();
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'settings',
    entityId: settings.id,
    details: 'Обновлены параметры SMTP и расписание уведомлений',
  });
};

export const getImportReports = (): ImportReport[] => {
  return getStored<ImportReport[]>(STORAGE_KEYS.IMPORT_REPORTS, []);
};

export const saveImportReport = (report: Omit<ImportReport, 'id' | 'createdAt'>): ImportReport => {
  const list = getImportReports();
  const item: ImportReport = {
    id: `rep-${Date.now()}`,
    ...report,
    createdAt: new Date().toISOString(),
  };
  setStored(STORAGE_KEYS.IMPORT_REPORTS, [item, ...list]);
  return item;
};

// ==================== ZEPB REGISTRY (ИМПОРТ ВЫПИСКИ ЭПБ) ====================
export const getZepbRegistry = (): ZepbRegistryRecord[] => {
  return getStored<ZepbRegistryRecord[]>(STORAGE_KEYS.ZEPB_REGISTRY, []);
};

export const importZepbRegistry = (
  rows: Array<{
    rowIndex: number;
    data: Omit<ZepbRegistryRecord, 'id' | 'importedAt' | 'updatedAt' | 'importBatchId'>;
    status: 'new' | 'update' | 'duplicate_existing' | 'duplicate_in_file' | 'error';
  }>,
  fileName: string
): { report: ImportReport; added: number; updated: number; duplicates: number; errors: number } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Недостаточно прав для импорта реестра ЗЭПБ');
  }

  const existing = getZepbRegistry();
  const byReg = new Map<string, ZepbRegistryRecord>();
  existing.forEach((rec) => {
    const key = rec.regNumber.trim();
    if (key) byReg.set(key, rec);
  });

  const batchId = `zepb-batch-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const seenInBatch = new Set<string>();

  let added = 0;
  let updated = 0;
  let duplicates = 0;
  let errors = 0;

  const newRecords: ZepbRegistryRecord[] = [];
  const updatedById = new Map<string, ZepbRegistryRecord>();

  rows.forEach((row) => {
    const regKey = row.data.regNumber.trim();
    if (!regKey || row.status === 'error') {
      errors++;
      return;
    }

    if (seenInBatch.has(regKey) || row.status === 'duplicate_in_file') {
      duplicates++;
      return;
    }
    seenInBatch.add(regKey);

    const prev = byReg.get(regKey);
    if (!prev) {
      const created: ZepbRegistryRecord = {
        ...row.data,
        id: `zepb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        importBatchId: batchId,
        importedAt: nowIso,
        updatedAt: nowIso,
      };
      newRecords.push(created);
      byReg.set(regKey, created);
      added++;
      return;
    }

    const isSame =
      prev.regDate === row.data.regDate &&
      prev.erulNumber === row.data.erulNumber &&
      prev.applicant === row.data.applicant &&
      prev.applicantInnIp === row.data.applicantInnIp &&
      prev.applicantInnOrg === row.data.applicantInnOrg &&
      prev.termUntil === row.data.termUntil &&
      prev.zepbName === row.data.zepbName &&
      prev.expertiseObject === row.data.expertiseObject &&
      prev.expertOrgName === row.data.expertOrgName &&
      prev.expertOrgInn === row.data.expertOrgInn &&
      prev.conclusionVerdict === row.data.conclusionVerdict &&
      prev.conclusionNumber === row.data.conclusionNumber &&
      prev.signingDate === row.data.signingDate &&
      prev.exclusionDate === row.data.exclusionDate &&
      (prev.registryStatus || '') === (row.data.registryStatus || '') &&
      (prev.tempNumber || '') === (row.data.tempNumber || '') &&
      (prev.tempNumberDate || '') === (row.data.tempNumberDate || '');

    if (isSame) {
      duplicates++;
      return;
    }

    // Обновление реквизитов выписки
    const merged: ZepbRegistryRecord = {
      ...prev,
      ...row.data,
      id: prev.id,
      importBatchId: batchId,
      importedAt: prev.importedAt,
      updatedAt: nowIso,
    };
    updatedById.set(prev.id, merged);
    byReg.set(regKey, merged);
    updated++;
  });

  const nextList = [
    ...newRecords,
    ...existing.map((item) => updatedById.get(item.id) || item),
  ];

  setStored(STORAGE_KEYS.ZEPB_REGISTRY, nextList);

  const report = saveImportReport({
    userId: currentUser.id,
    fileName,
    added,
    updated,
    duplicates,
    errors,
    reportData: {
      importType: 'zepb_registry',
      batchId,
      totalRows: rows.length,
    },
  });

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'imported',
    entityType: 'zepb_registry',
    entityId: batchId,
    details: `Импорт реестра ЗЭПБ из «${fileName}»: добавлено ${added}, обновлено ${updated}, дубликатов ${duplicates}, ошибок ${errors}`,
  });

  return { report, added, updated, duplicates, errors };
};

export const deleteZepbRegistryRecord = (recordId: string) => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') return;

  const list = getZepbRegistry();
  const item = list.find((r) => r.id === recordId);
  setStored(
    STORAGE_KEYS.ZEPB_REGISTRY,
    list.filter((r) => r.id !== recordId)
  );

  if (item) {
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'zepb_registry',
      entityId: recordId,
      details: `Удалена запись реестра ЗЭПБ ${item.regNumber}`,
    });
  }
};

export const getUiConfig = (): UiConfigState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.UI_CONFIG);
    if (!raw) {
      const defaults = getDefaultUiConfig();
      localStorage.setItem(STORAGE_KEYS.UI_CONFIG, JSON.stringify(defaults));
      return defaults;
    }
    return mergeUiConfig(JSON.parse(raw));
  } catch {
    return getDefaultUiConfig();
  }
};

export const saveUiConfig = (config: UiConfigState): UiConfigState => {
  const normalized = mergeUiConfig(config);
  setStored(STORAGE_KEYS.UI_CONFIG, normalized);
  const currentUser = getCurrentUser();
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'ui_config',
    entityId: 'sections_columns',
    details: 'Обновлена конфигурация разделов, столбцов и видимости по ролям',
  });
  return normalized;
};

export const resetUiConfig = (): UiConfigState => {
  const defaults = getDefaultUiConfig();
  setStored(STORAGE_KEYS.UI_CONFIG, defaults);
  const currentUser = getCurrentUser();
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'reset',
    entityType: 'ui_config',
    entityId: 'sections_columns',
    details: 'Настройки разделов и столбцов сброшены к значениям по умолчанию',
  });
  return defaults;
};

/**
 * Default value for every declared storage key. Kept in one place so a new key
 * cannot silently survive a reset with stale user data.
 */
function buildResetDefaults(): Record<string, unknown> {
  const defaults: Record<string, unknown> = {
    [STORAGE_KEYS.USERS]: INITIAL_USERS,
    [STORAGE_KEYS.ORGANIZATIONS]: INITIAL_ORGANIZATIONS,
    [STORAGE_KEYS.ORG_CONTACTS]: [],
    [STORAGE_KEYS.HAZARD_OBJECTS]: INITIAL_HAZARD_OBJECTS,
    [STORAGE_KEYS.DOCUMENTS]: INITIAL_DOCUMENTS,
    [STORAGE_KEYS.EXPERTISES]: INITIAL_EXPERTISES,
    [STORAGE_KEYS.TASKS]: INITIAL_TASKS,
    [STORAGE_KEYS.PROJECTS]: [],
    [STORAGE_KEYS.COMMENTS]: [],
    [STORAGE_KEYS.HISTORY]: [],
    [STORAGE_KEYS.NUMBERING]: INITIAL_EXPERTISE_NUMBERING,
    [STORAGE_KEYS.PROJECT_TEMPLATES]: PREDEFINED_PROJECT_TEMPLATES,
    [STORAGE_KEYS.AUDIT_LOGS]: INITIAL_AUDIT_LOGS,
    [STORAGE_KEYS.SETTINGS]: INITIAL_NOTIFICATION_SETTINGS,
    [STORAGE_KEYS.IMPORT_REPORTS]: [],
    [STORAGE_KEYS.ZEPB_REGISTRY]: [],
    [STORAGE_KEYS.UI_CONFIG]: getDefaultUiConfig(),
    [STORAGE_KEYS.CURRENT_USER]: INITIAL_USERS[0],
    [STORAGE_KEYS.NPA_DOCS]: INITIAL_NPA_DOCS,
    [STORAGE_KEYS.NPA_DICTIONARIES]: INITIAL_NPA_DICTIONARIES,
    [STORAGE_KEYS.NOMENCLATURE_ITEMS]: INITIAL_NOMENCLATURE_ITEMS,
    [STORAGE_KEYS.DOCX_TEMPLATES]: INITIAL_DOCX_TEMPLATES,
    [STORAGE_KEYS.CALENDAR_EVENTS]: [],
    [STORAGE_KEYS.CALENDAR_TASK_COLORS]: getDefaultTaskTypeColors(),
    [STORAGE_KEYS.EMAIL_TEMPLATES]: INITIAL_EMAIL_TEMPLATES,
    [STORAGE_KEYS.DOCUMENT_LIBRARY]: [],
    [STORAGE_KEYS.EXPERT_ORG_PROFILE]: DEFAULT_EXPERT_ORG_PROFILE,
    [STORAGE_KEYS.EXPERT_ORG_EMPLOYEES]: [],
    [STORAGE_KEYS.NOTIFICATIONS]: [],
    [STORAGE_KEYS.INTAKE_HISTORY]: [],
    [STORAGE_KEYS.REFERENCE_DICTIONARIES]: INITIAL_REFERENCE_DICTIONARIES,
  };

  const missing = Object.values(STORAGE_KEYS).filter((key) => !(key in defaults));
  if (missing.length > 0) {
    throw new Error(`Для сброса не заданы значения ключей: ${missing.join(', ')}`);
  }
  return defaults;
}

/**
 * Resets every declared storage key to its demo value in one atomic batch.
 * The audit entry is written inside the same batch so a failed write rolls
 * back both the data and the log. Viewers cannot reset the workspace.
 */
export const resetToDemoData = () => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может сбрасывать данные');
  }

  const defaults = buildResetDefaults();
  const auditLogs = appendAuditEntry(INITIAL_AUDIT_LOGS, {
    userId: currentUser.id,
    username: currentUser.username,
    action: 'reset',
    entityType: 'storage',
    entityId: 'demo-data',
    details: 'Сброс всех данных к демонстрационному набору',
  });

  writeStorageBatch(
    Object.values(STORAGE_KEYS).map((key) => ({
      key,
      value: key === STORAGE_KEYS.AUDIT_LOGS ? auditLogs : defaults[key],
    }))
  );
};

// ==================== СПРАВОЧНИК НПА (Раздел 2) ====================
export const getNpaDictionaries = (): NpaDictionaries => {
  return getStored<NpaDictionaries>(STORAGE_KEYS.NPA_DICTIONARIES, INITIAL_NPA_DICTIONARIES);
};

export const saveNpaDictionaries = (dict: NpaDictionaries): NpaDictionaries => {
  const currentUser = getCurrentUser();
  if (currentUser.role !== 'admin') {
    throw new Error('Только администратор может изменять справочники НПА');
  }
  const normalized: NpaDictionaries = {
    docTypes: Array.from(new Set(dict.docTypes.map((s) => s.trim()).filter(Boolean))),
    topics: Array.from(new Set(dict.topics.map((s) => s.trim()).filter(Boolean))),
    operatorCanEditNpa: Boolean(dict.operatorCanEditNpa),
  };
  setStored(STORAGE_KEYS.NPA_DICTIONARIES, normalized);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'npa_dictionaries',
    entityId: 'npa_dict',
    details: `Обновлены справочники НПА (типов: ${normalized.docTypes.length}, тематик: ${normalized.topics.length}, право редактирования оператором: ${normalized.operatorCanEditNpa ? 'вкл' : 'выкл'})`,
  });
  return normalized;
};

export const getNpaDocuments = (): NpaDocument[] => {
  return getStored<NpaDocument[]>(STORAGE_KEYS.NPA_DOCS, INITIAL_NPA_DOCS);
};

export const resolveEffectiveNpaStatus = (doc: Pick<NpaDocument, 'status' | 'statusManualOverride' | 'effectiveDate' | 'expiryDate' | 'relations'>): NpaStatus => {
  if (doc.statusManualOverride) {
    return doc.status;
  }
  const hasReplacedBy = (doc.relations || []).some((r) => r.type === 'replaced_by');
  if (hasReplacedBy) {
    return 'replaced';
  }
  const today = new Date().toISOString().split('T')[0];
  if (doc.expiryDate && doc.expiryDate < today) {
    return doc.status === 'replaced' ? 'replaced' : 'repealed';
  }
  // Важно (п. 2.5): наличие прикреплённых файлов никогда не делает документ автоматически актуальным
  return doc.status;
};

export const isNpaRelevantOnDate = (doc: NpaDocument, targetDate: string): boolean => {
  if (!targetDate) return true;
  if (doc.effectiveDate && targetDate < doc.effectiveDate) return false;
  if (doc.expiryDate && targetDate > doc.expiryDate) return false;
  if (!doc.expiryDate && (doc.status === 'repealed' || doc.status === 'replaced') && !doc.effectiveDate) {
    return false;
  }
  // If no expiryDate specified, repealed/replaced document is not active after updatedAt date or generally inactive if manually marked
  if (!doc.expiryDate && doc.status !== 'active') {
    return false;
  }
  return true;
};

export const saveNpaDocument = (
  docInput: Partial<NpaDocument> & {
    docType: string;
    number: string;
    fullTitle: string;
    shortTitle: string;
  },
  options?: { replaceFileId?: string }
): NpaDocument => {
  const currentUser = getCurrentUser();
  const dict = getNpaDictionaries();
  const canEdit =
    currentUser.role === 'admin' || (currentUser.role === 'operator' && dict.operatorCanEditNpa);

  if (!canEdit) {
    throw new Error('Недостаточно прав для добавления или изменения записей НПА');
  }

  const list = getNpaDocuments();
  const isNew = !docInput.id;
  const existing = !isNew ? list.find((d) => d.id === docInput.id) : undefined;
  const nowIso = new Date().toISOString();

  // Preserve file edition history if a file is replaced (Section 2.3)
  let nextFiles: NpaFile[] = docInput.files !== undefined ? [...docInput.files] : existing ? [...existing.files] : [];
  const changeDetails: string[] = [];

  if (options?.replaceFileId && existing) {
    nextFiles = nextFiles.map((f) =>
      f.id === options.replaceFileId && !f.isArchived
        ? { ...f, isArchived: true, replacedAt: nowIso }
        : f
    );
    changeDetails.push('архивирована предыдущая редакция файла при обновлении');
  }

  const draftForStatus: Pick<NpaDocument, 'status' | 'statusManualOverride' | 'effectiveDate' | 'expiryDate' | 'relations'> = {
    status: docInput.status || existing?.status || 'active',
    statusManualOverride: docInput.statusManualOverride ?? existing?.statusManualOverride ?? false,
    effectiveDate: docInput.effectiveDate ?? existing?.effectiveDate ?? nowIso.split('T')[0],
    expiryDate: docInput.expiryDate !== undefined ? docInput.expiryDate : existing?.expiryDate,
    relations: docInput.relations !== undefined ? docInput.relations : existing?.relations || [],
  };

  const computedStatus = resolveEffectiveNpaStatus(draftForStatus);

  if (!isNew && existing) {
    if (existing.status !== computedStatus) {
      changeDetails.push(`изменён статус: ${existing.status} → ${computedStatus}`);
    }
    if (existing.fullTitle !== docInput.fullTitle || existing.shortTitle !== docInput.shortTitle || existing.number !== docInput.number) {
      changeDetails.push('обновлены реквизиты/наименование');
    }
    if ((docInput.files?.length || 0) > existing.files.length) {
      changeDetails.push('добавлен файл документа');
    }
    if ((docInput.relations?.length || 0) !== existing.relations.length) {
      changeDetails.push('обновлены связи и редакции НПА');
    }
    if (changeDetails.length === 0) {
      changeDetails.push('обновлена карточка документа');
    }
  }

  const historyEntry: NpaHistoryEntry = {
    id: `npah-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    userId: currentUser.id,
    userName: currentUser.fullName,
    action: isNew ? 'created' : existing?.status !== computedStatus ? 'status_changed' : 'updated',
    details: isNew
      ? `Добавлена карточка НПА «${docInput.shortTitle}» (№ ${docInput.number})`
      : changeDetails.join('; '),
  };

  const prevHistory = docInput.history || existing?.history || [];

  const item: NpaDocument = {
    id: docInput.id || `npa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docType: docInput.docType,
    number: docInput.number,
    adoptedDate: docInput.adoptedDate ?? existing?.adoptedDate ?? nowIso.split('T')[0],
    fullTitle: docInput.fullTitle,
    shortTitle: docInput.shortTitle,
    issuingBody: docInput.issuingBody ?? existing?.issuingBody ?? '',
    topic: docInput.topic ?? existing?.topic ?? (dict.topics[0] || 'ОПО'),
    effectiveDate: draftForStatus.effectiveDate,
    expiryDate: draftForStatus.expiryDate,
    status: computedStatus,
    statusManualOverride: draftForStatus.statusManualOverride,
    officialSourceUrl: docInput.officialSourceUrl !== undefined ? docInput.officialSourceUrl : existing?.officialSourceUrl,
    files: nextFiles,
    comment: docInput.comment !== undefined ? docInput.comment : existing?.comment,
    relations: draftForStatus.relations,
    history: [historyEntry, ...prevHistory],
    createdAt: existing?.createdAt || docInput.createdAt || nowIso,
    authorId: existing?.authorId || docInput.authorId || currentUser.id,
    authorName: existing?.authorName || docInput.authorName || currentUser.fullName,
    updatedAt: nowIso,
  };

  const updatedList = isNew
    ? [item, ...list]
    : list.map((d) => (d.id === item.id ? item : d));

  try {
    localStorage.setItem(STORAGE_KEYS.NPA_DOCS, JSON.stringify(updatedList));
    notifyListeners();
  } catch {
    const stripped = {
      ...item,
      files: item.files.map((f) => ({ ...f, dataUrl: undefined })),
    };
    const fallbackList = isNew
      ? [stripped, ...list]
      : list.map((d) => (d.id === stripped.id ? stripped : d));
    setStored(STORAGE_KEYS.NPA_DOCS, fallbackList);
  }

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'npa',
    entityId: item.id,
    details: `${isNew ? 'Добавлен' : 'Обновлён'} НПА «${item.shortTitle}» № ${item.number} (${item.status})`,
  });

  return item;
};

// ==================== НОМЕНКЛАТУРА ДЕЛ И ДОКУМЕНТОВ (Раздел 3) ====================
export const getNomenclatureItems = (): NomenclatureItem[] => {
  return getStored<NomenclatureItem[]>(STORAGE_KEYS.NOMENCLATURE_ITEMS, INITIAL_NOMENCLATURE_ITEMS);
};

export const saveNomenclatureItem = (
  input: Partial<NomenclatureItem> & {
    index: string;
    title: string;
    docType: string;
    prefix: string;
  }
): NomenclatureItem => {
  const currentUser = getCurrentUser();
  if (currentUser.role !== 'admin') {
    throw new Error('Только администратор может управлять номенклатурой дел');
  }

  const list = getNomenclatureItems();
  const normalizedIndex = input.index.trim();
  if (!normalizedIndex) {
    throw new Error('Индекс дела не может быть пустым');
  }

  const duplicate = list.find(
    (n) => n.index.trim().toLowerCase() === normalizedIndex.toLowerCase() && n.id !== input.id
  );
  if (duplicate) {
    throw new Error(`Позиция номенклатуры с индексом «${normalizedIndex}» уже существует`);
  }

  const isNew = !input.id;
  const existing = !isNew ? list.find((n) => n.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const historyEntry: NomenclatureHistoryEntry = {
    id: `nomh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    userId: currentUser.id,
    userName: currentUser.fullName,
    action: isNew ? 'created' : 'updated',
    details: isNew
      ? `Создана позиция номенклатуры ${normalizedIndex} «${input.title}» (префикс ${input.prefix})`
      : `Обновлена позиция ${normalizedIndex} «${input.title}»`,
  };

  const item: NomenclatureItem = {
    id: input.id || `nom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    index: normalizedIndex,
    title: input.title.trim(),
    docType: input.docType.trim(),
    taskType: input.taskType !== undefined ? input.taskType : existing?.taskType,
    prefix: input.prefix.trim().toUpperCase(),
    nextSequence: Math.max(1, Number(input.nextSequence ?? existing?.nextSequence ?? 1)),
    retentionPeriod: (input.retentionPeriod ?? existing?.retentionPeriod ?? '5 лет').trim(),
    note: input.note !== undefined ? input.note : existing?.note,
    status: input.status || existing?.status || 'active',
    usedCount: existing?.usedCount ?? input.usedCount ?? 0,
    createdAt: existing?.createdAt || input.createdAt || nowIso,
    authorId: existing?.authorId || currentUser.id,
    authorName: existing?.authorName || currentUser.fullName,
    updatedAt: nowIso,
    history: [historyEntry, ...(existing?.history || input.history || [])],
  };

  const rawUpdatedList = isNew
    ? [item, ...list]
    : list.map((n) => (n.id === item.id ? item : n));

  const updatedList =
    item.taskType === 'expertiza_pb' && item.status === 'active'
      ? rawUpdatedList.map((n) =>
          n.taskType === 'expertiza_pb' && n.status === 'active' && n.id !== item.id
            ? { ...n, nextSequence: item.nextSequence }
            : n
        )
      : rawUpdatedList;

  setStored(STORAGE_KEYS.NOMENCLATURE_ITEMS, updatedList);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'nomenclature',
    entityId: item.id,
    details: `${isNew ? 'Создана' : 'Обновлена'} позиция номенклатуры ${item.index} «${item.title}»`,
  });

  return item;
};

export const archiveNomenclatureItem = (id: string, archive: boolean): NomenclatureItem | undefined => {
  const currentUser = getCurrentUser();
  if (currentUser.role !== 'admin') {
    throw new Error('Только администратор может архивировать позиции номенклатуры');
  }
  const list = getNomenclatureItems();
  const target = list.find((n) => n.id === id);
  if (!target) return undefined;

  const nowIso = new Date().toISOString();
  const entry: NomenclatureHistoryEntry = {
    id: `nomh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    userId: currentUser.id,
    userName: currentUser.fullName,
    action: archive ? 'archived' : 'restored',
    details: archive
      ? `Позиция ${target.index} переведена в архив (исторические номера сохранены: ${target.usedCount})`
      : `Позиция ${target.index} возвращена в работу`,
  };

  const updated: NomenclatureItem = {
    ...target,
    status: archive ? 'archived' : 'active',
    updatedAt: nowIso,
    history: [entry, ...target.history],
  };

  setStored(
    STORAGE_KEYS.NOMENCLATURE_ITEMS,
    list.map((n) => (n.id === id ? updated : n))
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: archive ? 'archived' : 'restored',
    entityType: 'nomenclature',
    entityId: id,
    details: entry.details,
  });

  return updated;
};

export interface GenerateNomenclatureNumberOptions {
  expertiseType?: ExpertiseType | '';
  regDate?: string;
  date?: string;
}

export const generateNomenclatureNumber = (
  nomenclatureId: string,
  options?: GenerateNomenclatureNumberOptions
): { number: string; item: NomenclatureItem } => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может присваивать номера документов');
  }

  if (options && 'expertiseType' in options && !options.expertiseType?.trim()) {
    throw new Error('Нельзя присвоить номер заключения: сначала выберите тип экспертизы');
  }

  const list = getNomenclatureItems();
  const target = list.find((n) => n.id === nomenclatureId);
  if (!target) {
    throw new Error('Позиция номенклатуры не найдена');
  }
  if (target.status === 'archived') {
    throw new Error('Архивная позиция номенклатуры не может использоваться для выдачи новых номеров');
  }

  // Collect all already used numbers from Tasks and Expertises to guarantee zero duplicates
  const existingNumbers = new Set<string>();
  getTasks().forEach((t) => {
    if (t.expertiseNumber) existingNumbers.add(t.expertiseNumber.trim().toUpperCase());
  });
  getExpertises().forEach((e) => {
    if (e.conclusionNumber) existingNumbers.add(e.conclusionNumber.trim().toUpperCase());
  });

  let seq = Math.max(1, target.nextSequence || 1);
  let candidate = '';

  if (options?.expertiseType?.trim()) {
    const computed = computeNextExpertiseConclusionNumber({
      expertiseType: options.expertiseType,
      regDate: options.regDate,
      date: options.date,
      nomenclatureItems: list,
      selectedNomenclatureId: target.id,
      existingNumbers,
    });
    if (!computed) {
      throw new Error('Нельзя присвоить номер заключения: сначала выберите тип экспертизы');
    }
    seq = computed.sequence;
    candidate = computed.number;
  } else {
    const year = new Date().getFullYear();
    for (let guard = 0; guard < 10000; guard++) {
      const padded = String(seq).padStart(3, '0');
      candidate = `${target.prefix}-${target.index}-${padded}/${year}`;
      if (!existingNumbers.has(candidate.toUpperCase())) {
        break;
      }
      seq += 1;
    }
  }

  const nowIso = new Date().toISOString();
  const entry: NomenclatureHistoryEntry = {
    id: `nomh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowIso,
    userId: currentUser.id,
    userName: currentUser.fullName,
    action: 'issued_number',
    details: `Присвоен регистрационный номер ${candidate}`,
  };

  const nextSeqValue = seq + 1;
  const updatedItem: NomenclatureItem = {
    ...target,
    nextSequence: nextSeqValue,
    usedCount: (target.usedCount || 0) + 1,
    updatedAt: nowIso,
    history: [entry, ...target.history].slice(0, 100),
  };

  const syncThroughEpb =
    Boolean(options?.expertiseType?.trim()) && target.taskType === 'expertiza_pb';

  setStored(
    STORAGE_KEYS.NOMENCLATURE_ITEMS,
    list.map((n) => {
      if (n.id === nomenclatureId) return updatedItem;
      if (syncThroughEpb && n.taskType === 'expertiza_pb' && n.status === 'active') {
        return { ...n, nextSequence: nextSeqValue };
      }
      return n;
    })
  );

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'issued_number',
    entityType: 'nomenclature',
    entityId: target.id,
    details: `Сформирован номер документа ${candidate} по номенклатуре ${target.index}`,
  });

  return { number: candidate, item: updatedItem };
};

// ==================== ШАБЛОНЫ DOCX (Раздел 4) ====================
export const getDocxTemplates = (): DocxTemplate[] => {
  return getStored<DocxTemplate[]>(STORAGE_KEYS.DOCX_TEMPLATES, INITIAL_DOCX_TEMPLATES);
};

export const saveDocxTemplate = (
  input: Partial<DocxTemplate> & { name: string; bodyTemplate: string }
): DocxTemplate => {
  const currentUser = getCurrentUser();
  if (currentUser.role !== 'admin') {
    throw new Error('Только администратор может управлять шаблонами DOCX');
  }

  const list = getDocxTemplates();
  const isNew = !input.id;
  const existing = !isNew ? list.find((t) => t.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const item: DocxTemplate = {
    id: input.id || `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim(),
    description: input.description !== undefined ? input.description : existing?.description,
    scope: input.scope || existing?.scope || 'both',
    taskTypes: input.taskTypes || existing?.taskTypes || ['expertiza_pb'],
    fileName: input.fileName !== undefined ? input.fileName : existing?.fileName,
    fileDataUrl: input.fileDataUrl !== undefined ? input.fileDataUrl : existing?.fileDataUrl,
    bodyTemplate: input.bodyTemplate,
    placeholders: input.placeholders || existing?.placeholders || [],
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    authorName: existing?.authorName || currentUser.fullName,
  };

  const updatedList = isNew
    ? [item, ...list]
    : list.map((t) => (t.id === item.id ? item : t));

  try {
    localStorage.setItem(STORAGE_KEYS.DOCX_TEMPLATES, JSON.stringify(updatedList));
    notifyListeners();
  } catch {
    const stripped = { ...item, fileDataUrl: undefined };
    const fallbackList = isNew
      ? [stripped, ...list]
      : list.map((t) => (t.id === stripped.id ? stripped : t));
    setStored(STORAGE_KEYS.DOCX_TEMPLATES, fallbackList);
  }

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'docx_template',
    entityId: item.id,
    details: `${isNew ? 'Добавлен' : 'Обновлён'} шаблон DOCX «${item.name}»`,
  });

  return item;
};

export const deleteDocxTemplate = (id: string) => {
  const currentUser = getCurrentUser();
  if (currentUser.role !== 'admin') {
    throw new Error('Только администратор может удалять шаблоны DOCX');
  }
  const list = getDocxTemplates();
  const target = list.find((t) => t.id === id);
  setStored(
    STORAGE_KEYS.DOCX_TEMPLATES,
    list.filter((t) => t.id !== id)
  );
  if (target) {
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'docx_template',
      entityId: id,
      details: `Удалён шаблон DOCX «${target.name}»`,
    });
  }
};

export const recordDocxGenerationAudit = (
  templateName: string,
  entityLabel: string,
  entityId: string
) => {
  const currentUser = getCurrentUser();
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'generated_docx',
    entityType: 'docx_generation',
    entityId,
    details: `Сформирован документ DOCX по шаблону «${templateName}» для «${entityLabel}»`,
  });
};

// ==================== СОБЫТИЯ КАЛЕНДАРЯ ====================
export const getCalendarEvents = (): CalendarEventItem[] => {
  return getStored<CalendarEventItem[]>(STORAGE_KEYS.CALENDAR_EVENTS, []);
};

export const saveCalendarEvent = (
  input: Partial<CalendarEventItem> & { title: string; date: string }
): CalendarEventItem => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может создавать или изменять события календаря');
  }

  const list = getCalendarEvents();
  const isNew = !input.id;
  const existing = !isNew ? list.find((e) => e.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const resolvedTaskId =
    input.taskId !== undefined ? (input.taskId || undefined) : existing?.taskId;
  const linkedTask = resolvedTaskId ? getTaskById(resolvedTaskId) : undefined;
  const resolvedOrgId =
    input.organizationId !== undefined
      ? input.organizationId || undefined
      : linkedTask?.organizationId || existing?.organizationId;

  const item: CalendarEventItem = {
    id: input.id || `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: input.title.trim(),
    date: input.date.split('T')[0],
    time: input.time !== undefined ? (input.time.trim() || undefined) : existing?.time,
    eventType: input.eventType || existing?.eventType || 'meeting',
    description:
      input.description !== undefined
        ? input.description.trim() || undefined
        : existing?.description,
    taskId: resolvedTaskId,
    organizationId: resolvedOrgId,
    createdById: existing?.createdById || currentUser.id,
    createdByName: existing?.createdByName || currentUser.fullName,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const updatedList = isNew
    ? [item, ...list]
    : list.map((e) => (e.id === item.id ? item : e));

  setStored(STORAGE_KEYS.CALENDAR_EVENTS, updatedList);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew ? 'created' : 'updated',
    entityType: 'calendar_event',
    entityId: item.id,
    details: `${isNew ? 'Создано' : 'Обновлено'} событие календаря «${item.title}» на ${item.date}${
      linkedTask ? ` (привязано к задаче «${linkedTask.title}»)` : ''
    }`,
  });

  return item;
};

export const deleteCalendarEvent = (id: string) => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять события календаря');
  }

  const list = getCalendarEvents();
  const target = list.find((e) => e.id === id);
  setStored(
    STORAGE_KEYS.CALENDAR_EVENTS,
    list.filter((e) => e.id !== id)
  );

  if (target) {
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'calendar_event',
      entityId: id,
      details: `Удалено событие календаря «${target.title}» (${target.date})`,
    });
  }
};

export const getCalendarTaskColors = (): TaskTypeCalendarColors => {
  const stored = getStored<unknown>(
    STORAGE_KEYS.CALENDAR_TASK_COLORS,
    getDefaultTaskTypeColors()
  );
  return normalizeTaskTypeColors(stored);
};

export const saveCalendarTaskColors = (
  colors: Partial<TaskTypeCalendarColors>
): TaskTypeCalendarColors => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять цвета календаря');
  }

  const normalized = normalizeTaskTypeColors({
    ...getCalendarTaskColors(),
    ...colors,
  });
  setStored(STORAGE_KEYS.CALENDAR_TASK_COLORS, normalized);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'calendar_task_colors',
    entityId: 'task_type_colors',
    details: 'Обновлена цветовая палитра типов задач в календаре',
  });

  return normalized;
};

export const resetCalendarTaskColors = (): TaskTypeCalendarColors => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может сбрасывать цвета календаря');
  }

  const defaults = getDefaultTaskTypeColors();
  setStored(STORAGE_KEYS.CALENDAR_TASK_COLORS, defaults);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'reset',
    entityType: 'calendar_task_colors',
    entityId: 'task_type_colors',
    details: 'Цветовая палитра типов задач в календаре сброшена к значениям по умолчанию',
  });

  return defaults;
};

// ==================== ШАБЛОНЫ E-MAIL ПИСЕМ ====================
export const getEmailTemplates = (): EmailTemplate[] => {
  return getStored<EmailTemplate[]>(
    STORAGE_KEYS.EMAIL_TEMPLATES,
    INITIAL_EMAIL_TEMPLATES
  );
};

export const saveEmailTemplate = (
  input: Partial<EmailTemplate> & {
    name: string;
    subject: string;
    body: string;
    versionComment?: string;
    restoredFromVersion?: number;
  }
): EmailTemplate => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять шаблоны e-mail');
  }

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Название шаблона e-mail не может быть пустым');
  }

  const list = getEmailTemplates();
  const isNew = !input.id;
  const existing = !isNew ? list.find((t) => t.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const normalizedAttachments =
    input.attachments !== undefined
      ? input.attachments.map((att) => ({ ...att }))
      : existing?.attachments
      ? existing.attachments.map((att) => ({ ...att }))
      : [];

  const normalizedLibraryIds =
    input.libraryDocumentIds !== undefined
      ? Array.from(new Set(input.libraryDocumentIds.filter(Boolean)))
      : existing?.libraryDocumentIds
      ? Array.from(new Set(existing.libraryDocumentIds.filter(Boolean)))
      : [];

  const normalizedCategory = input.category || existing?.category || 'general';
  const normalizedDescription =
    input.description !== undefined
      ? input.description.trim() || undefined
      : existing?.description;
  const normalizedSubject = input.subject.trim();
  const normalizedBody = input.body;

  let nextVersionNumber = 1;
  let nextVersions = existing?.versions ? [...existing.versions] : [];

  if (isNew || !existing) {
    const firstSnapshot = createEmailTemplateVersionSnapshot({
      version: 1,
      name: trimmedName,
      category: normalizedCategory,
      description: normalizedDescription,
      subject: normalizedSubject,
      body: normalizedBody,
      attachments: normalizedAttachments,
      libraryDocumentIds: normalizedLibraryIds,
      savedAt: nowIso,
      savedBy: currentUser.fullName,
      comment: input.versionComment?.trim() || 'Создание шаблона',
      restoredFromVersion: input.restoredFromVersion,
    });
    nextVersionNumber = 1;
    nextVersions = [firstSnapshot];
  } else {
    const priorVersions = getEmailTemplateVersions(existing);
    const highestVersion = Math.max(
      existing.version || 1,
      ...priorVersions.map((v) => v.version)
    );
    const changed = hasEmailTemplateChanged(existing, {
      name: trimmedName,
      category: normalizedCategory,
      description: normalizedDescription,
      subject: normalizedSubject,
      body: normalizedBody,
      attachments: normalizedAttachments,
      libraryDocumentIds: normalizedLibraryIds,
    });

    if (
      changed ||
      input.restoredFromVersion !== undefined ||
      Boolean(input.versionComment?.trim())
    ) {
      nextVersionNumber = highestVersion + 1;
      const newSnapshot = createEmailTemplateVersionSnapshot({
        version: nextVersionNumber,
        name: trimmedName,
        category: normalizedCategory,
        description: normalizedDescription,
        subject: normalizedSubject,
        body: normalizedBody,
        attachments: normalizedAttachments,
        libraryDocumentIds: normalizedLibraryIds,
        savedAt: nowIso,
        savedBy: currentUser.fullName,
        comment:
          input.versionComment?.trim() ||
          (input.restoredFromVersion !== undefined
            ? `Восстановлено из версии v${input.restoredFromVersion}`
            : undefined),
        restoredFromVersion: input.restoredFromVersion,
      });
      nextVersions = [newSnapshot, ...priorVersions].slice(
        0,
        MAX_EMAIL_TEMPLATE_VERSIONS
      );
    } else {
      nextVersionNumber = existing.version || priorVersions[0]?.version || 1;
      nextVersions = priorVersions;
    }
  }

  const item: EmailTemplate = {
    id: input.id || `email-tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName,
    category: normalizedCategory,
    description: normalizedDescription,
    subject: normalizedSubject,
    body: normalizedBody,
    attachments: normalizedAttachments,
    libraryDocumentIds: normalizedLibraryIds,
    isDefault: input.isDefault ?? existing?.isDefault ?? false,
    version: nextVersionNumber,
    versions: nextVersions,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    authorName: existing?.authorName || currentUser.fullName,
  };

  const updatedList =
    isNew || !existing
      ? [item, ...list]
      : list.map((t) => (t.id === item.id ? item : t));

  try {
    localStorage.setItem(STORAGE_KEYS.EMAIL_TEMPLATES, JSON.stringify(updatedList));
    notifyListeners();
  } catch {
    throw new Error(
      'Недостаточно места в локальном хранилище браузера для сохранения прикреплённых файлов. Уменьшите размер или количество вложений.'
    );
  }

  const totalAttCount = normalizedAttachments.length + normalizedLibraryIds.length;
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action:
      input.restoredFromVersion !== undefined
        ? 'restored'
        : isNew || !existing
        ? 'created'
        : 'updated',
    entityType: 'email_template',
    entityId: item.id,
    details:
      input.restoredFromVersion !== undefined
        ? `Восстановлена версия v${input.restoredFromVersion} шаблона e-mail «${item.name}» (новая версия v${item.version})`
        : `${isNew || !existing ? 'Создан' : 'Обновлён'} шаблон e-mail «${item.name}» (v${item.version})${
            totalAttCount > 0 ? `, вложений: ${totalAttCount}` : ''
          }`,
  });

  return item;
};

export const restoreEmailTemplateVersion = (
  templateId: string,
  versionId: string
): EmailTemplate => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error(
      'Пользователь в режиме просмотра не может восстанавливать версии шаблонов e-mail'
    );
  }

  const list = getEmailTemplates();
  const template = list.find((t) => t.id === templateId);
  if (!template) {
    throw new Error('Шаблон e-mail не найден');
  }

  const versions = getEmailTemplateVersions(template);
  const target = versions.find((v) => v.id === versionId);
  if (!target) {
    throw new Error('Указанная версия шаблона не найдена');
  }

  return saveEmailTemplate({
    id: template.id,
    name: target.name,
    category: target.category,
    description: target.description || '',
    subject: target.subject,
    body: target.body,
    attachments: target.attachments ? target.attachments.map((att) => ({ ...att })) : [],
    libraryDocumentIds: [...(target.libraryDocumentIds || [])],
    isDefault: template.isDefault,
    restoredFromVersion: target.version,
    versionComment: `Восстановлено из версии v${target.version}`,
  });
};

export const deleteEmailTemplate = (id: string) => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять шаблоны e-mail');
  }

  const list = getEmailTemplates();
  const target = list.find((t) => t.id === id);
  setStored(
    STORAGE_KEYS.EMAIL_TEMPLATES,
    list.filter((t) => t.id !== id)
  );

  if (target) {
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'email_template',
      entityId: id,
      details: `Удалён шаблон e-mail «${target.name}»`,
    });
  }
};

export const resetEmailTemplatesToDefaults = (): EmailTemplate[] => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может сбрасывать шаблоны e-mail');
  }

  const defaults = INITIAL_EMAIL_TEMPLATES.map((t) => ({ ...t }));
  setStored(STORAGE_KEYS.EMAIL_TEMPLATES, defaults);

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'reset',
    entityType: 'email_template',
    entityId: 'email_templates',
    details: 'Типовые шаблоны e-mail восстановлены по умолчанию',
  });

  return defaults;
};

export const recordEmailComposeAudit = (params: {
  templateName: string;
  recipientEmail?: string;
  expertiseId: string;
  expertiseLabel: string;
  deliveryMethod: 'mailto' | 'clipboard' | 'eml';
  attachmentsCount?: number;
}) => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') return;

  const attSuffix =
    params.attachmentsCount && params.attachmentsCount > 0
      ? `, вложений: ${params.attachmentsCount}`
      : '';

  const action =
    params.deliveryMethod === 'mailto'
      ? 'email_opened'
      : params.deliveryMethod === 'eml'
      ? 'email_draft_downloaded'
      : 'email_copied';

  const details =
    params.deliveryMethod === 'mailto'
      ? `Открыто письмо по шаблону «${params.templateName}» для ${params.recipientEmail || 'без адреса'} (ЭПБ: ${params.expertiseLabel}${attSuffix})`
      : params.deliveryMethod === 'eml'
      ? `Скачан черновик .eml по шаблону «${params.templateName}» для ${params.recipientEmail || 'без адреса'} (ЭПБ: ${params.expertiseLabel}${attSuffix})`
      : `Скопирован текст письма по шаблону «${params.templateName}» (ЭПБ: ${params.expertiseLabel}${attSuffix})`;

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action,
    entityType: 'expertise_email',
    entityId: params.expertiseId,
    details,
  });
};

// ==================== БИБЛИОТЕКА ШАБЛОНОВ ДОКУМЕНТОВ (DOCX, PDF) ====================
export const getDocumentLibrary = (): DocumentLibraryItem[] => {
  return getStored<DocumentLibraryItem[]>(STORAGE_KEYS.DOCUMENT_LIBRARY, []);
};

export const saveDocumentLibraryItem = (
  input: Partial<DocumentLibraryItem> & {
    name: string;
    category: DocumentLibraryCategory;
    fileName: string;
    fileSize: number;
    fileType: string;
  }
): DocumentLibraryItem => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять библиотеку документов');
  }

  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Укажите название документа');
  }

  const trimmedFileName = input.fileName.trim();
  const lowerName = trimmedFileName.toLowerCase();
  if (!lowerName.endsWith('.pdf') && !lowerName.endsWith('.docx')) {
    throw new Error('В библиотеку документов можно загружать только файлы формата DOCX или PDF');
  }

  const list = getDocumentLibrary();
  const isNew = !input.id;
  const existing = !isNew ? list.find((d) => d.id === input.id) : undefined;
  const nowIso = new Date().toISOString();

  const item: DocumentLibraryItem = {
    id: input.id || `doc-lib-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName,
    category: input.category || existing?.category || 'other',
    description:
      input.description !== undefined
        ? input.description.trim() || undefined
        : existing?.description,
    fileName: trimmedFileName,
    fileSize: input.fileSize,
    fileType: input.fileType || existing?.fileType || 'application/octet-stream',
    dataUrl: input.dataUrl !== undefined ? input.dataUrl : existing?.dataUrl,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
    authorName: existing?.authorName || currentUser.fullName,
  };

  const updatedList =
    isNew || !existing
      ? [item, ...list]
      : list.map((d) => (d.id === item.id ? item : d));

  try {
    localStorage.setItem(STORAGE_KEYS.DOCUMENT_LIBRARY, JSON.stringify(updatedList));
    notifyListeners();
  } catch {
    throw new Error(
      'Недостаточно места в локальном хранилище браузера для сохранения файла. Уменьшите размер файла или удалите неиспользуемые документы.'
    );
  }

  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: isNew || !existing ? 'created' : 'updated',
    entityType: 'document_library',
    entityId: item.id,
    details: `${isNew || !existing ? 'Загружен' : 'Обновлён'} типовой документ «${item.name}» (${item.fileName})`,
  });

  return item;
};

export const deleteDocumentLibraryItem = (id: string) => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может удалять документы из библиотеки');
  }

  const list = getDocumentLibrary();
  const target = list.find((d) => d.id === id);
  const remaining = list.filter((d) => d.id !== id);
  setStored(STORAGE_KEYS.DOCUMENT_LIBRARY, remaining);

  // Clean up references in email templates
  const templates = getEmailTemplates();
  let templatesChanged = false;
  const updatedTemplates = templates.map((tpl) => {
    if (!tpl.libraryDocumentIds || !tpl.libraryDocumentIds.includes(id)) {
      return tpl;
    }
    templatesChanged = true;
    return {
      ...tpl,
      libraryDocumentIds: tpl.libraryDocumentIds.filter((docId) => docId !== id),
    };
  });
  if (templatesChanged) {
    setStored(STORAGE_KEYS.EMAIL_TEMPLATES, updatedTemplates);
  }

  if (target) {
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'document_library',
      entityId: id,
      details: `Удалён типовой документ «${target.name}» (${target.fileName})`,
    });
  }
};

export const syncLibraryDocumentTemplateLinks = (
  documentId: string,
  templateIds: string[]
): number => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять связи с шаблонами e-mail');
  }

  const targetDoc = getDocumentLibrary().find((d) => d.id === documentId);
  const selectedSet = new Set(templateIds.filter(Boolean));
  const templates = getEmailTemplates();
  const nowIso = new Date().toISOString();
  let changedCount = 0;

  const updatedTemplates = templates.map((tpl) => {
    const existingIds = tpl.libraryDocumentIds || [];
    const currentlyLinked = existingIds.includes(documentId);
    const shouldBeLinked = selectedSet.has(tpl.id);

    if (currentlyLinked === shouldBeLinked) {
      return tpl;
    }

    changedCount += 1;
    const nextIds = shouldBeLinked
      ? Array.from(new Set([...existingIds, documentId]))
      : existingIds.filter((id) => id !== documentId);

    return {
      ...tpl,
      libraryDocumentIds: nextIds,
      updatedAt: nowIso,
    };
  });

  if (changedCount > 0) {
    setStored(STORAGE_KEYS.EMAIL_TEMPLATES, updatedTemplates);
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'updated',
      entityType: 'document_library',
      entityId: documentId,
      details: `Обновлены связи документа «${targetDoc?.name || documentId}» с шаблонами e-mail (привязано шаблонов: ${selectedSet.size})`,
    });
  }

  return changedCount;
};

export const DEFAULT_EXPERT_ORG_PROFILE: ExpertOrgProfile = {
  fullName: '',
  shortName: '',
  legalAddress: '',
  postalAddress: '',
  inn: '',
  kpp: '',
  ogrn: '',
  phone: '',
  email: '',
  directorPosition: 'Генеральный директор',
  directorName: '',
  city: '',
  licenseNumber: '',
  licenseDate: '',
  licenseTempNumber: '',
  licenseTerm: 'бессрочно',
  licenseIsUnlimited: true,
  licenseValidUntil: '',
  licenseAuthority: 'Ростехнадзор',
  licenseWorkTypes: [],
  licenseNotes: '',
  lnkCertNumber: '',
  lnkRegDate: '',
  lnkValidUntil: '',
  lnkName: '',
  lnkAccreditationBody: '',
  lnkHeadName: '',
  lnkAddress: '',
  lnkMethods: [],
  lnkObjectsScope: '',
};

export const getExpertOrgProfile = (): ExpertOrgProfile => {
  const stored = getStored<Partial<ExpertOrgProfile>>(
    STORAGE_KEYS.EXPERT_ORG_PROFILE,
    DEFAULT_EXPERT_ORG_PROFILE
  );
  return {
    ...DEFAULT_EXPERT_ORG_PROFILE,
    ...stored,
    licenseWorkTypes: Array.isArray(stored.licenseWorkTypes) ? stored.licenseWorkTypes : [],
    lnkMethods: Array.isArray(stored.lnkMethods) ? stored.lnkMethods : [],
  };
};

export const saveExpertOrgProfile = (
  profile: Partial<ExpertOrgProfile>,
  auditDetails?: string
): ExpertOrgProfile => {
  const current = getExpertOrgProfile();
  const merged: ExpertOrgProfile = {
    ...current,
    ...profile,
    licenseWorkTypes: Array.isArray(profile.licenseWorkTypes)
      ? profile.licenseWorkTypes
      : current.licenseWorkTypes || [],
    lnkMethods: Array.isArray(profile.lnkMethods)
      ? profile.lnkMethods
      : current.lnkMethods || [],
  };
  if (merged.licenseIsUnlimited) {
    merged.licenseTerm = 'бессрочно';
  } else if (merged.licenseValidUntil && (!merged.licenseTerm || merged.licenseTerm === 'бессрочно')) {
    merged.licenseTerm = `до ${merged.licenseValidUntil}`;
  }
  setStored(STORAGE_KEYS.EXPERT_ORG_PROFILE, merged);
  const currentUser = getCurrentUser();
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'expert_org',
    entityId: 'profile',
    details:
      auditDetails ||
      `Обновлены данные экспертной организации${merged.shortName ? ` «${merged.shortName}»` : ''}`,
  });
  return merged;
};

export const getExpertOrgEmployees = (): ExpertOrgEmployee[] => {
  return getStored<ExpertOrgEmployee[]>(STORAGE_KEYS.EXPERT_ORG_EMPLOYEES, []);
};

export const saveExpertOrgEmployee = (
  employee: Partial<ExpertOrgEmployee> & { fullName: string; position: string }
): ExpertOrgEmployee => {
  const current = getExpertOrgEmployees();
  const nowIso = new Date().toISOString();
  const currentUser = getCurrentUser();
  const existingIndex = employee.id
    ? current.findIndex((item) => item.id === employee.id)
    : -1;
  const existing = existingIndex >= 0 ? current[existingIndex] : undefined;

  const saved: ExpertOrgEmployee = {
    id: existing?.id || employee.id || `emp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fullName: employee.fullName.trim(),
    position: employee.position.trim(),
    category: employee.category || existing?.category || 'expert_epb',
    attestationNumber: employee.attestationNumber?.trim() || undefined,
    attestationArea: employee.attestationArea?.trim() || undefined,
    expertCategory: employee.expertCategory?.trim() || undefined,
    attestationIssuedAt: employee.attestationIssuedAt?.trim() || undefined,
    attestationValidUntil: employee.attestationValidUntil?.trim() || undefined,
    ndtMethods: Array.isArray(employee.ndtMethods)
      ? employee.ndtMethods
      : existing?.ndtMethods || [],
    phone: employee.phone?.trim() || undefined,
    email: employee.email?.trim() || undefined,
    isActive: employee.isActive !== undefined ? employee.isActive : existing?.isActive ?? true,
    notes: employee.notes?.trim() || undefined,
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  const next =
    existingIndex >= 0
      ? current.map((item, idx) => (idx === existingIndex ? saved : item))
      : [saved, ...current];

  setStored(STORAGE_KEYS.EXPERT_ORG_EMPLOYEES, next);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: existing ? 'updated' : 'created',
    entityType: 'expert_org_employee',
    entityId: saved.id,
    details: existing
      ? `Обновлена карточка сотрудника «${saved.fullName}» (${saved.position})`
      : `Добавлен сотрудник «${saved.fullName}» (${saved.position})`,
  });
  return saved;
};

export const deleteExpertOrgEmployee = (id: string): void => {
  const current = getExpertOrgEmployees();
  const target = current.find((item) => item.id === id);
  const next = current.filter((item) => item.id !== id);
  setStored(STORAGE_KEYS.EXPERT_ORG_EMPLOYEES, next);
  if (target) {
    const currentUser = getCurrentUser();
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'deleted',
      entityType: 'expert_org_employee',
      entityId: id,
      details: `Удалён сотрудник «${target.fullName}»`,
    });
  }
};

// ==================== ИСТОРИЯ РАСПОЗНАВАНИЯ ====================
export const getIntakeHistory = (): IntakeAuditRecord[] => {
  return getStored<IntakeAuditRecord[]>(STORAGE_KEYS.INTAKE_HISTORY, []);
};

export const saveIntakeAuditRecord = (
  record: Omit<IntakeAuditRecord, 'id' | 'confirmedAt'>
): IntakeAuditRecord => {
  const list = getIntakeHistory();
  const currentUser = getCurrentUser();
  const entry: IntakeAuditRecord = {
    ...record,
    id: `intake-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    confirmedAt: new Date().toISOString(),
  };
  setStored(STORAGE_KEYS.INTAKE_HISTORY, [entry, ...list.slice(0, 199)]);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'intake_confirmed',
    entityType: 'document_intake',
    entityId: entry.id,
    details: `Подтверждено распознавание документа «${entry.fileName}» (правок/полей: ${entry.corrections.length})`,
  });
  return entry;
};

// ==================== НАПОЛНЯЕМЫЕ СПРАВОЧНИКИ CRM ====================
export const getReferenceDictionaries = (): CrmReferenceDictionaries => {
  const raw = getStored<Partial<CrmReferenceDictionaries>>(
    STORAGE_KEYS.REFERENCE_DICTIONARIES,
    INITIAL_REFERENCE_DICTIONARIES
  );
  return normalizeReferenceDictionaries(raw);
};

export const saveReferenceDictionaries = (
  dict: CrmReferenceDictionaries
): CrmReferenceDictionaries => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять справочники');
  }
  const normalized = normalizeReferenceDictionaries(dict);
  setStored(STORAGE_KEYS.REFERENCE_DICTIONARIES, normalized);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'reference_dictionaries',
    entityId: 'crm_dictionaries',
    details: 'Обновлены наполняемые справочники CRM',
  });
  return normalized;
};

export const addReferenceDictionaryItem = (
  key: ReferenceDictionaryKey,
  value: string,
  options?: {
    typicalName?: string;
    industryCode?: string;
  }
): {
  dictionaries: CrmReferenceDictionaries;
  added: boolean;
  value: string;
} => {
  const currentUser = getCurrentUser();
  if (currentUser.role === 'viewer') {
    throw new Error('Пользователь в режиме просмотра не может изменять справочники');
  }

  const cleaned = normalizeDictionaryValue(value);
  const current = getReferenceDictionaries();
  if (!cleaned) {
    return { dictionaries: current, added: false, value: '' };
  }

  const existingList = current[key];
  const alreadyExists = hasDictionaryValue(existingList, cleaned);
  const next: CrmReferenceDictionaries = {
    ...current,
    [key]: alreadyExists
      ? existingList
      : deduplicateDictionaryList([...existingList, cleaned]),
  };

  let rulesUpdated = false;
  if (key === 'opoFullNames' && (options?.typicalName || options?.industryCode)) {
    const typical = normalizeDictionaryValue(options.typicalName || '');
    const code = normalizeDictionaryValue(options.industryCode || '');
    if (typical) {
      next.opoTypicalNames = deduplicateDictionaryList([...next.opoTypicalNames, typical]);
    }
    if (code) {
      next.opoSectionCodes = deduplicateDictionaryList([...next.opoSectionCodes, code]);
    }
    const matchKey = normalizeDictionaryComparisonKey(cleaned);
    const existingRuleIdx = next.opoAutoFillRules.findIndex(
      (r) => normalizeDictionaryComparisonKey(r.fullName) === matchKey
    );
    const updatedRule: OpoAutoFillRule = {
      id:
        existingRuleIdx >= 0
          ? next.opoAutoFillRules[existingRuleIdx].id
          : `opo-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fullName: cleaned,
      typicalName:
        typical ||
        (existingRuleIdx >= 0 ? next.opoAutoFillRules[existingRuleIdx].typicalName : ''),
      industryCode:
        code ||
        (existingRuleIdx >= 0 ? next.opoAutoFillRules[existingRuleIdx].industryCode : ''),
    };
    if (existingRuleIdx >= 0) {
      next.opoAutoFillRules = next.opoAutoFillRules.map((r, idx) =>
        idx === existingRuleIdx ? updatedRule : r
      );
    } else {
      next.opoAutoFillRules = [...next.opoAutoFillRules, updatedRule];
    }
    rulesUpdated = true;
  }

  if (alreadyExists && !rulesUpdated) {
    return { dictionaries: current, added: false, value: cleaned };
  }

  const normalized = normalizeReferenceDictionaries(next);
  setStored(STORAGE_KEYS.REFERENCE_DICTIONARIES, normalized);
  logAudit({
    userId: currentUser.id,
    username: currentUser.username,
    action: 'updated',
    entityType: 'reference_dictionaries',
    entityId: key,
    details: `Добавлено значение «${cleaned}» в справочник ${key}`,
  });

  return {
    dictionaries: normalized,
    added: !alreadyExists,
    value: cleaned,
  };
};
