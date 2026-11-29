import type {
  DocxTemplate,
  Expertise,
  ExpertiseParticipant,
  HazardObject,
  NomenclatureItem,
  Organization,
  Task,
  TaskOpoLink,
  TaskStatus,
} from '../types';

export type RegistryApplicationFieldKey =
  | 'purpose'
  | 'agency'
  | 'orgFullName'
  | 'orgShortName'
  | 'orgInn'
  | 'orgDirector'
  | 'orgPhone'
  | 'responsiblePhone'
  | 'orgEmail'
  | 'additionalEmail'
  | 'orgLegalAddress'
  | 'expertOrgInn'
  | 'expertCertificateType'
  | 'expertCertificateNumber'
  | 'conclusionName'
  | 'expertiseObject'
  | 'objectName'
  | 'objectPurpose'
  | 'opoRegNumber'
  | 'factoryNumber'
  | 'expertiseConclusion'
  | 'conclusionRegNumber'
  | 'signDate'
  | 'safeOperationTerm'
  | 'regionalOffice'
  | 'attachedDocuments';

export interface RegistryApplicationField {
  key: RegistryApplicationFieldKey;
  section: string;
  label: string;
  source: string;
}

export type RegistryApplicationValues = Record<RegistryApplicationFieldKey, string>;

export interface RegistryApplicationInput {
  task?: Partial<Task>;
  expertise?: Partial<Expertise>;
  organization?: Partial<Organization>;
  opo?: Partial<HazardObject>;
  participants?: ExpertiseParticipant[];
  nomenclature?: NomenclatureItem;
}

const S = {
  purpose: '1. Цель обращения',
  agency: '2. Ведомство',
  org: '3. Сведения об организации и руководителе',
  contacts: '4. Контактные данные',
  address: '5. Юридический адрес организации',
  expertOrg: '6. Сведения об экспертной организации',
  experts: '7. Сведения об экспертах, подписавших заключение',
  conclusion: '8. Данные заключения экспертизы',
  numbers: '9. Сведения о номерах объекта экспертизы',
  verdict: '10. Выводы из заключения экспертизы',
  office: '11. Выбранное региональное отделение Ростехнадзора для отправки заявления',
  files: '12. Прикрепленные документы. Заключение экспертизы промышленной безопасности',
};

export const REGISTRY_APPLICATION_FIELDS: RegistryApplicationField[] = [
  { key: 'purpose', section: S.purpose, label: 'Цель обращения', source: 'Константа' },
  { key: 'agency', section: S.agency, label: 'Ведомство', source: 'Константа' },
  { key: 'orgFullName', section: S.org, label: 'Полное наименование', source: 'Организация' },
  { key: 'orgShortName', section: S.org, label: 'Сокращённое наименование', source: 'Организация' },
  { key: 'orgInn', section: S.org, label: 'ИНН', source: 'Организация' },
  { key: 'orgDirector', section: S.org, label: 'ФИО руководителя организации', source: 'Организация' },
  { key: 'orgPhone', section: S.contacts, label: 'Номер телефона', source: 'Организация' },
  { key: 'responsiblePhone', section: S.contacts, label: 'Номер ответственного сотрудника', source: 'Организация' },
  { key: 'orgEmail', section: S.contacts, label: 'Электронная почта', source: 'Организация' },
  { key: 'additionalEmail', section: S.contacts, label: 'Дополнительный адрес электронной почты', source: 'Организация' },
  { key: 'orgLegalAddress', section: S.address, label: 'Адрес', source: 'Организация' },
  { key: 'expertOrgInn', section: S.expertOrg, label: 'ИНН экспертной организации', source: 'Экспертиза' },
  { key: 'expertCertificateType', section: S.experts, label: 'Тип номера', source: 'Участники экспертизы' },
  { key: 'expertCertificateNumber', section: S.experts, label: 'Номер квалификационного удостоверения', source: 'Участники экспертизы' },
  { key: 'conclusionName', section: S.conclusion, label: 'Наименование заключения экспертизы', source: 'Экспертиза' },
  { key: 'expertiseObject', section: S.conclusion, label: 'Объект экспертизы', source: 'Экспертиза' },
  { key: 'objectName', section: S.conclusion, label: 'Наименование объекта', source: 'ОПО' },
  { key: 'objectPurpose', section: S.conclusion, label: 'Назначение объекта', source: 'Экспертиза' },
  { key: 'opoRegNumber', section: S.conclusion, label: 'Регистрационный номер ОПО', source: 'ОПО' },
  { key: 'factoryNumber', section: S.numbers, label: 'Заводской номер', source: 'ОПО' },
  { key: 'expertiseConclusion', section: S.verdict, label: 'Выводы из заключения экспертизы', source: 'Экспертиза' },
  { key: 'conclusionRegNumber', section: S.verdict, label: 'Регистрационный номер заключения', source: 'Экспертиза / номенклатура' },
  { key: 'signDate', section: S.verdict, label: 'Дата подписания', source: 'Экспертиза / задача' },
  { key: 'safeOperationTerm', section: S.verdict, label: 'Срок безопасной эксплуатации объекта экспертизы', source: 'Экспертиза' },
  { key: 'regionalOffice', section: S.office, label: 'Отделение', source: 'Экспертиза' },
  { key: 'attachedDocuments', section: S.files, label: 'Наименование файла документа', source: 'Экспертиза / задача' },
];

export function formatDateRu(value?: string): string {
  if (!value) return '';
  const iso = value.split('T')[0];
  const parts = iso.split('-');
  if (parts.length !== 3) return value;
  const [year, month, day] = parts;
  return `${day}.${month}.${year}`;
}

const text = (value?: string | number | null): string =>
  value === undefined || value === null ? '' : String(value).trim();

export function isClosedTaskStatus(status?: TaskStatus): boolean {
  return status === 'done' || status === 'cancelled';
}

export function buildRegistryApplicationValues(input: RegistryApplicationInput): RegistryApplicationValues {
  const { task, expertise, organization, opo, participants = [], nomenclature } = input;

  const firstParticipant = participants[0] || expertise?.participants?.[0];

  return {
    purpose: 'Внесение заключения экспертизы промышленной безопасности в Реестр',
    agency: 'Ростехнадзор',
    orgFullName: text(organization?.name),
    orgShortName: text(organization?.shortName),
    orgInn: text(organization?.inn),
    orgDirector: text(organization?.director),
    orgPhone: text(organization?.phone),
    responsiblePhone: text(organization?.responsiblePhone),
    orgEmail: text(organization?.email),
    additionalEmail: text(organization?.additionalEmail),
    orgLegalAddress: text(organization?.legalAddress || organization?.address),
    expertOrgInn: text(expertise?.expertOrgInn),
    expertCertificateType: text(firstParticipant?.certificateType),
    expertCertificateNumber: text(firstParticipant?.certificateNumber),
    conclusionName: text(expertise?.name),
    expertiseObject: text(expertise?.expertiseObject),
    objectName: text(opo?.name),
    objectPurpose: text(expertise?.objectPurpose),
    opoRegNumber: text(opo?.regNumber),
    factoryNumber: text(opo?.factoryNumber),
    expertiseConclusion: text(expertise?.verdict),
    conclusionRegNumber: text(
      expertise?.conclusionNumber ||
        task?.expertiseNumber ||
        (nomenclature?.prefix && nomenclature?.index
          ? `${nomenclature.prefix}-${nomenclature.index}`
          : '')
    ),
    signDate: formatDateRu(expertise?.date || task?.expertiseDate),
    safeOperationTerm: formatDateRu(expertise?.endDate),
    regionalOffice: text(expertise?.regionalOffice),
    attachedDocuments: text(
      expertise?.attachedDocuments ||
        (task?.attachments?.length ? task.attachments.map((a) => a.name).join('; ') : '') ||
        expertise?.fileName
    ),
  };
}

export function getMissingRegistryApplicationFields(
  values: RegistryApplicationValues
): RegistryApplicationField[] {
  return REGISTRY_APPLICATION_FIELDS.filter((field) => !text(values[field.key]));
}

export function canCloseExpertiseTask(values: RegistryApplicationValues): boolean {
  return getMissingRegistryApplicationFields(values).length === 0;
}

export interface BuildRegistryExpertiseInput {
  task: Partial<Task>;
  draft: Partial<Expertise>;
  participants: ExpertiseParticipant[];
  expertName: string;
  expertise?: Partial<Expertise>;
  now?: Date;
}

export type RegistryExpertisePayload = Partial<Expertise> & { organizationId: string; name: string };

const isoDay = (date: Date): string => date.toISOString().split('T')[0];

export function buildRegistryExpertisePayload({
  task,
  draft,
  participants,
  expertName,
  expertise,
  now = new Date(),
}: BuildRegistryExpertiseInput): RegistryExpertisePayload {
  const expiresAt = new Date(now);
  expiresAt.setFullYear(expiresAt.getFullYear() + 5);

  const fallback: RegistryExpertisePayload = {
    organizationId: expertise?.organizationId || task.organizationId || '',
    name: task.title || 'Экспертиза ПБ',
    type: 'ТУ',
    date: isoDay(now),
    term: 5,
    endDate: isoDay(expiresAt),
    expertName,
    status: 'in_progress',
  };
  const base: RegistryExpertisePayload = expertise ? { ...fallback, ...expertise } : fallback;

  return {
    ...base,
    ...draft,
    organizationId: task.organizationId || base.organizationId,
    name: draft.name || base.name,
    participants,
  };
}

export function upsertPrimaryOpoLink(
  links: TaskOpoLink[] | undefined,
  taskId: string,
  opoId: string
): TaskOpoLink[] {
  const existing = links || [];
  const current = existing.find((link) => link.opoId === opoId);
  const primary: TaskOpoLink = current
    ? { ...current, taskId, opoId }
    : { id: `lnk-${Date.now()}`, taskId, opoId };

  return [primary, ...existing.filter((link) => link.opoId !== opoId)];
}

export function buildRegistryApplicationTemplate(): DocxTemplate {
  const lines = REGISTRY_APPLICATION_FIELDS.map(
    (field) => `${field.section}\n${field.label}: {{${field.key}}}`
  );

  return {
    id: 'registry-application-template',
    name: 'Заявление для внесения в реестр экспертиз',
    description: 'Сформировано на основе структуры PDF-образца',
    scope: 'task',
    taskTypes: ['expertiza_pb'],
    bodyTemplate: `ЗАЯВЛЕНИЕ ДЛЯ ВЕДЕНИЯ РЕЕСТРА ЗАКЛЮЧЕНИЙ ЭКСПЕРТИЗ ПРОМЫШЛЕННОЙ БЕЗОПАСНОСТИ\n\n${lines.join('\n\n')}`,
    placeholders: REGISTRY_APPLICATION_FIELDS.map((field) => field.key),
    createdAt: '',
    updatedAt: '',
    authorName: '',
  };
}

export function registryApplicationFileName(conclusionNumber: string): string {
  const safe = conclusionNumber.replace(/[^\w\u0400-\u04FF\-]+/g, '_').replace(/^_+|_+$/g, '') || 'без_номера';
  return `Заявление_реестр_${safe}.docx`;
}
