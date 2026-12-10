import {
  AccessConfigItem,
  ReportViewConfigId,
  SectionId,
  TableConfigId,
  UiConfigState,
  UserRole,
} from '../types';

export const DEFAULT_SECTIONS_CONFIG: AccessConfigItem<SectionId>[] = [
  {
    id: 'organizations',
    label: 'Организации',
    description: 'Реестр предприятий, ОПО, документов и карточек клиентов',
    enabled: true,
    order: 1,
    hiddenForRoles: [],
  },
  {
    id: 'tasks',
    label: 'Задачи',
    description: 'Канбан и таблица задач по экспертизам и услугам ПБ',
    enabled: true,
    order: 2,
    hiddenForRoles: [],
  },
  {
    id: 'projects',
    label: 'Проекты',
    description: 'Проекты, этапы, зависимости и контроль комплекса работ',
    enabled: true,
    order: 3,
    hiddenForRoles: [],
  },
  {
    id: 'expertises',
    label: 'Экспертизы ПБ',
    description: 'Экспертизы CRM и импортированный реестр ЗЭПБ',
    enabled: true,
    order: 4,
    hiddenForRoles: [],
  },
  {
    id: 'intake',
    label: 'Загрузка документов',
    description: 'Автоматическое распознавание PDF/DOCX/XLSX/сканов, сверка дублей и загрузка в CRM',
    enabled: true,
    order: 5,
    hiddenForRoles: [],
  },
  {
    id: 'npa',
    label: 'Справочник НПА',
    description: 'Нормативно-правовые акты, редакции, замены и файлы 116-ФЗ',
    enabled: true,
    order: 6,
    hiddenForRoles: [],
  },
  {
    id: 'calendar',
    label: 'Календарь',
    description: 'График выездов, сроков документов и дедлайнов',
    enabled: true,
    order: 7,
    hiddenForRoles: [],
  },
  {
    id: 'reports',
    label: 'Отчёты',
    description: 'Аналитика просрочек, реестры и сводные показатели',
    enabled: true,
    order: 8,
    hiddenForRoles: [],
  },
  {
    id: 'settings',
    label: 'Настройки',
    description: 'Номенклатура дел, шаблоны DOCX, роли, разделы и резервное копирование',
    enabled: true,
    order: 9,
    hiddenForRoles: [],
  },
];

export const DEFAULT_REPORT_VIEWS_CONFIG: AccessConfigItem<ReportViewConfigId>[] = [
  {
    id: 'summary',
    label: 'Сводная статистика',
    description: 'Ключевые показатели 116-ФЗ, просрочки и организации без документов',
    enabled: true,
    order: 1,
    hiddenForRoles: [],
  },
  {
    id: 'trends',
    label: 'Сравнительная аналитика',
    description: 'Сравнительные диаграммы за год, полгода, квартал и месяц',
    enabled: true,
    order: 2,
    hiddenForRoles: [],
  },
  {
    id: 'opos',
    label: 'Реестр ОПО',
    description: 'Сводный реестр опасных производственных объектов I–IV классов',
    enabled: true,
    order: 3,
    hiddenForRoles: [],
  },
  {
    id: 'expertises',
    label: 'Реестр заключений ЭПБ',
    description: 'Заключения экспертизы промышленной безопасности и регистрация РТН',
    enabled: true,
    order: 4,
    hiddenForRoles: [],
  },
  {
    id: 'expirations',
    label: 'Истекающие сроки',
    description: 'Контроль просроченных и истекающих документов и ЭПБ',
    enabled: true,
    order: 5,
    hiddenForRoles: [],
  },
  {
    id: 'workload',
    label: 'Нагрузка экспертов',
    description: 'Загрузка и результативность специалистов по задачам CRM',
    enabled: true,
    order: 6,
    hiddenForRoles: [],
  },
];

export const DEFAULT_TABLES_CONFIG: Record<TableConfigId, AccessConfigItem<string>[]> = {
  organizations: [
    { id: 'org', label: 'Организация / ИНН', enabled: true, order: 1, hiddenForRoles: [] },
    { id: 'contacts', label: 'Контакты', enabled: true, order: 2, hiddenForRoles: [] },
    { id: 'opo', label: 'ОПО', enabled: true, order: 3, hiddenForRoles: [] },
    { id: 'expertises', label: 'Экспертизы', enabled: true, order: 4, hiddenForRoles: [] },
    { id: 'docStatus', label: 'Статус документов', enabled: true, order: 5, hiddenForRoles: [] },
    { id: 'actions', label: 'Действия', enabled: true, order: 6, hiddenForRoles: [] },
  ],
  tasks: [
    { id: 'title', label: 'Задача / Экспертиза', enabled: true, order: 1, hiddenForRoles: [] },
    { id: 'orgOpo', label: 'Организация и ОПО', enabled: true, order: 2, hiddenForRoles: [] },
    { id: 'project', label: 'Проект', enabled: true, order: 2.5, hiddenForRoles: [] },
    { id: 'taskType', label: 'Тип услуги', enabled: true, order: 3, hiddenForRoles: [] },
    { id: 'checklist', label: 'Чек-лист', enabled: true, order: 4, hiddenForRoles: [] },
    { id: 'lifecycle', label: 'Жизненный цикл', enabled: true, order: 5, hiddenForRoles: [] },
    { id: 'assignee', label: 'Эксперт', enabled: true, order: 6, hiddenForRoles: [] },
    { id: 'priority', label: 'Приоритет', enabled: true, order: 7, hiddenForRoles: [] },
    { id: 'deadline', label: 'Срок', enabled: true, order: 8, hiddenForRoles: [] },
    { id: 'status', label: 'Статус', enabled: true, order: 9, hiddenForRoles: [] },
    { id: 'actions', label: 'Действия', enabled: true, order: 10, hiddenForRoles: [] },
  ],
  expertises_crm: [
    { id: 'status', label: 'Статус', enabled: true, order: 1, hiddenForRoles: [] },
    { id: 'conclusionNumber', label: '№ заключения', enabled: true, order: 2, hiddenForRoles: [] },
    { id: 'applicantName', label: 'Заявитель', enabled: true, order: 3, hiddenForRoles: [] },
    { id: 'expertiseObject', label: 'Объект экспертизы', enabled: true, order: 4, hiddenForRoles: [] },
    { id: 'signingDate', label: 'Дата подписания ЗЭПБ', enabled: true, order: 5, hiddenForRoles: [] },
    { id: 'termUntil', label: 'Срок действия до', enabled: true, order: 6, hiddenForRoles: [] },
    { id: 'regNumber', label: 'Регистрационный №', enabled: true, order: 7, hiddenForRoles: [] },
    { id: 'regDate', label: 'Дата регистрации', enabled: true, order: 8, hiddenForRoles: [] },
    { id: 'source', label: 'Источник', enabled: false, order: 9, hiddenForRoles: [] },
    { id: 'registryStatus', label: 'Статус реестра', enabled: false, order: 10, hiddenForRoles: [] },
    { id: 'tempNumber', label: 'Временный №', enabled: false, order: 11, hiddenForRoles: [] },
    { id: 'tempNumberDate', label: 'Дата присвоения ВР №', enabled: false, order: 12, hiddenForRoles: [] },
    { id: 'erulNumber', label: 'Номер ЕРУЛ', enabled: false, order: 13, hiddenForRoles: [] },
    { id: 'expertOrgInn', label: 'ИНН экспертной организации', enabled: false, order: 14, hiddenForRoles: [] },
    { id: 'conclusionVerdict', label: 'Вывод заключения', enabled: false, order: 15, hiddenForRoles: [] },
    { id: 'applicantInn', label: 'ИНН заявителя', enabled: false, order: 16, hiddenForRoles: [] },
    { id: 'zepbName', label: 'Наименование ЗЭПБ', enabled: false, order: 17, hiddenForRoles: [] },
    { id: 'expertOrgName', label: 'Наименование экспертной организации', enabled: false, order: 18, hiddenForRoles: [] },
    { id: 'exclusionDate', label: 'Дата исключения из реестра', enabled: false, order: 19, hiddenForRoles: [] },
    { id: 'linkedZepb', label: 'Привязано ЗЭПБ', enabled: false, order: 20, hiddenForRoles: [] },
    { id: 'actions', label: 'Действия', enabled: true, order: 21, hiddenForRoles: [] },
  ],
  expertises_zepb: [
    { id: 'expand', label: 'Карточка (развернуть)', enabled: true, order: 1, hiddenForRoles: [] },
    { id: 'status', label: 'Статус', enabled: true, order: 2, hiddenForRoles: [] },
    { id: 'regNumber', label: 'Регистрационный №', enabled: true, order: 3, hiddenForRoles: [] },
    { id: 'regDate', label: 'Дата регистрации', enabled: true, order: 4, hiddenForRoles: [] },
    { id: 'tempNumber', label: 'Временный №', enabled: true, order: 5, hiddenForRoles: [] },
    { id: 'tempNumberDate', label: 'Дата присвоения ВР №', enabled: true, order: 6, hiddenForRoles: [] },
    { id: 'erulNumber', label: 'Номер ЕРУЛ', enabled: true, order: 7, hiddenForRoles: [] },
    { id: 'conclusionNumber', label: '№ заключения от экспертной организации', enabled: true, order: 8, hiddenForRoles: [] },
    { id: 'signingDate', label: 'Дата подписания ЗЭПБ', enabled: true, order: 9, hiddenForRoles: [] },
    { id: 'termUntil', label: 'Срок дальнейшей безопасной эксплуатации', enabled: true, order: 10, hiddenForRoles: [] },
    { id: 'expertOrgInn', label: 'ИНН Экспертной организации', enabled: true, order: 11, hiddenForRoles: [] },
    { id: 'conclusionVerdict', label: 'Вывод заключения', enabled: true, order: 12, hiddenForRoles: [] },
    { id: 'applicant', label: 'Наименование заявителя', enabled: true, order: 13, hiddenForRoles: [] },
    { id: 'applicantInn', label: 'ИНН заявителя', enabled: true, order: 14, hiddenForRoles: [] },
    { id: 'expertiseObject', label: 'Объект экспертизы', enabled: true, order: 15, hiddenForRoles: [] },
    { id: 'zepbName', label: 'Наименование ЗЭПБ', enabled: true, order: 16, hiddenForRoles: [] },
    { id: 'expertOrgName', label: 'Наименование Экспертной организации', enabled: true, order: 17, hiddenForRoles: [] },
    { id: 'exclusionDate', label: 'Дата исключения из реестра', enabled: true, order: 18, hiddenForRoles: [] },
    { id: 'binding', label: 'Привязка к экспертизе', enabled: true, order: 19, hiddenForRoles: [] },
    { id: 'actions', label: 'Действия', enabled: true, order: 20, hiddenForRoles: [] },
  ],
};

export const TABLE_LABELS: Record<TableConfigId, string> = {
  organizations: 'Таблица «Организации»',
  tasks: 'Таблица «Задачи»',
  expertises_crm: 'Таблица «Экспертизы ПБ (единый список)»',
  expertises_zepb: 'Таблица «Реестр ЗЭПБ (импорт)»',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Админ',
  operator: 'Оператор',
  viewer: 'Наблюдатель',
};

export const ALL_ROLES: UserRole[] = ['admin', 'operator', 'viewer'];

export function cloneConfigItems<T extends string>(items: AccessConfigItem<T>[]): AccessConfigItem<T>[] {
  return items.map((item) => ({
    ...item,
    hiddenForRoles: [...item.hiddenForRoles],
  }));
}

export function getDefaultUiConfig(): UiConfigState {
  return {
    sections: cloneConfigItems(DEFAULT_SECTIONS_CONFIG),
    reportViews: cloneConfigItems(DEFAULT_REPORT_VIEWS_CONFIG),
    tables: {
      organizations: cloneConfigItems(DEFAULT_TABLES_CONFIG.organizations),
      tasks: cloneConfigItems(DEFAULT_TABLES_CONFIG.tasks),
      expertises_crm: cloneConfigItems(DEFAULT_TABLES_CONFIG.expertises_crm),
      expertises_zepb: cloneConfigItems(DEFAULT_TABLES_CONFIG.expertises_zepb),
    },
  };
}

function mergeConfigArray<T extends string>(
  defaults: AccessConfigItem<T>[],
  stored?: Partial<AccessConfigItem<T>>[]
): AccessConfigItem<T>[] {
  if (!Array.isArray(stored) || stored.length === 0) {
    return cloneConfigItems(defaults);
  }

  const storedMap = new Map<string, Partial<AccessConfigItem<T>>>();
  stored.forEach((item) => {
    if (item && typeof item.id === 'string') {
      storedMap.set(item.id, item);
    }
  });

  const merged = defaults.map((def) => {
    const prev = storedMap.get(def.id);
    if (!prev) {
      return { ...def, hiddenForRoles: [...def.hiddenForRoles] };
    }
    const validRoles = Array.isArray(prev.hiddenForRoles)
      ? prev.hiddenForRoles.filter((r): r is UserRole => r === 'admin' || r === 'operator' || r === 'viewer')
      : [...def.hiddenForRoles];

    return {
      ...def,
      enabled: typeof prev.enabled === 'boolean' ? prev.enabled : def.enabled,
      order: typeof prev.order === 'number' && Number.isFinite(prev.order) ? prev.order : def.order,
      hiddenForRoles: Array.from(new Set(validRoles)),
    };
  });

  // Safeguard settings for admin if this is sections array
  const normalized = merged
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({
      ...item,
      order: idx + 1,
    }));

  return normalized;
}

export function mergeUiConfig(stored?: Partial<UiConfigState> | null): UiConfigState {
  const defaults = getDefaultUiConfig();
  if (!stored) return defaults;

  const sections = mergeConfigArray(defaults.sections, stored.sections).map((sec) => {
    if (sec.id === 'settings') {
      return {
        ...sec,
        enabled: true,
        hiddenForRoles: sec.hiddenForRoles.filter((r) => r !== 'admin'),
      };
    }
    return sec;
  });

  const isLegacyExpertisesSchema = Boolean(
    stored.tables?.expertises_crm?.some((item) => item?.id === 'expand')
  );

  return {
    sections,
    reportViews: mergeConfigArray(defaults.reportViews, stored.reportViews),
    tables: {
      organizations: mergeConfigArray(defaults.tables.organizations, stored.tables?.organizations),
      tasks: mergeConfigArray(defaults.tables.tasks, stored.tables?.tasks),
      expertises_crm: isLegacyExpertisesSchema
        ? cloneConfigItems(defaults.tables.expertises_crm)
        : mergeConfigArray(defaults.tables.expertises_crm, stored.tables?.expertises_crm),
      expertises_zepb: mergeConfigArray(defaults.tables.expertises_zepb, stored.tables?.expertises_zepb),
    },
  };
}

export function getVisibleConfigItems<T extends string>(
  items: AccessConfigItem<T>[],
  role: UserRole,
  options?: { protectAdminSettingsId?: T }
): AccessConfigItem<T>[] {
  return [...items]
    .sort((a, b) => a.order - b.order)
    .filter((item) => {
      if (
        options?.protectAdminSettingsId &&
        item.id === options.protectAdminSettingsId &&
        role === 'admin'
      ) {
        return true;
      }
      return item.enabled && !item.hiddenForRoles.includes(role);
    });
}

export function reorderItemsByDrag<T extends string>(
  items: AccessConfigItem<T>[],
  fromId: T,
  toId: T
): AccessConfigItem<T>[] {
  if (fromId === toId) return items;
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const fromIndex = sorted.findIndex((i) => i.id === fromId);
  const toIndex = sorted.findIndex((i) => i.id === toId);
  if (fromIndex === -1 || toIndex === -1) return items;

  const [moved] = sorted.splice(fromIndex, 1);
  sorted.splice(toIndex, 0, moved);
  return sorted.map((item, idx) => ({ ...item, order: idx + 1 }));
}

export function reorderItemsByIndex<T extends string>(
  items: AccessConfigItem<T>[],
  targetId: T,
  newOrderOneBased: number
): AccessConfigItem<T>[] {
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const currentIndex = sorted.findIndex((i) => i.id === targetId);
  if (currentIndex === -1) return items;

  const clampedIndex = Math.max(0, Math.min(sorted.length - 1, Math.round(newOrderOneBased) - 1));
  if (clampedIndex === currentIndex) return items;

  const [moved] = sorted.splice(currentIndex, 1);
  sorted.splice(clampedIndex, 0, moved);
  return sorted.map((item, idx) => ({ ...item, order: idx + 1 }));
}
