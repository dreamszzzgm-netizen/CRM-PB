import { applyBackupData, STORAGE_KEYS } from './storage';

export const BACKUP_APP_ID = 'crm-pb';
export const BACKUP_SCHEMA_VERSION = 1;

export interface BackupEnvelope {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  data: Record<string, unknown>;
}

export interface BackupValidationResult {
  ok: boolean;
  errors: string[];
  envelope?: BackupEnvelope;
}

export interface BackupRestoreResult {
  ok: boolean;
  errors: string[];
  appliedKeys?: string[];
}

const KNOWN_KEYS = new Set<string>(Object.values(STORAGE_KEYS));

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const ARRAY_COLLECTION_KEYS = new Set<string>([
  STORAGE_KEYS.USERS,
  STORAGE_KEYS.ORGANIZATIONS,
  STORAGE_KEYS.ORG_CONTACTS,
  STORAGE_KEYS.HAZARD_OBJECTS,
  STORAGE_KEYS.DOCUMENTS,
  STORAGE_KEYS.EXPERTISES,
  STORAGE_KEYS.TASKS,
  STORAGE_KEYS.PROJECTS,
  STORAGE_KEYS.COMMENTS,
  STORAGE_KEYS.HISTORY,
  STORAGE_KEYS.NUMBERING,
  STORAGE_KEYS.PROJECT_TEMPLATES,
  STORAGE_KEYS.AUDIT_LOGS,
  STORAGE_KEYS.IMPORT_REPORTS,
  STORAGE_KEYS.ZEPB_REGISTRY,
  STORAGE_KEYS.NPA_DOCS,
  STORAGE_KEYS.NOMENCLATURE_ITEMS,
  STORAGE_KEYS.DOCX_TEMPLATES,
  STORAGE_KEYS.CALENDAR_EVENTS,
  STORAGE_KEYS.EMAIL_TEMPLATES,
  STORAGE_KEYS.DOCUMENT_LIBRARY,
  STORAGE_KEYS.EXPERT_ORG_EMPLOYEES,
  STORAGE_KEYS.NOTIFICATIONS,
  STORAGE_KEYS.INTAKE_HISTORY,
]);

const OBJECT_COLLECTION_KEYS = new Set<string>([
  STORAGE_KEYS.SETTINGS,
  STORAGE_KEYS.UI_CONFIG,
  STORAGE_KEYS.CURRENT_USER,
  STORAGE_KEYS.NPA_DICTIONARIES,
  STORAGE_KEYS.CALENDAR_TASK_COLORS,
  STORAGE_KEYS.EXPERT_ORG_PROFILE,
  STORAGE_KEYS.REFERENCE_DICTIONARIES,
]);

const REQUIRED_RECORD_FIELDS: Record<string, Array<{ field: string; nonEmpty?: boolean }>> = {
  [STORAGE_KEYS.USERS]: [
    { field: 'id', nonEmpty: true },
    { field: 'username', nonEmpty: true },
  ],
  [STORAGE_KEYS.ORGANIZATIONS]: [
    { field: 'id', nonEmpty: true },
    { field: 'name', nonEmpty: true },
    { field: 'inn', nonEmpty: false },
  ],
  [STORAGE_KEYS.ORG_CONTACTS]: [
    { field: 'id', nonEmpty: true },
    { field: 'organizationId', nonEmpty: true },
    { field: 'fullName', nonEmpty: true },
  ],
  [STORAGE_KEYS.HAZARD_OBJECTS]: [
    { field: 'id', nonEmpty: true },
    { field: 'organizationId', nonEmpty: true },
    { field: 'name', nonEmpty: true },
  ],
  [STORAGE_KEYS.DOCUMENTS]: [
    { field: 'id', nonEmpty: true },
    { field: 'organizationId', nonEmpty: true },
    { field: 'fileName', nonEmpty: true },
  ],
  [STORAGE_KEYS.EXPERTISES]: [
    { field: 'id', nonEmpty: true },
    { field: 'organizationId', nonEmpty: true },
    { field: 'name', nonEmpty: true },
  ],
  [STORAGE_KEYS.TASKS]: [
    { field: 'id', nonEmpty: true },
    { field: 'title', nonEmpty: true },
    { field: 'organizationId', nonEmpty: false },
  ],
  [STORAGE_KEYS.PROJECTS]: [
    { field: 'id', nonEmpty: true },
    { field: 'name', nonEmpty: true },
    { field: 'organizationId', nonEmpty: false },
  ],
};

function validateBackupDataContents(data: Record<string, unknown>, errors: string[]) {
  const MAX_ERRORS = 20;
  const pushError = (msg: string) => {
    if (errors.length < MAX_ERRORS) errors.push(msg);
  };

  for (const [key, value] of Object.entries(data)) {
    if (!KNOWN_KEYS.has(key) || value === null || value === undefined) continue;

    if (ARRAY_COLLECTION_KEYS.has(key)) {
      if (!Array.isArray(value)) {
        pushError(`Коллекция «${key}» должна быть массивом`);
        continue;
      }
      const requiredFields = REQUIRED_RECORD_FIELDS[key];
      for (let i = 0; i < value.length; i += 1) {
        const record = value[i];
        if (!isPlainObject(record)) {
          pushError(`Запись #${i + 1} в коллекции «${key}» должна быть объектом`);
          continue;
        }
        if (requiredFields) {
          for (const spec of requiredFields) {
            const fieldValue = record[spec.field];
            if (typeof fieldValue !== 'string' || (spec.nonEmpty && !fieldValue.trim())) {
              pushError(
                `Запись #${i + 1} в коллекции «${key}» содержит некорректное поле «${spec.field}»`
              );
            }
          }
        }
      }
      continue;
    }

    if (OBJECT_COLLECTION_KEYS.has(key)) {
      if (!isPlainObject(value)) {
        pushError(`Раздел «${key}» должен быть объектом`);
        continue;
      }
      if (key === STORAGE_KEYS.CURRENT_USER && !isNonEmptyString(value.id)) {
        pushError(`Раздел «${key}» должен содержать непустой идентификатор пользователя`);
      }
    }
  }

  // Cross-collection referential integrity check when organizations are included
  const rawOrgs = data[STORAGE_KEYS.ORGANIZATIONS];
  if (Array.isArray(rawOrgs)) {
    const orgIds = new Set<string>();
    for (const org of rawOrgs) {
      if (isPlainObject(org) && isNonEmptyString(org.id)) {
        orgIds.add(org.id);
      }
    }

    const strictOrgChildKeys = [
      STORAGE_KEYS.ORG_CONTACTS,
      STORAGE_KEYS.HAZARD_OBJECTS,
      STORAGE_KEYS.DOCUMENTS,
      STORAGE_KEYS.EXPERTISES,
    ];
    for (const childKey of strictOrgChildKeys) {
      const childList = data[childKey];
      if (!Array.isArray(childList)) continue;
      for (let i = 0; i < childList.length; i += 1) {
        const item = childList[i];
        if (!isPlainObject(item) || !isNonEmptyString(item.organizationId)) continue;
        if (!orgIds.has(item.organizationId)) {
          pushError(
            `Запись #${i + 1} в «${childKey}» ссылается на отсутствующую организацию «${item.organizationId}»`
          );
        }
      }
    }

    const optionalOrgChildKeys = [STORAGE_KEYS.TASKS, STORAGE_KEYS.PROJECTS];
    for (const childKey of optionalOrgChildKeys) {
      const childList = data[childKey];
      if (!Array.isArray(childList)) continue;
      for (let i = 0; i < childList.length; i += 1) {
        const item = childList[i];
        if (!isPlainObject(item) || !isNonEmptyString(item.organizationId)) continue;
        if (!orgIds.has(item.organizationId)) {
          pushError(
            `Запись #${i + 1} в «${childKey}» ссылается на отсутствующую организацию «${item.organizationId}»`
          );
        }
      }
    }
  }
}

function parseBackup(input: string | unknown): { value?: unknown; errors: string[] } {
  if (typeof input !== 'string') return { value: input, errors: [] };
  try {
    return { value: JSON.parse(input), errors: [] };
  } catch {
    return { errors: ['Не удалось разобрать JSON резервной копии'] };
  }
}

/** Creates a versioned snapshot of every known localStorage key. */
export function createBackup(): BackupEnvelope {
  const data: Record<string, unknown> = {};

  for (const key of Object.values(STORAGE_KEYS)) {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      data[key] = null;
      continue;
    }
    try {
      data[key] = JSON.parse(raw);
    } catch {
      data[key] = raw;
    }
  }

  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function serializeBackup(envelope: BackupEnvelope): string {
  return JSON.stringify(envelope, null, 2);
}

/** Validates a JSON string or an already parsed value before any write happens. */
export function validateBackup(input: string | unknown): BackupValidationResult {
  const parsed = parseBackup(input);
  if (parsed.errors.length) return { ok: false, errors: parsed.errors };
  if (parsed.value === undefined) return { ok: false, errors: ['Файл резервной копии пуст'] };

  const value = parsed.value;
  if (!isPlainObject(value)) {
    return { ok: false, errors: ['Корень резервной копии должен быть объектом'] };
  }

  const errors: string[] = [];
  if (value.app !== BACKUP_APP_ID) {
    errors.push('Резервная копия принадлежит другому приложению');
  }
  if (value.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    errors.push(`Неподдерживаемая версия схемы резервной копии: ${String(value.schemaVersion)}`);
  }
  if (typeof value.exportedAt !== 'string' || Number.isNaN(Date.parse(value.exportedAt))) {
    errors.push('Некорректная дата выгрузки резервной копии');
  }
  if (!isPlainObject(value.data)) {
    errors.push('Секция data должна быть объектом');
  } else {
    validateBackupDataContents(value.data, errors);
  }

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    errors: [],
    envelope: {
      app: value.app as string,
      schemaVersion: value.schemaVersion as number,
      exportedAt: value.exportedAt as string,
      data: value.data as Record<string, unknown>,
    },
  };
}

/** Restores only known keys; never writes an unknown key or a malformed envelope. */
export function restoreBackup(input: string | unknown): BackupRestoreResult {
  const validation = validateBackup(input);
  if (!validation.ok || !validation.envelope) return { ok: false, errors: validation.errors };

  const filtered: Record<string, unknown> = {};
  const appliedKeys: string[] = [];

  for (const [key, value] of Object.entries(validation.envelope.data)) {
    if (!KNOWN_KEYS.has(key)) continue;
    // `null` marks a key that did not exist on the source profile. Writing it
    // back would replace a missing key with a JSON "null" and break getStored.
    if (value === null || value === undefined) continue;
    filtered[key] = value;
    appliedKeys.push(key);
  }

  try {
    applyBackupData(filtered);
    return { ok: true, errors: [], appliedKeys };
  } catch (error) {
    return {
      ok: false,
      errors: [
        'Не удалось записать данные в хранилище',
        error instanceof Error ? error.message : String(error),
      ],
    };
  }
}
