import type {
  CrmReferenceDictionaries,
  ExpertiseType,
  OpoAutoFillRule,
  ReferenceDictionaryKey,
} from '../types';

export interface ReferenceDictionaryMeta {
  key: ReferenceDictionaryKey;
  title: string;
  shortTitle: string;
  category: 'expertise' | 'opo' | 'common';
  description: string;
  placeholder: string;
}

export const REFERENCE_DICTIONARY_META: ReferenceDictionaryMeta[] = [
  {
    key: 'expertiseNamesTu',
    title: 'Типовые наименования экспертиз — для ТУ',
    shortTitle: 'Наименования ЭПБ (ТУ)',
    category: 'expertise',
    description:
      'Технические устройства, применяемые на ОПО. Подсказываются при выборе типа экспертизы «ТУ».',
    placeholder: 'Например: Сосуд для хранения СУГ',
  },
  {
    key: 'expertiseNamesZs',
    title: 'Типовые наименования экспертиз — для ЗС',
    shortTitle: 'Наименования ЭПБ (ЗС)',
    category: 'expertise',
    description:
      'Здания и сооружения на ОПО. Подсказываются при выборе типа экспертизы «ЗС».',
    placeholder: 'Например: Здание котельной',
  },
  {
    key: 'expertiseNamesTp',
    title: 'Типовые наименования экспертиз — для ТП',
    shortTitle: 'Наименования ЭПБ (ТП)',
    category: 'expertise',
    description:
      'Документация на техническое перевооружение ОПО. Подсказываются при выборе типа «ТП».',
    placeholder: 'Например: Документация на техническое перевооружение ОПО',
  },
  {
    key: 'expertiseNamesDk',
    title: 'Типовые наименования экспертиз — для ДК',
    shortTitle: 'Наименования ЭПБ (ДК)',
    category: 'expertise',
    description:
      'Документация на консервацию ОПО. Подсказываются при выборе типа «ДК».',
    placeholder: 'Например: Документация на консервацию ОПО',
  },
  {
    key: 'expertiseNamesDl',
    title: 'Типовые наименования экспертиз — для ДЛ',
    shortTitle: 'Наименования ЭПБ (ДЛ)',
    category: 'expertise',
    description:
      'Документация на ликвидацию ОПО. Подсказываются при выборе типа «ДЛ».',
    placeholder: 'Например: Документация на ликвидацию ОПО',
  },
  {
    key: 'opoFullNames',
    title: 'Полное наименование ОПО',
    shortTitle: 'Полное наименование ОПО',
    category: 'opo',
    description:
      'Пункт 1.1 сведений об ОПО и карточек ОПО. Для каждого значения можно настроить автоподстановку п. 1.2 и 1.3.',
    placeholder: 'Например: Сеть газопотребления',
  },
  {
    key: 'opoTypicalNames',
    title: 'Типовое наименование (именной код ОПО)',
    shortTitle: 'Типовое наименование',
    category: 'opo',
    description:
      'Пункт 1.2 по приложению № 1 к Правилам регистрации ОПО (ПП РФ от 03.09.2025 № 1363).',
    placeholder:
      'Например: Опасные производственные объекты газоснабжения',
  },
  {
    key: 'opoSectionCodes',
    title: 'КОД Цифровое обозначение раздела (подраздела)',
    shortTitle: 'КОД раздела (подраздела)',
    category: 'opo',
    description:
      'Пункт 1.3 отраслевой принадлежности ОПО по приложению № 1 к Правилам регистрации ОПО.',
    placeholder: 'Например: XI. Опасные производственные объекты газоснабжения',
  },
  {
    key: 'oktmoCodes',
    title: 'КОД ОКТМО',
    shortTitle: 'Коды ОКТМО',
    category: 'opo',
    description:
      'Пункт 1.5 кода территории места нахождения ОПО по общероссийскому классификатору.',
    placeholder: 'Например: 45301000',
  },
  {
    key: 'siteNames',
    title: 'Типовые наименования цеха, площадки, участка',
    shortTitle: 'Цехи, площадки, участки',
    category: 'opo',
    description:
      'Используется в таблице состава ОПО (раздел 6 сведений, характеризующих ОПО).',
    placeholder: 'Например: Площадка газорегуляторного пункта',
  },
  {
    key: 'expertisePurposes',
    title: 'Назначение объекта экспертизы',
    shortTitle: 'Назначение объекта ЭПБ',
    category: 'common',
    description:
      'Типовые формулировки назначения объекта для карточек ЭПБ и заявлений на внесение в реестр.',
    placeholder: 'Например: Для хранения сжиженных углеводородных газов',
  },
];

export const INITIAL_REFERENCE_DICTIONARIES: CrmReferenceDictionaries = {
  expertiseNamesTu: [
    'Сосуд для хранения СУГ',
    'Резервуар горизонтальный стальной (РГС)',
    'Резервуар вертикальный стальной (РВС)',
    'Паровой котел',
    'Сосуд для хранения жидкой двуокиси углерода',
    'Горелки диффузионного типа',
    'Газорегуляторная установка (ГРУ)',
    'Газорегуляторный пункт шкафной (ГРПШ)',
    'Газопровод среднего давления',
    'Газопровод высокого давления',
  ],
  expertiseNamesZs: [
    'Площадка многотопливной автомобильной заправочной станции',
    'Здание котельной',
    'Здание операторной',
    'Дымовой трубы котельной',
  ],
  expertiseNamesTp: [],
  expertiseNamesDk: [],
  expertiseNamesDl: [],
  opoFullNames: [
    'Сеть газопотребления',
    'Станция газонаполнительная',
    'Станция газозаправочная (автомобильная)',
    'Отдельно стоящий сушильный участок растительного сырья',
    'Система теплоснабжения',
  ],
  opoTypicalNames: [
    'Сеть газопотребления (наименование эксплуатирующей организации или ее отдельной территории)',
    'Опасные производственные объекты газоснабжения',
    'Опасные производственные объекты хранения или переработки растительного сырья',
  ],
  opoSectionCodes: [
    'XI.',
    'XVI.',
    'XI. Опасные производственные объекты газоснабжения',
    'XVI. Опасные производственные объекты хранения или переработки растительного сырья',
  ],
  oktmoCodes: [],
  siteNames: [],
  expertisePurposes: [],
  opoAutoFillRules: [
    {
      id: 'opo-rule-gas-network',
      fullName: 'Сеть газопотребления',
      typicalName:
        'Сеть газопотребления (наименование эксплуатирующей организации или ее отдельной территории)',
      industryCode: 'XI. Опасные производственные объекты газоснабжения',
    },
    {
      id: 'opo-rule-plant-drying',
      fullName: 'Отдельно стоящий сушильный участок растительного сырья',
      typicalName:
        'Опасные производственные объекты хранения или переработки растительного сырья',
      industryCode: 'XVI.',
    },
  ],
};

export function normalizeDictionaryValue(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function normalizeDictionaryComparisonKey(value: string): string {
  return normalizeDictionaryValue(value).toLocaleLowerCase('ru-RU');
}

export function deduplicateDictionaryList(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const cleaned = normalizeDictionaryValue(String(raw ?? ''));
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase('ru-RU');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function hasDictionaryValue(items: string[], value: string): boolean {
  const key = normalizeDictionaryComparisonKey(value);
  if (!key) return false;
  return items.some(
    (entry) => normalizeDictionaryComparisonKey(entry) === key
  );
}

export function parseBulkDictionaryEntries(rawText: string): string[] {
  return deduplicateDictionaryList(rawText.split(/\r?\n/));
}

export function getExpertiseDictionaryKeyByType(
  type: ExpertiseType | ''
): ReferenceDictionaryKey | null {
  switch (type) {
    case 'ТУ':
      return 'expertiseNamesTu';
    case 'ЗС':
      return 'expertiseNamesZs';
    case 'ТП':
      return 'expertiseNamesTp';
    case 'ДК':
      return 'expertiseNamesDk';
    case 'ДЛ':
      return 'expertiseNamesDl';
    default:
      return null;
  }
}

export function getExpertiseNameSuggestions(
  dictionaries: CrmReferenceDictionaries,
  type: ExpertiseType | ''
): string[] {
  const key = getExpertiseDictionaryKeyByType(type);
  if (key) {
    return dictionaries[key];
  }
  return deduplicateDictionaryList([
    ...dictionaries.expertiseNamesTu,
    ...dictionaries.expertiseNamesZs,
    ...dictionaries.expertiseNamesTp,
    ...dictionaries.expertiseNamesDk,
    ...dictionaries.expertiseNamesDl,
  ]);
}

export function normalizeReferenceDictionaries(
  input?: Partial<CrmReferenceDictionaries> | null
): CrmReferenceDictionaries {
  const source = input || {};
  const listOrDefault = (
    key: ReferenceDictionaryKey
  ): string[] => {
    const raw = source[key];
    if (Array.isArray(raw)) {
      return deduplicateDictionaryList(raw);
    }
    return [...INITIAL_REFERENCE_DICTIONARIES[key]];
  };

  const rawRules = Array.isArray(source.opoAutoFillRules)
    ? source.opoAutoFillRules
    : INITIAL_REFERENCE_DICTIONARIES.opoAutoFillRules;

  const seenRules = new Set<string>();
  const normalizedRules: OpoAutoFillRule[] = [];
  for (const rule of rawRules) {
    if (!rule || typeof rule !== 'object') continue;
    const fullName = normalizeDictionaryValue(String(rule.fullName ?? ''));
    const typicalName = normalizeDictionaryValue(String(rule.typicalName ?? ''));
    const industryCode = normalizeDictionaryValue(String(rule.industryCode ?? ''));
    if (!fullName) continue;
    const cmp = fullName.toLocaleLowerCase('ru-RU');
    if (seenRules.has(cmp)) continue;
    seenRules.add(cmp);
    normalizedRules.push({
      id:
        typeof rule.id === 'string' && rule.id.trim()
          ? rule.id.trim()
          : `opo-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fullName,
      typicalName,
      industryCode,
    });
  }

  return {
    expertiseNamesTu: listOrDefault('expertiseNamesTu'),
    expertiseNamesZs: listOrDefault('expertiseNamesZs'),
    expertiseNamesTp: listOrDefault('expertiseNamesTp'),
    expertiseNamesDk: listOrDefault('expertiseNamesDk'),
    expertiseNamesDl: listOrDefault('expertiseNamesDl'),
    opoFullNames: listOrDefault('opoFullNames'),
    opoTypicalNames: listOrDefault('opoTypicalNames'),
    opoSectionCodes: listOrDefault('opoSectionCodes'),
    oktmoCodes: listOrDefault('oktmoCodes'),
    siteNames: listOrDefault('siteNames'),
    expertisePurposes: listOrDefault('expertisePurposes'),
    opoAutoFillRules: normalizedRules,
  };
}

export function findOpoAutoFillByFullName(
  dictionaries: CrmReferenceDictionaries,
  fullName: string
): OpoAutoFillRule | undefined {
  const key = normalizeDictionaryComparisonKey(fullName);
  if (!key) return undefined;
  return dictionaries.opoAutoFillRules.find(
    (rule) => normalizeDictionaryComparisonKey(rule.fullName) === key
  );
}

export function getDictionaryMeta(
  key: ReferenceDictionaryKey
): ReferenceDictionaryMeta {
  return (
    REFERENCE_DICTIONARY_META.find((item) => item.key === key) ||
    REFERENCE_DICTIONARY_META[0]
  );
}
