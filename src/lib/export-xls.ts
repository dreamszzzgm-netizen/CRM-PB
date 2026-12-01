import * as XLSX from 'xlsx';
import { Organization, Task, Expertise, HazardObject, User, DocumentItem, OrgContact } from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';
import { exportOrganizations } from './export-organizations';
import type { ExpertiseUnifiedRow } from './expertise-unified';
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

export function exportExpertisesXLS(rows: ExpertiseUnifiedRow[]) {
  const data = rows.map((row, index) => ({
    '№ п/п': index + 1,
    'Источник': EXPERTISE_SOURCE_LABEL[row.source],
    'Статус': row.expertise
      ? EXPERTISE_STATUS_LABEL[row.expertise.status] || row.expertise.status
      : row.status.label,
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
    'ИНН Экспертной организации': row.fields.expertOrgInn || '—',
    'Вывод заключения': row.fields.conclusionVerdict || '—',
    'Наименование заявителя': row.fields.applicantName || '—',
    'ИНН заявителя': row.fields.applicantInn || '—',
    'Объект экспертизы': row.fields.expertiseObject || '—',
    'Наименование ЗЭПБ': row.fields.zepbName || '—',
    'Наименование Экспертной организации': row.fields.expertOrgName || '—',
    'Статус реестра': row.fields.registryStatus || '—',
    'Дата исключения из реестра': exportDate(row.fields.exclusionDate),
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Реестр Экспертиз ПБ');

  const fileName = `Реестр_Экспертиз_ПБ_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}
