import type { FieldDefinition } from './types';

export const FIELD_CATALOG: readonly FieldDefinition[] = [
  {
    entityType: 'organization',
    fieldPath: 'name',
    aliases: [
      'полное наименование организации',
      'наименование организации',
      'полное наименование юридического лица',
      'наименование юридического лица',
      'организация',
    ],
  },
  {
    entityType: 'organization',
    fieldPath: 'shortName',
    aliases: [
      'сокращенное наименование организации',
      'сокращённое наименование организации',
      'сокращенное наименование',
      'сокращённое наименование',
      'краткое наименование',
    ],
  },
  {
    entityType: 'organization',
    fieldPath: 'inn',
    aliases: ['инн', 'инн организации', 'идентификационный номер налогоплательщика'],
    isIdentifier: true,
  },
  {
    entityType: 'organization',
    fieldPath: 'kpp',
    aliases: ['кпп', 'кпп организации'],
    isIdentifier: true,
  },
  {
    entityType: 'organization',
    fieldPath: 'ogrn',
    aliases: ['огрн', 'огрн организации', 'основной государственный регистрационный номер'],
    isIdentifier: true,
  },
  {
    entityType: 'organization',
    fieldPath: 'ogrnip',
    aliases: ['огрнип', 'огрнип организации'],
    isIdentifier: true,
  },
  {
    entityType: 'organization',
    fieldPath: 'legalAddress',
    aliases: ['юридический адрес', 'адрес места нахождения', 'место нахождения организации'],
  },
  {
    entityType: 'organization',
    fieldPath: 'actualAddress',
    aliases: ['фактический адрес', 'почтовый адрес'],
  },
  {
    entityType: 'organization',
    fieldPath: 'director',
    aliases: ['руководитель организации', 'генеральный директор', 'директор организации'],
  },
  {
    entityType: 'org_contact',
    fieldPath: 'fullName',
    aliases: ['контактное лицо', 'фио контактного лица', 'фамилия имя отчество контактного лица'],
  },
  {
    entityType: 'org_contact',
    fieldPath: 'position',
    aliases: ['должность контактного лица', 'должность'],
  },
  {
    entityType: 'org_contact',
    fieldPath: 'phone',
    aliases: ['телефон контактного лица', 'контактный телефон', 'телефон'],
  },
  {
    entityType: 'org_contact',
    fieldPath: 'email',
    aliases: ['электронная почта', 'адрес электронной почты', 'e-mail', 'email'],
  },
  {
    entityType: 'hazard_object',
    fieldPath: 'name',
    aliases: ['наименование опо', 'наименование опасного производственного объекта', 'название опо'],
  },
  {
    entityType: 'hazard_object',
    fieldPath: 'regNumber',
    aliases: [
      'регистрационный номер опо',
      'регистрационный номер опасного производственного объекта',
      'рег. номер опо',
      'рег номер опо',
    ],
    isIdentifier: true,
  },
  {
    entityType: 'hazard_object',
    fieldPath: 'hazardClass',
    aliases: ['класс опасности опо', 'класс опасности', 'класс опо'],
  },
  {
    entityType: 'hazard_object',
    fieldPath: 'address',
    aliases: ['адрес опо', 'местонахождение опо', 'адрес опасного производственного объекта'],
  },
] as const;

export function normalizeFieldLabel(label: string): string {
  return label
    .replace(/№/g, ' ')
    .normalize('NFKC')
    .toLocaleLowerCase('ru-RU')
    .replace(/ё/g, 'е')
    .replace(/#/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const FIELD_LOOKUP = new Map<string, FieldDefinition>();
for (const definition of FIELD_CATALOG) {
  for (const alias of definition.aliases) {
    FIELD_LOOKUP.set(normalizeFieldLabel(alias), definition);
  }
}

export function resolveFieldDefinition(label: string): FieldDefinition | null {
  return FIELD_LOOKUP.get(normalizeFieldLabel(label)) ?? null;
}
