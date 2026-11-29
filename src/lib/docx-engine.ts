import JSZip from 'jszip';
import {
  DocxTemplate,
  Expertise,
  ExpertiseParticipant,
  HazardObject,
  NomenclatureItem,
  Organization,
  Task,
} from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';

export interface PlaceholderDescriptor {
  key: string;
  label: string;
  source:
    | 'Организация'
    | 'ОПО'
    | 'Экспертиза'
    | 'Участники экспертизы'
    | 'Задача'
    | 'Номенклатура'
    | 'Система';
}

export const DOCX_PLACEHOLDER_CATALOG: PlaceholderDescriptor[] = [
  // 1. Организация
  { key: 'org.name', label: 'Наименование организации', source: 'Организация' },
  { key: 'org.inn', label: 'ИНН организации', source: 'Организация' },
  { key: 'org.kpp', label: 'КПП организации', source: 'Организация' },
  { key: 'org.ogrn', label: 'ОГРН / ОГРНИП', source: 'Организация' },
  { key: 'org.address', label: 'Юридический / фактический адрес', source: 'Организация' },
  { key: 'org.phone', label: 'Телефон организации', source: 'Организация' },
  { key: 'org.email', label: 'Email организации', source: 'Организация' },
  { key: 'org.director', label: 'Руководитель организации', source: 'Организация' },
  { key: 'org.contactPerson', label: 'Контактное лицо', source: 'Организация' },

  // 2. ОПО
  { key: 'opo.name', label: 'Наименование ОПО', source: 'ОПО' },
  { key: 'opo.regNumber', label: 'Регистрационный номер ОПО', source: 'ОПО' },
  { key: 'opo.hazardClass', label: 'Класс опасности ОПО', source: 'ОПО' },
  { key: 'opo.address', label: 'Адрес объекта ОПО', source: 'ОПО' },

  // 3. Экспертиза
  { key: 'expertise.name', label: 'Наименование экспертизы', source: 'Экспертиза' },
  { key: 'expertise.type', label: 'Тип объекта ЭПБ', source: 'Экспертиза' },
  { key: 'expertise.number', label: 'Номер заключения / дела ЭПБ', source: 'Экспертиза' },
  { key: 'expertise.date', label: 'Дата оформления ЭПБ', source: 'Экспертиза' },
  { key: 'expertise.endDate', label: 'Дата окончания действия ЭПБ', source: 'Экспертиза' },
  { key: 'expertise.term', label: 'Срок действия (лет)', source: 'Экспертиза' },
  { key: 'expertise.expertName', label: 'Ответственный эксперт', source: 'Экспертиза' },
  { key: 'expertise.verdict', label: 'Вывод заключения ЭПБ', source: 'Экспертиза' },
  { key: 'expertise.regNumber', label: 'Рег. номер Ростехнадзора', source: 'Экспертиза' },

  // 4. Участники экспертизы
  { key: 'participants.list', label: 'Список участников экспертизы', source: 'Участники экспертизы' },
  { key: 'participants.count', label: 'Количество участников', source: 'Участники экспертизы' },

  // 5. Задача
  { key: 'task.title', label: 'Название задачи', source: 'Задача' },
  { key: 'task.number', label: 'Номер документа / дела задачи', source: 'Задача' },
  { key: 'task.type', label: 'Тип задачи', source: 'Задача' },
  { key: 'task.deadline', label: 'Срок исполнения задачи', source: 'Задача' },
  { key: 'task.assignee', label: 'Ответственный исполнитель', source: 'Задача' },
  { key: 'task.author', label: 'Постановщик задачи', source: 'Задача' },
  { key: 'task.description', label: 'Описание задачи', source: 'Задача' },
  { key: 'task.registryNumber', label: 'Рег. номер РТН по задаче', source: 'Задача' },

  // 6. Номенклатура
  { key: 'nomenclature.index', label: 'Индекс номенклатуры', source: 'Номенклатура' },
  { key: 'nomenclature.title', label: 'Наименование дела по номенклатуре', source: 'Номенклатура' },
  { key: 'nomenclature.docType', label: 'Вид документа номенклатуры', source: 'Номенклатура' },
  { key: 'nomenclature.prefix', label: 'Префикс нумерации', source: 'Номенклатура' },
  { key: 'nomenclature.retentionPeriod', label: 'Срок хранения дела', source: 'Номенклатура' },

  // 7. Система
  { key: 'system.date', label: 'Текущая дата', source: 'Система' },
  { key: 'system.datetime', label: 'Текущие дата и время', source: 'Система' },
  { key: 'system.year', label: 'Текущий год', source: 'Система' },
  { key: 'system.user', label: 'Текущий пользователь CRM', source: 'Система' },
];

const PLACEHOLDER_LABEL_MAP = new Map(DOCX_PLACEHOLDER_CATALOG.map((p) => [p.key, p]));

export const getPlaceholderMeta = (key: string): PlaceholderDescriptor => {
  const found = PLACEHOLDER_LABEL_MAP.get(key);
  if (found) return found;
  return { key, label: key, source: 'Система' };
};

export const extractPlaceholdersFromText = (text: string): string[] => {
  if (!text) return [];
  const matches = text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g);
  const unique = new Set<string>();
  for (const m of matches) {
    if (m[1]) unique.add(m[1].trim());
  }
  return Array.from(unique);
};

function normalizeDocxXmlPlaceholders(xml: string): string {
  // Word often splits `{{org.name}}` across multiple `<w:r><w:t>` elements.
  // Replace XML tags located strictly between `{{` and `}}`.
  return xml.replace(/\{\{([\s\S]*?)\}\}/g, (_match, inner: string) => {
    const cleaned = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
    return `{{${cleaned}}}`;
  });
}

export async function extractPlaceholdersFromDocxArrayBuffer(buf: ArrayBuffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buf);
  const found = new Set<string>();
  const xmlFiles = Object.keys(zip.files).filter(
    (name) =>
      name === 'word/document.xml' ||
      /^word\/header\d+\.xml$/.test(name) ||
      /^word\/footer\d+\.xml$/.test(name)
  );

  for (const fileName of xmlFiles) {
    const file = zip.file(fileName);
    if (!file) continue;
    const rawXml = await file.async('string');
    const normalized = normalizeDocxXmlPlaceholders(rawXml);
    for (const key of extractPlaceholdersFromText(normalized)) {
      found.add(key);
    }
  }
  return Array.from(found);
}

const formatRuDate = (iso?: string): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU');
};

export interface BuildContextParams {
  org?: Organization;
  opo?: HazardObject;
  expertise?: Expertise;
  task?: Task;
  nomenclature?: NomenclatureItem;
  participants?: ExpertiseParticipant[];
  assigneeName?: string;
  authorName?: string;
  currentUserName: string;
}

export function buildDocxPlaceholderContext(params: BuildContextParams): Record<string, string> {
  const {
    org,
    opo,
    expertise,
    task,
    nomenclature,
    participants,
    assigneeName,
    authorName,
    currentUserName,
  } = params;

  const effectiveParticipants =
    participants && participants.length > 0
      ? participants
      : expertise?.participants || [];

  const participantsListText =
    effectiveParticipants.length > 0
      ? effectiveParticipants
          .map((p, idx) => `${idx + 1}. ${p.fullName}${p.role ? ` — ${p.role}` : ''}`)
          .join('; ')
      : expertise?.expertName
      ? `1. ${expertise.expertName} — Ответственный эксперт`
      : '';

  const participantsCount =
    effectiveParticipants.length > 0
      ? String(effectiveParticipants.length)
      : expertise?.expertName
      ? '1'
      : '';

  const now = new Date();
  const orgAddr = org?.legalAddress || org?.actualAddress || org?.address || org?.homeAddress || '';
  const taskTypeLabel = task?.taskType ? TASK_TYPE_LABELS[task.taskType]?.label || task.taskType : '';

  return {
    'org.name': org?.name || '',
    'org.inn': org?.inn || '',
    'org.kpp': org?.kpp || '',
    'org.ogrn': org?.ogrn || org?.ogrnip || '',
    'org.address': orgAddr,
    'org.phone': org?.phone || '',
    'org.email': org?.email || '',
    'org.director': org?.director || '',
    'org.contactPerson': org?.contactPerson || org?.director || '',

    'opo.name': opo?.name || '',
    'opo.regNumber': opo?.regNumber || '',
    'opo.hazardClass': opo?.hazardClass || '',
    'opo.address': opo?.address || '',

    'expertise.name': expertise?.name || '',
    'expertise.type': expertise?.type || '',
    'expertise.number': expertise?.conclusionNumber || '',
    'expertise.date': formatRuDate(expertise?.date),
    'expertise.endDate': formatRuDate(expertise?.endDate),
    'expertise.term': expertise?.term ? String(expertise.term) : '',
    'expertise.expertName': expertise?.expertName || '',
    'expertise.verdict': expertise?.verdict || '',
    'expertise.regNumber': expertise?.regNumber || '',

    'participants.list': participantsListText,
    'participants.count': participantsCount,

    'task.title': task?.title || '',
    'task.number': task?.expertiseNumber || expertise?.conclusionNumber || '',
    'task.type': taskTypeLabel,
    'task.deadline': formatRuDate(task?.deadline),
    'task.assignee': assigneeName || '',
    'task.author': authorName || '',
    'task.description': task?.description || '',
    'task.registryNumber': task?.registryNumber || '',

    'nomenclature.index':
      nomenclature?.index || expertise?.nomenclatureIndex || task?.nomenclatureIndex || '',
    'nomenclature.title': nomenclature?.title || '',
    'nomenclature.docType': nomenclature?.docType || '',
    'nomenclature.prefix': nomenclature?.prefix || '',
    'nomenclature.retentionPeriod': nomenclature?.retentionPeriod || '',

    'system.date': now.toLocaleDateString('ru-RU'),
    'system.datetime': now.toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    'system.year': String(now.getFullYear()),
    'system.user': currentUserName || '',
  };
}

export interface PlaceholderValidationResult {
  isValid: boolean;
  resolved: Array<{ key: string; label: string; source: string; value: string }>;
  missing: Array<{ key: string; label: string; source: string }>;
}

export function validateDocxPlaceholders(
  placeholders: string[],
  context: Record<string, string>
): PlaceholderValidationResult {
  const uniqueKeys = Array.from(new Set(placeholders));
  const resolved: PlaceholderValidationResult['resolved'] = [];
  const missing: PlaceholderValidationResult['missing'] = [];

  for (const key of uniqueKeys) {
    const meta = getPlaceholderMeta(key);
    const val = (context[key] ?? '').trim();
    if (val.length > 0) {
      resolved.push({ key, label: meta.label, source: meta.source, value: val });
    } else {
      missing.push({ key, label: meta.label, source: meta.source });
    }
  }

  return {
    isValid: missing.length === 0,
    resolved,
    missing,
  };
}

export function renderPreviewText(
  template: DocxTemplate,
  context: Record<string, string>
): string {
  const base = template.bodyTemplate || '';
  return base.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key: string) => {
    const val = (context[key] ?? '').trim();
    return val || `[НЕ ЗАПОЛНЕНО: ${key}]`;
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildParagraphXml(line: string, isFirstHeading: boolean): string {
  if (!line.trim()) {
    return '<w:p/>';
  }
  const trimmed = line.trim();
  const isSectionHeader =
    isFirstHeading ||
    (/^\d+\.\s+[А-ЯЁA-Z0-9\s()«»-]{4,}$/.test(trimmed)) ||
    (trimmed === trimmed.toUpperCase() && trimmed.length >= 6 && /[А-ЯЁA-Z]/.test(trimmed));

  const rPr = isSectionHeader
    ? `<w:rPr><w:b/><w:sz w:val="${isFirstHeading ? '28' : '24'}"/><w:szCs w:val="${
        isFirstHeading ? '28' : '24'
      }"/></w:rPr>`
    : '<w:rPr><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>';

  const pPr = isFirstHeading
    ? '<w:pPr><w:jc w:val="center"/><w:spacing w:after="200"/></w:pPr>'
    : '<w:pPr><w:spacing w:after="100" w:line="276" w:lineRule="auto"/></w:pPr>';

  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
}

export async function generateDocxBlob(
  template: DocxTemplate,
  context: Record<string, string>
): Promise<Blob> {
  // 1. If a real .docx binary template is attached, perform XML placeholder substitution inside the archive
  if (template.fileDataUrl) {
    try {
      const bytes = dataUrlToUint8Array(template.fileDataUrl);
      const zip = await JSZip.loadAsync(bytes);
      const xmlFiles = Object.keys(zip.files).filter(
        (name) =>
          name === 'word/document.xml' ||
          /^word\/header\d+\.xml$/.test(name) ||
          /^word\/footer\d+\.xml$/.test(name)
      );

      for (const fileName of xmlFiles) {
        const file = zip.file(fileName);
        if (!file) continue;
        const rawXml = await file.async('string');
        const normalized = normalizeDocxXmlPlaceholders(rawXml);
        const replaced = normalized.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_m, key: string) => {
          return escapeXml(context[key] ?? '');
        });
        zip.file(fileName, replaced);
      }

      return await zip.generateAsync({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
    } catch (err) {
      console.warn('Fallback to OOXML text generation after DOCX binary parse error:', err);
    }
  }

  // 2. Build a clean valid OOXML (.docx) package from template.bodyTemplate
  const filledText = renderPreviewText(template, context);
  const lines = filledText.split(/\r?\n/);
  const paragraphsXml = lines
    .map((line, idx) => buildParagraphXml(line, idx === 0))
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  const wordFolder = zip.folder('word');
  wordFolder?.file('document.xml', documentXml);
  wordFolder?.folder('_rels')?.file('document.xml.rels', docRelsXml);

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
