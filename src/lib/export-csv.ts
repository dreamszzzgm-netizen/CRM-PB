import { Task, Organization, User, HazardObject, Expertise, DocumentItem, OrgContact } from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';
import { escapeCsvCell, exportOrganizations } from './export-organizations';
import type { ExpertiseUnifiedRow } from './expertise-unified';
import { buildExpertisesExportRows, type ExportExpertisesOptions, type ExportExpertisesResult } from './export-xls';

export function exportOrganizationsCSV(
  organizations: Organization[],
  hazardObjects: HazardObject[],
  expertises: Expertise[],
  documents?: DocumentItem[],
  orgContacts?: OrgContact[]
) {
  return exportOrganizations({
    organizations,
    hazardObjects,
    expertises,
    documents,
    orgContacts,
    format: 'csv',
    columnsMode: 'full',
  });
}

export function buildTasksCsvContent(
  tasks: Task[],
  organizations: Organization[],
  users: User[]
): string {
  const headers = [
    'ID',
    'Название',
    'Организация',
    'ИНН',
    'Тип задачи',
    'Приоритет',
    'Статус',
    'Ответственный',
    'Дедлайн',
    'Номер экспертизы',
    'Статус ЭПБ',
    'Рег номер РТН',
    'Дата регистрации',
  ];

  const rows = tasks.map((t) => {
    const org = organizations.find((o) => o.id === t.organizationId);
    const user = users.find((u) => u.id === t.assigneeId);
    const typeInfo = TASK_TYPE_LABELS[t.taskType] || { label: t.taskType };

    return [
      t.id,
      t.title,
      org?.name || '',
      org?.inn || '',
      typeInfo.label,
      t.priority,
      t.status,
      user?.fullName || '',
      t.deadline ? new Date(t.deadline).toLocaleDateString('ru-RU') : '',
      t.expertiseNumber || '',
      t.expertiseStatus || '',
      t.registryNumber || '',
      t.registryDate || '',
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
}

export function exportTasksCSV(tasks: Task[], organizations: Organization[], users: User[]) {
  const csvContent = buildTasksCsvContent(tasks, organizations, users);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Экспорт_задач_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildExpertisesCsvContent(
  rows: ExpertiseUnifiedRow[],
  options: Pick<ExportExpertisesOptions, 'columnsMode' | 'visibleColumnIds'> = {}
): string {
  const mappedRows = buildExpertisesExportRows(rows, options);
  if (mappedRows.length === 0) {
    return '\uFEFF' + ['№ п/п', 'Наименование ЗЭПБ'].map(escapeCsvCell).join(';') + '\r\n';
  }
  const headers = Object.keys(mappedRows[0]);
  const lines = mappedRows.map((row) =>
    headers.map((header) => escapeCsvCell(row[header] ?? '')).join(';')
  );
  return '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...lines].join('\r\n');
}

export function exportExpertisesCSV(
  rows: ExpertiseUnifiedRow[],
  options: ExportExpertisesOptions = {}
): ExportExpertisesResult {
  const csvContent = buildExpertisesCsvContent(rows, options);
  const dateStr = new Date().toISOString().split('T')[0];
  const cleanedSuffix = (options.scopeLabel || '')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  const suffix = cleanedSuffix ? `_${cleanedSuffix}` : '';
  const fileName = `Реестр_Экспертиз_ПБ${suffix}_${dateStr}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { count: rows.length, fileName };
}
