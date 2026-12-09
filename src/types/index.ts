export type UserRole = 'admin' | 'operator' | 'viewer';

export interface User {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  email: string;
  avatar?: string;
  specialization?: string;
  createdAt: string;
}

export type HazardClass = 'I' | 'II' | 'III' | 'IV';

export type TechnicalDeviceNumberType = 'factory' | 'inventory';

export interface OpoTechnicalDevice {
  id: string;
  name: string;
  brandModel?: string;
  numberType: TechnicalDeviceNumberType;
  numberValue?: string;
  regNumber?: string;
  characteristics?: string;
  manufactureYear?: string;
  commissioningYear?: string;
}

export interface OpoBuildingStructure {
  id: string;
  name: string;
  area?: string;
  width?: string;
  length?: string;
  height?: string;
  constructionYear?: string;
  commissioningYear?: string;
  cadastralNumber?: string;
}

export interface OpoCharacterizingCompositionRow {
  id: string;
  siteName: string;
  hazardBrief: string;
  substanceAndDevices: string;
  characteristicsAndYears: string;
  processCodes: string;
}

export interface OpoCharacterizingInfo {
  // Раздел 1. ОПО
  fullName: string;
  typicalName: string;
  industryCode: string;
  address: string;
  oktmo: string;
  commissioningDate: string;
  ownerName: string;
  ownerInn: string;

  // Раздел 2. Процессы (работы) по прил. 1 к 116-ФЗ
  processes: {
    p21: boolean;
    p22a: boolean;
    p22b: boolean;
    p22v: boolean;
    p23: boolean;
    p24: boolean;
    p25: boolean;
    p26: boolean;
  };

  // Раздел 3. Класс опасности ОПО
  hazardClass: HazardClass;

  // Раздел 4. Классификация ОПО
  classification: {
    c41: boolean;
    c42: boolean;
    c43: boolean;
    c44: boolean;
    c45: boolean;
    c46: boolean;
    c47: boolean;
    c48: boolean;
    c49: boolean;
    c410: boolean;
    c411Oopt: boolean;
    c411Shelf: boolean;
    c411Waters: boolean;
    c411ArtificialIsland: boolean;
    c412: boolean;
  };

  // Раздел 5. Виды деятельности, требующие лицензии
  licenses: {
    l51: boolean;
    l52: boolean;
    l53: boolean;
  };

  // Раздел 6. Сведения о составе ОПО
  compositionRows: OpoCharacterizingCompositionRow[];
  totalHazardousSubstances: string;

  // Раздел 7. Количество опасных веществ (< 500 м на других ОПО)
  nearbyHazardousSubstances: string;

  // Раздел 8. Заявитель (ЮЛ и ИП)
  applicant: {
    // 8.1 Юридическое лицо
    orgFullName: string;
    orgShortName: string;
    orgInn: string;
    orgOgrn: string;
    directorPosition: string;
    directorFullName: string;
    orgAddress: string;
    directorSignature: string;
    signDate: string;
    // Индивидуальный предприниматель
    ipFullName: string;
    ipInn: string;
    ipOgrnip: string;
    ipPassportAddress: string;
    ipSignature: string;
    ipSignDate: string;
  };

  // Раздел 9. Реквизиты ОПО и территориального органа Ростехнадзора
  rtnDetails: {
    regNumber: string;
    tempNumber: string;
    regDate: string;
    changeDate: string;
    registeringBody: string;
    authorizedPosition: string;
    authorizedFullName: string;
    authorizedSignature: string;
    authorizedSignDate: string;
  };

  // Блок достоверности в конце документа
  reliabilitySigner: string;
  reliabilityDate: string;
  updatedAt?: string;
}

export interface HazardObject {
  id: string;
  organizationId: string;
  name: string;
  address: string;
  regNumber: string;
  factoryNumber?: string;
  hazardClass: HazardClass;
  technicalDevices?: OpoTechnicalDevice[];
  buildingsStructures?: OpoBuildingStructure[];
  characterizingInfo?: OpoCharacterizingInfo;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentItem {
  id: string;
  organizationId: string;
  hazardObjectId?: string;
  docType: string;
  title?: string;
  docNumber?: string;
  fileName: string;
  filePath?: string;
  fileSize?: number;
  fileType?: string;
  fileDataUrl?: string;
  fileSha256?: string;
  date: string;
  term: number; // 1-5 лет
  endDate: string;
  version: number;
  sourceTaskId?: string;
  projectId?: string;
  intakeRecordId?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExpertiseType = 'ТУ' | 'ЗС' | 'ТП' | 'ДК' | 'ДЛ';
export type ExpertiseStatusVerdict = 'in_progress' | 'approved' | 'registered' | 'expired' | 'rejected';

export interface Expertise {
  id: string;
  organizationId: string;
  hazardObjectId?: string;
  name: string;
  type: ExpertiseType;
  date: string;
  term: number; // 1-5 лет
  endDate: string;
  expertName: string;
  expertNames?: string[];
  importKey?: string;
  status: ExpertiseStatusVerdict;
  regNumber?: string;
  regDate?: string;
  conclusionNumber?: string;
  verdict?: string;
  expertiseObject?: string;
  objectPurpose?: string;
  expertOrgInn?: string;
  regionalOffice?: string;
  attachedDocuments?: string;
  applicantInn?: string;
  applicantName?: string;
  objectCategory?: string;
  fileName?: string;
  fileSize?: number;
  fileType?: string;
  fileDataUrl?: string;
  nomenclatureId?: string;
  nomenclatureIndex?: string;
  participants?: ExpertiseParticipant[];
  orderNumber?: string;
  orderDate?: string;
  objectSerialNumber?: string;
  objectUsageMode?: 'planned' | 'operating';
  createdAt: string;
  updatedAt: string;
}

export type LegalForm =
  | 'Акционерные общества'
  | 'Общества с ограниченной ответственностью'
  | 'Сельскохозяйственные производственные кооперативы'
  | 'Крестьянские (фермерские) хозяйства'
  | 'Индивидуальные предприниматели';

export const LEGAL_FORM_OPTIONS: LegalForm[] = [
  'Акционерные общества',
  'Общества с ограниченной ответственностью',
  'Сельскохозяйственные производственные кооперативы',
  'Крестьянские (фермерские) хозяйства',
  'Индивидуальные предприниматели',
];

export type OrgType = 'legal_entity' | 'individual_entrepreneur' | 'branch';

export const ORG_TYPE_LABELS: Record<OrgType, string> = {
  legal_entity: 'Юридическое лицо',
  individual_entrepreneur: 'Индивидуальный предприниматель',
  branch: 'Филиал',
};

export const ORG_TYPE_SHORT_LABELS: Record<OrgType, string> = {
  legal_entity: 'ЮЛ',
  individual_entrepreneur: 'ИП',
  branch: 'Филиал',
};

/** Для организаций без явно указанного типа (старые записи) считается юрлицом */
export const getOrgType = (org: Pick<Organization, 'orgType'>): OrgType =>
  org.orgType || 'legal_entity';

export interface BankDetails {
  bank: string;
  bik: string;
  settlementAccount: string;
  correspondentAccount: string;
}

export type OrgContactType =
  | 'director'
  | 'chief_engineer'
  | 'pb_specialist'
  | 'accountant'
  | 'other';

export const ORG_CONTACT_TYPE_LABELS: Record<OrgContactType, string> = {
  director: 'Руководитель',
  chief_engineer: 'Главный инженер',
  pb_specialist: 'Специалист по ПБ',
  accountant: 'Бухгалтер',
  other: 'Прочее',
};

export interface OrgContact {
  id: string;
  organizationId: string;
  /** ФИО — обязательное поле */
  fullName: string;
  position?: string;
  phone?: string;
  email?: string;
  contactType: OrgContactType;
  /** Основной контакт может быть только один по организации */
  isPrimary: boolean;
  /** Мягкое удаление: контакт остаётся в архиве данных */
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Organization {
  id: string;
  name: string;
  shortName?: string;
  orgType?: OrgType;
  legalForm?: LegalForm | string;
  inn: string;
  kpp?: string;
  ogrn?: string;
  ogrnip?: string;
  phone: string;
  responsiblePhone?: string;
  email: string;
  additionalEmail?: string;
  address?: string;
  legalAddress?: string;
  actualAddress?: string;
  homeAddress?: string;
  director?: string;
  directorPosition?: string;
  bankDetails?: BankDetails;
  parentOrganizationId?: string;
  archived?: boolean;
  contactPerson?: string;
  addedDate: string;
  allowNotifications: boolean;
  opoCount?: number;
  expiredDocs?: number;
  expiredExpertise?: number;
  createdAt: string;
  updatedAt: string;
}

export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'new' | 'in_progress' | 'waiting' | 'paused' | 'review' | 'done' | 'cancelled';

export type TaskType =
  | 'expertiza_pb'
  | 'pmla'
  | 'audit_pb'
  | 'declaration_pb'
  | 'passport_pb'
  | 'polozhenie_pk'
  | 'plarn'
  | 'dogovor'
  | 'consultation'
  | 'other';

export type ExpertiseLifecycleStatus =
  | 'planned'    // Запланирован выезд
  | 'drafting'   // На оформлении
  | 'completed'  // Экспертиза оформлена
  | 'registered';// Внесена в реестр экспертиз

export interface TaskChecklistGroup {
  id: string;
  title: string;
  sortOrder: number;
  createdAt?: string;
}

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  checklistId?: string;
  text: string;
  isChecked: boolean;
  checkedAt?: string;
  checkedBy?: string;
  checkedByName?: string;
  sortOrder: number;
  assigneeId?: string;
  dueDate?: string;
}

export interface TaskOpoLink {
  id: string;
  taskId: string;
  opoId?: string;
  opoName?: string;
  isManual?: boolean;
  manualText?: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
  mentions?: string[];
  attachments?: TaskAttachment[];
  notifyUsers?: boolean;
}

export interface TaskHistoryItem {
  id: string;
  taskId: string;
  userId: string;
  userName: string;
  action: string;
  oldValue?: string;
  newValue?: string;
  timestamp: string;
}

export interface TaskAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  uploadedAt: string;
  uploadedBy?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  organizationId: string;
  assigneeId: string;
  assigneeIds: string[];
  headExecutorId?: string;
  authorId: string;
  createdAt: string;
  deadline: string;
  reminder?: string;
  priority: TaskPriority;
  status: TaskStatus;
  taskType: TaskType;
  expertiseId?: string;
  tags: string[];
  templateTasks?: string[];
  isTemplateBased?: boolean;
  expertiseStatus?: ExpertiseLifecycleStatus;
  expertiseNumber?: string;
  expertiseDate?: string;
  plannedVisitDate?: string;
  registryNumber?: string;
  registryDate?: string;
  fileUrl?: string;
  fileName?: string;
  attachments?: TaskAttachment[];
  linkedDocumentIds?: string[];
  /** Устаревшая одиночная зависимость; сохраняется для обратной совместимости. */
  predecessorId?: string;
  /** Фактические зависимости задачи внутри проекта (может быть несколько). */
  dependsOnTaskIds?: string[];
  projectId?: string;
  projectStageId?: string;
  projectTemplateId?: string;
  nomenclatureId?: string;
  nomenclatureIndex?: string;
  updatedAt: string;
  completedAt?: string;
  completedBy?: string;
  completedByName?: string;
  isWaiting?: boolean;
  waitingReason?: string;
  waitingUpdatedAt?: string;
  archived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  checklists?: TaskChecklistGroup[];
  checklist?: TaskChecklistItem[];
  opoLinks?: TaskOpoLink[];
}

export interface ExpertiseNumbering {
  id: number;
  expertiseType: string;
  prefix: string;
  currentNumber: number;
  updatedAt: string;
}

export interface NomenclatureCounters {
  expertizaNumber: number;
  pmlaNumber: number;
  auditNumber: number;
  declarationNumber: number;
  contractNumber: number;
}

export interface ChecklistTemplate {
  id: number;
  taskType: TaskType;
  stepNumber: number;
  stepText: string;
}

export interface ProjectTemplateTask {
  title: string;
  taskType: TaskType;
  priority: TaskPriority;
  /** Плановый срок в днях от даты старта проекта. */
  daysToDeadline: number;
  /** Устаревшая одиночная зависимость; поддерживается для старых шаблонов. */
  predecessorIndex?: number;
  /** Несколько предыдущих задач этапа. */
  predecessorIndexes?: number[];
  /** Необязательную задачу можно исключить при создании проекта. */
  isMandatory?: boolean;
  description?: string;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  tasks: ProjectTemplateTask[];
  createdAt: string;
}

export type ProjectStatus = 'new' | 'in_progress' | 'paused' | 'completed' | 'cancelled';

export type ProjectStageStatus = 'pending' | 'ready' | 'active' | 'completed' | 'skipped';

export interface ProjectStage {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  order: number;
  isMandatory: boolean;
  taskIds: string[];
  plannedStartDate?: string;
  plannedEndDate?: string;
  status: ProjectStageStatus;
  completedAt?: string;
}

export interface ProjectDependency {
  id: string;
  projectId: string;
  taskId: string;
  dependsOnTaskId: string;
  type: 'finish_to_start';
}

export interface Project {
  id: string;
  number: string;
  name: string;
  description: string;
  organizationId: string;
  hazardObjectId?: string;
  /** Вид работ, если проект создан вручную. */
  taskType?: TaskType;
  templateId?: string;
  templateName?: string;
  managerId: string;
  assigneeIds: string[];
  startDate: string;
  plannedEndDate: string;
  actualEndDate?: string;
  status: ProjectStatus;
  pauseReason?: string;
  cancelReason?: string;
  /** Ключ идемпотентности, защищает от повторного создания при двойной отправке. */
  creationKey?: string;
  stages: ProjectStage[];
  dependencies: ProjectDependency[];
  createdAt: string;
  updatedAt: string;
}

export interface ImportReport {
  id: string;
  userId: string;
  fileName: string;
  added: number;
  updated: number;
  duplicates: number;
  errors: number;
  reportData?: any;
  createdAt: string;
}

export interface ZepbRegistryRecord {
  id: string;
  regNumber: string; // A: Рег. номер (уникальный ключ дедупликации)
  regDate: string; // B: Дата регистрации
  erulNumber: string; // C: Номер ЕРУЛ
  applicant: string; // D: Заявитель
  applicantInnIp: string; // E: ИНН заявителя-ИП
  applicantInnOrg: string; // F: ИНН заявителя-организации
  termUntil: string; // G: Срок до (поддержка sentinel 9999-01-01)
  zepbName: string; // H: Наименование ЗЭПБ
  expertiseObject: string; // I: Объект экспертизы
  expertOrgName: string; // J: Наименование экспертной организации
  expertOrgInn: string; // K: ИНН экспертной организации (текст с ведущими нулями)
  conclusionVerdict: string; // L: Вывод заключения
  conclusionNumber: string; // M: № заключения от экспертной организации (trimmed)
  signingDate: string; // N: Дата подписания ЗЭПБ
  exclusionDate: string; // O: Дата исключения из реестра
  registryStatus?: string; // Статус (из расширенной выгрузки)
  tempNumber?: string; // Временный №
  tempNumberDate?: string; // Дата присвоения ВР №
  linkedExpertiseId?: string; // Ручная привязка к существующей Expertise (без изменения Expertise)
  linkedAt?: string;
  linkedByUserId?: string;
  importBatchId?: string;
  importedAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  username: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  changes?: Record<string, any>;
  createdAt: string;
}

export interface NotificationSettings {
  id: string;
  enabled: boolean;
  scheduleTime: string;
  scheduleFrequency: 'daily' | 'weekly' | 'monthly';
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPassword?: string;
  smtpFrom: string;
}

export type UserNotificationType = 'task_mention' | 'task_comment';

export interface UserNotification {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type: UserNotificationType;
  title: string;
  message: string;
  taskId: string;
  commentId: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string;
}

export type SectionId =
  | 'organizations'
  | 'tasks'
  | 'projects'
  | 'expertises'
  | 'intake'
  | 'npa'
  | 'calendar'
  | 'reports'
  | 'settings';

export type ReportViewConfigId =
  | 'summary'
  | 'trends'
  | 'opos'
  | 'expertises'
  | 'expirations'
  | 'workload';

export type TableConfigId =
  | 'organizations'
  | 'tasks'
  | 'expertises_crm'
  | 'expertises_zepb';

export interface AccessConfigItem<TId extends string = string> {
  id: TId;
  label: string;
  description?: string;
  enabled: boolean;
  order: number;
  hiddenForRoles: UserRole[];
}

export interface UiConfigState {
  sections: AccessConfigItem<SectionId>[];
  reportViews: AccessConfigItem<ReportViewConfigId>[];
  tables: Record<TableConfigId, AccessConfigItem<string>[]>;
}

// ==================== СПРАВОЧНИК НПА (Раздел 2) ====================
export type NpaStatus = 'active' | 'repealed' | 'replaced';

export type NpaRelationType = 'prev_edition' | 'new_edition' | 'replaced_by' | 'repeals';

export interface NpaFile {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  uploadedAt: string;
  uploadedBy: string;
  roleLabel?: string; // Основная редакция / Приложение / Доп. материал
  isArchived?: boolean;
  replacedAt?: string;
}

export interface NpaRelation {
  id: string;
  type: NpaRelationType;
  targetNpaId: string;
  note?: string;
  createdAt: string;
}

export interface NpaHistoryEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
}

export interface NpaDocument {
  id: string;
  docType: string;
  number: string;
  adoptedDate: string;
  fullTitle: string;
  shortTitle: string;
  issuingBody: string;
  topic: string;
  effectiveDate: string;
  expiryDate?: string;
  status: NpaStatus;
  statusManualOverride?: boolean;
  officialSourceUrl?: string;
  files: NpaFile[];
  comment?: string;
  relations: NpaRelation[];
  history: NpaHistoryEntry[];
  createdAt: string;
  authorId: string;
  authorName: string;
  updatedAt: string;
}

export interface NpaDictionaries {
  docTypes: string[];
  topics: string[];
  operatorCanEditNpa: boolean;
}

// ==================== НОМЕНКЛАТУРА ДЕЛ И ДОКУМЕНТОВ (Раздел 3) ====================
export type NomenclatureStatus = 'active' | 'archived';

export interface NomenclatureHistoryEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
}

export interface NomenclatureItem {
  id: string;
  index: string;
  title: string;
  docType: string;
  taskType?: TaskType;
  prefix: string;
  nextSequence: number;
  retentionPeriod: string;
  note?: string;
  status: NomenclatureStatus;
  usedCount: number;
  createdAt: string;
  authorId: string;
  authorName: string;
  updatedAt: string;
  history: NomenclatureHistoryEntry[];
}

// ==================== ГЕНЕРАЦИЯ ДОКУМЕНТОВ DOCX (Раздел 4) ====================
export type DocxTemplateScope = 'expertise' | 'task' | 'both';

export interface DocxTemplate {
  id: string;
  name: string;
  description?: string;
  scope: DocxTemplateScope;
  taskTypes: TaskType[];
  fileName?: string;
  fileDataUrl?: string;
  bodyTemplate: string;
  placeholders: string[];
  createdAt: string;
  updatedAt: string;
  authorName: string;
}

export interface ExpertiseParticipant {
  id: string;
  fullName: string;
  role: string;
  certificateType?: string;
  certificateNumber?: string;
  attestationArea?: string;
  category?: string;
  issuedAt?: string;
  validUntil?: string;
}

export type ExpertOrgEmployeeCategory =
  | 'expert_epb'
  | 'ndt_specialist'
  | 'manager'
  | 'staff';

export const EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS: Record<
  ExpertOrgEmployeeCategory,
  string
> = {
  expert_epb: 'Эксперт ЭПБ',
  ndt_specialist: 'Специалист НК',
  manager: 'Руководитель / ГИП',
  staff: 'Инженер / специалист',
};

export interface ExpertOrgEmployee {
  id: string;
  fullName: string;
  position: string;
  category: ExpertOrgEmployeeCategory;
  attestationNumber?: string;
  attestationArea?: string;
  expertCategory?: string;
  attestationIssuedAt?: string;
  attestationValidUntil?: string;
  ndtMethods?: string[];
  phone?: string;
  email?: string;
  isActive: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpertOrgProfile {
  fullName: string;
  shortName: string;
  legalAddress: string;
  postalAddress: string;
  inn: string;
  kpp: string;
  ogrn?: string;
  phone: string;
  email: string;
  directorPosition: string;
  directorName: string;
  city: string;
  licenseNumber: string;
  licenseDate: string;
  licenseTempNumber: string;
  licenseTerm: string;
  licenseIsUnlimited?: boolean;
  licenseValidUntil?: string;
  licenseAuthority?: string;
  licenseWorkTypes?: ExpertiseType[];
  licenseNotes?: string;
  lnkCertNumber: string;
  lnkRegDate: string;
  lnkValidUntil: string;
  lnkName?: string;
  lnkAccreditationBody?: string;
  lnkHeadName?: string;
  lnkAddress?: string;
  lnkMethods?: string[];
  lnkObjectsScope?: string;
}

export type CalendarEventType =
  | 'meeting'
  | 'visit'
  | 'inspection'
  | 'deadline'
  | 'reminder'
  | 'other';

export const CALENDAR_EVENT_TYPE_LABELS: Record<CalendarEventType, string> = {
  meeting: 'Совещание / встреча',
  visit: 'Выезд на ОПО',
  inspection: 'Проверка / обследование',
  deadline: 'Контрольный срок',
  reminder: 'Напоминание',
  other: 'Прочее событие',
};

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  eventType: CalendarEventType;
  description?: string;
  taskId?: string;
  organizationId?: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export type CalendarColorKey =
  | 'blue'
  | 'purple'
  | 'amber'
  | 'emerald'
  | 'cyan'
  | 'indigo'
  | 'orange'
  | 'rose'
  | 'teal'
  | 'slate';

export type TaskTypeCalendarColors = Record<TaskType, CalendarColorKey>;

// ==================== ШАБЛОНЫ E-MAIL ПИСЕМ ====================
export type EmailTemplateCategory =
  | 'documents_request'
  | 'visit_notice'
  | 'draft_ready'
  | 'rtn_registered'
  | 'renewal_reminder'
  | 'general';

export type DocumentLibraryCategory =
  | 'contract_form'
  | 'regulation'
  | 'checklist_memo'
  | 'application_form'
  | 'commercial_offer'
  | 'other';

export interface DocumentLibraryItem {
  id: string;
  name: string;
  category: DocumentLibraryCategory;
  description?: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  dataUrl?: string;
  createdAt: string;
  updatedAt: string;
  authorName: string;
}

export interface EmailTemplateAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  uploadedAt: string;
  uploadedBy?: string;
}

export interface EmailTemplateVersion {
  id: string;
  version: number;
  name: string;
  category: EmailTemplateCategory;
  subject: string;
  body: string;
  description?: string;
  attachments?: EmailTemplateAttachment[];
  libraryDocumentIds?: string[];
  savedAt: string;
  savedBy: string;
  comment?: string;
  restoredFromVersion?: number;
}

export interface EmailTemplate {
  id: string;
  name: string;
  category: EmailTemplateCategory;
  subject: string;
  body: string;
  description?: string;
  attachments?: EmailTemplateAttachment[];
  libraryDocumentIds?: string[];
  isDefault?: boolean;
  version?: number;
  versions?: EmailTemplateVersion[];
  createdAt: string;
  updatedAt: string;
  authorName: string;
}

// ==================== ПОТОК РАСПОЗНАВАНИЯ ДОКУМЕНТОВ И ИСТОРИЯ ПРАВОК ====================
export type IntakeEntityType = 'organization' | 'hazard_object' | 'expertise' | 'document';

export interface IntakeCorrectionEntry {
  entityType: IntakeEntityType;
  entityId?: string;
  fieldKey: string;
  fieldLabel: string;
  sourceExcerpt?: string;
  recognizedValue: string;
  previousCrmValue: string;
  finalValue: string;
  decision: 'accepted' | 'edited' | 'rejected';
}

export interface IntakeAuditRecord {
  id: string;
  fileName: string;
  fileFormat: string;
  fileSha256: string;
  detectedDocKind: string;
  targetOrganizationId?: string;
  targetHazardObjectId?: string;
  targetExpertiseId?: string;
  targetDocumentId?: string;
  targetTaskId?: string;
  targetProjectId?: string;
  confirmedByUserId: string;
  confirmedByName: string;
  confirmedAt: string;
  corrections: IntakeCorrectionEntry[];
}

// ==================== НАПОЛНЯЕМЫЕ СПРАВОЧНИКИ CRM ====================
export type ReferenceDictionaryKey =
  | 'expertiseNamesTu'
  | 'expertiseNamesZs'
  | 'expertiseNamesTp'
  | 'expertiseNamesDk'
  | 'expertiseNamesDl'
  | 'opoFullNames'
  | 'opoTypicalNames'
  | 'opoSectionCodes'
  | 'oktmoCodes'
  | 'siteNames'
  | 'expertisePurposes';

export interface OpoAutoFillRule {
  id: string;
  fullName: string;
  typicalName: string;
  industryCode: string;
}

export interface CrmReferenceDictionaries {
  expertiseNamesTu: string[];
  expertiseNamesZs: string[];
  expertiseNamesTp: string[];
  expertiseNamesDk: string[];
  expertiseNamesDl: string[];
  opoFullNames: string[];
  opoTypicalNames: string[];
  opoSectionCodes: string[];
  oktmoCodes: string[];
  siteNames: string[];
  expertisePurposes: string[];
  opoAutoFillRules: OpoAutoFillRule[];
}
