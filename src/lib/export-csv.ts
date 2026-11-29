import { Task, Organization, User, HazardObject, Expertise, DocumentItem, OrgContact } from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';
import { exportOrganizations } from './export-organizations';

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

export function exportTasksCSV(tasks: Task[], organizations: Organization[], users: User[]) {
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
      `"${t.id}"`,
      `"${t.title.replace(/"/g, '""')}"`,
      `"${(org?.name || '').replace(/"/g, '""')}"`,
      `"${org?.inn || ''}"`,
      `"${typeInfo.label}"`,
      `"${t.priority}"`,
      `"${t.status}"`,
      `"${(user?.fullName || '').replace(/"/g, '""')}"`,
      `"${t.deadline ? new Date(t.deadline).toLocaleDateString('ru-RU') : ''}"`,
      `"${t.expertiseNumber || ''}"`,
      `"${t.expertiseStatus || ''}"`,
      `"${t.registryNumber || ''}"`,
      `"${t.registryDate || ''}"`,
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Экспорт_задач_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
