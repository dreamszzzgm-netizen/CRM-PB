import type { RecognizedDocumentPayload, RecognizedField } from './document-intake.ts';
import { validateRussianInn, validateRussianOgrn } from './document-intake.ts';

/**
 * Детерминированное (без внешних сервисов) извлечение реквизитов из plain-текста документа.
 * Используется для DOCX, XLSX/XLS, PDF с текстовым слоем и результата локального OCR.
 *
 * Принципы:
 *  - ничего не домысливать: поле заполняется только если значение найдено в тексте;
 *  - каждое значение сопровождается sourceExcerpt — строкой-источником;
 *  - приоритет у значений, найденных по явной метке («ИНН», «Юридический адрес» и т.п.);
 *  - fallback по контрольной сумме применяется только когда метки нет.
 */

const MAX_VALUE_LENGTH = 300;
const MAX_EXCERPT_LENGTH = 220;

const emptyField = (): RecognizedField => ({ value: '', sourceExcerpt: '' });

const field = (value: string, excerpt: string): RecognizedField => ({
  value: value.trim().slice(0, MAX_VALUE_LENGTH),
  sourceExcerpt: excerpt.trim().slice(0, MAX_EXCERPT_LENGTH),
});

export function normalizePlainText(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/\u200b/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

const DOC_KIND_RULES: Array<{ kind: string; patterns: RegExp[] }> = [
  {
    kind: 'Сведения, характеризующие ОПО',
    patterns: [/сведения[,\s]+характеризующ/i],
  },
  {
    kind: 'Заключение ЭПБ',
    patterns: [
      /заключени[ея]\s+экспертизы\s+промышленной\s+безопасности/i,
      /заключени[ея]\s+экспертизы/i,
    ],
  },
  {
    kind: 'Свидетельство о регистрации ОПО',
    patterns: [/свидетельств[оа]\s+о\s+регистрации/i],
  },
  {
    kind: 'Выписка из ЕГРЮЛ',
    patterns: [/выписка\s+из\s+егрюл/i, /единого\s+государственного\s+реестра\s+юридических\s+лиц/i],
  },
  {
    kind: 'Паспорт оборудования',
    patterns: [/паспорт\s+(?:оборудования|технического\s+устройства|сосуда|трубопровода)/i],
  },
  {
    kind: 'Карта партнёра',
    patterns: [/карта\s+партн[её]ра/i],
  },
  {
    kind: 'Договор',
    patterns: [/^\s*договор\s*(?:№|поставки|оказания|подряда|возмездного)/im],
  },
  {
    kind: 'Устав',
    patterns: [/^\s*устав\s/i],
  },
];

export function detectDocumentKind(text: string): string {
  for (const rule of DOC_KIND_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) return rule.kind;
  }
  return 'Документ';
}

function excerptFor(text: string, index: number, matchLength: number): string {
  const lineStart = text.lastIndexOf('\n', Math.max(0, index - 1)) + 1;
  const lineEndRaw = text.indexOf('\n', index + matchLength);
  const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
  const line = text.slice(lineStart, lineEnd).trim();
  return line.length > 0 ? line : text.slice(index, index + matchLength).trim();
}

/** Значение после текстовой метки: остаток строки, иначе следующая содержательная строка. */
function valueAfterLabel(
  lines: string[],
  label: RegExp,
  options: { lookahead?: number; validator?: (value: string) => boolean } = {}
): RecognizedField {
  const lookahead = options.lookahead ?? 2;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const match = label.exec(line);
    if (!match) continue;

    const rest = line.slice((match.index ?? 0) + match[0].length).replace(/^[\s:№\-–—.,]+/, '').trim();
    const candidates = [rest];
    for (let k = 1; k <= lookahead && i + k < lines.length; k += 1) {
      candidates.push(lines[i + k].trim());
    }

    for (const candidate of candidates) {
      const cleaned = candidate.replace(/^[\s:№\-–—.,]+/, '').replace(/[;,]$/, '').trim();
      if (!cleaned || cleaned.length < 2) continue;
      if (options.validator && !options.validator(cleaned)) continue;
      return field(cleaned, line);
    }
  }

  return emptyField();
}

function extractRequisite(
  text: string,
  labelSource: string,
  valueSource: string,
  options: { validator?: (value: string) => boolean } = {}
): RecognizedField {
  const re = new RegExp(`(?:${labelSource})\\s*[:№]?\\s*(${valueSource})`, 'i');
  const match = re.exec(text);
  if (!match) return emptyField();
  const value = (match[1] || '').trim();
  if (!value) return emptyField();
  if (options.validator && !options.validator(value)) return emptyField();
  return field(value, excerptFor(text, match.index, match[0].length));
}

/** Поиск значения по контрольной сумме, когда явной метки в документе нет. */
function findByChecksum(
  text: string,
  pattern: RegExp,
  validator: (value: string) => boolean
): RecognizedField {
  const re = new RegExp(pattern.source, 'g');
  const candidates = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const value = match[0];
    if (validator(value)) candidates.add(value);
    if (candidates.size > 1) break;
  }
  if (candidates.size !== 1) return emptyField();
  const value = Array.from(candidates)[0];
  const index = text.indexOf(value);
  return field(value, excerptFor(text, Math.max(0, index), value.length));
}

const isValidInn = (value: string) => validateRussianInn(value).status === 'valid';
const isValidOgrn = (value: string) => validateRussianOgrn(value).status === 'valid';

const LEGAL_FORM_RE =
  /(?:общество\s+с\s+ограниченной\s+ответственностью|публичное\s+акционерное\s+общество|открытое\s+акционерное\s+общество|закрытое\s+акционерное\s+общество|акционерное\s+общество|федеральное\s+государственное\s+унитарное\s+предприятие|государственное\s+унитарное\s+предприятие|муниципальное\s+унитарное\s+предприятие|индивидуальный\s+предприниматель)[^|\n]{0,140}/i;

const SHORT_FORM_RE =
  /(?:ООО|ОАО|ЗАО|ПАО|АО|ФГУП|ГУП|МУП|ИП|НКО|АНО)\s*[«"'][^«»"'\n]{2,120}[»"']/;

function extractOrganizationFullName(lines: string[], text: string): RecognizedField {
  const labeled = valueAfterLabel(lines, /^(?:полное\s+наименование(?:\s+организации)?|наименование\s+организации|организация|наименование)\s*[:\-–]?/i, {
    lookahead: 1,
    validator: (value) => value.length >= 3,
  });
  if (labeled.value) return labeled;

  const legal = LEGAL_FORM_RE.exec(text);
  if (legal) return field(legal[0], excerptFor(text, legal.index, legal[0].length));

  const short = SHORT_FORM_RE.exec(text);
  if (short) return field(short[0], excerptFor(text, short.index, short[0].length));

  return emptyField();
}

function extractShortName(lines: string[], fullName: RecognizedField): RecognizedField {
  const labeled = valueAfterLabel(lines, /^(?:сокращ[её]нное\s+наименование|краткое\s+наименование)\s*[:\-–]?/i, {
    lookahead: 1,
  });
  if (labeled.value) return labeled;

  const fromFull = SHORT_FORM_RE.exec(fullName.value || '');
  if (fromFull) return field(fromFull[0], fullName.sourceExcerpt || fromFull[0]);

  return emptyField();
}

const ADDRESS_HINT_RE = /(?:^|\s)(?:г\.|гор\.|ул\.|д\.|дом|обл\.|область|край|респ\.|республика|пр-?т|просп\.|пер\.|шоссе|наб\.|мкр\.|пос\.|пгт|рп)(?:\s|$)/i;

function extractAddress(lines: string[], label: RegExp): RecognizedField {
  return valueAfterLabel(lines, label, {
    lookahead: 2,
    validator: (value) => value.length >= 5 && ADDRESS_HINT_RE.test(` ${value} `),
  });
}

function extractDirector(lines: string[]): { name: RecognizedField; position: RecognizedField } {
  const positionRules: Array<{ pattern: RegExp; title: string }> = [
    { pattern: /генеральн[а-яё]*\s+директор/i, title: 'Генеральный директор' },
    { pattern: /исполнительн[а-яё]*\s+директор/i, title: 'Исполнительный директор' },
    { pattern: /техническ[а-яё]*\s+директор/i, title: 'Технический директор' },
    { pattern: /директор/i, title: 'Директор' },
    { pattern: /руководител/i, title: 'Руководитель' },
  ];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of positionRules) {
      const match = rule.pattern.exec(line);
      if (!match) continue;

      const rest = line.slice((match.index ?? 0) + match[0].length).replace(/^[\s:№\-–—.,]+/, '');
      const candidates = [rest, lines[i + 1] || ''];
      for (const candidate of candidates) {
        const fio = /([А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+){1,2})/.exec(candidate || '');
        if (fio) {
          return {
            name: field(fio[1], line),
            position: field(rule.title, line),
          };
        }
      }
    }
  }

  return { name: emptyField(), position: emptyField() };
}

const PHONE_RE = /(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

function extractByPattern(text: string, pattern: RegExp): RecognizedField {
  const match = pattern.exec(text);
  if (!match) return emptyField();
  return field(match[0], excerptFor(text, match.index, match[0].length));
}

/** То же, но берётся первая группа — когда нужен фрагмент внутри фразы. */
function extractGroup(text: string, pattern: RegExp): RecognizedField {
  const match = pattern.exec(text);
  if (!match || !match[1]) return emptyField();
  return field(match[1], excerptFor(text, match.index, match[0].length));
}

function extractHazardObject(lines: string[], text: string) {
  const name = valueAfterLabel(
    lines,
    /^(?:наименование\s+(?:опо|опасного\s+производственного\s+объекта)|опасный\s+производственный\s+объект|опо)\s*[:\-–]?/i,
    { lookahead: 1, validator: (value) => value.length >= 3 }
  );

  const regNumber = extractRequisite(text, 'регистрационный\\s+номер(?:\\s+опо)?|рег\\.?\\s*№\\s*опо', '[АA]\\d{2}-\\d{5}-\\d{4}', {});
  const regNumberFallback = regNumber.value
    ? regNumber
    : extractByPattern(text, /\b[АA]\d{2}-\d{5}-\d{4}\b/);

  const hazardClassLabeled = extractRequisite(text, 'класс\\s+опасности', 'IV|III|II|I', {
    validator: (value) => /^(I|II|III|IV)$/.test(value),
  });
  const hazardClass = hazardClassLabeled.value
    ? hazardClassLabeled
    : extractGroup(text, /\b(IV|III|II|I)\s+класс/);

  return {
    name,
    regNumber: regNumberFallback,
    hazardClass,
    address: extractAddress(lines, /^(?:адрес\s+(?:места\s+нахождения\s+)?опо|место\s+нахождения\s+опо|адрес)\s*[:\-–]?/i),
    operatingOrgName: valueAfterLabel(
      lines,
      /^(?:эксплуатирующая\s+организация|организация,\s+эксплуатирующая\s+опо)\s*[:\-–]?/i,
      { lookahead: 1 }
    ),
    operatingOrgInn: emptyField(),
    additionalCharacteristics: emptyField(),
  };
}

function extractExpertise(lines: string[], text: string) {
  const conclusionNumber = extractRequisite(
    text,
    'заключени[а-яё]*[^№\\n]{0,40}№',
    '[\\wА-Яа-яЁё/-]{1,30}'
  );

  const conclusionDate = extractGroup(
    text,
    /(?:заключени[а-яё]*[^\n]{0,80}?от\s+)(\d{2}\.\d{2}\.\d{4})/i
  );

  return {
    objectType: emptyField(),
    objectName: valueAfterLabel(lines, /^(?:объект\s+экспертизы|наименование\s+объекта)\s*[:\-–]?/i, {
      lookahead: 1,
    }),
    conclusionTitle: valueAfterLabel(lines, /^(?:заключение\s+экспертизы[^\n:]*)\s*[:\-–]?/i, {
      lookahead: 1,
    }),
    conclusionNumber,
    conclusionDate,
    validUntil: extractGroup(text, /(?:действительн[а-яё]*\s+до|срок\s+действия\s+до)\s*(\d{2}\.\d{2}\.\d{4})/i),
    expertOrgName: valueAfterLabel(lines, /^(?:экспертн[а-яё]*\s+организация|организация-эксперт)\s*[:\-–]?/i, {
      lookahead: 1,
    }),
    expertOrgInn: emptyField(),
    experts: valueAfterLabel(lines, /^(?:эксперт[а-яё]*|эксперты)\s*[:\-–]?/i, { lookahead: 1 }),
    regNumber: emptyField(),
    regDate: emptyField(),
    verdict: emptyField(),
  };
}

function extractDocumentMeta(lines: string[], text: string, docKind: string) {
  const docNumber = extractRequisite(text, '№', '[\\wА-Яа-яЁё/-]{1,30}');
  const docDate = extractGroup(text, /\b(\d{2}\.\d{2}\.\d{4})\b/);
  const title = lines.find((line) => line.length >= 6 && !/^\d+$/.test(line)) || '';

  return {
    docType: field(docKind === 'Документ' ? '' : docKind, ''),
    title: field(title, title),
    docNumber,
    docDate,
    organizationName: emptyField(),
    opoRef: emptyField(),
    taskOrProjectHint: emptyField(),
    validUntil: emptyField(),
    version: extractRequisite(text, 'версия', '\\d{1,3}'),
  };
}

function buildSummary(docKind: string, lines: string[]): string {
  const firstMeaningful = lines.find((line) => line.length >= 10) || lines[0] || '';
  const head = firstMeaningful.slice(0, 180);
  return head ? `${docKind}. ${head}` : docKind;
}

export function recognizeDocumentFromText(rawText: string, fileName = ''): RecognizedDocumentPayload {
  const text = normalizePlainText(rawText);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const docKind = detectDocumentKind(text);

  const fullName = extractOrganizationFullName(lines, text);
  const shortName = extractShortName(lines, fullName);
  const director = extractDirector(lines);

  const innLabeled = extractRequisite(text, 'ИНН', '\\d{12}|\\d{10}');
  const inn = innLabeled.value
    ? innLabeled
    : findByChecksum(text, /\d{12}|\d{10}/g, isValidInn);

  const ogrnipLabeled = extractRequisite(text, 'ОГРНИП', '\\d{15}');
  const ogrnLabeled = ogrnipLabeled.value
    ? ogrnipLabeled
    : extractRequisite(text, 'ОГРН', '\\d{15}|\\d{13}');
  const ogrn = ogrnLabeled.value
    ? ogrnLabeled
    : findByChecksum(text, /\d{15}|\d{13}/g, isValidOgrn);

  const legalAddress = extractAddress(
    lines,
    /^(?:юридический\s+адрес|адрес\s+места\s+нахождения|место\s+нахождения(?:\s+организации)?)\s*[:\-–]?/i
  );
  const actualAddress = extractAddress(
    lines,
    /^(?:фактический\s+адрес|почтовый\s+адрес|адрес\s+фактического\s+места\s+нахождения)\s*[:\-–]?/i
  );

  const payload: RecognizedDocumentPayload = {
    detectedDocKind: docKind,
    summary: buildSummary(docKind, lines),
    isScanOrImage: false,
    organization: {
      fullName,
      shortName,
      inn,
      kpp: extractRequisite(text, 'КПП', '\\d{9}'),
      ogrn,
      legalAddress,
      actualAddress,
      director: director.name,
      directorPosition: director.position,
      phone: extractByPattern(text, PHONE_RE),
      email: extractByPattern(text, EMAIL_RE),
      contactPerson: valueAfterLabel(lines, /^(?:контактное\s+лицо)\s*[:\-–]?/i, { lookahead: 1 }),
      bankName: valueAfterLabel(lines, /^(?:банк|наименование\s+банка)\s*[:\-–]?/i, { lookahead: 1 }),
      bik: extractRequisite(text, 'БИК', '\\d{9}'),
      settlementAccount: extractRequisite(text, 'р/с|расч[её]тный\\s+сч[её]т', '\\d{20}'),
      correspondentAccount: extractRequisite(text, 'к/с|корр[а-яё]*\\s+сч[её]т', '\\d{20}'),
    },
    hazardObject: extractHazardObject(lines, text),
    expertise: extractExpertise(lines, text),
    document: extractDocumentMeta(lines, text, docKind),
  };

  if (fileName) {
    payload.summary = `${docKind} · ${fileName}`;
  }

  return payload;
}
