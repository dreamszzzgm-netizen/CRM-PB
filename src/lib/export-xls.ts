import * as XLSX from 'xlsx';
import { Organization, Task, Expertise, HazardObject, User } from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';

export function exportOrganizationsXLS(organizations: Organization[], hazardObjects: HazardObject[], expertises: Expertise[]) {
  const data = organizations.map((org, index) => {
    const orgOpos = hazardObjects.filter((o) => o.organizationId === org.id);
    const orgExps = expertises.filter((e) => e.organizationId === org.id);

    return {
      '№ п/п': index + 1,
      'Наименование организации': org.name,
      'Организационно-правовая форма': org.legalForm || '—',
      'ИНН': org.inn,
      'Контактный телефон': org.phone || '—',
      'Электронная почта': org.email || '—',
      'Юридический / фактический адрес': org.address || '—',
      'Контактное лицо': org.contactPerson || '—',
      'Дата добавления в систему': org.addedDate || '—',
      'Количество ОПО': orgOpos.length,
      'Классы опасности ОПО': orgOpos.map((o) => `${o.hazardClass} кл.`).join(', ') || '—',
      'Количество экспертиз': orgExps.length,
      'Уведомления': org.allowNotifications ? 'Включены' : 'Отключены',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Организации');

  // Auto-width columns
  const maxWidths = Object.keys(data[0] || {}).map((key) => ({
    wch: Math.max(key.length, 18),
  }));
  worksheet['!cols'] = maxWidths;

  const fileName = `Реестр_организаций_ПБ_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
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

export function exportExpertisesXLS(expertises: Expertise[], organizations: Organization[], opos: HazardObject[]) {
  const data = expertises.map((exp, index) => {
    const org = organizations.find((o) => o.id === exp.organizationId);
    const opo = opos.find((o) => o.id === exp.hazardObjectId);

    const statusMap: Record<string, string> = {
      in_progress: 'В работе / На оформлении',
      approved: 'Заключение оформлено',
      registered: 'Внесено в реестр Ростехнадзора',
      expired: 'Срок действия истек',
      rejected: 'Отклонено / Замечания',
    };

    return {
      '№ п/п': index + 1,
      'Статус': statusMap[exp.status] || exp.status,
      'Регистрационный №': exp.regNumber || '—',
      'Дата регистрации': exp.regDate ? new Date(exp.regDate).toLocaleDateString('ru-RU') : '—',
      'Временный №': '—',
      'Дата присвоения ВР №': '—',
      '№ заключения от экспертной организации': exp.conclusionNumber || '—',
      'Дата подписания ЗЭПБ': exp.date ? new Date(exp.date).toLocaleDateString('ru-RU') : '—',
      'Срок дальнейшей безопасной эксплуатации': exp.endDate ? new Date(exp.endDate).toLocaleDateString('ru-RU') : '—',
      'ИНН Экспертной организации': '—',
      'Вывод заключения': exp.verdict || '—',
      'Наименование заявителя': org?.name || exp.applicantName || '—',
      'ИНН заявителя': org?.inn || exp.applicantInn || '—',
      'Объект экспертизы': opo?.name || exp.objectCategory || exp.type,
      'Наименование ЗЭПБ': exp.name,
      'Наименование Экспертной организации': exp.expertName || '—',
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Реестр Экспертиз ПБ');

  const fileName = `Реестр_Экспертиз_ПБ_${new Date().toISOString().split('T')[0]}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}
