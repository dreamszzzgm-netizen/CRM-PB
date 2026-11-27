import * as XLSX from 'xlsx';
import { ZepbRegistryRecord } from '../types';

export type ZepbFieldKey =
  | 'regNumber'
  | 'regDate'
  | 'erulNumber'
  | 'applicant'
  | 'applicantInnIp'
  | 'applicantInnOrg'
  | 'termUntil'
  | 'zepbName'
  | 'expertiseObject'
  | 'expertOrgName'
  | 'expertOrgInn'
  | 'conclusionVerdict'
  | 'conclusionNumber'
  | 'signingDate'
  | 'exclusionDate'
  | 'registryStatus'
  | 'tempNumber'
  | 'tempNumberDate';

export type ZepbRegistryInput = {
  regNumber: string;
  regDate: string;
  erulNumber: string;
  applicant: string;
  applicantInnIp: string;
  applicantInnOrg: string;
  termUntil: string;
  zepbName: string;
  expertiseObject: string;
  expertOrgName: string;
  expertOrgInn: string;
  conclusionVerdict: string;
  conclusionNumber: string;
  signingDate: string;
  exclusionDate: string;
  registryStatus?: string;
  tempNumber?: string;
  tempNumberDate?: string;
};

export interface ZepbColumnDef {
  colLetter: string;
  key: ZepbFieldKey;
  header: string;
  aliases?: string[];
  isDate?: boolean;
  isInn?: boolean;
}

// 15 колонок A–O в точном порядке выгрузки «выписка ЭПБ.xlsx» (лист «Реестр»)
export const ZEPB_COLUMNS: readonly ZepbColumnDef[] = [
  {
    colLetter: 'A',
    key: 'regNumber',
    header: 'Рег. номер',
    aliases: ['регистрационный №', 'регистрационный номер', 'рег. №'],
  },
  {
    colLetter: 'B',
    key: 'regDate',
    header: 'Дата регистрации',
    isDate: true,
  },
  {
    colLetter: 'C',
    key: 'erulNumber',
    header: 'Номер ЕРУЛ',
  },
  {
    colLetter: 'D',
    key: 'applicant',
    header: 'Заявитель',
    aliases: ['наименование заявителя'],
  },
  {
    colLetter: 'E',
    key: 'applicantInnIp',
    header: 'ИНН заявителя-ИП',
    isInn: true,
  },
  {
    colLetter: 'F',
    key: 'applicantInnOrg',
    header: 'ИНН заявителя-организации',
    aliases: ['инн заявителя'],
    isInn: true,
  },
  {
    colLetter: 'G',
    key: 'termUntil',
    header: 'Срок до',
    aliases: ['срок дальнейшей безопасной эксплуатации'],
    isDate: true,
  },
  {
    colLetter: 'H',
    key: 'zepbName',
    header: 'Наименование ЗЭПБ',
  },
  {
    colLetter: 'I',
    key: 'expertiseObject',
    header: 'Объект экспертизы',
  },
  {
    colLetter: 'J',
    key: 'expertOrgName',
    header: 'Наименование экспертной организации',
  },
  {
    colLetter: 'K',
    key: 'expertOrgInn',
    header: 'ИНН экспертной организации',
    isInn: true,
  },
  {
    colLetter: 'L',
    key: 'conclusionVerdict',
    header: 'Вывод заключения',
  },
  {
    colLetter: 'M',
    key: 'conclusionNumber',
    header: '№ заключения от экспертной организации',
    aliases: ['номер заключения от экспертной организации'],
  },
  {
    colLetter: 'N',
    key: 'signingDate',
    header: 'Дата подписания ЗЭПБ',
    isDate: true,
  },
  {
    colLetter: 'O',
    key: 'exclusionDate',
    header: 'Дата исключения из реестра',
    isDate: true,
  },
] as const;

// Дополнительные колонки из расширенного реестра (скриншот таблицы ЭПБ)
export const ZEPB_EXTRA_COLUMNS: readonly ZepbColumnDef[] = [
  {
    colLetter: '+',
    key: 'registryStatus',
    header: 'Статус',
  },
  {
    colLetter: '+',
    key: 'tempNumber',
    header: 'Временный №',
    aliases: ['временный номер'],
  },
  {
    colLetter: '+',
    key: 'tempNumberDate',
    header: 'Дата присвоения ВР №',
    aliases: ['дата присвоения временного номера', 'дата присвоения вр. №'],
    isDate: true,
  },
] as const;

export const ZEPB_ALL_COLUMNS: readonly ZepbColumnDef[] = [
  ...ZEPB_COLUMNS,
  ...ZEPB_EXTRA_COLUMNS,
];

export const ZEPB_SENTINEL_UNLIMITED_DATE = '9999-01-01';

export type ZepbPreviewRowStatus =
  | 'new'
  | 'update'
  | 'duplicate_existing'
  | 'duplicate_in_file'
  | 'error';

export interface ZepbParsedRow {
  rowIndex: number; // 1-based Excel row number (e.g. 4..37)
  data: ZepbRegistryInput;
  status: ZepbPreviewRowStatus;
  reason?: string;
}

export interface ZepbParseResult {
  sheetName: string;
  headerRowNumber: number;
  titleRowText: string;
  warnings: string[];
  rows: ZepbParsedRow[];
  counts: {
    total: number;
    new: number;
    update: number;
    duplicates: number;
    errors: number;
  };
}

function normalizeHeader(value: string): string {
  return value
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pad2(num: number): string {
  return num < 10 ? `0${num}` : String(num);
}

function formatDateYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

function readCellRawText(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.t === 'z') return '';
  if (cell.t === 's') {
    return cleanText(cell.v);
  }
  if (typeof cell.w === 'string' && cell.w.trim() !== '') {
    return cleanText(cell.w);
  }
  return cleanText(cell.v);
}

function readInnCell(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.t === 'z') return '';
  // Приоритет: строковое значение или отформатированный текст cell.w, чтобы не потерять ведущие нули (например 0716010024)
  if (cell.t === 's') {
    return cleanText(cell.v);
  }
  if (typeof cell.w === 'string' && cell.w.trim() !== '') {
    return cleanText(cell.w);
  }
  return cleanText(cell.v);
}

function readDateCell(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.t === 'z') return '';

  // Проверка строкового или отображаемого значения на sentinel 9999-01-01 / 01.01.9999
  const textCandidate = cleanText(cell.t === 's' ? cell.v : cell.w ?? cell.v);
  if (!textCandidate) return '';

  if (
    textCandidate.startsWith('9999-01-01') ||
    textCandidate === '01.01.9999' ||
    textCandidate === '1/1/9999'
  ) {
    return ZEPB_SENTINEL_UNLIMITED_DATE;
  }

  // Excel serial date
  if (cell.t === 'n' && typeof cell.v === 'number') {
    const isLikelyDate =
      (cell.z && XLSX.SSF.is_date(String(cell.z))) ||
      (cell.v > 20000 && cell.v < 3000000);
    if (isLikelyDate) {
      if (Math.round(cell.v) === 2958101 || Math.round(cell.v) === 2958465) {
        return ZEPB_SENTINEL_UNLIMITED_DATE;
      }
      const parsed = XLSX.SSF.parse_date_code(cell.v);
      if (parsed && parsed.y >= 1900) {
        if (parsed.y >= 9999) return ZEPB_SENTINEL_UNLIMITED_DATE;
        return formatDateYmd(parsed.y, parsed.m, parsed.d);
      }
    }
  }

  // ISO YYYY-MM-DD (or YYYY-MM-DDTHH:mm:ss)
  const isoMatch = textCandidate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // RU DD.MM.YYYY
  const ruMatch = textCandidate.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (ruMatch) {
    const day = Number(ruMatch[1]);
    const month = Number(ruMatch[2]);
    const year = Number(ruMatch[3]);
    if (year === 9999 && month === 1 && day === 1) {
      return ZEPB_SENTINEL_UNLIMITED_DATE;
    }
    return formatDateYmd(year, month, day);
  }

  return textCandidate;
}

export function isZepbUnlimitedDate(dateStr?: string): boolean {
  return cleanText(dateStr) === ZEPB_SENTINEL_UNLIMITED_DATE;
}

export function formatZepbDate(dateStr?: string): string {
  const val = cleanText(dateStr);
  if (!val) return '—';
  if (val === ZEPB_SENTINEL_UNLIMITED_DATE) return 'Бессрочно (9999-01-01)';
  const isoMatch = val.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const d = new Date(val);
  if (!isNaN(d.getTime())) {
    return d.toLocaleDateString('ru-RU');
  }
  return val;
}

function areZepbInputsEqual(a: ZepbRegistryInput, b: ZepbRegistryRecord): boolean {
  return ZEPB_ALL_COLUMNS.every((col) => cleanText(a[col.key]) === cleanText(b[col.key]));
}

export function parseZepbWorkbook(
  buffer: ArrayBuffer,
  existingRecords: ZepbRegistryRecord[]
): ZepbParseResult {
  const workbook = XLSX.read(buffer, {
    type: 'array',
    cellNF: true,
    cellText: true,
    cellDates: false,
  });

  const warnings: string[] = [];
  const preferredSheetName =
    workbook.SheetNames.find((name) => normalizeHeader(name) === 'реестр') ||
    workbook.SheetNames[0];

  if (!preferredSheetName) {
    throw new Error('В файле Excel не найдено ни одного листа.');
  }

  if (normalizeHeader(preferredSheetName) !== 'реестр') {
    warnings.push(
      `Лист «Реестр» не найден — прочитан первый лист «${preferredSheetName}».`
    );
  }

  const sheet = workbook.Sheets[preferredSheetName];
  const ref = sheet['!ref'];
  if (!ref) {
    throw new Error(`Лист «${preferredSheetName}» пуст.`);
  }

  const range = XLSX.utils.decode_range(ref);
  const getCell = (r: number, c: number): XLSX.CellObject | undefined => {
    const addr = XLSX.utils.encode_cell({ r, c });
    return sheet[addr];
  };

  // Все допустимые заголовки (основная выписка 23.11 + расширенная таблица ЭПБ)
  const expectedHeadersNormalized = ZEPB_ALL_COLUMNS.flatMap((c) => [
    normalizeHeader(c.header),
    ...(c.aliases || []).map(normalizeHeader),
  ]);
  const candidateRowIndices = [2, 0, 1, 3, 4].filter((r) => r <= range.e.r);

  let headerRowIdx = 2;
  let bestMatchCount = -1;

  for (const rIdx of candidateRowIndices) {
    let matches = 0;
    for (let c = 0; c <= Math.min(range.e.c, 25); c++) {
      const txt = normalizeHeader(readCellRawText(getCell(rIdx, c)));
      if (txt && expectedHeadersNormalized.includes(txt)) {
        matches++;
      }
    }
    if (matches > bestMatchCount) {
      bestMatchCount = matches;
      headerRowIdx = rIdx;
    }
    if (matches >= 12) break;
  }

  if (bestMatchCount < 5) {
    throw new Error(
      'Не удалось распознать шапку выписки ЗЭПБ (ожидаются 15 колонок A–O на строке 3 листа «Реестр» или таблица реестра ЭПБ).'
    );
  }

  const titleRowText = headerRowIdx > 0 ? readCellRawText(getCell(0, 0)) : '';

  // Маппинг колонок по заголовку (с поддержкой алиасов) и позиционным fallback только для классической раскладки A–O
  const colIndexByKey = new Map<ZepbFieldKey, number>();
  const headerTextsByCol = new Map<number, string>();

  for (let c = 0; c <= Math.min(range.e.c, 25); c++) {
    const rawHeader = readCellRawText(getCell(headerRowIdx, c));
    if (rawHeader) {
      headerTextsByCol.set(c, normalizeHeader(rawHeader));
    }
  }

  let matchedByHeaderCount = 0;
  let hasGenericApplicantInnHeader = false;

  ZEPB_ALL_COLUMNS.forEach((colDef) => {
    const candidates = [
      normalizeHeader(colDef.header),
      ...(colDef.aliases || []).map(normalizeHeader),
    ];
    let foundCol: number | undefined;
    for (const [cIdx, normTxt] of headerTextsByCol.entries()) {
      if (candidates.includes(normTxt)) {
        foundCol = cIdx;
        if (colDef.key === 'applicantInnOrg' && normTxt === 'инн заявителя') {
          hasGenericApplicantInnHeader = true;
        }
        break;
      }
    }
    if (foundCol !== undefined) {
      colIndexByKey.set(colDef.key, foundCol);
      matchedByHeaderCount++;
    }
  });

  // Позиционный fallback A-O применяем только если это классическая выгрузка со строкой шапки №3
  if (headerRowIdx === 2 && matchedByHeaderCount < 15) {
    ZEPB_COLUMNS.forEach((colDef, idx) => {
      if (!colIndexByKey.has(colDef.key) && idx <= range.e.c) {
        colIndexByKey.set(colDef.key, idx);
        warnings.push(
          `Колонка ${colDef.colLetter} («${colDef.header}») не совпала по названию — использована позиция ${colDef.colLetter}.`
        );
      }
    });
  }

  const existingByReg = new Map<string, ZepbRegistryRecord>();
  existingRecords.forEach((rec) => {
    const key = cleanText(rec.regNumber);
    if (key) existingByReg.set(key, rec);
  });

  const seenRegInFile = new Set<string>();
  const parsedRows: ZepbParsedRow[] = [];

  for (let r = headerRowIdx + 1; r <= range.e.r; r++) {
    const data: ZepbRegistryInput = {
      regNumber: '',
      regDate: '',
      erulNumber: '',
      applicant: '',
      applicantInnIp: '',
      applicantInnOrg: '',
      termUntil: '',
      zepbName: '',
      expertiseObject: '',
      expertOrgName: '',
      expertOrgInn: '',
      conclusionVerdict: '',
      conclusionNumber: '',
      signingDate: '',
      exclusionDate: '',
      registryStatus: '',
      tempNumber: '',
      tempNumberDate: '',
    };

    let hasAnyValue = false;

    for (const colDef of ZEPB_ALL_COLUMNS) {
      const cIdx = colIndexByKey.get(colDef.key);
      if (cIdx === undefined) continue;
      const cell = getCell(r, cIdx);
      let val = '';
      if (colDef.isDate) {
        val = readDateCell(cell);
      } else if (colDef.isInn) {
        val = readInnCell(cell);
      } else {
        val = readCellRawText(cell);
      }
      if (val) hasAnyValue = true;
      data[colDef.key] = val;
    }

    // Если в файле единый столбец «ИНН заявителя» и значение 12 знаков — отнесём к ИП
    if (hasGenericApplicantInnHeader && data.applicantInnOrg && !data.applicantInnIp) {
      if (/^\d{12}$/.test(data.applicantInnOrg)) {
        data.applicantInnIp = data.applicantInnOrg;
        data.applicantInnOrg = '';
      }
    }

    if (!hasAnyValue) {
      continue;
    }

    const regKey = data.regNumber || data.tempNumber || '';
    let status: ZepbPreviewRowStatus;
    let reason: string | undefined;

    if (!data.regNumber) {
      status = 'error';
      reason = 'Не заполнен обязательный «Рег. номер» / «Регистрационный №»';
    } else if (seenRegInFile.has(regKey)) {
      status = 'duplicate_in_file';
      reason = `Повтор Рег. номера «${regKey}» внутри файла`;
    } else {
      seenRegInFile.add(regKey);
      const existing = existingByReg.get(regKey);
      if (!existing) {
        status = 'new';
      } else if (areZepbInputsEqual(data, existing)) {
        status = 'duplicate_existing';
        reason = 'Запись с таким Рег. номером уже загружена без изменений';
      } else {
        status = 'update';
        reason = 'Обновление полей существующей записи (ручная привязка сохранится)';
      }
    }

    parsedRows.push({
      rowIndex: r + 1,
      data,
      status,
      reason,
    });
  }

  const counts = {
    total: parsedRows.length,
    new: parsedRows.filter((row) => row.status === 'new').length,
    update: parsedRows.filter((row) => row.status === 'update').length,
    duplicates: parsedRows.filter(
      (row) => row.status === 'duplicate_in_file' || row.status === 'duplicate_existing'
    ).length,
    errors: parsedRows.filter((row) => row.status === 'error').length,
  };

  return {
    sheetName: preferredSheetName,
    headerRowNumber: headerRowIdx + 1,
    titleRowText,
    warnings,
    rows: parsedRows,
    counts,
  };
}

// Синтетическая тестовая фикстура (без реальных ИНН и реальных наименований клиентов)
export function downloadSyntheticZepbSampleXLS() {
  const sheetRows: (string | null)[][] = [
    ['Реестр заключений экспертизы промышленной безопасности'],
    [],
    ZEPB_COLUMNS.map((c) => c.header),
    [
      '00-ТУ-10001-2026',
      '2026-03-10',
      'ЕРУЛ-2026-000101',
      'ООО «СинтезПромСервис» (образец)',
      '',
      '7708123456',
      '2031-03-10',
      'Заключение ЭПБ технического устройства №1 (синтетический пример)',
      'Резервуар вертикальный стальной РВС-3000 (тестовый объект)',
      'ООО «ЭкспертЦентр-Тест»',
      '0012345678',
      'Соответствует требованиям промышленной безопасности',
      '  ЗЭПБ-2026/001 ',
      '2026-02-28',
      '',
    ],
    [
      '00-ЗС-10002-2026',
      '2026-04-15',
      'ЕРУЛ-2026-000102',
      'АО «ПромРесурс-Тест» (образец)',
      '',
      '7812987654',
      '9999-01-01',
      'Заключение ЭПБ строительных конструкций корпуса (синтетический пример)',
      'Здание производственного корпуса №2 (тестовый объект)',
      'АО «ПромЭкспертиза-Демо»',
      '0700112233',
      'Соответствует требованиям промышленной безопасности',
      'ЗЭПБ-2026/002',
      '2026-04-02',
      '',
    ],
    [
      '00-ТУ-10003-2025',
      '2025-06-20',
      'ЕРУЛ-2025-000845',
      'ИП Тестов Андрей Петрович (образец)',
      '770100220033',
      '',
      '2029-06-20',
      'Заключение ЭПБ котельного оборудования (синтетический пример)',
      'Паровой котёл технологической котельной',
      '',
      '0500445566',
      'Не соответствует требованиям промышленной безопасности',
      'ЗЭПБ-2025/094',
      '2025-06-05',
      '2026-01-12',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(sheetRows);

  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:O6');
  const textCols = new Set([0, 2, 4, 5, 10, 12]);
  for (let r = 3; r <= range.e.r; r++) {
    for (const c of textCols) {
      const addr = XLSX.utils.encode_cell({ r, c });
      if (ws[addr]) {
        ws[addr].t = 's';
        ws[addr].z = '@';
      }
    }
  }

  ws['!cols'] = ZEPB_COLUMNS.map((c) => ({
    wch: Math.max(c.header.length + 4, 18),
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Реестр');
  XLSX.writeFile(wb, 'выписка_ЭПБ_образец_синтетический.xlsx');
}
