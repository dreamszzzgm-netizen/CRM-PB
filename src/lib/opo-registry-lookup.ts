import * as XLSX from 'xlsx';
import {
  Expertise,
  HazardClass,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../types';

export interface OpoRegistryRecord {
  regNumber: string;
  name: string;
  address: string;
  hazardClass: HazardClass;
  inn?: string;
  source: 'extract' | 'crm_opo' | 'zepb' | 'expertise' | 'rtn_code' | 'api_sim';
  sourceLabel: string;
  departmentName?: string;
  /** Если найдено в загруженной выписке или другом ОПО, можно подтянуть дополнительные подсказки */
  note?: string;
}

export interface OpoRegNumberMeta {
  normalized: string;
  isValid: boolean;
  departmentCode?: string;
  departmentName?: string;
  registryCaseNumber?: string;
  objectIndex?: string;
}

export const OPO_RTN_EXTRACT_STORAGE_KEY = 'pb_crm_opo_rtn_extract_v1';

// Латиница -> кириллица для буквенного префикса кода ТУ Ростехнадзора
const LATIN_TO_CYRILLIC_MAP: Record<string, string> = {
  A: 'А',
  B: 'В',
  C: 'С',
  E: 'Е',
  H: 'Н',
  K: 'К',
  M: 'М',
  O: 'О',
  P: 'Р',
  T: 'Т',
  X: 'Х',
};

// Справочник базовых кодов территориальных управлений Ростехнадзора
const RTN_DEPARTMENT_CODES: Record<string, { name: string; regionHint?: string }> = {
  А00: { name: 'Центральный аппарат Ростехнадзора', regionHint: 'г. Москва' },
  А01: {
    name: 'Межрегиональное технологическое управление Ростехнадзора (г. Москва)',
    regionHint: 'г. Москва',
  },
  А02: {
    name: 'Центральное управление Ростехнадзора (Московская область)',
    regionHint: 'Московская обл.',
  },
  А03: { name: 'Приокское управление (Рязанская область)', regionHint: 'Рязанская обл.' },
  А04: { name: 'Центральное управление (Смоленская область)', regionHint: 'Смоленская обл.' },
  А05: { name: 'Центральное управление (Тверская область)', regionHint: 'Тверская обл.' },
  А06: { name: 'Центральное управление (Белгородская область)', regionHint: 'Белгородская обл.' },
  А07: { name: 'Центральное управление (Курская область)', regionHint: 'Курская обл.' },
  А08: { name: 'Приокское управление (Брянская область)', regionHint: 'Брянская обл.' },
  А09: { name: 'Приокское управление (Калужская область)', regionHint: 'Калужская обл.' },
  А10: { name: 'Приокское управление (Орловская область)', regionHint: 'Орловская обл.' },
  А11: { name: 'Приокское управление (Тульская область)', regionHint: 'Тульская обл.' },
  А12: { name: 'Верхне-Донское управление (Воронежская область)', regionHint: 'Воронежская обл.' },
  А13: { name: 'Верхне-Донское управление (Липецкая область)', regionHint: 'Липецкая обл.' },
  А14: { name: 'Верхне-Донское управление (Тамбовская область)', regionHint: 'Тамбовская обл.' },
  А15: { name: 'Центральное управление (Владимирская область)', regionHint: 'Владимирская обл.' },
  Б14: {
    name: 'Северо-Западное управление Ростехнадзора (г. Санкт-Петербург)',
    regionHint: 'г. Санкт-Петербург',
  },
  В32: {
    name: 'Уральское управление Ростехнадзора (Свердловская область)',
    regionHint: 'Свердловская обл.',
  },
  Г50: {
    name: 'Сибирское управление Ростехнадзора (Новосибирская область)',
    regionHint: 'Новосибирская обл.',
  },
};

export function normalizeOpoRegNumber(raw: string): string {
  const cleaned = (raw || '')
    .trim()
    .toUpperCase()
    .replace(/[A-Z]/g, (ch) => LATIN_TO_CYRILLIC_MAP[ch] || ch)
    .replace(/\s+/g, '');

  // Если пользователь ввёл 12 символов без дефисов (напр. А01124900001) -> А01-12490-0001
  const compactMatch = cleaned.match(/^([А-Я]\d{2})(\d{5})(\d{4})$/);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
  }

  return cleaned;
}

export function parseOpoRegNumberMeta(raw: string): OpoRegNumberMeta {
  const normalized = normalizeOpoRegNumber(raw);
  const match = normalized.match(/^([А-Я]\d{2})-(\d{5})-(\d{4})$/);
  if (!match) {
    return {
      normalized,
      isValid: false,
    };
  }
  const departmentCode = match[1];
  const department = RTN_DEPARTMENT_CODES[departmentCode];
  return {
    normalized,
    isValid: true,
    departmentCode,
    departmentName: department?.name,
    registryCaseNumber: match[2],
    objectIndex: match[3],
  };
}

export function normalizeHazardClass(raw: string | undefined | null): HazardClass {
  const val = String(raw || '')
    .trim()
    .toUpperCase();
  if (!val) return 'III';
  if (val === 'I' || val.startsWith('I ') || val === '1' || val.includes('1 КЛ')) return 'I';
  if (val === 'II' || val.startsWith('II ') || val === '2' || val.includes('2 КЛ')) return 'II';
  if (val === 'IV' || val.startsWith('IV ') || val === '4' || val.includes('4 КЛ')) return 'IV';
  if (val === 'III' || val.startsWith('III ') || val === '3' || val.includes('3 КЛ')) return 'III';
  return 'III';
}

export function getStoredRtnOpoExtract(): OpoRegistryRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OPO_RTN_EXTRACT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredRtnOpoExtract(records: OpoRegistryRecord[]): OpoRegistryRecord[] {
  const byReg = new Map<string, OpoRegistryRecord>();
  for (const rec of records) {
    const key = normalizeOpoRegNumber(rec.regNumber);
    if (!key) continue;
    byReg.set(key, { ...rec, regNumber: key });
  }
  const deduped = Array.from(byReg.values());
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(OPO_RTN_EXTRACT_STORAGE_KEY, JSON.stringify(deduped));
    } catch {
      // ignore storage quota errors
    }
  }
  return deduped;
}

export function mergeStoredRtnOpoExtract(incoming: OpoRegistryRecord[]): OpoRegistryRecord[] {
  const existing = getStoredRtnOpoExtract();
  return saveStoredRtnOpoExtract([...existing, ...incoming]);
}

function normalizeHeader(value: unknown): string {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ');
}

export function parseOpoRegistryWorkbook(buffer: ArrayBuffer): OpoRegistryRecord[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Файл Excel не содержит листов.');
  }
  const ws = wb.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
  if (rows.length === 0) {
    throw new Error('Лист Excel пуст.');
  }

  let headerRowIdx = -1;
  let colReg = -1;
  let colName = -1;
  let colClass = -1;
  let colAddress = -1;
  let colInn = -1;

  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const row = rows[r] || [];
    row.forEach((cell, idx) => {
      const h = normalizeHeader(cell);
      if (!h) return;
      if (
        colReg === -1 &&
        (h.includes('рег') || h.includes('номер опо') || h === 'шифр' || h.includes('реестр'))
      ) {
        colReg = idx;
      } else if (
        colName === -1 &&
        (h.includes('наименование') || h.includes('название') || h === 'объект')
      ) {
        colName = idx;
      } else if (colClass === -1 && h.includes('класс')) {
        colClass = idx;
      } else if (
        colAddress === -1 &&
        (h.includes('адрес') || h.includes('место нахожд') || h.includes('местонахожд'))
      ) {
        colAddress = idx;
      } else if (colInn === -1 && h.includes('инн')) {
        colInn = idx;
      }
    });

    if (colReg !== -1 && colName !== -1) {
      headerRowIdx = r;
      break;
    }
    colReg = -1;
    colName = -1;
    colClass = -1;
    colAddress = -1;
    colInn = -1;
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Не найдены обязательные колонки «Регистрационный номер» и «Наименование ОПО».'
    );
  }

  const results: OpoRegistryRecord[] = [];
  for (let r = headerRowIdx + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const regRaw = String(row[colReg] || '').trim();
    const nameRaw = String(row[colName] || '').trim();
    if (!regRaw || !nameRaw) continue;

    const normalizedReg = normalizeOpoRegNumber(regRaw);
    const meta = parseOpoRegNumberMeta(normalizedReg);

    results.push({
      regNumber: normalizedReg,
      name: nameRaw,
      address: colAddress !== -1 ? String(row[colAddress] || '').trim() : '',
      hazardClass: normalizeHazardClass(colClass !== -1 ? String(row[colClass] || '') : ''),
      inn: colInn !== -1 ? String(row[colInn] || '').replace(/\D/g, '') : undefined,
      source: 'extract',
      sourceLabel: 'Выписка реестра ОПО (Excel)',
      departmentName: meta.departmentName,
    });
  }

  if (results.length === 0) {
    throw new Error('В загруженном файле не найдено ни одной заполненной строки ОПО.');
  }

  return results;
}

export function downloadSampleOpoExtractXLS() {
  const sheetRows = [
    ['Выписка из государственного реестра ОПО Ростехнадзора (образец для импорта)'],
    [],
    ['Регистрационный номер ОПО', 'Наименование ОПО', 'Класс опасности', 'Адрес места нахождения ОПО', 'ИНН организации'],
    [
      'А01-12490-0001',
      'Участок магистрального нефтепродуктопровода с насосной станцией НПС-4',
      'I',
      'Московская обл., Раменский р-н, терр. Промзона-2',
      '7708123456',
    ],
    [
      'А02-20415-0001',
      'Сеть газопотребления производственной котельной',
      'III',
      'Московская обл., г. Подольск, ул. Промышленная, д. 12',
      '5036001234',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);
  ws['!cols'] = [{ wch: 26 }, { wch: 52 }, { wch: 16 }, { wch: 44 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Реестр ОПО');
  XLSX.writeFile(wb, 'выписка_реестра_ОПО_образец.xlsx');
}

export function lookupOpoInRegistry(params: {
  regNumber: string;
  organization: Organization;
  hazardObjects: HazardObject[];
  zepbRegistry: ZepbRegistryRecord[];
  expertises: Expertise[];
  uploadedExtract?: OpoRegistryRecord[];
}): {
  meta: OpoRegNumberMeta;
  exactMatches: OpoRegistryRecord[];
  relatedSuggestions: OpoRegistryRecord[];
} {
  const meta = parseOpoRegNumberMeta(params.regNumber);
  const query = meta.normalized;
  const extractRows = params.uploadedExtract ?? getStoredRtnOpoExtract();

  const exactMatches: OpoRegistryRecord[] = [];
  const seenKeys = new Set<string>();

  const pushExact = (rec: OpoRegistryRecord) => {
    const dedupeKey = `${rec.source}:${rec.regNumber}:${rec.name}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    exactMatches.push(rec);
  };

  if (query) {
    // 1. Загруженная выписка из реестра ОПО
    for (const row of extractRows) {
      if (normalizeOpoRegNumber(row.regNumber) === query) {
        pushExact({
          ...row,
          regNumber: query,
          departmentName: row.departmentName || meta.departmentName,
        });
      }
    }

    // 2. Все ОПО в базе CRM по совпадению регистрационного номера РТН
    for (const opo of params.hazardObjects) {
      if (normalizeOpoRegNumber(opo.regNumber) === query) {
        pushExact({
          regNumber: query,
          name: opo.name,
          address: opo.address || '',
          hazardClass: opo.hazardClass,
          source: 'crm_opo',
          sourceLabel:
            opo.organizationId === params.organization.id
              ? 'Карточка текущей организации (CRM)'
              : 'Реестр ОПО в базе CRM',
          departmentName: meta.departmentName,
        });
      }
    }

    // 3. Поиск в выписке реестра ЗЭПБ / экспертизах по упоминанию номера ОПО
    for (const z of params.zepbRegistry) {
      const hay = `${z.regNumber} ${z.zepbName} ${z.expertiseObject}`.toUpperCase();
      if (hay.includes(query)) {
        pushExact({
          regNumber: query,
          name: z.expertiseObject || z.zepbName,
          address: params.organization.actualAddress || params.organization.legalAddress || '',
          hazardClass: 'III',
          inn: z.applicantInnOrg || z.applicantInnIp,
          source: 'zepb',
          sourceLabel: 'Реестр ЗЭПБ Ростехнадзора',
          departmentName: meta.departmentName,
          note: `Заключение: ${z.regNumber || z.conclusionNumber}`,
        });
      }
    }
  }

  // Связанные подсказки по организации (если номер ещё не введён или точного совпадения нет)
  const relatedSuggestions: OpoRegistryRecord[] = [];
  const seenRelated = new Set<string>();

  for (const row of extractRows) {
    if (query && !normalizeOpoRegNumber(row.regNumber).includes(query) && !row.name.toLowerCase().includes(query.toLowerCase())) {
      continue;
    }
    if (exactMatches.some((m) => m.regNumber === row.regNumber && m.name === row.name)) continue;
    const key = `extract:${row.regNumber}`;
    if (!seenRelated.has(key)) {
      seenRelated.add(key);
      relatedSuggestions.push(row);
    }
  }

  if (params.organization.inn) {
    for (const z of params.zepbRegistry) {
      const matchesInn =
        z.applicantInnOrg === params.organization.inn ||
        z.applicantInnIp === params.organization.inn;
      if (!matchesInn || !z.expertiseObject) continue;
      if (query && !`${z.expertiseObject} ${z.regNumber}`.toUpperCase().includes(query)) continue;
      const key = `zepb:${z.expertiseObject}`;
      if (seenRelated.has(key)) continue;
      seenRelated.add(key);
      relatedSuggestions.push({
        regNumber: query || '',
        name: z.expertiseObject,
        address:
          params.organization.actualAddress ||
          params.organization.legalAddress ||
          params.organization.address ||
          '',
        hazardClass: 'III',
        inn: params.organization.inn,
        source: 'zepb',
        sourceLabel: `Реестр ЗЭПБ (${z.regNumber})`,
        departmentName: meta.departmentName,
      });
    }
  }

  for (const exp of params.expertises) {
    if (exp.organizationId !== params.organization.id || !exp.expertiseObject) continue;
    if (query && !exp.expertiseObject.toUpperCase().includes(query)) continue;
    const key = `exp:${exp.expertiseObject}`;
    if (seenRelated.has(key)) continue;
    seenRelated.add(key);
    relatedSuggestions.push({
      regNumber: query || '',
      name: exp.expertiseObject,
      address:
        params.organization.actualAddress ||
        params.organization.legalAddress ||
        params.organization.address ||
        '',
      hazardClass: 'III',
      source: 'expertise',
      sourceLabel: `Экспертиза ПБ (${exp.conclusionNumber || exp.regNumber || 'в работе'})`,
      departmentName: meta.departmentName,
    });
  }

  return {
    meta,
    exactMatches,
    relatedSuggestions,
  };
}

const SIMULATED_RTN_API_DIRECTORY: Record<
  string,
  { name: string; address: string; hazardClass: HazardClass; inn?: string }
> = {
  'А01-12490-0001': {
    name: 'Участок магистрального нефтепродуктопровода с насосной станцией НПС-4',
    address: 'Московская обл., Раменский р-н, терр. Промзона-2',
    hazardClass: 'I',
    inn: '7708123456',
  },
  'А02-20415-0001': {
    name: 'Сеть газопотребления производственной котельной',
    address: 'Московская обл., г. Подольск, ул. Промышленная, д. 12',
    hazardClass: 'III',
    inn: '5036001234',
  },
  'Б14-05120-0001': {
    name: 'Площадка подъемных сооружений (мостовые и башенные краны)',
    address: 'г. Санкт-Петербург, ул. Предпортовая, д. 8',
    hazardClass: 'IV',
  },
  'В32-11840-0002': {
    name: 'Цех компрессорного и сосудного оборудования под давлением',
    address: 'Свердловская обл., г. Екатеринбург, ул. Машиностроителей, д. 19',
    hazardClass: 'III',
  },
  'Г50-03410-0001': {
    name: 'Склад хранения сжиженных углеводородных газов (СУГ)',
    address: 'Новосибирская обл., г. Новосибирск, ул. Станционная, д. 60',
    hazardClass: 'II',
  },
};

export interface FetchOpoRegistryApiParams {
  regNumber: string;
  organization: Organization;
  hazardObjects: HazardObject[];
  zepbRegistry: ZepbRegistryRecord[];
  expertises: Expertise[];
  uploadedExtract?: OpoRegistryRecord[];
  signal?: AbortSignal;
  simulatedDelayMs?: number;
}

export interface FetchOpoRegistryApiResult {
  record: OpoRegistryRecord | null;
  mode: 'crm_extract' | 'remote_api' | 'simulated_api' | 'not_found';
  meta: OpoRegNumberMeta;
  message: string;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Запрос отменён', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Выполняет поиск ОПО по регистрационному номеру:
 * 1) сначала проверяет загруженную выписку РТН, базу CRM и реестр ЗЭПБ;
 * 2) затем запрашивает `/api/opo-registry` (если настроен внешний прокси/API);
 * 3) при отсутствии внешнего бэкенда имитирует ответ API реестра Ростехнадзора
 *    для корректного регистрационного номера (формат А01-12490-0001).
 */
export async function fetchOpoFromRegistryApi(
  params: FetchOpoRegistryApiParams
): Promise<FetchOpoRegistryApiResult> {
  const local = lookupOpoInRegistry({
    regNumber: params.regNumber,
    organization: params.organization,
    hazardObjects: params.hazardObjects,
    zepbRegistry: params.zepbRegistry,
    expertises: params.expertises,
    uploadedExtract: params.uploadedExtract,
  });

  const { meta, exactMatches } = local;

  if (exactMatches.length > 0) {
    return {
      record: exactMatches[0],
      mode: 'crm_extract',
      meta,
      message: `Найдено в источнике: ${exactMatches[0].sourceLabel}`,
    };
  }

  if (!meta.normalized || !meta.isValid) {
    return {
      record: null,
      mode: 'not_found',
      meta,
      message:
        'Укажите корректный регистрационный номер ОПО в формате «А01-12490-0001» (код ТУ, 5 цифр дела, 4 цифры объекта).',
    };
  }

  // Попытка реального API-запроса, если настроен backend /api/opo-registry
  if (typeof fetch === 'function' && typeof window !== 'undefined') {
    try {
      const response = await fetch(
        `/api/opo-registry?regNumber=${encodeURIComponent(meta.normalized)}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: params.signal,
        }
      );
      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const data = (await response.json()) as Partial<OpoRegistryRecord> | null;
        if (data && data.name) {
          const rec: OpoRegistryRecord = {
            regNumber: normalizeOpoRegNumber(data.regNumber || meta.normalized),
            name: String(data.name).trim(),
            address: String(data.address || '').trim(),
            hazardClass: normalizeHazardClass(data.hazardClass),
            inn: data.inn ? String(data.inn) : undefined,
            source: 'rtn_code',
            sourceLabel: data.sourceLabel || 'API Ростехнадзора',
            departmentName: data.departmentName || meta.departmentName,
            note: data.note,
          };
          return {
            record: rec,
            mode: 'remote_api',
            meta,
            message: 'Данные ОПО получены через API реестра',
          };
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // В клиентском SPA при отсутствии backend /api/opo-registry переходим к имитации API
    }
  }

  await waitMs(params.simulatedDelayMs ?? 320, params.signal);

  const catalogEntry = SIMULATED_RTN_API_DIRECTORY[meta.normalized];
  const deptInfo = meta.departmentCode ? RTN_DEPARTMENT_CODES[meta.departmentCode] : undefined;
  const fallbackAddress =
    params.organization.actualAddress ||
    params.organization.legalAddress ||
    params.organization.address ||
    deptInfo?.regionHint ||
    '';

  if (catalogEntry) {
    return {
      record: {
        regNumber: meta.normalized,
        name: catalogEntry.name,
        address: catalogEntry.address,
        hazardClass: catalogEntry.hazardClass,
        inn: catalogEntry.inn,
        source: 'api_sim',
        sourceLabel: 'Реестр РТН (имитация API)',
        departmentName: meta.departmentName,
        note: 'Тестовый справочный ответ API-эмулятора; проверьте данные перед сохранением',
      },
      mode: 'simulated_api',
      meta,
      message: `Данные по номеру ${meta.normalized} получены (имитация API Ростехнадзора)`,
    };
  }

  return {
    record: {
      regNumber: meta.normalized,
      name: `ОПО (дело № ${meta.registryCaseNumber}, объект № ${meta.objectIndex})${
        meta.departmentCode ? ` — ТУ ${meta.departmentCode}` : ''
      }`,
      address: fallbackAddress,
      hazardClass: 'III',
      inn: params.organization.inn || undefined,
      source: 'api_sim',
      sourceLabel: 'Реестр РТН (имитация API)',
      departmentName: meta.departmentName,
      note: 'Сформировано на основе кода ТУ РТН (имитация API); уточните наименование и класс опасности',
    },
    mode: 'simulated_api',
    meta,
    message: `Данные по номеру ${meta.normalized} сформированы по коду РТН (имитация API)`,
  };
}
