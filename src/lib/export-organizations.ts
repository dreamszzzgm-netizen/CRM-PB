import * as XLSX from 'xlsx';
import {
  Organization,
  HazardObject,
  Expertise,
  DocumentItem,
  OrgContact,
  ORG_TYPE_LABELS,
  getOrgType,
} from '../types';

export type OrgExportFormat = 'xlsx' | 'csv';
export type OrgExportScope = 'filtered' | 'selected' | 'all';
export type OrgExportColumnsMode = 'full' | 'visible';

export interface OrgExportColumnPrefs {
  inn: boolean;
  contacts: boolean;
  opo: boolean;
  expertises: boolean;
  docStatus: boolean;
}

export interface ExportOrganizationsParams {
  organizations: Organization[];
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  documents?: DocumentItem[];
  orgContacts?: OrgContact[];
  format: OrgExportFormat;
  columnsMode?: OrgExportColumnsMode;
  columnPrefs?: OrgExportColumnPrefs;
  scopeLabel?: string;
}

export interface ExportOrganizationsResult {
  count: number;
  fileName: string;
  format: OrgExportFormat;
}

const EXPIRING_SOON_DAYS = 60;

type OrgDocState = 'expired' | 'expiring' | 'ok';

const DOC_STATE_LABELS: Record<OrgDocState, string> = {
  expired: 'Просрочено',
  expiring: 'Истекает',
  ok: 'В норме',
};

function evaluateOrgStatusForExport(
  orgDocs: DocumentItem[],
  orgExps: Expertise[],
  todayMs: number,
  soonLimitMs: number
): { state: OrgDocState; expiredCount: number; expiringCount: number } {
  let expiredCount = 0;
  let expiringCount = 0;

  for (const doc of orgDocs) {
    if (!doc.endDate) continue;
    const endMs = new Date(doc.endDate).getTime();
    if (Number.isNaN(endMs)) continue;
    if (endMs < todayMs) expiredCount += 1;
    else if (endMs <= soonLimitMs) expiringCount += 1;
  }

  for (const exp of orgExps) {
    if (!exp.endDate) continue;
    const endMs = new Date(exp.endDate).getTime();
    if (Number.isNaN(endMs)) continue;
    if (endMs < todayMs) expiredCount += 1;
    else if (endMs <= soonLimitMs) expiringCount += 1;
  }

  const state: OrgDocState =
    expiredCount > 0 ? 'expired' : expiringCount > 0 ? 'expiring' : 'ok';

  return { state, expiredCount, expiringCount };
}

const CSV_FORMULA_PREFIX_RE = /^[\s\u00A0]*[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '').replace(/\r?\n|\r/g, ' ');
  const neutralized = CSV_FORMULA_PREFIX_RE.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function formatDateRu(value?: string): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('ru-RU');
}

function triggerCsvDownload(csvContent: string, fileName: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildOrganizationsExportRows({
  organizations,
  hazardObjects,
  expertises,
  documents = [],
  orgContacts = [],
  columnsMode = 'full',
  columnPrefs = {
    inn: true,
    contacts: true,
    opo: true,
    expertises: true,
    docStatus: true,
  },
}: Omit<ExportOrganizationsParams, 'format' | 'scopeLabel'>): Record<string, string | number>[] {
  const now = new Date();
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const soonLimitMs = todayMs + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;

  return organizations.map((org, index) => {
    const orgOpos = hazardObjects.filter((o) => o.organizationId === org.id);
    const orgExps = expertises.filter((e) => e.organizationId === org.id);
    const orgDocs = documents.filter((d) => d.organizationId === org.id);

    const activeContacts = orgContacts
      .filter((c) => c.organizationId === org.id && !c.deletedAt)
      .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
    const primaryContact = activeContacts[0];

    const contactName = primaryContact?.fullName || org.contactPerson || '—';
    const contactPhone = primaryContact?.phone || org.phone || '—';
    const contactEmail = primaryContact?.email || org.email || '—';
    const address =
      org.legalAddress || org.actualAddress || org.address || org.homeAddress || '—';

    const hazardClasses = Array.from(new Set(orgOpos.map((o) => o.hazardClass)))
      .sort()
      .map((cls) => `${cls} кл.`)
      .join(', ') || '—';

    const statusEval = evaluateOrgStatusForExport(orgDocs, orgExps, todayMs, soonLimitMs);

    if (columnsMode === 'visible') {
      const row: Record<string, string | number> = {
        '№ п/п': index + 1,
        'Наименование организации': org.name,
      };
      if (columnPrefs.inn) {
        row['ИНН'] = org.inn || '—';
      }
      if (columnPrefs.contacts) {
        row['Контактное лицо'] = contactName;
        row['Телефон'] = contactPhone;
        row['Электронная почта'] = contactEmail;
      }
      if (columnPrefs.opo) {
        row['Количество ОПО'] = orgOpos.length;
        row['Классы опасности ОПО'] = hazardClasses;
      }
      if (columnPrefs.expertises) {
        row['Количество экспертиз ПБ'] = orgExps.length;
      }
      if (columnPrefs.docStatus) {
        row['Статус документов / ЭПБ'] = DOC_STATE_LABELS[statusEval.state];
        row['Просрочено'] = statusEval.expiredCount;
        row['Истекает (≤ 60 дн.)'] = statusEval.expiringCount;
      }
      return row;
    }

    return {
      '№ п/п': index + 1,
      'Наименование организации': org.name,
      'Тип организации': ORG_TYPE_LABELS[getOrgType(org)],
      'ОПФ': org.legalForm || '—',
      'ИНН': org.inn || '—',
      'КПП': org.kpp || '—',
      'ОГРН / ОГРНИП': org.ogrn || org.ogrnip || '—',
      'Руководитель': org.director || '—',
      'Контактное лицо': contactName,
      'Телефон': contactPhone,
      'Электронная почта': contactEmail,
      'Адрес': address,
      'Количество ОПО': orgOpos.length,
      'Классы опасности ОПО': hazardClasses,
      'Количество экспертиз ПБ': orgExps.length,
      'Статус документов / ЭПБ': DOC_STATE_LABELS[statusEval.state],
      'Просрочено (док./ЭПБ)': statusEval.expiredCount,
      'Истекает (≤ 60 дн.)': statusEval.expiringCount,
      'Статус в реестре': org.archived ? 'Архив' : 'Активная',
      'Дата добавления': formatDateRu(org.addedDate),
    };
  });
}

export function exportOrganizations(
  params: ExportOrganizationsParams
): ExportOrganizationsResult {
  const {
    organizations,
    hazardObjects,
    expertises,
    documents,
    orgContacts,
    format,
    columnsMode = 'full',
    columnPrefs,
    scopeLabel,
  } = params;

  const rows = buildOrganizationsExportRows({
    organizations,
    hazardObjects,
    expertises,
    documents,
    orgContacts,
    columnsMode,
    columnPrefs,
  });

  const dateStr = new Date().toISOString().split('T')[0];
  const suffix = scopeLabel ? `_${scopeLabel}` : '';
  const baseName = `Реестр_организаций_ПБ${suffix}_${dateStr}`;

  if (format === 'csv') {
    const headers =
      rows.length > 0
        ? Object.keys(rows[0])
        : ['№ п/п', 'Наименование организации', 'ИНН'];
    const csvLines = [
      headers.map(escapeCsvCell).join(';'),
      ...rows.map((row) => headers.map((h) => escapeCsvCell(row[h] ?? '')).join(';')),
    ];
    const csvContent = '\uFEFF' + csvLines.join('\r\n');
    const fileName = `${baseName}.csv`;
    triggerCsvDownload(csvContent, fileName);
    return { count: organizations.length, fileName, format };
  }

  const sheetData =
    rows.length > 0
      ? rows
      : [{ '№ п/п': '', 'Наименование организации': 'Нет записей для экспорта' }];

  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Организации');

  const keys = Object.keys(sheetData[0] || {});
  worksheet['!cols'] = keys.map((key) => {
    const maxCellLen = sheetData.reduce((acc, row) => {
      const valLen = String(row[key] ?? '').length;
      return Math.max(acc, valLen);
    }, key.length);
    return { wch: Math.min(Math.max(maxCellLen + 3, 12), 48) };
  });

  const fileName = `${baseName}.xlsx`;
  XLSX.writeFile(workbook, fileName);
  return { count: organizations.length, fileName, format };
}
