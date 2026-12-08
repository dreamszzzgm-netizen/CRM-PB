import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type {
  DocumentItem,
  EquipmentItem,
  Expertise,
  ExpertiseType,
  HazardClass,
  HazardObject,
  IntakeAuditRecord,
  IntakeCorrectionEntry,
  IntakeEntityType,
  Organization,
} from '../types';

export interface RecognizedField {
  value: string;
  sourceExcerpt: string;
}

export interface RecognizedEquipmentPayload {
  name: RecognizedField;
  equipmentType: RecognizedField;
  brandModel: RecognizedField;
  factoryNumber: RecognizedField;
  regNumber: RecognizedField;
  manufactureYear: RecognizedField;
  commissioningDate: RecognizedField;
  passportCharacteristics: RecognizedField;
  exploitationHistoryNote: RecognizedField;
}

export interface RecognizedDocumentPayload {
  detectedDocKind: string;
  summary: string;
  isScanOrImage: boolean;
  organization: {
    fullName: RecognizedField;
    shortName: RecognizedField;
    inn: RecognizedField;
    kpp: RecognizedField;
    ogrn: RecognizedField;
    legalAddress: RecognizedField;
    actualAddress: RecognizedField;
    director: RecognizedField;
    directorPosition: RecognizedField;
    phone: RecognizedField;
    email: RecognizedField;
    contactPerson: RecognizedField;
    bankName: RecognizedField;
    bik: RecognizedField;
    settlementAccount: RecognizedField;
    correspondentAccount: RecognizedField;
  };
  hazardObject: {
    name: RecognizedField;
    regNumber: RecognizedField;
    hazardClass: RecognizedField;
    address: RecognizedField;
    operatingOrgName: RecognizedField;
    operatingOrgInn: RecognizedField;
    additionalCharacteristics: RecognizedField;
  };
  expertise: {
    objectType: RecognizedField;
    objectName: RecognizedField;
    conclusionTitle: RecognizedField;
    conclusionNumber: RecognizedField;
    conclusionDate: RecognizedField;
    validUntil: RecognizedField;
    expertOrgName: RecognizedField;
    expertOrgInn: RecognizedField;
    experts: RecognizedField;
    regNumber: RecognizedField;
    regDate: RecognizedField;
    verdict: RecognizedField;
  };
  document: {
    docType: RecognizedField;
    title: RecognizedField;
    docNumber: RecognizedField;
    docDate: RecognizedField;
    organizationName: RecognizedField;
    opoRef: RecognizedField;
    taskOrProjectHint: RecognizedField;
    validUntil: RecognizedField;
    version: RecognizedField;
  };
  equipment: RecognizedEquipmentPayload[];
}

export interface DetectedFormatInfo {
  extension: string;
  formatLabel: string;
  mimeType: string;
  isSupported: boolean;
  isArchiveStage2: boolean;
  isScanOrImage: boolean;
}

export const SUPPORTED_INTAKE_EXTENSIONS = [
  'pdf',
  'docx',
  'xlsx',
  'xls',
  'jpg',
  'jpeg',
  'png',
  'webp',
] as const;

export function detectDocumentFormat(fileName: string, mimeType = ''): DetectedFormatInfo {
  const ext = fileName.split('.').pop()?.toLowerCase().trim() || '';
  const lowerMime = mimeType.toLowerCase();

  if (ext === 'zip' || lowerMime.includes('zip')) {
    return {
      extension: 'zip',
      formatLabel: 'ZIP-архив',
      mimeType: mimeType || 'application/zip',
      isSupported: false,
      isArchiveStage2: true,
      isScanOrImage: false,
    };
  }

  const labels: Record<string, string> = {
    pdf: 'PDF',
    docx: 'DOCX',
    xlsx: 'XLSX',
    xls: 'XLS',
    jpg: 'JPG (скан/фото)',
    jpeg: 'JPEG (скан/фото)',
    png: 'PNG (скан/фото)',
    webp: 'WEBP (скан/фото)',
  };

  const defaultMimes: Record<string, string> = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };

  const isSupported = (SUPPORTED_INTAKE_EXTENSIONS as readonly string[]).includes(ext);
  const isScanOrImage = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) || lowerMime.startsWith('image/');

  return {
    extension: ext,
    formatLabel: labels[ext] || (ext ? ext.toUpperCase() : 'Неизвестный'),
    mimeType: mimeType || defaultMimes[ext] || 'application/octet-stream',
    isSupported,
    isArchiveStage2: false,
    isScanOrImage,
  };
}

export async function computeFileSha256(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

export async function extractDocxPlainText(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const zip = await JSZip.loadAsync(bytes);
  const files = Object.keys(zip.files)
    .filter((name) => /^word\/(document|header\d*|footer\d*)\.xml$/i.test(name))
    .sort((a, b) => {
      if (a === 'word/document.xml') return -1;
      if (b === 'word/document.xml') return 1;
      return a.localeCompare(b);
    });

  const chunks: string[] = [];
  for (const name of files) {
    const entry = zip.files[name];
    if (!entry || entry.dir) continue;
    const xml = await entry.async('string');
    const plain = decodeXmlEntities(
      xml
        .replace(/<w:tab[^>]*\/>/g, '\t')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<\/w:tr>/g, '\n')
        .replace(/<\/w:tc>/g, ' | ')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (plain) chunks.push(plain);
  }
  return chunks.join('\n\n').slice(0, 180_000);
}

export function extractSpreadsheetPlainText(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const wb = XLSX.read(data, {
    type: 'array',
    raw: false,
    cellText: true,
    cellDates: true,
  });

  const sections: string[] = [];
  for (const sheetName of wb.SheetNames) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    const lines = rows
      .map((row) =>
        (Array.isArray(row) ? row : [])
          .map((cell) => String(cell ?? '').trim())
          .filter(Boolean)
          .join(' | ')
      )
      .filter(Boolean);
    if (lines.length > 0) {
      sections.push(`[Лист: ${sheetName}]\n${lines.join('\n')}`);
    }
  }
  return sections.join('\n\n').slice(0, 180_000);
}

// ==================== УРОВЕНЬ 1: ФОРМАТНАЯ ПРОВЕРКА ====================

export interface FormatValidationResult {
  status: 'valid' | 'warning' | 'error' | 'empty';
  normalizedValue: string;
  message: string;
}

export function validateRussianInn(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.replace(/\s+/g, '').trim();
  if (!cleaned) {
    return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  }
  if (!/^\d+$/.test(cleaned)) {
    return {
      status: 'error',
      normalizedValue: cleaned,
      message: 'ИНН должен содержать только цифры',
    };
  }
  if (cleaned.length !== 10 && cleaned.length !== 12) {
    return {
      status: 'error',
      normalizedValue: cleaned,
      message: `Некорректная длина ИНН (${cleaned.length} цифр; требуется 10 для ЮЛ или 12 для ИП)`,
    };
  }

  const digits = cleaned.split('').map(Number);

  if (cleaned.length === 10) {
    const weights = [2, 4, 10, 3, 5, 9, 4, 6, 8];
    const sum = weights.reduce((acc, w, idx) => acc + w * digits[idx], 0);
    const check = (sum % 11) % 10;
    if (check !== digits[9]) {
      return {
        status: 'error',
        normalizedValue: cleaned,
        message: 'Контрольная цифра 10-значного ИНН не сходится',
      };
    }
    return { status: 'valid', normalizedValue: cleaned, message: 'ИНН ЮЛ корректен (10 цифр)' };
  }

  const w11 = [7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
  const w12 = [3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8];
  const c11 = (w11.reduce((acc, w, idx) => acc + w * digits[idx], 0) % 11) % 10;
  const c12 = (w12.reduce((acc, w, idx) => acc + w * digits[idx], 0) % 11) % 10;

  if (c11 !== digits[10] || c12 !== digits[11]) {
    return {
      status: 'error',
      normalizedValue: cleaned,
      message: 'Контрольные цифры 12-значного ИНН не сходятся',
    };
  }
  return { status: 'valid', normalizedValue: cleaned, message: 'ИНН ИП/ФЛ корректен (12 цифр)' };
}

export function validateRussianKpp(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.replace(/\s+/g, '').trim();
  if (!cleaned) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  if (!/^\d{9}$/.test(cleaned)) {
    return { status: 'error', normalizedValue: cleaned, message: 'КПП должен состоять ровно из 9 цифр' };
  }
  return { status: 'valid', normalizedValue: cleaned, message: 'КПП корректен (9 цифр)' };
}

export function validateRussianOgrn(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.replace(/\s+/g, '').trim();
  if (!cleaned) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  if (!/^\d+$/.test(cleaned)) {
    return { status: 'error', normalizedValue: cleaned, message: 'ОГРН/ОГРНИП должен содержать только цифры' };
  }

  if (cleaned.length === 13) {
    const base = BigInt(cleaned.slice(0, 12));
    const expected = Number((base % 11n) % 10n);
    const actual = Number(cleaned[12]);
    if (expected !== actual) {
      return {
        status: 'error',
        normalizedValue: cleaned,
        message: 'Контрольная цифра 13-значного ОГРН не сходится',
      };
    }
    return { status: 'valid', normalizedValue: cleaned, message: 'ОГРН корректен (13 цифр)' };
  }

  if (cleaned.length === 15) {
    const base = BigInt(cleaned.slice(0, 14));
    const expected = Number((base % 13n) % 10n);
    const actual = Number(cleaned[14]);
    if (expected !== actual) {
      return {
        status: 'error',
        normalizedValue: cleaned,
        message: 'Контрольная цифра 15-значного ОГРНИП не сходится',
      };
    }
    return { status: 'valid', normalizedValue: cleaned, message: 'ОГРНИП корректен (15 цифр)' };
  }

  return {
    status: 'error',
    normalizedValue: cleaned,
    message: `ОГРН должен содержать 13 цифр (ЮЛ) или 15 цифр (ИП), сейчас ${cleaned.length}`,
  };
}

export function validateRussianBik(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.replace(/\s+/g, '').trim();
  if (!cleaned) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  if (!/^\d{9}$/.test(cleaned)) {
    return { status: 'error', normalizedValue: cleaned, message: 'БИК должен состоять из 9 цифр' };
  }
  return { status: 'valid', normalizedValue: cleaned, message: 'БИК корректен' };
}

export function validateBankAccount(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.replace(/\s+/g, '').trim();
  if (!cleaned) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  if (!/^\d{20}$/.test(cleaned)) {
    return { status: 'error', normalizedValue: cleaned, message: 'Банковский счёт должен содержать 20 цифр' };
  }
  return { status: 'valid', normalizedValue: cleaned, message: 'Счёт корректен (20 цифр)' };
}

export function normalizeDateString(rawValue: string): FormatValidationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };

  let year = 0;
  let month = 0;
  let day = 0;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  const ruMatch = /^(\d{2})[./](\d{2})[./](\d{4})$/.exec(trimmed);

  if (isoMatch) {
    year = Number(isoMatch[1]);
    month = Number(isoMatch[2]);
    day = Number(isoMatch[3]);
  } else if (ruMatch) {
    day = Number(ruMatch[1]);
    month = Number(ruMatch[2]);
    year = Number(ruMatch[3]);
  } else {
    return {
      status: 'error',
      normalizedValue: trimmed,
      message: 'Ожидается дата в формате ГГГГ-ММ-ДД или ДД.ММ.ГГГГ',
    };
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1950 || year > 2100) {
    return {
      status: 'error',
      normalizedValue: trimmed,
      message: 'Несуществующая календарная дата',
    };
  }

  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return {
      status: 'error',
      normalizedValue: trimmed,
      message: 'Некорректное число дней в месяце',
    };
  }

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { status: 'valid', normalizedValue: iso, message: 'Дата корректна' };
}

export function normalizeHazardClass(rawValue: string): FormatValidationResult {
  const trimmed = rawValue.trim().toUpperCase();
  if (!trimmed) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  const map: Record<string, HazardClass> = {
    I: 'I',
    '1': 'I',
    'I КЛАСС': 'I',
    '1 КЛАСС': 'I',
    II: 'II',
    '2': 'II',
    'II КЛАСС': 'II',
    '2 КЛАСС': 'II',
    III: 'III',
    '3': 'III',
    'III КЛАСС': 'III',
    '3 КЛАСС': 'III',
    IV: 'IV',
    '4': 'IV',
    'IV КЛАСС': 'IV',
    '4 КЛАСС': 'IV',
  };
  const found =
    map[trimmed] ||
    (trimmed.includes('IV') || /\b4\b/.test(trimmed)
      ? 'IV'
      : trimmed.includes('III') || /\b3\b/.test(trimmed)
      ? 'III'
      : trimmed.includes('II') || /\b2\b/.test(trimmed)
      ? 'II'
      : trimmed.includes('I') || /\b1\b/.test(trimmed)
      ? 'I'
      : undefined);

  if (!found) {
    return {
      status: 'error',
      normalizedValue: rawValue.trim(),
      message: 'Класс опасности должен соответствовать справочнику (I, II, III, IV)',
    };
  }
  return { status: 'valid', normalizedValue: found, message: `Класс опасности ${found}` };
}

export function normalizeExpertiseType(rawValue: string): FormatValidationResult {
  const trimmed = rawValue.trim().toUpperCase();
  if (!trimmed) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };

  const validCodes: ExpertiseType[] = ['ТУ', 'ЗС', 'ТП', 'ДК', 'ДЛ'];
  if ((validCodes as string[]).includes(trimmed)) {
    return { status: 'valid', normalizedValue: trimmed, message: 'Код типа объекта ЭПБ корректен' };
  }

  if (trimmed.includes('ТЕХНИЧ') || trimmed.includes('УСТРОЙСТВ') || trimmed.includes('ОБОРУД')) {
    return { status: 'valid', normalizedValue: 'ТУ', message: 'Сопоставлено со справочником: ТУ' };
  }
  if (trimmed.includes('ЗДАН') || trimmed.includes('СООРУЖ')) {
    return { status: 'valid', normalizedValue: 'ЗС', message: 'Сопоставлено со справочником: ЗС' };
  }
  if (trimmed.includes('ПЕРЕВООР') || trimmed.includes('КОНСЕРВ') || trimmed.includes('ЛИКВИД') || trimmed.includes('ДОКУМЕНТ')) {
    return { status: 'valid', normalizedValue: 'ТП', message: 'Сопоставлено со справочником: ТП' };
  }
  if (trimmed.includes('ДЕКЛАРАЦ')) {
    return { status: 'valid', normalizedValue: 'ДК', message: 'Сопоставлено со справочником: ДК' };
  }
  if (trimmed.includes('ОБОСНОВ')) {
    return { status: 'valid', normalizedValue: 'ДЛ', message: 'Сопоставлено со справочником: ДЛ' };
  }

  return {
    status: 'warning',
    normalizedValue: rawValue.trim(),
    message: 'Значение не совпадает со справочником (ТУ, ЗС, ТП, ДК, ДЛ)',
  };
}

export function validateOpoRegNumber(rawValue: string): FormatValidationResult {
  const cleaned = rawValue.trim().toUpperCase();
  if (!cleaned) return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  if (/^[АA]\d{2}-\d{4,6}-\d{4}$/.test(cleaned)) {
    return { status: 'valid', normalizedValue: cleaned, message: 'Формат рег. № ОПО корректен' };
  }
  if (cleaned.length < 5) {
    return {
      status: 'warning',
      normalizedValue: cleaned,
      message: 'Слишком короткий рег. номер ОПО (ожидается формат вида А01-12345-0001)',
    };
  }
  return {
    status: 'warning',
    normalizedValue: cleaned,
    message: 'Нестандартный формат рег. номера ОПО (проверьте вручную)',
  };
}

export function validateFieldFormat(
  entityType: IntakeEntityType,
  fieldKey: string,
  value: string,
  required = false
): FormatValidationResult {
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) {
      return { status: 'error', normalizedValue: '', message: 'Обязательное поле не заполнено' };
    }
    return { status: 'empty', normalizedValue: '', message: 'Не заполнено' };
  }

  if (fieldKey === 'inn' || fieldKey === 'operatingOrgInn' || fieldKey === 'expertOrgInn') {
    return validateRussianInn(trimmed);
  }
  if (fieldKey === 'kpp') return validateRussianKpp(trimmed);
  if (fieldKey === 'ogrn') return validateRussianOgrn(trimmed);
  if (fieldKey === 'bik') return validateRussianBik(trimmed);
  if (fieldKey === 'settlementAccount' || fieldKey === 'correspondentAccount') {
    return validateBankAccount(trimmed);
  }
  if (
    fieldKey === 'conclusionDate' ||
    fieldKey === 'validUntil' ||
    fieldKey === 'regDate' ||
    fieldKey === 'docDate' ||
    fieldKey === 'commissioningDate'
  ) {
    return normalizeDateString(trimmed);
  }
  if (fieldKey === 'hazardClass') return normalizeHazardClass(trimmed);
  if (fieldKey === 'objectType') return normalizeExpertiseType(trimmed);
  if (entityType === 'hazard_object' && fieldKey === 'regNumber') {
    return validateOpoRegNumber(trimmed);
  }
  if (fieldKey === 'email') {
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
    return ok
      ? { status: 'valid', normalizedValue: trimmed, message: 'Email корректен' }
      : { status: 'warning', normalizedValue: trimmed, message: 'Проверьте формат e-mail' };
  }
  if (fieldKey === 'manufactureYear') {
    const yr = Number(trimmed);
    return /^\d{4}$/.test(trimmed) && yr >= 1900 && yr <= 2100
      ? { status: 'valid', normalizedValue: trimmed, message: 'Год корректен' }
      : { status: 'warning', normalizedValue: trimmed, message: 'Ожидается 4-значный год' };
  }
  if (fieldKey === 'version') {
    const v = Number(trimmed);
    return Number.isFinite(v) && v >= 1
      ? { status: 'valid', normalizedValue: String(Math.floor(v)), message: 'Версия корректна' }
      : { status: 'warning', normalizedValue: trimmed, message: 'Версия должна быть положительным числом' };
  }

  return { status: 'valid', normalizedValue: trimmed, message: 'Формат корректен' };
}

// ==================== УРОВЕНЬ 2: СОПОСТАВЛЕНИЕ И ДЕДУПЛИКАЦИЯ ====================

function normalizeOrgNameForCompare(name: string): string {
  return name
    .toLowerCase()
    .replace(/[«»"'().,]/g, ' ')
    .replace(/\b(ооо|ао|пао|зао|оао|ип|общество с ограниченной ответственностью|акционерное общество|публичное акционерное общество)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeIdentifier(val: string): string {
  return val
    .trim()
    .toUpperCase()
    .replace(/[\s]+/g, ' ');
}

export interface EntityMatchResult<T> {
  matched: T | null;
  matchType: 'exact_id' | 'composite' | 'candidate_only' | 'none';
  candidates: T[];
  reason: string;
}

export interface CrmSnapshotForMatching {
  organizations: Organization[];
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  documents: DocumentItem[];
  equipment: EquipmentItem[];
}

export interface IntakeMatchReport {
  documentDuplicate: DocumentItem | null;
  documentVersionCandidates: DocumentItem[];
  organization: EntityMatchResult<Organization>;
  hazardObject: EntityMatchResult<HazardObject>;
  expertise: EntityMatchResult<Expertise>;
  expertiseOrgMismatchWarning: string | null;
  equipmentMatches: Array<{
    equipmentIndex: number;
    match: EntityMatchResult<EquipmentItem>;
  }>;
}

export function matchOrganizationRecord(
  recognized: RecognizedDocumentPayload['organization'],
  hazardOrgInn: string,
  docOrgName: string,
  organizations: Organization[]
): EntityMatchResult<Organization> {
  const inn = recognized.inn.value.replace(/\s+/g, '').trim() || hazardOrgInn.replace(/\s+/g, '').trim();
  if (inn) {
    const exactByInn = organizations.find((o) => o.inn.replace(/\s+/g, '').trim() === inn);
    if (exactByInn) {
      return {
        matched: exactByInn,
        matchType: 'exact_id',
        candidates: [exactByInn],
        reason: `Совпадение по ИНН ${inn}`,
      };
    }
  }

  const ogrn = recognized.ogrn.value.replace(/\s+/g, '').trim();
  const candidates = new Map<string, Organization>();

  if (ogrn) {
    organizations
      .filter((o) => o.ogrn === ogrn || o.ogrnip === ogrn)
      .forEach((o) => candidates.set(o.id, o));
  }

  const nameQueries = Array.from(
    new Set(
      [
        recognized.fullName.value.trim(),
        recognized.shortName.value.trim(),
        docOrgName.trim(),
      ]
        .map(normalizeOrgNameForCompare)
        .filter((q) => q.length >= 3)
    )
  );

  if (nameQueries.length > 0) {
    organizations.forEach((o) => {
      const normName = normalizeOrgNameForCompare(o.name);
      const normShort = normalizeOrgNameForCompare(o.shortName || '');
      const isCandidate = nameQueries.some(
        (normQuery) =>
          (normName && (normName === normQuery || normName.includes(normQuery) || normQuery.includes(normName))) ||
          (normShort && (normShort === normQuery || normShort.includes(normQuery) || normQuery.includes(normShort)))
      );
      if (isCandidate) {
        candidates.set(o.id, o);
      }
    });
  }

  const list = Array.from(candidates.values());
  if (list.length > 0) {
    return {
      matched: null,
      matchType: 'candidate_only',
      candidates: list,
      reason: `Надёжный ИНН отсутствует или не найден; предложены возможные совпадения (${list.length})`,
    };
  }

  return {
    matched: null,
    matchType: 'none',
    candidates: [],
    reason: 'Совпадений среди организаций CRM не найдено (будет создана новая запись при подтверждении)',
  };
}

export function matchHazardObjectRecord(
  recognized: RecognizedDocumentPayload['hazardObject'],
  matchedOrgId: string | undefined,
  hazardObjects: HazardObject[]
): EntityMatchResult<HazardObject> {
  const reg = normalizeIdentifier(recognized.regNumber.value);
  if (reg) {
    const exact = hazardObjects.find(
      (o) => normalizeIdentifier(o.regNumber) === reg
    );
    if (exact) {
      return {
        matched: exact,
        matchType: 'exact_id',
        candidates: [exact],
        reason: `Совпадение ОПО по рег. № ${exact.regNumber}`,
      };
    }
  }

  const nameNorm = recognized.name.value.trim().toLowerCase();
  const addrNorm = recognized.address.value.trim().toLowerCase();
  const pool = matchedOrgId
    ? hazardObjects.filter((o) => o.organizationId === matchedOrgId)
    : hazardObjects;

  const candidates = pool.filter((o) => {
    const sameName = nameNorm.length >= 4 && o.name.toLowerCase().includes(nameNorm);
    const sameAddr = addrNorm.length >= 6 && o.address.toLowerCase().includes(addrNorm);
    return sameName || sameAddr;
  });

  if (candidates.length > 0) {
    return {
      matched: null,
      matchType: 'candidate_only',
      candidates,
      reason: `Надёжный рег. № ОПО отсутствует; найдены возможные ОПО (${candidates.length})`,
    };
  }

  return {
    matched: null,
    matchType: 'none',
    candidates: [],
    reason: 'ОПО не найден в CRM',
  };
}

export function matchExpertiseRecord(
  recognized: RecognizedDocumentPayload['expertise'],
  matchedOrgId: string | undefined,
  expertises: Expertise[]
): { match: EntityMatchResult<Expertise>; orgMismatchWarning: string | null } {
  const reg = normalizeIdentifier(recognized.regNumber.value);
  if (reg) {
    const exact = expertises.find(
      (e) => e.regNumber && normalizeIdentifier(e.regNumber) === reg
    );
    if (exact) {
      const orgMismatchWarning =
        matchedOrgId && exact.organizationId !== matchedOrgId
          ? `ВНИМАНИЕ: ЭПБ с рег. № ${exact.regNumber} в CRM закреплена за другой организацией!`
          : null;
      return {
        match: {
          matched: exact,
          matchType: 'exact_id',
          candidates: [exact],
          reason: `Совпадение ЭПБ по рег. № ${exact.regNumber}`,
        },
        orgMismatchWarning,
      };
    }
  }

  const conclusionNum = normalizeIdentifier(recognized.conclusionNumber.value);
  const dateNorm = normalizeDateString(recognized.conclusionDate.value).normalizedValue;

  if (conclusionNum && dateNorm) {
    const composite = expertises.find(
      (e) =>
        e.conclusionNumber &&
        normalizeIdentifier(e.conclusionNumber) === conclusionNum &&
        e.date === dateNorm &&
        (!matchedOrgId || e.organizationId === matchedOrgId)
    );
    if (composite) {
      return {
        match: {
          matched: composite,
          matchType: 'composite',
          candidates: [composite],
          reason: `Совпадение по комбинации (№ заключения ${composite.conclusionNumber} + дата ${composite.date})`,
        },
        orgMismatchWarning: null,
      };
    }
  }

  const candidates = expertises.filter((e) => {
    if (conclusionNum && e.conclusionNumber && normalizeIdentifier(e.conclusionNumber) === conclusionNum) {
      return true;
    }
    const objNorm = recognized.objectName.value.trim().toLowerCase();
    return Boolean(
      matchedOrgId &&
        e.organizationId === matchedOrgId &&
        objNorm.length >= 5 &&
        (e.name.toLowerCase().includes(objNorm) || (e.expertiseObject || '').toLowerCase().includes(objNorm))
    );
  });

  if (candidates.length > 0) {
    const mismatch = candidates.some((c) => matchedOrgId && c.organizationId !== matchedOrgId)
      ? 'Некоторые найденные кандидаты ЭПБ в CRM относятся к другой организации'
      : null;
    return {
      match: {
        matched: null,
        matchType: 'candidate_only',
        candidates,
        reason: `Возможные совпадения ЭПБ (${candidates.length}) — требуется подтверждение пользователя`,
      },
      orgMismatchWarning: mismatch,
    };
  }

  return {
    match: {
      matched: null,
      matchType: 'none',
      candidates: [],
      reason: 'Совпадающих заключений ЭПБ в CRM не обнаружено',
    },
    orgMismatchWarning: null,
  };
}

export function matchEquipmentRecord(
  eq: RecognizedEquipmentPayload,
  matchedOrgId: string | undefined,
  matchedOpoId: string | undefined,
  equipmentList: EquipmentItem[]
): EntityMatchResult<EquipmentItem> {
  const factoryNo = normalizeIdentifier(eq.factoryNumber.value);
  if (!factoryNo) {
    return {
      matched: null,
      matchType: 'none',
      candidates: [],
      reason: 'Заводской номер не распознан — автоматическое объединение запрещено',
    };
  }

  if (matchedOrgId) {
    const exact = equipmentList.find(
      (item) =>
        item.organizationId === matchedOrgId &&
        normalizeIdentifier(item.factoryNumber) === factoryNo &&
        (!matchedOpoId || !item.hazardObjectId || item.hazardObjectId === matchedOpoId)
    );
    if (exact) {
      return {
        matched: exact,
        matchType: 'exact_id',
        candidates: [exact],
        reason: `Совпадение оборудования по зав. № ${exact.factoryNumber} в контексте организации/ОПО`,
      };
    }
  }

  const candidates = equipmentList.filter(
    (item) => normalizeIdentifier(item.factoryNumber) === factoryNo
  );

  if (candidates.length > 0) {
    return {
      matched: null,
      matchType: 'candidate_only',
      candidates,
      reason: `Найдено оборудование с зав. № ${factoryNo}, но контекст организации/ОПО не подтверждён`,
    };
  }

  return {
    matched: null,
    matchType: 'none',
    candidates: [],
    reason: 'Новое оборудование (совпадений по заводскому номеру в ОПО не найдено)',
  };
}

export function matchRecognizedAgainstCrm(
  payload: RecognizedDocumentPayload,
  fileSha256: string,
  crm: CrmSnapshotForMatching,
  overrides?: {
    selectedOrgId?: string | null;
    selectedOpoId?: string | null;
    selectedExpertiseId?: string | null;
  }
): IntakeMatchReport {
  const documentDuplicate =
    crm.documents.find((d) => d.fileSha256 && d.fileSha256 === fileSha256) || null;

  const autoOrg = matchOrganizationRecord(
    payload.organization,
    payload.hazardObject.operatingOrgInn.value,
    payload.document.organizationName.value,
    crm.organizations
  );

  const overrideOrg =
    overrides?.selectedOrgId !== undefined
      ? overrides.selectedOrgId
        ? crm.organizations.find((o) => o.id === overrides.selectedOrgId) || null
        : null
      : autoOrg.matched;

  const organization: EntityMatchResult<Organization> =
    overrides?.selectedOrgId !== undefined
      ? {
          matched: overrideOrg,
          matchType: overrideOrg ? 'exact_id' : 'none',
          candidates: autoOrg.candidates,
          reason: overrideOrg ? `Выбрана организация: ${overrideOrg.name}` : 'Создание новой организации',
        }
      : autoOrg;

  const resolvedOrgId = organization.matched?.id;

  const autoOpo = matchHazardObjectRecord(payload.hazardObject, resolvedOrgId, crm.hazardObjects);
  const overrideOpo =
    overrides?.selectedOpoId !== undefined
      ? overrides.selectedOpoId
        ? crm.hazardObjects.find((o) => o.id === overrides.selectedOpoId) || null
        : null
      : autoOpo.matched;

  const hazardObject: EntityMatchResult<HazardObject> =
    overrides?.selectedOpoId !== undefined
      ? {
          matched: overrideOpo,
          matchType: overrideOpo ? 'exact_id' : 'none',
          candidates: autoOpo.candidates,
          reason: overrideOpo ? `Выбран ОПО: ${overrideOpo.name}` : 'Создание нового ОПО',
        }
      : autoOpo;

  const resolvedOpoId = hazardObject.matched?.id;

  const autoExpResult = matchExpertiseRecord(payload.expertise, resolvedOrgId, crm.expertises);
  const overrideExp =
    overrides?.selectedExpertiseId !== undefined
      ? overrides.selectedExpertiseId
        ? crm.expertises.find((e) => e.id === overrides.selectedExpertiseId) || null
        : null
      : autoExpResult.match.matched;

  const expertise: EntityMatchResult<Expertise> =
    overrides?.selectedExpertiseId !== undefined
      ? {
          matched: overrideExp,
          matchType: overrideExp ? 'exact_id' : 'none',
          candidates: autoExpResult.match.candidates,
          reason: overrideExp ? `Выбрана ЭПБ: ${overrideExp.name}` : 'Создание новой ЭПБ',
        }
      : autoExpResult.match;

  const expertiseOrgMismatchWarning =
    overrideExp && resolvedOrgId && overrideExp.organizationId !== resolvedOrgId
      ? `ВНИМАНИЕ: Выбранная ЭПБ «${overrideExp.name}» принадлежит другой организации в CRM!`
      : autoExpResult.orgMismatchWarning;

  const docNum = normalizeIdentifier(payload.document.docNumber.value);
  const docDate = normalizeDateString(payload.document.docDate.value).normalizedValue;
  const documentVersionCandidates = crm.documents.filter(
    (d) =>
      (!fileSha256 || d.fileSha256 !== fileSha256) &&
      resolvedOrgId &&
      d.organizationId === resolvedOrgId &&
      ((docNum && d.docNumber && normalizeIdentifier(d.docNumber) === docNum) ||
        (payload.document.docType.value &&
          d.docType.toLowerCase() === payload.document.docType.value.trim().toLowerCase() &&
          docDate &&
          d.date === docDate))
  );

  const equipmentMatches = (payload.equipment || []).map((eq, index) => ({
    equipmentIndex: index,
    match: matchEquipmentRecord(eq, resolvedOrgId, resolvedOpoId, crm.equipment),
  }));

  return {
    documentDuplicate,
    documentVersionCandidates,
    organization,
    hazardObject,
    expertise,
    expertiseOrgMismatchWarning,
    equipmentMatches,
  };
}

// ==================== СРАВНЕНИЕ СВЕДЕНИЙ МЕЖДУ ДОКУМЕНТАМИ В ПАКЕТЕ ====================

export interface BatchContradiction {
  id: string;
  entityType: IntakeEntityType;
  identifier: string;
  fieldKey: string;
  fieldLabel: string;
  values: Array<{
    fileId: string;
    fileName: string;
    value: string;
  }>;
  description: string;
}

export interface BatchDocumentEntry {
  id: string;
  fileName: string;
  recognized: RecognizedDocumentPayload;
}

export function detectBatchContradictions(items: BatchDocumentEntry[]): BatchContradiction[] {
  const contradictions: BatchContradiction[] = [];

  // 1. Organizations grouped by INN
  const orgGroups = new Map<string, BatchDocumentEntry[]>();
  items.forEach((item) => {
    const inn = item.recognized.organization.inn.value.replace(/\s+/g, '').trim();
    if (!inn) return;
    const list = orgGroups.get(inn) || [];
    list.push(item);
    orgGroups.set(inn, list);
  });

  const orgCompareFields: Array<{
    key: keyof RecognizedDocumentPayload['organization'];
    label: string;
  }> = [
    { key: 'fullName', label: 'Полное наименование' },
    { key: 'kpp', label: 'КПП' },
    { key: 'ogrn', label: 'ОГРН/ОГРНИП' },
    { key: 'director', label: 'Руководитель' },
    { key: 'legalAddress', label: 'Юридический адрес' },
  ];

  orgGroups.forEach((group, inn) => {
    if (group.length < 2) return;
    orgCompareFields.forEach(({ key, label }) => {
      const entries = group
        .map((g) => ({
          fileId: g.id,
          fileName: g.fileName,
          value: g.recognized.organization[key].value.trim(),
        }))
        .filter((e) => Boolean(e.value));
      const uniqueVals = new Set(entries.map((e) => e.value.toLowerCase()));
      if (uniqueVals.size > 1) {
        contradictions.push({
          id: `contr-org-${inn}-${key}`,
          entityType: 'organization',
          identifier: `ИНН ${inn}`,
          fieldKey: key,
          fieldLabel: label,
          values: entries,
          description: `Разные значения поля «${label}» для организации с ИНН ${inn} в загруженных документах`,
        });
      }
    });
  });

  // 2. OPO grouped by regNumber
  const opoGroups = new Map<string, BatchDocumentEntry[]>();
  items.forEach((item) => {
    const reg = normalizeIdentifier(item.recognized.hazardObject.regNumber.value);
    if (!reg) return;
    const list = opoGroups.get(reg) || [];
    list.push(item);
    opoGroups.set(reg, list);
  });

  opoGroups.forEach((group, reg) => {
    if (group.length < 2) return;
    (
      [
        { key: 'hazardClass', label: 'Класс опасности ОПО' },
        { key: 'address', label: 'Адрес ОПО' },
        { key: 'operatingOrgInn', label: 'ИНН эксплуатирующей организации' },
      ] as const
    ).forEach(({ key, label }) => {
      const entries = group
        .map((g) => ({
          fileId: g.id,
          fileName: g.fileName,
          value:
            key === 'hazardClass'
              ? normalizeHazardClass(g.recognized.hazardObject[key].value).normalizedValue
              : g.recognized.hazardObject[key].value.trim(),
        }))
        .filter((e) => Boolean(e.value));
      const uniqueVals = new Set(entries.map((e) => e.value.toLowerCase()));
      if (uniqueVals.size > 1) {
        contradictions.push({
          id: `contr-opo-${reg}-${key}`,
          entityType: 'hazard_object',
          identifier: `ОПО ${reg}`,
          fieldKey: key,
          fieldLabel: label,
          values: entries,
          description: `Противоречие по полю «${label}» для ОПО ${reg} между файлами пакета`,
        });
      }
    });
  });

  // 3. Expertise grouped by regNumber
  const expGroups = new Map<string, BatchDocumentEntry[]>();
  items.forEach((item) => {
    const reg = normalizeIdentifier(item.recognized.expertise.regNumber.value);
    if (!reg) return;
    const list = expGroups.get(reg) || [];
    list.push(item);
    expGroups.set(reg, list);
  });

  expGroups.forEach((group, reg) => {
    if (group.length < 2) return;
    (
      [
        { key: 'conclusionNumber', label: 'Номер заключения' },
        { key: 'conclusionDate', label: 'Дата заключения' },
        { key: 'verdict', label: 'Вывод заключения' },
      ] as const
    ).forEach(({ key, label }) => {
      const entries = group
        .map((g) => ({
          fileId: g.id,
          fileName: g.fileName,
          value:
            key === 'conclusionDate'
              ? normalizeDateString(g.recognized.expertise[key].value).normalizedValue
              : g.recognized.expertise[key].value.trim(),
        }))
        .filter((e) => Boolean(e.value));
      const uniqueVals = new Set(entries.map((e) => e.value.toLowerCase()));
      if (uniqueVals.size > 1) {
        contradictions.push({
          id: `contr-exp-${reg}-${key}`,
          entityType: 'expertise',
          identifier: `ЗЭПБ ${reg}`,
          fieldKey: key,
          fieldLabel: label,
          values: entries,
          description: `Противоречие по полю «${label}» для ЭПБ ${reg} между документами`,
        });
      }
    });
  });

  return contradictions;
}

// ==================== УРОВЕНЬ 3: ФОРМИРОВАНИЕ СВЕРКИ И ПОДТВЕРЖДЕНИЕ ====================

export type FieldConflictStatus =
  | 'new_entity'
  | 'fill_empty'
  | 'matches_crm'
  | 'conflict_with_crm'
  | 'empty';

export type FieldDecision = 'accepted' | 'edited' | 'rejected';

export interface IntakeFieldReviewItem {
  id: string;
  entityType: IntakeEntityType;
  entityIndex: number; // 0 for singular entities, 0..N for equipment
  fieldKey: string;
  fieldLabel: string;
  required?: boolean;
  sourceExcerpt: string;
  recognizedValue: string;
  currentValue: string;
  finalValue: string;
  level1Status: FormatValidationResult['status'];
  level1Message: string;
  conflictStatus: FieldConflictStatus;
  decision: FieldDecision;
}

function getCurrentOrgFieldValue(org: Organization | null, key: string): string {
  if (!org) return '';
  switch (key) {
    case 'fullName':
      return org.name || '';
    case 'shortName':
      return org.shortName || '';
    case 'inn':
      return org.inn || '';
    case 'kpp':
      return org.kpp || '';
    case 'ogrn':
      return org.ogrn || org.ogrnip || '';
    case 'legalAddress':
      return org.legalAddress || org.address || '';
    case 'actualAddress':
      return org.actualAddress || '';
    case 'director':
      return org.director || '';
    case 'directorPosition':
      return org.directorPosition || '';
    case 'phone':
      return org.phone || '';
    case 'email':
      return org.email || '';
    case 'contactPerson':
      return org.contactPerson || '';
    case 'bankName':
      return org.bankDetails?.bank || '';
    case 'bik':
      return org.bankDetails?.bik || '';
    case 'settlementAccount':
      return org.bankDetails?.settlementAccount || '';
    case 'correspondentAccount':
      return org.bankDetails?.correspondentAccount || '';
    default:
      return '';
  }
}

function getCurrentOpoFieldValue(opo: HazardObject | null, key: string): string {
  if (!opo) return '';
  switch (key) {
    case 'name':
      return opo.name || '';
    case 'regNumber':
      return opo.regNumber || '';
    case 'hazardClass':
      return opo.hazardClass || '';
    case 'address':
      return opo.address || '';
    case 'additionalCharacteristics':
      return opo.characterizingInfo?.compositionRows
        ?.map((r) => `${r.siteName}: ${r.substanceAndDevices}`.trim())
        .filter(Boolean)
        .join('; ') || '';
    default:
      return '';
  }
}

function getCurrentExpFieldValue(exp: Expertise | null, key: string): string {
  if (!exp) return '';
  switch (key) {
    case 'objectType':
      return exp.type || '';
    case 'objectName':
      return exp.expertiseObject || exp.objectCategory || '';
    case 'conclusionTitle':
      return exp.name || '';
    case 'conclusionNumber':
      return exp.conclusionNumber || '';
    case 'conclusionDate':
      return exp.date || '';
    case 'validUntil':
      return exp.endDate || '';
    case 'expertOrgInn':
      return exp.expertOrgInn || '';
    case 'experts':
      return exp.expertNames?.join(', ') || exp.expertName || '';
    case 'regNumber':
      return exp.regNumber || '';
    case 'regDate':
      return exp.regDate || '';
    case 'verdict':
      return exp.verdict || '';
    default:
      return '';
  }
}

function getCurrentEquipmentFieldValue(eq: EquipmentItem | null, key: string): string {
  if (!eq) return '';
  switch (key) {
    case 'name':
      return eq.name || '';
    case 'equipmentType':
      return eq.equipmentType || '';
    case 'brandModel':
      return eq.brandModel || '';
    case 'factoryNumber':
      return eq.factoryNumber || '';
    case 'regNumber':
      return eq.regNumber || '';
    case 'manufactureYear':
      return eq.manufactureYear || '';
    case 'commissioningDate':
      return eq.commissioningDate || '';
    case 'passportCharacteristics':
      return eq.passportCharacteristics || '';
    default:
      return '';
  }
}

function buildReviewField(params: {
  entityType: IntakeEntityType;
  entityIndex?: number;
  fieldKey: string;
  fieldLabel: string;
  required?: boolean;
  recognized: RecognizedField | undefined;
  currentValue: string;
  hasExistingRecord: boolean;
}): IntakeFieldReviewItem {
  const entityIndex = params.entityIndex ?? 0;
  const rawVal = params.recognized?.value?.trim() || '';
  const excerpt = params.recognized?.sourceExcerpt?.trim() || '';
  const l1 = validateFieldFormat(params.entityType, params.fieldKey, rawVal, params.required);
  const normalizedRec = l1.normalizedValue || rawVal;
  const current = params.currentValue.trim();

  let conflictStatus: FieldConflictStatus = 'empty';
  let decision: FieldDecision = 'rejected';
  let finalValue = current;

  if (!normalizedRec) {
    conflictStatus = 'empty';
    decision = 'rejected';
    finalValue = current;
  } else if (!params.hasExistingRecord) {
    conflictStatus = 'new_entity';
    decision = l1.status === 'error' ? 'rejected' : 'accepted';
    finalValue = normalizedRec;
  } else if (!current) {
    conflictStatus = 'fill_empty';
    decision = l1.status === 'error' ? 'rejected' : 'accepted';
    finalValue = normalizedRec;
  } else if (current.toLowerCase() === normalizedRec.toLowerCase()) {
    conflictStatus = 'matches_crm';
    decision = 'accepted';
    finalValue = current;
  } else {
    // SAFETY INVARIANT: Existing CRM data differs -> do NOT overwrite automatically!
    conflictStatus = 'conflict_with_crm';
    decision = 'rejected';
    finalValue = current;
  }

  return {
    id: `${params.entityType}-${entityIndex}-${params.fieldKey}`,
    entityType: params.entityType,
    entityIndex,
    fieldKey: params.fieldKey,
    fieldLabel: params.fieldLabel,
    required: params.required,
    sourceExcerpt: excerpt,
    recognizedValue: normalizedRec,
    currentValue: current,
    finalValue,
    level1Status: l1.status,
    level1Message: l1.message,
    conflictStatus,
    decision,
  };
}

export function hasEntityPayloadData(fields: Record<string, RecognizedField>): boolean {
  return Object.values(fields).some((f) => Boolean(f?.value?.trim()));
}

export function buildIntakeReviewItems(
  payload: RecognizedDocumentPayload,
  matchReport: IntakeMatchReport
): IntakeFieldReviewItem[] {
  const items: IntakeFieldReviewItem[] = [];

  // 1. Organization
  if (hasEntityPayloadData(payload.organization) || matchReport.organization.matched) {
    const matchedOrg = matchReport.organization.matched;
    const orgFields: Array<{ key: keyof RecognizedDocumentPayload['organization']; label: string; required?: boolean }> = [
      { key: 'fullName', label: 'Полное наименование', required: true },
      { key: 'shortName', label: 'Сокращённое наименование' },
      { key: 'inn', label: 'ИНН', required: true },
      { key: 'kpp', label: 'КПП' },
      { key: 'ogrn', label: 'ОГРН / ОГРНИП' },
      { key: 'legalAddress', label: 'Юридический адрес' },
      { key: 'actualAddress', label: 'Фактический адрес' },
      { key: 'director', label: 'Руководитель' },
      { key: 'directorPosition', label: 'Должность руководителя' },
      { key: 'phone', label: 'Телефон' },
      { key: 'email', label: 'Email' },
      { key: 'contactPerson', label: 'Контактное лицо' },
      { key: 'bankName', label: 'Банк' },
      { key: 'bik', label: 'БИК' },
      { key: 'settlementAccount', label: 'Расчётный счёт' },
      { key: 'correspondentAccount', label: 'Корреспондентский счёт' },
    ];
    orgFields.forEach(({ key, label, required }) => {
      items.push(
        buildReviewField({
          entityType: 'organization',
          fieldKey: key,
          fieldLabel: label,
          required,
          recognized: payload.organization[key],
          currentValue: getCurrentOrgFieldValue(matchedOrg, key),
          hasExistingRecord: Boolean(matchedOrg),
        })
      );
    });
  }

  // 2. Hazard Object (ОПО)
  if (hasEntityPayloadData(payload.hazardObject) || matchReport.hazardObject.matched) {
    const matchedOpo = matchReport.hazardObject.matched;
    const opoFields: Array<{ key: keyof RecognizedDocumentPayload['hazardObject']; label: string; required?: boolean }> = [
      { key: 'name', label: 'Наименование ОПО', required: true },
      { key: 'regNumber', label: 'Регистрационный номер ОПО' },
      { key: 'hazardClass', label: 'Класс опасности ОПО' },
      { key: 'address', label: 'Адрес ОПО' },
      { key: 'operatingOrgName', label: 'Эксплуатирующая организация' },
      { key: 'operatingOrgInn', label: 'ИНН эксплуатирующей организации' },
      { key: 'additionalCharacteristics', label: 'Дополнительные характеристики ОПО' },
    ];
    opoFields.forEach(({ key, label, required }) => {
      items.push(
        buildReviewField({
          entityType: 'hazard_object',
          fieldKey: key,
          fieldLabel: label,
          required,
          recognized: payload.hazardObject[key],
          currentValue: getCurrentOpoFieldValue(matchedOpo, key),
          hasExistingRecord: Boolean(matchedOpo),
        })
      );
    });
  }

  // 3. Expertise (ЭПБ)
  if (hasEntityPayloadData(payload.expertise) || matchReport.expertise.matched) {
    const matchedExp = matchReport.expertise.matched;
    const expFields: Array<{ key: keyof RecognizedDocumentPayload['expertise']; label: string; required?: boolean }> = [
      { key: 'objectType', label: 'Тип объекта экспертизы' },
      { key: 'objectName', label: 'Наименование объекта экспертизы' },
      { key: 'conclusionTitle', label: 'Наименование заключения', required: true },
      { key: 'conclusionNumber', label: 'Номер заключения' },
      { key: 'conclusionDate', label: 'Дата заключения' },
      { key: 'validUntil', label: 'Срок действия ЭПБ' },
      { key: 'expertOrgName', label: 'Экспертная организация' },
      { key: 'expertOrgInn', label: 'ИНН экспертной организации' },
      { key: 'experts', label: 'Сведения об экспертах' },
      { key: 'regNumber', label: 'Регистрационный номер ЭПБ' },
      { key: 'regDate', label: 'Дата внесения в реестр' },
      { key: 'verdict', label: 'Вывод заключения' },
    ];
    expFields.forEach(({ key, label, required }) => {
      items.push(
        buildReviewField({
          entityType: 'expertise',
          fieldKey: key,
          fieldLabel: label,
          required,
          recognized: payload.expertise[key],
          currentValue: getCurrentExpFieldValue(matchedExp, key),
          hasExistingRecord: Boolean(matchedExp),
        })
      );
    });
  }

  // 4. Document metadata
  const docFields: Array<{ key: keyof RecognizedDocumentPayload['document']; label: string; required?: boolean }> = [
    { key: 'docType', label: 'Вид документа', required: true },
    { key: 'title', label: 'Название документа' },
    { key: 'docNumber', label: 'Номер документа' },
    { key: 'docDate', label: 'Дата документа' },
    { key: 'validUntil', label: 'Срок действия документа' },
    { key: 'version', label: 'Версия документа' },
    { key: 'taskOrProjectHint', label: 'Принадлежность к задаче/проекту' },
  ];
  docFields.forEach(({ key, label, required }) => {
    items.push(
      buildReviewField({
        entityType: 'document',
        fieldKey: key,
        fieldLabel: label,
        required,
        recognized: payload.document[key],
        currentValue: '',
        hasExistingRecord: false,
      })
    );
  });

  // 5. Equipment items
  (payload.equipment || []).forEach((eq, idx) => {
    const matchedEq = matchReport.equipmentMatches.find((m) => m.equipmentIndex === idx)?.match.matched || null;
    const eqFields: Array<{ key: keyof RecognizedEquipmentPayload; label: string; required?: boolean }> = [
      { key: 'name', label: 'Наименование оборудования', required: true },
      { key: 'equipmentType', label: 'Тип / вид ТУ' },
      { key: 'brandModel', label: 'Марка / модель' },
      { key: 'factoryNumber', label: 'Заводской номер', required: true },
      { key: 'regNumber', label: 'Учётный / рег. номер' },
      { key: 'manufactureYear', label: 'Год изготовления' },
      { key: 'commissioningDate', label: 'Дата ввода в эксплуатацию' },
      { key: 'passportCharacteristics', label: 'Паспортные характеристики' },
      { key: 'exploitationHistoryNote', label: 'Запись истории эксплуатации' },
    ];
    eqFields.forEach(({ key, label, required }) => {
      items.push(
        buildReviewField({
          entityType: 'equipment',
          entityIndex: idx,
          fieldKey: key,
          fieldLabel: label,
          required,
          recognized: eq[key],
          currentValue: getCurrentEquipmentFieldValue(matchedEq, key),
          hasExistingRecord: Boolean(matchedEq),
        })
      );
    });
  });

  return items;
}

export function getResolvedReviewValue(item: IntakeFieldReviewItem): string {
  if (item.decision === 'rejected') {
    return item.currentValue;
  }
  return item.finalValue.trim();
}

export interface ApplyConfirmedIntakeDeps {
  saveOrganization: (org: Partial<Organization> & { name: string; inn: string }) => Organization;
  saveHazardObject: (opo: Partial<HazardObject> & { organizationId: string; name: string }) => HazardObject;
  saveExpertise: (exp: Partial<Expertise> & { organizationId: string; name: string }) => Expertise;
  saveDocument: (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }) => DocumentItem;
  saveEquipment: (eq: Partial<EquipmentItem> & { organizationId: string; name: string; factoryNumber: string }) => EquipmentItem;
  saveIntakeRecord: (record: Omit<IntakeAuditRecord, 'id' | 'confirmedAt'>) => IntakeAuditRecord;
}

export interface ApplyConfirmedIntakeInput {
  fileName: string;
  fileFormat: string;
  fileSize: number;
  fileType: string;
  fileSha256: string;
  fileDataUrl?: string;
  detectedDocKind: string;
  reviewItems: IntakeFieldReviewItem[];
  matchedOrg: Organization | null;
  matchedOpo: HazardObject | null;
  matchedExpertise: Expertise | null;
  matchedEquipmentByIndex: Record<number, EquipmentItem | null>;
  saveFlags: {
    organization: boolean;
    hazardObject: boolean;
    expertise: boolean;
    document: boolean;
    equipmentIndexes: number[];
  };
  targetTaskId?: string;
  targetProjectId?: string;
  currentUserId: string;
  currentUserName: string;
  existingDuplicateDocument?: DocumentItem | null;
}

export interface ApplyConfirmedIntakeResult {
  savedOrganization?: Organization;
  savedHazardObject?: HazardObject;
  savedExpertise?: Expertise;
  savedDocument?: DocumentItem;
  savedEquipment: EquipmentItem[];
  auditRecord: IntakeAuditRecord;
  corrections: IntakeCorrectionEntry[];
}

export function applyConfirmedIntake(
  input: ApplyConfirmedIntakeInput,
  deps: ApplyConfirmedIntakeDeps
): ApplyConfirmedIntakeResult {
  const byKey = (entityType: IntakeEntityType, fieldKey: string, entityIndex = 0) =>
    input.reviewItems.find(
      (r) => r.entityType === entityType && r.entityIndex === entityIndex && r.fieldKey === fieldKey
    );

  const val = (entityType: IntakeEntityType, fieldKey: string, entityIndex = 0): string => {
    const item = byKey(entityType, fieldKey, entityIndex);
    return item ? getResolvedReviewValue(item) : '';
  };

  let savedOrganization: Organization | undefined = input.matchedOrg || undefined;
  let savedHazardObject: HazardObject | undefined = input.matchedOpo || undefined;
  let savedExpertise: Expertise | undefined = input.matchedExpertise || undefined;
  const savedEquipment: EquipmentItem[] = [];
  let savedDocument: DocumentItem | undefined;

  // 1. Organization
  if (input.saveFlags.organization) {
    const orgName = val('organization', 'fullName') || input.matchedOrg?.name || '';
    const orgInn = val('organization', 'inn') || input.matchedOrg?.inn || '';
    if (orgName && orgInn) {
      const bank = val('organization', 'bankName');
      const bik = val('organization', 'bik');
      const rs = val('organization', 'settlementAccount');
      const ks = val('organization', 'correspondentAccount');
      const hasBank = Boolean(bank || bik || rs || ks || input.matchedOrg?.bankDetails);

      savedOrganization = deps.saveOrganization({
        ...(input.matchedOrg || {}),
        id: input.matchedOrg?.id,
        name: orgName,
        shortName: val('organization', 'shortName') || input.matchedOrg?.shortName,
        inn: orgInn,
        kpp: val('organization', 'kpp') || input.matchedOrg?.kpp,
        ogrn:
          orgInn.length === 10
            ? val('organization', 'ogrn') || input.matchedOrg?.ogrn
            : input.matchedOrg?.ogrn,
        ogrnip:
          orgInn.length === 12
            ? val('organization', 'ogrn') || input.matchedOrg?.ogrnip
            : input.matchedOrg?.ogrnip,
        orgType: orgInn.length === 12 ? 'individual_entrepreneur' : input.matchedOrg?.orgType || 'legal_entity',
        legalAddress: val('organization', 'legalAddress') || input.matchedOrg?.legalAddress,
        actualAddress: val('organization', 'actualAddress') || input.matchedOrg?.actualAddress,
        address:
          val('organization', 'legalAddress') ||
          val('organization', 'actualAddress') ||
          input.matchedOrg?.address,
        director: val('organization', 'director') || input.matchedOrg?.director,
        directorPosition: val('organization', 'directorPosition') || input.matchedOrg?.directorPosition,
        phone: val('organization', 'phone') || input.matchedOrg?.phone || '',
        email: val('organization', 'email') || input.matchedOrg?.email || '',
        contactPerson: val('organization', 'contactPerson') || input.matchedOrg?.contactPerson,
        bankDetails: hasBank
          ? {
              bank: bank || input.matchedOrg?.bankDetails?.bank || '',
              bik: bik || input.matchedOrg?.bankDetails?.bik || '',
              settlementAccount: rs || input.matchedOrg?.bankDetails?.settlementAccount || '',
              correspondentAccount: ks || input.matchedOrg?.bankDetails?.correspondentAccount || '',
            }
          : undefined,
      });
    }
  }

  // 2. Hazard Object (requires resolved organizationId)
  if (input.saveFlags.hazardObject && savedOrganization) {
    const opoName = val('hazard_object', 'name') || input.matchedOpo?.name || '';
    if (opoName) {
      const hClassNorm = normalizeHazardClass(val('hazard_object', 'hazardClass'));
      const hazardClass: HazardClass =
        hClassNorm.status === 'valid'
          ? (hClassNorm.normalizedValue as HazardClass)
          : input.matchedOpo?.hazardClass || 'III';

      savedHazardObject = deps.saveHazardObject({
        ...(input.matchedOpo || {}),
        id: input.matchedOpo?.id,
        organizationId: savedOrganization.id,
        name: opoName,
        regNumber: val('hazard_object', 'regNumber') || input.matchedOpo?.regNumber || '',
        address: val('hazard_object', 'address') || input.matchedOpo?.address || '',
        hazardClass,
      });
    }
  }

  // 3. Expertise
  if (input.saveFlags.expertise && savedOrganization) {
    const expName =
      val('expertise', 'conclusionTitle') ||
      val('expertise', 'objectName') ||
      input.matchedExpertise?.name ||
      '';
    if (expName) {
      const typeNorm = normalizeExpertiseType(val('expertise', 'objectType'));
      const expType: ExpertiseType =
        typeNorm.status === 'valid' && ['ТУ', 'ЗС', 'ТП', 'ДК', 'ДЛ'].includes(typeNorm.normalizedValue)
          ? (typeNorm.normalizedValue as ExpertiseType)
          : input.matchedExpertise?.type || 'ТУ';

      const conclusionDate = val('expertise', 'conclusionDate') || input.matchedExpertise?.date || new Date().toISOString().split('T')[0];
      const validUntil = val('expertise', 'validUntil') || input.matchedExpertise?.endDate || '';
      const expertsStr = val('expertise', 'experts');
      const expertNames = expertsStr
        ? expertsStr.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)
        : input.matchedExpertise?.expertNames;

      savedExpertise = deps.saveExpertise({
        ...(input.matchedExpertise || {}),
        id: input.matchedExpertise?.id,
        organizationId: savedOrganization.id,
        hazardObjectId: savedHazardObject?.id || input.matchedExpertise?.hazardObjectId,
        name: expName,
        type: expType,
        expertiseObject: val('expertise', 'objectName') || input.matchedExpertise?.expertiseObject,
        conclusionNumber: val('expertise', 'conclusionNumber') || input.matchedExpertise?.conclusionNumber,
        date: conclusionDate,
        endDate: validUntil || input.matchedExpertise?.endDate,
        expertOrgInn: val('expertise', 'expertOrgInn') || input.matchedExpertise?.expertOrgInn,
        expertName: expertNames?.[0] || input.matchedExpertise?.expertName || input.currentUserName,
        expertNames,
        regNumber: val('expertise', 'regNumber') || input.matchedExpertise?.regNumber,
        regDate: val('expertise', 'regDate') || input.matchedExpertise?.regDate,
        verdict: val('expertise', 'verdict') || input.matchedExpertise?.verdict,
        status:
          val('expertise', 'regNumber')
            ? 'registered'
            : input.matchedExpertise?.status || 'approved',
      });
    }
  }

  // 4. Equipment items
  for (const eqIndex of input.saveFlags.equipmentIndexes) {
    if (!savedOrganization) break;
    const matchedEq = input.matchedEquipmentByIndex[eqIndex] || null;
    const eqName = val('equipment', 'name', eqIndex) || matchedEq?.name || '';
    const factoryNumber = val('equipment', 'factoryNumber', eqIndex) || matchedEq?.factoryNumber || '';
    if (!eqName || !factoryNumber) continue;

    const historyNote = val('equipment', 'exploitationHistoryNote', eqIndex);
    const nextHistory = [...(matchedEq?.history || [])];
    if (historyNote) {
      nextHistory.unshift({
        id: `eqh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: val('document', 'docDate') || new Date().toISOString().split('T')[0],
        eventType: 'intake',
        description: historyNote,
        documentNumber: val('document', 'docNumber') || val('expertise', 'conclusionNumber') || undefined,
        recordedBy: input.currentUserName,
      });
    }

    const eqSaved = deps.saveEquipment({
      ...(matchedEq || {}),
      id: matchedEq?.id,
      organizationId: savedOrganization.id,
      hazardObjectId: savedHazardObject?.id || matchedEq?.hazardObjectId,
      name: eqName,
      equipmentType: val('equipment', 'equipmentType', eqIndex) || matchedEq?.equipmentType,
      brandModel: val('equipment', 'brandModel', eqIndex) || matchedEq?.brandModel,
      factoryNumber,
      regNumber: val('equipment', 'regNumber', eqIndex) || matchedEq?.regNumber,
      manufactureYear: val('equipment', 'manufactureYear', eqIndex) || matchedEq?.manufactureYear,
      commissioningDate: val('equipment', 'commissioningDate', eqIndex) || matchedEq?.commissioningDate,
      passportCharacteristics:
        val('equipment', 'passportCharacteristics', eqIndex) || matchedEq?.passportCharacteristics,
      history: nextHistory,
    });
    savedEquipment.push(eqSaved);
  }

  // Build correction entries for Level 3 history
  const corrections: IntakeCorrectionEntry[] = input.reviewItems
    .filter((item) => item.recognizedValue || item.currentValue !== item.finalValue)
    .map((item) => ({
      entityType: item.entityType,
      entityId:
        item.entityType === 'organization'
          ? savedOrganization?.id
          : item.entityType === 'hazard_object'
          ? savedHazardObject?.id
          : item.entityType === 'expertise'
          ? savedExpertise?.id
          : item.entityType === 'equipment'
          ? savedEquipment[item.entityIndex]?.id
          : undefined,
      fieldKey: item.fieldKey,
      fieldLabel: item.fieldLabel,
      sourceExcerpt: item.sourceExcerpt || undefined,
      recognizedValue: item.recognizedValue,
      previousCrmValue: item.currentValue,
      finalValue: item.decision === 'rejected' ? item.currentValue : item.finalValue,
      decision: item.decision,
    }));

  const auditRecord = deps.saveIntakeRecord({
    fileName: input.fileName,
    fileFormat: input.fileFormat,
    fileSha256: input.fileSha256,
    detectedDocKind: input.detectedDocKind,
    targetOrganizationId: savedOrganization?.id,
    targetHazardObjectId: savedHazardObject?.id,
    targetExpertiseId: savedExpertise?.id,
    targetTaskId: input.targetTaskId || undefined,
    targetProjectId: input.targetProjectId || undefined,
    confirmedByUserId: input.currentUserId,
    confirmedByName: input.currentUserName,
    corrections,
  });

  // 5. Save source document into archive (unless exact SHA-256 duplicate already archived & user didn't force new record)
  if (input.saveFlags.document && savedOrganization && !input.existingDuplicateDocument) {
    const docType = val('document', 'docType') || input.detectedDocKind || 'Входящий документ';
    const docTitle = val('document', 'title') || input.fileName;
    const docNumber = val('document', 'docNumber') || undefined;
    const docDate = val('document', 'docDate') || new Date().toISOString().split('T')[0];
    const validUntil =
      val('document', 'validUntil') ||
      new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const parsedVersion = Number(val('document', 'version'));
    const version = Number.isFinite(parsedVersion) && parsedVersion >= 1 ? Math.floor(parsedVersion) : 1;

    savedDocument = deps.saveDocument({
      organizationId: savedOrganization.id,
      hazardObjectId: savedHazardObject?.id,
      docType,
      title: docTitle,
      docNumber,
      fileName: input.fileName,
      fileSize: input.fileSize,
      fileType: input.fileType,
      fileDataUrl: input.fileDataUrl,
      fileSha256: input.fileSha256,
      date: docDate,
      term: 5,
      endDate: validUntil,
      version,
      sourceTaskId: input.targetTaskId || undefined,
      projectId: input.targetProjectId || undefined,
      intakeRecordId: auditRecord.id,
    });
  } else if (input.existingDuplicateDocument) {
    savedDocument = input.existingDuplicateDocument;
  }

  return {
    savedOrganization,
    savedHazardObject,
    savedExpertise,
    savedDocument,
    savedEquipment,
    auditRecord,
    corrections,
  };
}
