import { TaskType, TaskStatus } from '../types';

export const TASK_TYPE_LABELS: Record<TaskType, { label: string; isExpertise: boolean; color: string }> = {
  expertiza_pb: { label: 'Экспертиза ПБ (ЭПБ)', isExpertise: true, color: 'blue' },
  pmla: { label: 'Подготовка ПМЛА', isExpertise: true, color: 'purple' },
  audit_pb: { label: 'Аудит промбезопасности', isExpertise: true, color: 'amber' },
  declaration_pb: { label: 'Декларация ПБ', isExpertise: true, color: 'emerald' },
  passport_pb: { label: 'Паспорт безопасности ОПО', isExpertise: true, color: 'cyan' },
  polozhenie_pk: { label: 'Положение о производственном контроле', isExpertise: true, color: 'indigo' },
  plarn: { label: 'План ЛАРН (ликвидация разливов нефти)', isExpertise: true, color: 'orange' },
  dogovor: { label: 'Договор / Согласование', isExpertise: false, color: 'slate' },
  consultation: { label: 'Консультация эксперта', isExpertise: false, color: 'teal' },
  other: { label: 'Прочая задача', isExpertise: false, color: 'gray' },
};

export const LEGACY_TASK_DEFAULT_DESCRIPTIONS: string[] = [
  'Проведение экспертизы промышленной безопасности с оформлением заключения ЗЭПБ',
  'Разработка ПМЛА в соответствии с требованиями 116-ФЗ и согласование с ПАСФ',
  'Комплексная проверка соблюдения требований промышленной безопасности на ОПО',
  'Разработка Декларации промышленной безопасности и подготовка комплекта материалов',
  'Подготовка и согласование Паспорта безопасности опасного производственного объекта',
  'Подготовка Положения о производственном контроле за соблюдением требований ПБ',
  'Разработка плана предупреждения и ликвидации разливов нефти и нефтепродуктов',
  'Составить проект договора оказания услуг, рассчитать смету и согласовать с заказчиком',
  'Анализ запроса заказчика и подготовка рекомендаций по требованиям 116-ФЗ и ФНП',
];

const normalizeTaskCopy = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[«»"'.,:;!?()—–-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const TASK_TYPE_DEFAULT_PRESETS: Record<
  TaskType,
  { title: string; description: string; showOpo: boolean; defaultTag: string }
> = {
  expertiza_pb: {
    title: 'Провести экспертизу промышленной безопасности',
    description: '',
    showOpo: true,
    defaultTag: 'ЭПБ',
  },
  pmla: {
    title: 'Подготовка Плана мероприятий по локализации и ликвидации аварий (ПМЛА)',
    description: '',
    showOpo: true,
    defaultTag: 'ПМЛА',
  },
  audit_pb: {
    title: 'Аудит промышленной безопасности на предприятии',
    description: '',
    showOpo: true,
    defaultTag: 'Аудит',
  },
  declaration_pb: {
    title: 'Разработка Декларации промышленной безопасности ОПО',
    description: '',
    showOpo: true,
    defaultTag: 'Декларация ПБ',
  },
  passport_pb: {
    title: 'Разработка Паспорта безопасности ОПО',
    description: '',
    showOpo: true,
    defaultTag: 'Паспорт ОПО',
  },
  polozhenie_pk: {
    title: 'Разработка Положения о производственном контроле (ППК)',
    description: '',
    showOpo: true,
    defaultTag: 'ППК',
  },
  plarn: {
    title: 'Разработка Плана ЛАРН (ликвидация разливов нефти)',
    description: '',
    showOpo: true,
    defaultTag: 'ЛАРН',
  },
  dogovor: {
    title: 'Подготовка договора оказания услуг',
    description: '',
    showOpo: false,
    defaultTag: 'Договор',
  },
  consultation: {
    title: 'Консультация эксперта по требованиям промышленной безопасности',
    description: '',
    showOpo: false,
    defaultTag: 'Консультация',
  },
  other: {
    title: 'Задача по промышленной безопасности',
    description: '',
    showOpo: false,
    defaultTag: 'ПБ',
  },
};

export const getDisplayTaskDescription = (task: {
  title?: string;
  description?: string;
  taskType?: TaskType;
}): string => {
  const raw = task.description?.trim() || '';
  if (!raw) return '';

  const normDesc = normalizeTaskCopy(raw);
  if (!normDesc) return '';

  if (LEGACY_TASK_DEFAULT_DESCRIPTIONS.some((preset) => normalizeTaskCopy(preset) === normDesc)) {
    return '';
  }

  if (task.title && normalizeTaskCopy(task.title) === normDesc) {
    return '';
  }

  if (task.taskType && TASK_TYPE_LABELS[task.taskType]) {
    if (normalizeTaskCopy(TASK_TYPE_LABELS[task.taskType].label) === normDesc) {
      return '';
    }
    const presetTitle = TASK_TYPE_DEFAULT_PRESETS[task.taskType]?.title;
    if (presetTitle && normalizeTaskCopy(presetTitle) === normDesc) {
      return '';
    }
  }

  return raw;
};

export const shouldShowTaskTypeKicker = (task: {
  title?: string;
  taskType?: TaskType;
}): boolean => {
  if (!task.taskType) return false;
  const typeLabel = TASK_TYPE_LABELS[task.taskType]?.label;
  if (!typeLabel) return false;

  const normTitle = normalizeTaskCopy(task.title || '');
  if (!normTitle) return true;

  const normType = normalizeTaskCopy(typeLabel);
  if (normTitle.includes(normType)) return false;

  const presetTitle = TASK_TYPE_DEFAULT_PRESETS[task.taskType]?.title;
  if (presetTitle && normalizeTaskCopy(presetTitle) === normTitle) {
    return false;
  }

  return true;
};

export const TASK_WORKFLOW_STATUSES: TaskStatus[] = [
  'new',
  'in_progress',
  'waiting',
  'paused',
  'review',
  'done',
];

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; dotClass: string; pillClass: string }
> = {
  new: {
    label: 'Новая',
    dotClass: 'bg-blue-500',
    pillClass: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  in_progress: {
    label: 'В работе',
    dotClass: 'bg-sky-500',
    pillClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  waiting: {
    label: 'Ожидание',
    dotClass: 'bg-violet-500',
    pillClass: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
  paused: {
    label: 'Отложена',
    dotClass: 'bg-slate-400',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
  },
  review: {
    label: 'На проверке',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  done: {
    label: 'Завершена',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  cancelled: {
    label: 'Отменена',
    dotClass: 'bg-rose-500',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
};

export const WAITING_REASON_PRESETS: string[] = [
  'Ожидаем исходные данные',
  'Ожидаем документы от заказчика',
  'Ожидаем согласование',
  'Ожидаем решение руководителя',
];

export const DOCUMENT_TYPE_SUGGESTIONS: string[] = [
  'Лицензия Ростехнадзора на эксплуатацию ОПО',
  'Свидетельство о регистрации ОПО',
  'Положение о производственном контроле (ППК)',
  'План мероприятий по локализации и ликвидации аварий (ПМЛА)',
  'Договор с аварийно-спасательным формированием (ПАСФ)',
  'Страховой полис ОСОПО',
  'Декларация промышленной безопасности',
  'Сведения, характеризующие ОПО',
  'Паспорт технического устройства',
  'Прочие документы',
];

export const SIMPLE_TASK_TYPES: TaskType[] = ['dogovor', 'consultation', 'other'];

export const shouldAutoCreateChecklist = (taskType?: TaskType): boolean => {
  if (!taskType) return true;
  return !SIMPLE_TASK_TYPES.includes(taskType);
};

const STANDARD_OTHER_CHECKLIST: string[] = [
  'Ожидание документов от заказчика',
  'В работе',
  'На согласовании',
  'Подготовлен',
  'Завершён: отчёт сдан / направлен / передан заказчику',
];

export const DEFAULT_CHECKLIST_TEMPLATES: Record<TaskType, string[]> = {
  expertiza_pb: [
    'Сбор и анализ технической и эксплуатационной документации',
    'Выезд эксперта на ОПО, визуальный и измерительный контроль (ВИК)',
    'Составление и оформление заключения экспертизы ПБ',
    'Внутренний нормоконтроль и подписание ЭЦП эксперта',
    'Подготовка заявления и подача в территориальный орган Ростехнадзора',
    'Получение уведомления о внесении заключения в реестр РТН',
  ],
  pmla: [...STANDARD_OTHER_CHECKLIST],
  audit_pb: [...STANDARD_OTHER_CHECKLIST],
  declaration_pb: [...STANDARD_OTHER_CHECKLIST],
  passport_pb: [...STANDARD_OTHER_CHECKLIST],
  polozhenie_pk: [...STANDARD_OTHER_CHECKLIST],
  plarn: [...STANDARD_OTHER_CHECKLIST],
  dogovor: [...STANDARD_OTHER_CHECKLIST],
  consultation: [...STANDARD_OTHER_CHECKLIST],
  other: [...STANDARD_OTHER_CHECKLIST],
};

export const EXPERTISE_LIFECYCLE_LABELS = {
  planned: {
    label: '1. Запланирован выезд',
    shortLabel: 'Выезд',
    description: 'Назначена дата выезда эксперта на объект',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  drafting: {
    label: '2. На оформлении',
    shortLabel: 'Оформление',
    description: 'Эксперт составляет заключение, присвоен внутренний номер',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  completed: {
    label: '3. Экспертиза оформлена',
    shortLabel: 'Оформлена',
    description: 'Заключение подписано, прикреплен файл (Word/PDF)',
    color: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  registered: {
    label: '4. Внесена в реестр РТН',
    shortLabel: 'В реестре РТН',
    description: 'Присвоен регистрационный номер и дата внесения в реестр',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

export interface ChecklistGroupPreset {
  id: string;
  title: string;
  description: string;
  items: string[];
}

export const CHECKLIST_GROUP_PRESETS: ChecklistGroupPreset[] = [
  {
    id: 'empty',
    title: 'Пустой чек-лист',
    description: 'Создать новый чек-лист и добавить пункты вручную',
    items: [],
  },
  {
    id: 'client_docs',
    title: 'Пакет документов от заказчика',
    description: 'Контроль получения исходно-разрешительной и технической документации',
    items: [
      'Запросить сведения, характеризующие ОПО, и карту учёта',
      'Получить паспорта и руководства по эксплуатации оборудования',
      'Проверить предыдущие заключения ЭПБ и предписания РТН',
      'Получить подписанный договор и реквизиты организации',
    ],
  },
  {
    id: 'field_inspection',
    title: 'Выезд и обследование ОПО',
    description: 'Подготовка к выезду, инструментальный контроль и фотофиксация',
    items: [
      'Согласовать дату выезда и оформление пропусков на объект',
      'Провести визуальный и измерительный контроль (ВИК)',
      'Выполнить толщинометрию / неразрушающий контроль (НК)',
      'Оформить акт обследования и фотофиксацию замечаний',
    ],
  },
  {
    id: 'rtn_registration',
    title: 'Нормоконтроль и реестр РТН',
    description: 'Проверка оформления заключения, ЭЦП и подача заявления',
    items: [
      'Провести внутренний нормоконтроль заключения ЭПБ',
      'Подписать заключение усиленной квалифицированной ЭЦП',
      'Сформировать заявление о внесении в реестр Ростехнадзора',
      'Получить уведомление о регистрации и передать заказчику',
    ],
  },
];
