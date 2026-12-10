import * as XLSX from 'xlsx';
import {
  Organization,
  Task,
  Expertise,
  HazardObject,
  User,
  DocumentItem,
  OrgContact,
  ZepbRegistryRecord,
} from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';
import { exportOrganizations } from './export-organizations';
import {
  buildExpertiseUnifiedRows,
  resolveExpertiseExperts,
  type ExpertiseUnifiedRow,
} from './expertise-unified';
import { getExpertiseTypeLabel } from './expertise-draft';
import { formatZepbDate, isZepbUnlimitedDate } from './zepb-import';

export function exportOrganizationsXLS(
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
    format: 'xlsx',
    columnsMode: 'full',
  });
}

export function exportTasksXLS(tasks: Task[], organizations: Organization[], users: User[]) {
  const data = tasks.map((task, index) => {
    const org = organizations.find((o) => o.id === task.organizationId);
    const assignee = users.find((u) => u.id === task.assigneeId);
    const typeInfo = TASK_TYPE_LABELS[task.taskType] || { label: task.taskType };

    const statusMap: Record<string, string> = {
      new: 'Новая',
      in_progress: 'В работе',
      waiting: 'Ожидание',
      paused: 'Отложена',
      review: 'На проверке',
      done: 'Завершена',
      cancelled: 'Отменена',
    };

    const priorityMap: Record<string, string> = {
      high: 'Высокий (Срочно)',
      medium: 'Средний',
      low: 'Низкий',
    };

    const completedChecklist = task.checklist ? task.checklist.filter((c) => c.isChecked).length : 0;
    const totalChecklist = task.checklist ? task.checklist.length : 0;

    return {
      '№': index + 1,
      'Название задачи': task.title,
      'Организация (Заказчик)': org?.name || '—',
      'ИНН Заказчика': org?.inn || '—',
      'Тип задачи / Экспертизы': typeInfo.label,
      'Статус': statusMap[task.status] || task.status,
      'Приоритет': priorityMap[task.priority] || task.priority,
      'Ответственный эксперт': assignee?.fullName || '—',
      'Дедлайн': task.deadline ? new Date(task.deadline).toLocaleDateString('ru-RU') : '—',
      'Номер экспертизы': task.expertiseNumber || '—',
      'Статус жизненного цикла ЭПБ': task.expertiseStatus || '—',
      'Рег. номер Ростехнадзора': task.registryNumber || '—',
      'Дата внесения в реестр РТН': task.registryDate || '—',
      'Чек-лист (выполнено)': `${completedChecklist} из ${totalChecklist}`,
      'Теги': task.tags ? task.tags.join(', ') : '',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Задачи и Экспертизы');

  const fileName = `Сводка_задач_ПБ_Эксперт_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

const EXPERTISE_SOURCE_LABEL: Record<ExpertiseUnifiedRow['source'], string> = {
  own: 'Своя',
  merged: 'Своя + импорт',
  imported: 'Импорт',
};

const EXPERTISE_STATUS_LABEL: Record<string, string> = {
  in_progress: 'В работе / На оформлении',
  approved: 'Заключение оформлено',
  registered: 'Внесено в реестр Ростехнадзора',
  expired: 'Срок действия истек',
  rejected: 'Отклонено / Замечания',
};

const exportDate = (value: string): string =>
  value ? formatZepbDate(value) : '—';

const COLUMN_ID_TO_HEADER: Record<string, string> = {
  status: 'Статус',
  source: 'Источник',
  regNumber: 'Регистрационный №',
  registryStatus: 'Статус реестра',
  regDate: 'Дата регистрации',
  tempNumber: 'Временный №',
  tempNumberDate: 'Дата присвоения ВР №',
  conclusionNumber: '№ заключения от экспертной организации',
  signingDate: 'Дата подписания ЗЭПБ',
  erulNumber: 'Номер ЕРУЛ',
  termUntil: 'Срок дальнейшей безопасной эксплуатации',
  expertOrgInn: 'ИНН Экспертной организации',
  conclusionVerdict: 'Вывод заключения',
  applicantName: 'Наименование заявителя',
  applicantInn: 'ИНН заявителя',
  expertiseObject: 'Объект экспертизы',
  zepbName: 'Наименование ЗЭПБ',
  expertOrgName: 'Наименование Экспертной организации',
  exclusionDate: 'Дата исключения из реестра',
  linkedZepb: 'Привязано записей ЗЭПБ',
};

export type ExpertiseExportScope = 'filtered' | 'selected' | 'all';
export type ExpertiseExportFormat = 'xlsx' | 'csv';
export type ExpertiseExportColumnsMode = 'full' | 'visible';

export interface ExportExpertisesOptions {
  scopeLabel?: string;
  sheetName?: string;
  columnsMode?: ExpertiseExportColumnsMode;
  visibleColumnIds?: string[];
}

export interface ExportExpertisesResult {
  count: number;
  fileName: string;
}

export function resolveExpertiseExportSelection(params: {
  scope: ExpertiseExportScope;
  filteredRows: ExpertiseUnifiedRow[];
  selectedRows: ExpertiseUnifiedRow[];
  allRows: ExpertiseUnifiedRow[];
  hasActiveFilters?: boolean;
}): { rows: ExpertiseUnifiedRow[]; scopeLabel?: string } {
  const { scope, filteredRows, selectedRows, allRows, hasActiveFilters = false } = params;
  if (scope === 'selected') {
    return {
      rows: selectedRows,
      scopeLabel: 'выбранные',
    };
  }
  if (scope === 'filtered') {
    return {
      rows: filteredRows,
      scopeLabel: hasActiveFilters ? 'фильтр' : undefined,
    };
  }
  return {
    rows: allRows,
    scopeLabel: undefined,
  };
}

function sanitizeFileSuffix(value?: string): string {
  if (!value) return '';
  const cleaned = value
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return cleaned ? `_${cleaned}` : '';
}

export function buildExpertisesExportRows(
  rows: ExpertiseUnifiedRow[],
  options: Pick<ExportExpertisesOptions, 'columnsMode' | 'visibleColumnIds'> = {}
): Record<string, string | number>[] {
  const { columnsMode = 'full', visibleColumnIds } = options;

  const orderedHeaders =
    columnsMode === 'visible' && visibleColumnIds && visibleColumnIds.length > 0
      ? Array.from(
          new Set<string>([
            '№ п/п',
            ...visibleColumnIds
              .map((id) => COLUMN_ID_TO_HEADER[id])
              .filter((header): header is string => Boolean(header)),
          ])
        )
      : null;

  return rows.map((row, index) => {
    const experts = resolveExpertiseExperts(row.expertise);
    const fullRow: Record<string, string | number> = {
      '№ п/п': index + 1,
      'Источник': EXPERTISE_SOURCE_LABEL[row.source],
      'Статус': row.expertise
        ? EXPERTISE_STATUS_LABEL[row.expertise.status] || row.expertise.status
        : row.status.label,
      'Тип ЭПБ': row.expertise ? getExpertiseTypeLabel(row.expertise.type) : '—',
      'Регистрационный №': row.fields.regNumber || '—',
      'Дата регистрации': exportDate(row.fields.regDate),
      'Временный №': row.fields.tempNumber || '—',
      'Дата присвоения ВР №': exportDate(row.fields.tempNumberDate),
      'Номер ЕРУЛ': row.fields.erulNumber || '—',
      '№ заключения от экспертной организации': row.fields.conclusionNumber || '—',
      'Дата подписания ЗЭПБ': exportDate(row.fields.signingDate),
      'Срок дальнейшей безопасной эксплуатации': isZepbUnlimitedDate(row.fields.termUntil)
        ? 'Бессрочно'
        : exportDate(row.fields.termUntil),
      'Срок действия (лет)': row.expertise?.term ?? '—',
      'Эксперты': experts.length > 0 ? experts.join(', ') : '—',
      'ИНН Экспертной организации': row.fields.expertOrgInn || '—',
      'Вывод заключения': row.fields.conclusionVerdict || '—',
      'Наименование заявителя': row.fields.applicantName || '—',
      'ИНН заявителя': row.fields.applicantInn || '—',
      'ОПО': row.hazardObject?.name || '—',
      'Объект экспертизы': row.fields.expertiseObject || '—',
      'Наименование ЗЭПБ': row.fields.zepbName || '—',
      'Наименование Экспертной организации': row.fields.expertOrgName || '—',
      'Статус реестра': row.fields.registryStatus || '—',
      'Дата исключения из реестра': exportDate(row.fields.exclusionDate),
      'Привязано записей ЗЭПБ': row.registryRecords.length,
    };

    if (!orderedHeaders || orderedHeaders.length <= 1) {
      return fullRow;
    }

    const filteredRow: Record<string, string | number> = {};
    for (const key of orderedHeaders) {
      if (key in fullRow) {
        filteredRow[key] = fullRow[key];
      }
    }
    return filteredRow;
  });
}

export function buildExpertisesWorkbook(
  rows: ExpertiseUnifiedRow[],
  options: ExportExpertisesOptions = {}
): { workbook: XLSX.WorkBook; count: number; fileName: string } {
  const mappedRows = buildExpertisesExportRows(rows, options);
  const sheetData =
    mappedRows.length > 0
      ? mappedRows
      : [{ '№ п/п': '', 'Наименование ЗЭПБ': 'Нет записей для экспорта' }];

  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  const keys = Object.keys(sheetData[0] || {});
  worksheet['!cols'] = keys.map((key) => {
    const maxCellLen = sheetData.reduce((acc, row) => {
      const valLen = String(row[key] ?? '').length;
      return Math.max(acc, valLen);
    }, key.length);
    return { wch: Math.min(Math.max(maxCellLen + 3, 12), 50) };
  });

  if (mappedRows.length > 0 && keys.length > 0) {
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: mappedRows.length, c: keys.length - 1 },
      }),
    };
  }

  const workbook = XLSX.utils.book_new();
  const sheetName = (options.sheetName || 'Реестр Экспертиз ПБ').slice(0, 31);
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  const ownCount = rows.filter((r) => r.source === 'own').length;
  const mergedCount = rows.filter((r) => r.source === 'merged').length;
  const importedCount = rows.filter((r) => r.source === 'imported').length;
  const registeredCount = rows.filter(
    (r) => r.status.tone === 'registered' || Boolean(r.fields.regNumber)
  ).length;
  const expiredCount = rows.filter((r) => r.status.tone === 'expired').length;

  const summaryRows: Array<{ Показатель: string; Значение: string | number }> = [
    { Показатель: 'Всего строк в выгрузке', Значение: rows.length },
    ...(options.scopeLabel
      ? [
          {
            Показатель: 'Область выгрузки',
            Значение:
              options.scopeLabel === 'выбранные'
                ? 'Выбранные записи'
                : options.scopeLabel === 'фильтр'
                ? 'Отфильтрованный список'
                : options.scopeLabel,
          },
        ]
      : []),
    { Показатель: 'Свои экспертизы (CRM)', Значение: ownCount },
    { Показатель: 'Склеено (CRM + реестр ЗЭПБ)', Значение: mergedCount },
    { Показатель: 'Импортированные записи (ЗЭПБ)', Значение: importedCount },
    { Показатель: 'С регистрационным номером РТН', Значение: registeredCount },
    { Показатель: 'С истёкшим сроком действия', Значение: expiredCount },
    {
      Показатель: 'Дата и время выгрузки',
      Значение: new Date().toLocaleString('ru-RU'),
    },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 36 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Сводка');

  const dateStr = new Date().toISOString().split('T')[0];
  const suffix = sanitizeFileSuffix(options.scopeLabel);
  const fileName = `Реестр_Экспертиз_ПБ${suffix}_${dateStr}.xlsx`;

  return { workbook, count: rows.length, fileName };
}

export function exportExpertisesXLS(
  rows: ExpertiseUnifiedRow[],
  options: ExportExpertisesOptions = {}
): ExportExpertisesResult {
  const { workbook, count, fileName } = buildExpertisesWorkbook(rows, options);
  XLSX.writeFile(workbook, fileName);
  return { count, fileName };
}

export function exportCrmExpertisesXLS(params: {
  expertises: Expertise[];
  organizations: Organization[];
  hazardObjects: HazardObject[];
  zepbRegistry?: ZepbRegistryRecord[];
  scopeLabel?: string;
  sheetName?: string;
}): ExportExpertisesResult {
  const rows = buildExpertiseUnifiedRows({
    expertises: params.expertises,
    zepbRegistry: params.zepbRegistry || [],
    organizations: params.organizations,
    hazardObjects: params.hazardObjects,
  });

  return exportExpertisesXLS(rows, {
    scopeLabel: params.scopeLabel,
    sheetName: params.sheetName,
  });
}
