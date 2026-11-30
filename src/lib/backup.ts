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
  if (!validation.ok) return { ok: false, errors: validation.errors };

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
