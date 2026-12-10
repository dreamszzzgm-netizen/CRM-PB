import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Organization,
  Task,
  HazardObject,
  DocumentItem,
  Expertise,
  ExpertiseStatusVerdict,
  User,
  AuditLog,
  NotificationSettings,
  ZepbRegistryRecord,
  ImportReport,
  UiConfigState,
  OrgContact,
  ORG_CONTACT_TYPE_LABELS,
  SectionId,
  NpaDocument,
  NpaDictionaries,
  NomenclatureItem,
  DocxTemplate,
  CalendarEventItem,
  TaskTypeCalendarColors,
  TaskChecklistItem,
  TaskType,
  TaskStatus,
  EmailTemplate,
  DocumentLibraryCategory,
  DocumentLibraryItem,
  Project,
  ProjectStatus,
  ExpertOrgProfile,
  ExpertOrgEmployee,
  UserNotification,
  IntakeAuditRecord,
  CrmReferenceDictionaries,
  ReferenceDictionaryKey,
} from '../types';
import {
  initStorage,
  subscribeStorage,
  getCurrentUser,
  setCurrentUser as setStorageCurrentUser,
  getUsers,
  getOrganizations,
  getOrgContacts,
  getTasks,
  getProjects,
  createProject as createStorageProject,
  updateProject as updateStorageProject,
  setProjectStatus as setStorageProjectStatus,
  addProjectTask as addStorageProjectTask,
  activateProjectStage as activateStorageProjectStage,
  skipProjectStage as skipStorageProjectStage,
  reorderProjectStages as reorderStorageProjectStages,
  getHazardObjects,
  getDocuments,
  getExpertises,
  getAuditLogs,
  getNotificationSettings,
  getUserNotifications,
  markNotificationAsRead as markStorageNotificationAsRead,
  markAllNotificationsAsRead as markAllStorageNotificationsAsRead,
  getZepbRegistry,
  getImportReports,
  getUiConfig,
  getNpaDocuments,
  getNpaDictionaries,
  getNomenclatureItems,
  getDocxTemplates,
  saveOrganization,
  deleteOrganization as deleteStorageOrganization,
  saveOrgContact,
  deleteOrgContact as deleteStorageOrgContact,
  setOrganizationArchived as archiveStorageOrganization,
  saveTask,
  deleteTask as deleteStorageTask,
  bulkUpdateTasksStatus as bulkUpdateStorageTasksStatus,
  bulkUpdateTasksAssignee as bulkUpdateStorageTasksAssignee,
  bulkDeleteTasks as bulkDeleteStorageTasks,
  cloneTask as cloneStorageTask,
  setTaskArchived as setStorageTaskArchived,
  setTaskWaiting as setStorageTaskWaiting,
  registerTaskReceivedDocument as registerStorageTaskReceivedDocument,
  linkExistingDocumentToTask as linkStorageExistingDocumentToTask,
  unlinkDocumentFromTask as unlinkStorageDocumentFromTask,
  type RegisterTaskReceivedDocumentInput,
  toggleTaskChecklistItem as toggleStorageChecklistItem,
  setAllTaskChecklistItems as setAllStorageChecklistItems,
  addTaskChecklistGroup as addStorageChecklistGroup,
  renameTaskChecklistGroup as renameStorageChecklistGroup,
  deleteTaskChecklistGroup as deleteStorageChecklistGroup,
  addTaskChecklistItem as addStorageChecklistItem,
  updateTaskChecklistItem as updateStorageChecklistItem,
  deleteTaskChecklistItem as deleteStorageChecklistItem,
  reorderTaskChecklistItem as reorderStorageChecklistItem,
  appendTemplateChecklistItems as appendStorageTemplateChecklistItems,
  clearCompletedChecklistItems as clearStorageCompletedChecklistItems,
  saveHazardObject,
  deleteHazardObject as deleteStorageHazardObject,
  saveDocument,
  deleteDocument as deleteStorageDocument,
  saveExpertise,
  deleteExpertise as deleteStorageExpertise,
  bulkUpdateExpertisesStatus as bulkUpdateStorageExpertisesStatus,
  bulkDeleteExpertisesAndRegistry as bulkDeleteStorageExpertisesAndRegistry,
  applyProjectTemplate as applyStorageProjectTemplate,
  saveNotificationSettings,
  saveUiConfig as saveStorageUiConfig,
  resetUiConfig as resetStorageUiConfig,
  importZepbRegistry as importStorageZepbRegistry,
  createOrganizationsFromZepb as createStorageOrganizationsFromZepb,
  deleteZepbRegistryRecord as deleteStorageZepbRegistryRecord,
  saveNpaDocument as saveStorageNpaDocument,
  saveNpaDictionaries as saveStorageNpaDictionaries,
  saveNomenclatureItem as saveStorageNomenclatureItem,
  archiveNomenclatureItem as archiveStorageNomenclatureItem,
  generateNomenclatureNumber as generateStorageNomenclatureNumber,
  type GenerateNomenclatureNumberOptions,
  saveDocxTemplate as saveStorageDocxTemplate,
  deleteDocxTemplate as deleteStorageDocxTemplate,
  getCalendarEvents,
  saveCalendarEvent as saveStorageCalendarEvent,
  deleteCalendarEvent as deleteStorageCalendarEvent,
  getCalendarTaskColors,
  saveCalendarTaskColors as saveStorageCalendarTaskColors,
  resetCalendarTaskColors as resetStorageCalendarTaskColors,
  getEmailTemplates,
  saveEmailTemplate as saveStorageEmailTemplate,
  restoreEmailTemplateVersion as restoreStorageEmailTemplateVersion,
  deleteEmailTemplate as deleteStorageEmailTemplate,
  resetEmailTemplatesToDefaults as resetStorageEmailTemplates,
  recordEmailComposeAudit,
  getDocumentLibrary,
  saveDocumentLibraryItem as saveStorageDocumentLibraryItem,
  deleteDocumentLibraryItem as deleteStorageDocumentLibraryItem,
  syncLibraryDocumentTemplateLinks as syncStorageLibraryDocumentTemplates,
  getExpertOrgProfile,
  saveExpertOrgProfile as saveStorageExpertOrgProfile,
  getExpertOrgEmployees,
  saveExpertOrgEmployee as saveStorageExpertOrgEmployee,
  deleteExpertOrgEmployee as deleteStorageExpertOrgEmployee,
  getIntakeHistory,
  saveIntakeAuditRecord as saveStorageIntakeAuditRecord,
  getReferenceDictionaries,
  saveReferenceDictionaries as saveStorageReferenceDictionaries,
  addReferenceDictionaryItem as addStorageReferenceDictionaryItem,
  resetToDemoData as resetStorageDemoData,
  logAudit,
  type CreateProjectInput,
} from '../lib/storage';
import { getDefaultUiConfig, getVisibleConfigItems } from '../lib/ui-config';
import { PROJECT_STATUS_META } from '../lib/project-management';
import { ZepbParsedRow } from '../lib/zepb-import';
import type { ZepbOrgCreateInput } from '../lib/zepb-org-sync';
import {
  buildRegistryApplicationValues,
  getMissingRegistryApplicationFields,
  isClosedTaskStatus,
} from '../lib/registry-application';
import { TASK_STATUS_META } from '../lib/checklist-templates';
import { EXPERTISE_STATUS_OPTIONS } from '../lib/expertise-draft';
import { partitionBulkStatusTargets } from '../lib/task-bulk';

export type ActiveTab = SectionId;
export type OrgDetailSubTab =
  | 'overview'
  | 'opos'
  | 'expertises'
  | 'tasks'
  | 'documents'
  | 'calendar'
  | 'contacts'
  | 'contracts'
  | 'history';
export type OrgQuickViewFilter = 'all' | 'attention' | 'archived';
export type ProjectDetailTab =
  | 'overview'
  | 'tasks'
  | 'stages'
  | 'documents'
  | 'participants'
  | 'calendar'
  | 'history';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export interface TaskDraftPreset {
  organizationId?: string;
  opoId?: string;
  projectId?: string;
  taskType?: TaskType;
  title?: string;
}

interface AppContextType {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currentUser: User;
  setCurrentUser: (user: User) => void;
  users: User[];
  organizations: Organization[];
  tasks: Task[];
  projects: Project[];
  hazardObjects: HazardObject[];
  documents: DocumentItem[];
  expertises: Expertise[];
  zepbRegistry: ZepbRegistryRecord[];
  importReports: ImportReport[];
  auditLogs: AuditLog[];
  notificationSettings: NotificationSettings;
  userNotifications: UserNotification[];
  unreadNotificationsCount: number;
  uiConfig: UiConfigState;
  npaDocuments: NpaDocument[];
  npaDictionaries: NpaDictionaries;
  referenceDictionaries: CrmReferenceDictionaries;
  nomenclatureItems: NomenclatureItem[];
  docxTemplates: DocxTemplate[];
  calendarEvents: CalendarEventItem[];
  calendarTaskColors: TaskTypeCalendarColors;
  emailTemplates: EmailTemplate[];
  documentLibrary: DocumentLibraryItem[];
  expertOrgProfile: ExpertOrgProfile;
  expertOrgEmployees: ExpertOrgEmployee[];
  intakeHistory: IntakeAuditRecord[];
  
  // Selected items for modals
  selectedOrgId: string | null;
  setSelectedOrgId: (id: string | null) => void;
  selectedOrgSubTab: OrgDetailSubTab;
  setSelectedOrgSubTab: (tab: OrgDetailSubTab) => void;
  openOrganizationDetail: (orgId: string, subTab?: OrgDetailSubTab) => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  selectedProjectId: string | null;
  setSelectedProjectId: (id: string | null) => void;
  selectedProjectTab: ProjectDetailTab;
  setSelectedProjectTab: (tab: ProjectDetailTab) => void;
  openProjectDetail: (projectId: string, tab?: ProjectDetailTab) => void;
  
  // Modal states
  isNewOrgOpen: boolean;
  setIsNewOrgOpen: (open: boolean) => void;
  isNewTaskOpen: boolean;
  setIsNewTaskOpen: (open: boolean) => void;
  taskDraftPreset: TaskDraftPreset | null;
  openNewTaskDialog: (preset?: TaskDraftPreset) => void;
  isProjectTemplateOpen: boolean;
  setIsProjectTemplateOpen: (open: boolean) => void;
  isProjectCreateOpen: boolean;
  setIsProjectCreateOpen: (open: boolean) => void;
  isNewExpertiseOpen: boolean;
  setIsNewExpertiseOpen: (open: boolean) => void;
  openNewExpertiseDialog: () => void;
  pendingExpertiseCardKey: string | null;
  setPendingExpertiseCardKey: (key: string | null) => void;

  // Global search & organization quick view filter
  globalSearch: string;
  setGlobalSearch: (s: string) => void;
  orgQuickViewFilter: OrgQuickViewFilter;
  setOrgQuickViewFilter: (view: OrgQuickViewFilter) => void;

  // Toast
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  // Actions
  createOrUpdateOrg: (
    org: Partial<Organization> & { name: string; inn: string },
    options?: { expectedUpdatedAt?: string }
  ) => Organization;
  deleteOrg: (id: string) => void;
  orgContacts: OrgContact[];
  createOrUpdateOrgContact: (contact: Partial<OrgContact> & { organizationId: string; fullName: string }) => OrgContact;
  deleteOrgContact: (id: string) => void;
  setOrgArchived: (id: string, archived: boolean) => void;
  createOrUpdateTask: (task: Partial<Task> & { title: string; organizationId: string }) => Task | null;
  deleteTask: (id: string) => void;
  bulkUpdateTasksStatus: (
    ids: string[],
    status: TaskStatus
  ) => { updatedCount: number; skippedCount: number };
  bulkUpdateTasksAssignee: (ids: string[], assigneeId: string) => number;
  bulkDeleteTasks: (ids: string[]) => number;
  cloneTask: (id: string) => Task | undefined;
  setTaskArchived: (id: string, archived: boolean) => Task | undefined;
  setTaskWaiting: (id: string, isWaiting: boolean, waitingReason?: string) => Task | undefined;
  registerTaskReceivedDocument: (
    taskId: string,
    input: RegisterTaskReceivedDocumentInput
  ) => { document: DocumentItem; task: Task };
  linkExistingDocumentToTask: (taskId: string, documentId: string) => Task | undefined;
  unlinkDocumentFromTask: (taskId: string, documentId: string) => Task | undefined;
  toggleChecklist: (taskId: string, itemId: string) => void;
  setAllTaskSubtasks: (taskId: string, isChecked: boolean, checklistId?: string) => void;
  addTaskChecklistGroup: (taskId: string, input: { title: string; presetItems?: string[] }) => void;
  renameTaskChecklistGroup: (taskId: string, groupId: string, title: string) => void;
  deleteTaskChecklistGroup: (taskId: string, groupId: string) => void;
  addTaskSubtask: (taskId: string, input: { text: string; assigneeId?: string; dueDate?: string; checklistId?: string }) => void;
  updateTaskSubtask: (
    taskId: string,
    itemId: string,
    patch: Partial<Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>>
  ) => void;
  deleteTaskSubtask: (taskId: string, itemId: string) => void;
  reorderTaskSubtask: (taskId: string, itemId: string, direction: 'up' | 'down') => void;
  appendTaskTemplateSubtasks: (taskId: string, checklistId?: string) => void;
  clearCompletedTaskSubtasks: (taskId: string, checklistId?: string) => void;
  createOrUpdateOpo: (opo: Partial<HazardObject> & { organizationId: string; name: string }) => HazardObject;
  deleteOpo: (id: string) => void;
  createOrUpdateDoc: (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }) => DocumentItem;
  deleteDoc: (id: string) => void;
  createOrUpdateExp: (exp: Partial<Expertise> & { organizationId: string; name: string }) => Expertise;
  deleteExp: (id: string) => void;
  bulkUpdateExpertisesStatus: (ids: string[], status: ExpertiseStatusVerdict) => number;
  bulkDeleteExpertisesAndRegistry: (params: {
    expertiseIds: string[];
    zepbRecordIds: string[];
  }) => { deletedExpertiseIds: string[]; deletedZepbIds: string[] };
  importZepbRecords: (
    rows: ZepbParsedRow[],
    fileName: string
  ) => { report: ImportReport; added: number; updated: number; duplicates: number; errors: number };
  createOrganizationsFromZepb: (
    candidates: ReadonlyArray<ZepbOrgCreateInput>
  ) => { created: Organization[]; skippedExisting: number; skippedInvalid: number };
  deleteZepbRecord: (recordId: string) => void;
  applyTemplate: (templateId: string, orgId: string, assigneeId?: string) => Task[];
  createProject: (input: CreateProjectInput) => { project: Project; tasks: Task[]; created: boolean };
  updateProject: (projectId: string, patch: Partial<Project>, options?: { reason?: string }) => Project;
  setProjectStatus: (projectId: string, status: ProjectStatus, reason?: string) => Project;
  addProjectTask: (
    projectId: string,
    task: Partial<Task> & { title: string; organizationId: string }
  ) => Task;
  activateProjectStage: (projectId: string, stageId: string) => Task | undefined;
  skipProjectStage: (projectId: string, stageId: string, skipped: boolean) => Project | undefined;
  reorderProjectStages: (
    projectId: string,
    stageId: string,
    direction: 'up' | 'down'
  ) => Project | undefined;
  updateSettings: (settings: NotificationSettings) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  updateUiConfig: (config: UiConfigState) => void;
  resetUiConfig: () => void;
  createOrUpdateNpa: (
    doc: Partial<NpaDocument> & { docType: string; number: string; fullTitle: string; shortTitle: string },
    options?: { replaceFileId?: string }
  ) => NpaDocument;
  updateNpaDictionaries: (dict: NpaDictionaries) => NpaDictionaries;
  createOrUpdateNomenclature: (
    item: Partial<NomenclatureItem> & { index: string; title: string; docType: string; prefix: string }
  ) => NomenclatureItem;
  toggleArchiveNomenclature: (id: string, archive: boolean) => void;
  issueNomenclatureNumber: (
    nomenclatureId: string,
    options?: GenerateNomenclatureNumberOptions
  ) => { number: string; item: NomenclatureItem };
  createOrUpdateDocxTemplate: (tpl: Partial<DocxTemplate> & { name: string; bodyTemplate: string }) => DocxTemplate;
  deleteDocxTemplate: (id: string) => void;
  createOrUpdateCalendarEvent: (
    event: Partial<CalendarEventItem> & { title: string; date: string }
  ) => CalendarEventItem;
  deleteCalendarEvent: (id: string) => void;
  updateCalendarTaskColors: (colors: Partial<TaskTypeCalendarColors>) => TaskTypeCalendarColors;
  resetCalendarTaskColors: () => TaskTypeCalendarColors;
  createOrUpdateEmailTemplate: (
    tpl: Partial<EmailTemplate> & {
      name: string;
      subject: string;
      body: string;
      versionComment?: string;
    }
  ) => EmailTemplate;
  restoreEmailTemplateVersion: (templateId: string, versionId: string) => EmailTemplate;
  deleteEmailTemplate: (id: string) => void;
  resetEmailTemplates: () => EmailTemplate[];
  logEmailCompose: (params: {
    templateName: string;
    recipientEmail?: string;
    expertiseId: string;
    expertiseLabel: string;
    deliveryMethod: 'mailto' | 'clipboard' | 'eml';
    attachmentsCount?: number;
  }) => void;
  createOrUpdateLibraryDocument: (
    doc: Partial<DocumentLibraryItem> & {
      name: string;
      category: DocumentLibraryCategory;
      fileName: string;
      fileSize: number;
      fileType: string;
    }
  ) => DocumentLibraryItem;
  deleteLibraryDocument: (id: string) => void;
  syncLibraryDocumentTemplates: (documentId: string, templateIds: string[]) => number;
  updateExpertOrgProfile: (profile: Partial<ExpertOrgProfile>, toastTitle?: string) => ExpertOrgProfile;
  createOrUpdateExpertOrgEmployee: (
    employee: Partial<ExpertOrgEmployee> & { fullName: string; position: string }
  ) => ExpertOrgEmployee;
  deleteExpertOrgEmployee: (id: string) => void;
  recordIntakeAudit: (record: Omit<IntakeAuditRecord, 'id' | 'confirmedAt'>) => IntakeAuditRecord;
  updateReferenceDictionaries: (dict: CrmReferenceDictionaries, toastTitle?: string) => CrmReferenceDictionaries;
  addReferenceDictionaryItem: (
    key: ReferenceDictionaryKey,
    value: string,
    options?: { typicalName?: string; industryCode?: string }
  ) => { dictionaries: CrmReferenceDictionaries; added: boolean; value: string };
  resetData: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

const VALID_SECTION_IDS: readonly SectionId[] = [
  'organizations',
  'tasks',
  'projects',
  'expertises',
  'intake',
  'npa',
  'calendar',
  'reports',
  'settings',
];

function readTabFromUrl(): ActiveTab | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab') as ActiveTab | null;
    return tab && (VALID_SECTION_IDS as readonly string[]).includes(tab) ? tab : null;
  } catch {
    return null;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => readTabFromUrl() || 'organizations');
  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('tab', tab);
        if (tab !== 'expertises') {
          ['source', 'status', 'q', 'sort', 'dir', 'page', 'pageSize', 'id'].forEach((param) =>
            url.searchParams.delete(param)
          );
        }
        window.history.replaceState(null, '', url.toString());
      } catch {
        // Ignore URL update errors
      }
    }
  }, []);
  const [currentUser, setCurUser] = useState<User>(getCurrentUser());
  const [users, setUsers] = useState<User[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgContacts, setOrgContacts] = useState<OrgContact[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [hazardObjects, setHazardObjects] = useState<HazardObject[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  const [zepbRegistry, setZepbRegistry] = useState<ZepbRegistryRecord[]>([]);
  const [importReports, setImportReports] = useState<ImportReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notificationSettings, setNotificationSettingsState] = useState<NotificationSettings>(getNotificationSettings());
  const [uiConfig, setUiConfigState] = useState<UiConfigState>(() => getDefaultUiConfig());
  const [npaDocuments, setNpaDocuments] = useState<NpaDocument[]>([]);
  const [npaDictionaries, setNpaDictionaries] = useState<NpaDictionaries>(() => getNpaDictionaries());
  const [referenceDictionaries, setReferenceDictionaries] = useState<CrmReferenceDictionaries>(() =>
    getReferenceDictionaries()
  );
  const [nomenclatureItems, setNomenclatureItems] = useState<NomenclatureItem[]>([]);
  const [docxTemplates, setDocxTemplates] = useState<DocxTemplate[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [calendarTaskColors, setCalendarTaskColors] = useState<TaskTypeCalendarColors>(() =>
    getCalendarTaskColors()
  );
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([]);
  const [documentLibrary, setDocumentLibrary] = useState<DocumentLibraryItem[]>([]);
  const [expertOrgProfile, setExpertOrgProfile] = useState<ExpertOrgProfile>(() => getExpertOrgProfile());
  const [expertOrgEmployees, setExpertOrgEmployees] = useState<ExpertOrgEmployee[]>(() => getExpertOrgEmployees());
  const [intakeHistory, setIntakeHistory] = useState<IntakeAuditRecord[]>(() => getIntakeHistory());
  const [userNotifications, setUserNotifications] = useState<UserNotification[]>(() => getUserNotifications());

  const [selectedOrgId, setSelectedOrgIdState] = useState<string | null>(null);
  const [selectedOrgSubTab, setSelectedOrgSubTab] = useState<OrgDetailSubTab>('overview');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectIdState] = useState<string | null>(null);
  const [selectedProjectTab, setSelectedProjectTab] = useState<ProjectDetailTab>('overview');

  const setSelectedProjectId = useCallback((id: string | null) => {
    setSelectedProjectIdState(id);
    if (!id) setSelectedProjectTab('overview');
  }, []);

  const openProjectDetail = useCallback(
    (projectId: string, tab: ProjectDetailTab = 'overview') => {
      setSelectedProjectIdState(projectId);
      setSelectedProjectTab(tab);
      setActiveTab('projects');
    },
    []
  );

  const setSelectedOrgId = useCallback((id: string | null) => {
    setSelectedOrgIdState(id);
    if (!id) {
      setSelectedOrgSubTab('overview');
    }
  }, []);

  const openOrganizationDetail = useCallback((orgId: string, subTab: OrgDetailSubTab = 'overview') => {
    setSelectedOrgSubTab(subTab);
    setSelectedOrgIdState(orgId);
  }, []);
  const [isNewOrgOpen, setIsNewOrgOpen] = useState<boolean>(false);
  const [isNewTaskOpen, setIsNewTaskOpenState] = useState<boolean>(false);
  const [taskDraftPreset, setTaskDraftPreset] = useState<TaskDraftPreset | null>(null);
  const setIsNewTaskOpen = useCallback((open: boolean) => {
    setIsNewTaskOpenState(open);
    if (!open) {
      setTaskDraftPreset(null);
    }
  }, []);
  const openNewTaskDialog = useCallback((preset?: TaskDraftPreset) => {
    setSelectedTaskId(null);
    setTaskDraftPreset(preset || null);
    setIsNewTaskOpenState(true);
  }, []);
  const [isProjectTemplateOpen, setIsProjectTemplateOpen] = useState<boolean>(false);
  const [isProjectCreateOpen, setIsProjectCreateOpen] = useState<boolean>(false);
  const [isNewExpertiseOpen, setIsNewExpertiseOpen] = useState<boolean>(false);
  const [pendingExpertiseCardKey, setPendingExpertiseCardKey] = useState<string | null>(null);
  const openNewExpertiseDialog = useCallback(() => {
    setPendingExpertiseCardKey(null);
    setActiveTab('expertises');
    setIsNewExpertiseOpen(true);
  }, [setActiveTab]);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [orgQuickViewFilter, setOrgQuickViewFilter] = useState<OrgQuickViewFilter>('all');

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshData = useCallback(() => {
    setUsers(getUsers());
    setOrganizations(getOrganizations());
    setOrgContacts(getOrgContacts());
    setTasks(getTasks());
    setProjects(getProjects());
    setHazardObjects(getHazardObjects());
    setDocuments(getDocuments());
    setExpertises(getExpertises());
    setZepbRegistry(getZepbRegistry());
    setImportReports(getImportReports());
    setAuditLogs(getAuditLogs());
    setNotificationSettingsState(getNotificationSettings());
    setUiConfigState(getUiConfig());
    setNpaDocuments(getNpaDocuments());
    setNpaDictionaries(getNpaDictionaries());
    setReferenceDictionaries(getReferenceDictionaries());
    setNomenclatureItems(getNomenclatureItems());
    setDocxTemplates(getDocxTemplates());
    setCalendarEvents(getCalendarEvents());
    setCalendarTaskColors(getCalendarTaskColors());
    setEmailTemplates(getEmailTemplates());
    setDocumentLibrary(getDocumentLibrary());
    setExpertOrgProfile(getExpertOrgProfile());
    setExpertOrgEmployees(getExpertOrgEmployees());
    setIntakeHistory(getIntakeHistory());
    const activeUser = getCurrentUser();
    setCurUser(activeUser);
    setUserNotifications(getUserNotifications(activeUser.id));
  }, []);

  useEffect(() => {
    initStorage();
    refreshData();
    const unsub = subscribeStorage(() => {
      refreshData();
    });
    return () => {
      unsub();
    };
  }, [refreshData]);

  // Redirect activeTab automatically if current section is disabled or hidden for active role
  useEffect(() => {
    const visibleSections = getVisibleConfigItems(uiConfig.sections, currentUser.role, {
      protectAdminSettingsId: 'settings',
    });
    if (visibleSections.length > 0 && !visibleSections.some((s) => s.id === activeTab)) {
      setActiveTab(visibleSections[0].id);
    }
  }, [activeTab, currentUser.role, uiConfig, setActiveTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const nextTab = readTabFromUrl();
      if (nextTab) {
        setActiveTabState(nextTab);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSetCurrentUser = (user: User) => {
    setStorageCurrentUser(user);
    setCurUser(user);
    setUserNotifications(getUserNotifications(user.id));
    addToast({
      type: 'info',
      title: 'Смена пользователя',
      message: `Вы вошли как: ${user.fullName} (${user.role.toUpperCase()})`,
    });
  };

  const unreadNotificationsCount = userNotifications.filter((n) => !n.isRead).length;

  const markNotificationRead = useCallback((notificationId: string) => {
    markStorageNotificationAsRead(notificationId);
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    markAllStorageNotificationsAsRead(currentUser.id);
  }, [currentUser.id]);

  const runStorageAction = <T,>(actionName: string, fn: () => T): T => {
    try {
      return fn();
    } catch (error) {
      addToast({
        type: 'error',
        title: `Ошибка: ${actionName}`,
        message:
          error instanceof Error
            ? error.message
            : 'Не удалось сохранить изменения в локальном хранилище браузера.',
      });
      throw error;
    }
  };

  const createOrUpdateOrg = (
    org: Partial<Organization> & { name: string; inn: string },
    options?: { expectedUpdatedAt?: string }
  ) => {
    const isNew = !org.id;
    const res = runStorageAction(
      isNew ? 'не удалось добавить организацию' : 'не удалось сохранить организацию',
      () => saveOrganization(org, options)
    );
    addToast({
      type: 'success',
      title: isNew ? 'Организация добавлена' : 'Данные сохранены',
      message: res.name,
    });
    return res;
  };

  const deleteOrg = (id: string) => {
    runStorageAction('не удалось удалить организацию', () => {
      deleteStorageOrganization(id);
    });
    if (selectedOrgId === id) setSelectedOrgId(null);
    addToast({
      type: 'info',
      title: 'Организация удалена',
      message: 'Связанные ОПО, документы, экспертизы и контакты удалены',
    });
  };

  const createOrUpdateOrgContact = (contact: Partial<OrgContact> & { organizationId: string; fullName: string }) => {
    const isNew = !contact.id;
    const res = runStorageAction('не удалось сохранить контакт', () => saveOrgContact(contact));
    addToast({
      type: 'success',
      title: isNew ? 'Контактное лицо добавлено' : 'Контакт обновлён',
      message: res.fullName,
    });
    return res;
  };

  const deleteOrgContact = (id: string) => {
    runStorageAction('не удалось удалить контакт', () => {
      deleteStorageOrgContact(id);
    });
    addToast({
      type: 'info',
      title: 'Контактное лицо удалено',
      message: 'Данные контакта сохранены в архиве данных',
    });
  };

  const setOrgArchived = (id: string, archived: boolean) => {
    runStorageAction('не удалось обновить статус архива', () => {
      archiveStorageOrganization(id, archived);
    });
    const org = organizations.find((o) => o.id === id);
    addToast({
      type: archived ? 'info' : 'success',
      title: archived ? 'Организация помещена в архив' : 'Организация восстановлена из архива',
      message: org?.name,
    });
  };

  const createOrUpdateTask = (taskData: Partial<Task> & { title: string; organizationId: string }) => {
    const isNew = !taskData.id;

    const taskTypeToCheck = taskData.taskType || tasks.find((t) => t.id === taskData.id)?.taskType;
    if (isClosedTaskStatus(taskData.status) && taskTypeToCheck === 'expertiza_pb') {
      const linkedTask = tasks.find((t) => t.id === taskData.id);
      const expertiseId = taskData.expertiseId || linkedTask?.expertiseId;
      const expertise = expertises.find((e) => e.id === expertiseId);
      const organization = organizations.find((o) => o.id === (taskData.organizationId || linkedTask?.organizationId));
      const opoId = taskData.opoLinks?.[0]?.opoId || linkedTask?.opoLinks?.[0]?.opoId;
      const opo = hazardObjects.find((o) => o.id === opoId);
      const values = buildRegistryApplicationValues({
        task: taskData as any,
        expertise,
        organization,
        opo,
        participants: expertise?.participants,
        nomenclature: nomenclatureItems.find((n) => n.id === (taskData.nomenclatureId || linkedTask?.nomenclatureId)),
      });
      const missing = getMissingRegistryApplicationFields(values);
      if (missing.length > 0) {
        logAudit({
          userId: currentUser.id,
          username: currentUser.username,
          action: 'blocked_task_close',
          entityType: 'task',
          entityId: taskData.id || '',
          details: `Попытка закрыть задачу «${taskData.title}» заблокирована: незаполнены поля заявления (${missing.map((f) => f.key).join(', ')})`,
        });
        addToast({
          type: 'error',
          title: 'Задача не закрыта',
          message: `Не заполнены поля заявления: ${missing.map((f) => f.label).slice(0, 3).join(', ')}${missing.length > 3 ? ` и ещё ${missing.length - 3}` : ''}`,
        });
        return null;
      }
    }

    const res = runStorageAction(
      isNew ? 'не удалось создать задачу' : 'не удалось обновить задачу',
      () => saveTask(taskData)
    );
    addToast({
      type: 'success',
      title: isNew ? 'Задача создана' : 'Задача обновлена',
      message: res.title,
    });
    return res;
  };

  const deleteTask = (id: string) => {
    deleteStorageTask(id);
    if (selectedTaskId === id) setSelectedTaskId(null);
    addToast({
      type: 'info',
      title: 'Задача удалена',
    });
  };

  const bulkUpdateTasksStatus = (ids: string[], status: TaskStatus) => {
    if (currentUser.role === 'viewer') {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Режим просмотра не позволяет изменять задачи',
      });
      return { updatedCount: 0, skippedCount: 0 };
    }

    const { allowed, blocked } = partitionBulkStatusTargets({
      taskIds: ids,
      nextStatus: status,
      tasks,
      organizations,
      hazardObjects,
      expertises,
      nomenclatureItems,
    });

    for (const item of blocked) {
      logAudit({
        userId: currentUser.id,
        username: currentUser.username,
        action: 'blocked_task_close',
        entityType: 'task',
        entityId: item.task.id,
        details: `Попытка закрыть задачу «${item.task.title}» заблокирована: незаполнены поля заявления (${item.missingFields.map((f) => f.key).join(', ')})`,
      });
    }

    const updated =
      allowed.length > 0
        ? runStorageAction('не удалось обновить статус задач', () =>
            bulkUpdateStorageTasksStatus(
              allowed.map((item) => item.id),
              status
            )
          )
        : [];

    const statusLabel = TASK_STATUS_META[status]?.label || status;
    if (updated.length > 0 && blocked.length > 0) {
      addToast({
        type: 'warning',
        title: `Статус «${statusLabel}» установлен для ${updated.length} задач`,
        message: `Не закрыто из-за незаполненных полей заявления: ${blocked.length}`,
      });
    } else if (updated.length > 0) {
      addToast({
        type: 'success',
        title: `Статус «${statusLabel}» установлен`,
        message: `Обновлено задач: ${updated.length}`,
      });
    } else if (blocked.length > 0) {
      addToast({
        type: 'error',
        title: `Задачи не закрыты (${blocked.length})`,
        message: 'Не заполнены обязательные поля заявления для внесения в реестр',
      });
    } else {
      addToast({
        type: 'info',
        title: 'Статус не изменён',
        message: 'Выбранные задачи уже находятся в этом статусе',
      });
    }

    return { updatedCount: updated.length, skippedCount: blocked.length };
  };

  const bulkUpdateTasksAssignee = (ids: string[], assigneeId: string) => {
    if (currentUser.role === 'viewer') {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Режим просмотра не позволяет назначать исполнителей',
      });
      return 0;
    }

    const updated = runStorageAction('не удалось назначить исполнителя', () =>
      bulkUpdateStorageTasksAssignee(ids, assigneeId)
    );
    const assignee = users.find((u) => u.id === assigneeId);

    if (updated.length > 0) {
      addToast({
        type: 'success',
        title: `Исполнитель назначен (${updated.length})`,
        message: assignee?.fullName,
      });
    } else {
      addToast({
        type: 'info',
        title: 'Изменений не требуется',
        message: 'Выбранные задачи уже закреплены за этим исполнителем',
      });
    }

    return updated.length;
  };

  const bulkDeleteTasks = (ids: string[]) => {
    if (currentUser.role === 'viewer') {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Режим просмотра не позволяет удалять задачи',
      });
      return 0;
    }

    const deletedIds = runStorageAction('не удалось удалить выбранные задачи', () =>
      bulkDeleteStorageTasks(ids)
    );

    if (selectedTaskId && deletedIds.includes(selectedTaskId)) {
      setSelectedTaskId(null);
    }

    if (deletedIds.length > 0) {
      addToast({
        type: 'info',
        title: `Удалено задач: ${deletedIds.length}`,
      });
    }

    return deletedIds.length;
  };

  const cloneTask = (id: string) => {
    const cloned = cloneStorageTask(id);
    if (cloned) {
      addToast({
        type: 'success',
        title: 'Создана копия задачи',
        message: cloned.title,
      });
    }
    return cloned;
  };

  const setTaskArchived = (id: string, archived: boolean) => {
    const updated = setStorageTaskArchived(id, archived);
    if (updated) {
      addToast({
        type: archived ? 'info' : 'success',
        title: archived ? 'Задача перемещена в архив' : 'Задача восстановлена из архива',
        message: updated.title,
      });
    }
    return updated;
  };

  const setTaskWaiting = (id: string, isWaiting: boolean, waitingReason?: string) => {
    const updated = setStorageTaskWaiting(id, isWaiting, waitingReason);
    if (updated) {
      addToast({
        type: isWaiting ? 'warning' : 'success',
        title: isWaiting ? 'Установлено ожидание' : 'Ожидание снято',
        message: isWaiting ? updated.waitingReason : updated.title,
      });
    }
    return updated;
  };

  const registerTaskReceivedDocument = (
    taskId: string,
    input: RegisterTaskReceivedDocumentInput
  ) => {
    const res = registerStorageTaskReceivedDocument(taskId, input);
    addToast({
      type: 'success',
      title: 'Документ зарегистрирован в реестре',
      message: `${res.document.docType} (${res.document.fileName})`,
    });
    return res;
  };

  const linkExistingDocumentToTask = (taskId: string, documentId: string) => {
    const updated = linkStorageExistingDocumentToTask(taskId, documentId);
    if (updated) {
      addToast({
        type: 'success',
        title: 'Документ связан с задачей',
      });
    }
    return updated;
  };

  const unlinkDocumentFromTask = (taskId: string, documentId: string) => {
    return unlinkStorageDocumentFromTask(taskId, documentId);
  };

  const toggleChecklist = (taskId: string, itemId: string) => {
    toggleStorageChecklistItem(taskId, itemId);
  };

  const setAllTaskSubtasks = (taskId: string, isChecked: boolean, checklistId?: string) => {
    setAllStorageChecklistItems(taskId, isChecked, checklistId);
  };

  const addTaskChecklistGroup = (
    taskId: string,
    input: { title: string; presetItems?: string[] }
  ) => {
    addStorageChecklistGroup(taskId, input);
  };

  const renameTaskChecklistGroup = (taskId: string, groupId: string, title: string) => {
    renameStorageChecklistGroup(taskId, groupId, title);
  };

  const deleteTaskChecklistGroup = (taskId: string, groupId: string) => {
    deleteStorageChecklistGroup(taskId, groupId);
  };

  const addTaskSubtask = (
    taskId: string,
    input: { text: string; assigneeId?: string; dueDate?: string; checklistId?: string }
  ) => {
    addStorageChecklistItem(taskId, input);
  };

  const updateTaskSubtask = (
    taskId: string,
    itemId: string,
    patch: Partial<Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>>
  ) => {
    updateStorageChecklistItem(taskId, itemId, patch);
  };

  const deleteTaskSubtask = (taskId: string, itemId: string) => {
    deleteStorageChecklistItem(taskId, itemId);
  };

  const reorderTaskSubtask = (taskId: string, itemId: string, direction: 'up' | 'down') => {
    reorderStorageChecklistItem(taskId, itemId, direction);
  };

  const appendTaskTemplateSubtasks = (taskId: string, checklistId?: string) => {
    appendStorageTemplateChecklistItems(taskId, checklistId);
  };

  const clearCompletedTaskSubtasks = (taskId: string, checklistId?: string) => {
    clearStorageCompletedChecklistItems(taskId, checklistId);
  };

  const createOrUpdateOpo = (opo: Partial<HazardObject> & { organizationId: string; name: string }) => {
    const res = runStorageAction('не удалось сохранить ОПО', () => saveHazardObject(opo));
    addToast({
      type: 'success',
      title: 'ОПО сохранен',
      message: `${res.name} (Класс ${res.hazardClass})`,
    });
    return res;
  };

  const deleteOpo = (id: string) => {
    runStorageAction('не удалось удалить ОПО', () => {
      deleteStorageHazardObject(id);
    });
    addToast({
      type: 'info',
      title: 'ОПО удален',
    });
  };

  const createOrUpdateDoc = (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }) => {
    const res = runStorageAction('не удалось сохранить документ', () => saveDocument(doc));
    addToast({
      type: 'success',
      title: 'Документ прикреплен',
      message: res.fileName,
    });
    return res;
  };

  const deleteDoc = (id: string) => {
    runStorageAction('не удалось удалить документ', () => {
      deleteStorageDocument(id);
    });
    addToast({
      type: 'info',
      title: 'Документ удален',
    });
  };

  const createOrUpdateExp = (exp: Partial<Expertise> & { organizationId: string; name: string }) => {
    const res = runStorageAction('не удалось сохранить экспертизу', () => saveExpertise(exp));
    addToast({
      type: 'success',
      title: 'Экспертиза сохранена',
      message: res.conclusionNumber || res.name,
    });
    return res;
  };

  const deleteExp = (id: string) => {
    runStorageAction('не удалось удалить экспертизу', () => {
      deleteStorageExpertise(id);
    });
    addToast({
      type: 'info',
      title: 'Экспертиза удалена',
    });
  };

  const bulkUpdateExpertisesStatus = (ids: string[], status: ExpertiseStatusVerdict) => {
    if (currentUser.role === 'viewer') {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Режим просмотра не позволяет изменять экспертизы',
      });
      return 0;
    }

    const updated = runStorageAction('не удалось обновить статус экспертиз', () =>
      bulkUpdateStorageExpertisesStatus(ids, status)
    );
    const statusLabel =
      EXPERTISE_STATUS_OPTIONS.find((opt) => opt.value === status)?.label || status;

    if (updated.length > 0) {
      addToast({
        type: 'success',
        title: `Статус «${statusLabel}» установлен`,
        message: `Обновлено экспертиз: ${updated.length}`,
      });
    } else {
      addToast({
        type: 'info',
        title: 'Статус не изменён',
        message: 'Выбранные экспертизы уже имеют этот статус',
      });
    }

    return updated.length;
  };

  const bulkDeleteExpertisesAndRegistry = (params: {
    expertiseIds: string[];
    zepbRecordIds: string[];
  }) => {
    if (currentUser.role === 'viewer') {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Режим просмотра не позволяет удалять экспертизы и записи реестра',
      });
      return { deletedExpertiseIds: [], deletedZepbIds: [] };
    }

    const result = runStorageAction('не удалось удалить выбранные записи', () =>
      bulkDeleteStorageExpertisesAndRegistry(params)
    );
    const totalDeleted =
      result.deletedExpertiseIds.length + result.deletedZepbIds.length;

    if (totalDeleted > 0) {
      const parts: string[] = [];
      if (result.deletedExpertiseIds.length > 0) {
        parts.push(`экспертиз: ${result.deletedExpertiseIds.length}`);
      }
      if (result.deletedZepbIds.length > 0) {
        parts.push(`записей ЗЭПБ: ${result.deletedZepbIds.length}`);
      }
      addToast({
        type: 'info',
        title: `Удалено записей: ${totalDeleted}`,
        message: parts.join(', '),
      });
    }

    return result;
  };

  const importZepbRecords = (rows: ZepbParsedRow[], fileName: string) => {
    const res = importStorageZepbRegistry(rows, fileName);
    addToast({
      type: 'success',
      title: 'Импорт реестра ЗЭПБ завершён',
      message: `Добавлено: ${res.added}, обновлено: ${res.updated}, дубликатов: ${res.duplicates}, ошибок: ${res.errors}`,
    });
    return res;
  };

  const createOrganizationsFromZepb = (
    candidates: ReadonlyArray<ZepbOrgCreateInput>
  ) => {
    const res = createStorageOrganizationsFromZepb(candidates);
    if (res.created.length > 0) {
      const skippedText =
        res.skippedExisting > 0 ? `, уже в базе: ${res.skippedExisting}` : '';
      addToast({
        type: 'success',
        title: `Добавлено организаций: ${res.created.length}`,
        message:
          res.created.length === 1
            ? `${res.created[0].name} (ИНН: ${res.created[0].inn})${skippedText}`
            : `База организаций пополнена из реестра ЗЭПБ${skippedText}`,
      });
    } else if (res.skippedExisting > 0) {
      addToast({
        type: 'info',
        title: 'Новых организаций не добавлено',
        message: `Все выбранные организации (${res.skippedExisting}) уже присутствуют в базе`,
      });
    }
    return res;
  };

  const deleteZepbRecord = (recordId: string) => {
    deleteStorageZepbRegistryRecord(recordId);
    addToast({
      type: 'info',
      title: 'Запись реестра ЗЭПБ удалена',
    });
  };

  const applyTemplate = (templateId: string, orgId: string, assigneeId?: string) => {
    const created = applyStorageProjectTemplate(templateId, orgId, assigneeId);
    addToast({
      type: 'success',
      title: 'Шаблон проекта применен',
      message: `Успешно создано ${created.length} взаимосвязанных задач`,
    });
    return created;
  };

  const createProject = (input: CreateProjectInput) => {
    const result = createStorageProject(input);
    addToast({
      type: result.created ? 'success' : 'info',
      title: result.created ? 'Проект создан' : 'Проект уже создан',
      message: result.created
        ? `${result.project.number} · ${result.project.name} · задач: ${result.tasks.length}`
        : `${result.project.number} · повторная отправка формы заблокирована`,
    });
    return result;
  };

  const updateProject = (
    projectId: string,
    patch: Partial<Project>,
    options?: { reason?: string }
  ) => {
    const updated = updateStorageProject(projectId, patch, options);
    addToast({
      type: 'success',
      title: 'Проект сохранён',
      message: `${updated.number} · ${updated.name}`,
    });
    return updated;
  };

  const setProjectStatus = (
    projectId: string,
    status: ProjectStatus,
    reason?: string
  ) => {
    const updated = setStorageProjectStatus(projectId, status, reason);
    addToast({
      type: status === 'cancelled' ? 'info' : 'success',
      title: `Проект: ${PROJECT_STATUS_META[status].label.toLowerCase()}`,
      message: `${updated.number} · ${updated.name}`,
    });
    return updated;
  };

  const addProjectTask = (
    projectId: string,
    task: Partial<Task> & { title: string; organizationId: string }
  ) => {
    const saved = addStorageProjectTask(projectId, task);
    addToast({
      type: 'success',
      title: 'Задача добавлена в проект',
      message: saved.title,
    });
    return saved;
  };

  const activateProjectStage = (projectId: string, stageId: string) => {
    const activated = activateStorageProjectStage(projectId, stageId);
    addToast({
      type: activated ? 'success' : 'warning',
      title: activated ? 'Этап активирован' : 'Этап пока нельзя активировать',
      message: activated ? activated.title : 'Сначала завершите зависимости этапа',
    });
    return activated;
  };

  const skipProjectStage = (projectId: string, stageId: string, skipped: boolean) => {
    const updated = skipStorageProjectStage(projectId, stageId, skipped);
    if (updated) {
      addToast({
        type: 'info',
        title: skipped ? 'Этап пропущен' : 'Этап возвращён в работу',
      });
    }
    return updated;
  };

  const reorderProjectStages = (
    projectId: string,
    stageId: string,
    direction: 'up' | 'down'
  ) => reorderStorageProjectStages(projectId, stageId, direction);

  const updateSettings = (settings: NotificationSettings) => {
    saveNotificationSettings(settings);
    addToast({
      type: 'success',
      title: 'Настройки сохранены',
      message: 'Параметры SMTP и расписание обновлены',
    });
  };

  const updateUiConfig = (config: UiConfigState) => {
    const saved = saveStorageUiConfig(config);
    setUiConfigState(saved);
  };

  const resetUiConfig = () => {
    const defaults = resetStorageUiConfig();
    setUiConfigState(defaults);
    addToast({
      type: 'info',
      title: 'Конфигурация сброшена',
      message: 'Разделы и столбцы восстановлены по умолчанию',
    });
  };

  const createOrUpdateNpa = (
    doc: Partial<NpaDocument> & { docType: string; number: string; fullTitle: string; shortTitle: string },
    options?: { replaceFileId?: string }
  ) => {
    const res = saveStorageNpaDocument(doc, options);
    addToast({
      type: 'success',
      title: doc.id ? 'Карточка НПА обновлена' : 'НПА добавлен в справочник',
      message: `${res.shortTitle} (№ ${res.number})`,
    });
    return res;
  };

  const updateNpaDictionaries = (dict: NpaDictionaries) => {
    const saved = saveStorageNpaDictionaries(dict);
    addToast({
      type: 'success',
      title: 'Справочники НПА сохранены',
      message: `Типов: ${saved.docTypes.length}, тематик: ${saved.topics.length}`,
    });
    return saved;
  };

  const createOrUpdateNomenclature = (
    item: Partial<NomenclatureItem> & { index: string; title: string; docType: string; prefix: string }
  ) => {
    const saved = saveStorageNomenclatureItem(item);
    addToast({
      type: 'success',
      title: item.id ? 'Позиция номенклатуры обновлена' : 'Позиция номенклатуры создана',
      message: `${saved.index} — ${saved.title}`,
    });
    return saved;
  };

  const toggleArchiveNomenclature = (id: string, archive: boolean) => {
    const updated = archiveStorageNomenclatureItem(id, archive);
    if (updated) {
      addToast({
        type: 'info',
        title: archive ? 'Позиция переведена в архив' : 'Позиция возвращена в работу',
        message: `${updated.index} — ${updated.title}`,
      });
    }
  };

  const issueNomenclatureNumber = (
    nomenclatureId: string,
    options?: GenerateNomenclatureNumberOptions
  ) => {
    const res = generateStorageNomenclatureNumber(nomenclatureId, options);
    addToast({
      type: 'success',
      title: 'Присвоен регистрационный номер',
      message: res.number,
    });
    return res;
  };

  const createOrUpdateDocxTemplate = (
    tpl: Partial<DocxTemplate> & { name: string; bodyTemplate: string }
  ) => {
    const saved = saveStorageDocxTemplate(tpl);
    addToast({
      type: 'success',
      title: tpl.id ? 'Шаблон DOCX обновлён' : 'Шаблон DOCX добавлен',
      message: saved.name,
    });
    return saved;
  };

  const deleteDocxTemplate = (id: string) => {
    deleteStorageDocxTemplate(id);
    addToast({
      type: 'info',
      title: 'Шаблон DOCX удалён',
    });
  };

  const createOrUpdateCalendarEvent = (
    event: Partial<CalendarEventItem> & { title: string; date: string }
  ) => {
    const isNew = !event.id;
    const saved = saveStorageCalendarEvent(event);
    const linkedTask = saved.taskId ? tasks.find((t) => t.id === saved.taskId) : undefined;
    addToast({
      type: 'success',
      title: isNew ? 'Событие календаря добавлено' : 'Событие календаря обновлено',
      message: linkedTask ? `${saved.title} · Задача: ${linkedTask.title}` : saved.title,
    });
    return saved;
  };

  const deleteCalendarEvent = (id: string) => {
    deleteStorageCalendarEvent(id);
    addToast({
      type: 'info',
      title: 'Событие календаря удалено',
    });
  };

  const updateCalendarTaskColors = (colors: Partial<TaskTypeCalendarColors>) => {
    const saved = saveStorageCalendarTaskColors(colors);
    setCalendarTaskColors(saved);
    addToast({
      type: 'success',
      title: 'Цвета календаря сохранены',
      message: 'Цветовое кодирование типов задач применено к сетке',
    });
    return saved;
  };

  const resetCalendarTaskColors = () => {
    const defaults = resetStorageCalendarTaskColors();
    setCalendarTaskColors(defaults);
    addToast({
      type: 'info',
      title: 'Цвета сброшены',
      message: 'Восстановлена цветовая схема по умолчанию',
    });
    return defaults;
  };

  const createOrUpdateEmailTemplate = (
    tpl: Partial<EmailTemplate> & {
      name: string;
      subject: string;
      body: string;
      versionComment?: string;
    }
  ) => {
    const isNew = !tpl.id;
    const saved = saveStorageEmailTemplate(tpl);
    addToast({
      type: 'success',
      title: isNew ? 'Шаблон e-mail создан' : `Шаблон e-mail обновлён (v${saved.version || 1})`,
      message: saved.name,
    });
    return saved;
  };

  const restoreEmailTemplateVersion = (templateId: string, versionId: string) => {
    const restored = restoreStorageEmailTemplateVersion(templateId, versionId);
    addToast({
      type: 'success',
      title: `Версия восстановлена (v${restored.version || 1})`,
      message: restored.name,
    });
    return restored;
  };

  const deleteEmailTemplate = (id: string) => {
    deleteStorageEmailTemplate(id);
    addToast({
      type: 'info',
      title: 'Шаблон e-mail удалён',
    });
  };

  const resetEmailTemplates = () => {
    const defaults = resetStorageEmailTemplates();
    addToast({
      type: 'info',
      title: 'Шаблоны e-mail сброшены',
      message: 'Восстановлены 5 типовых писем для работы с экспертизами',
    });
    return defaults;
  };

  const logEmailCompose = (params: {
    templateName: string;
    recipientEmail?: string;
    expertiseId: string;
    expertiseLabel: string;
    deliveryMethod: 'mailto' | 'clipboard' | 'eml';
    attachmentsCount?: number;
  }) => {
    recordEmailComposeAudit(params);
  };

  const createOrUpdateLibraryDocument = (
    doc: Partial<DocumentLibraryItem> & {
      name: string;
      category: DocumentLibraryCategory;
      fileName: string;
      fileSize: number;
      fileType: string;
    }
  ) => {
    const isNew = !doc.id;
    const saved = saveStorageDocumentLibraryItem(doc);
    addToast({
      type: 'success',
      title: isNew
        ? 'Документ добавлен в библиотеку'
        : 'Документ в библиотеке обновлён',
      message: saved.name,
    });
    return saved;
  };

  const deleteLibraryDocument = (id: string) => {
    deleteStorageDocumentLibraryItem(id);
    addToast({
      type: 'info',
      title: 'Документ удалён из библиотеки',
    });
  };

  const syncLibraryDocumentTemplates = (documentId: string, templateIds: string[]) => {
    return syncStorageLibraryDocumentTemplates(documentId, templateIds);
  };

  const updateExpertOrgProfile = (profile: Partial<ExpertOrgProfile>, toastTitle?: string) => {
    const saved = saveStorageExpertOrgProfile(profile, toastTitle);
    setExpertOrgProfile(saved);
    addToast({
      type: 'success',
      title: toastTitle || 'Реквизиты экспертной организации сохранены',
      message: saved.shortName || saved.fullName || undefined,
    });
    return saved;
  };

  const createOrUpdateExpertOrgEmployee = (
    employee: Partial<ExpertOrgEmployee> & { fullName: string; position: string }
  ) => {
    const isNew = !employee.id;
    const saved = saveStorageExpertOrgEmployee(employee);
    setExpertOrgEmployees(getExpertOrgEmployees());
    addToast({
      type: 'success',
      title: isNew ? 'Сотрудник добавлен' : 'Карточка сотрудника обновлена',
      message: saved.fullName,
    });
    return saved;
  };

  const deleteExpertOrgEmployee = (id: string) => {
    deleteStorageExpertOrgEmployee(id);
    setExpertOrgEmployees(getExpertOrgEmployees());
    addToast({
      type: 'info',
      title: 'Сотрудник удалён из штата',
    });
  };

  const recordIntakeAudit = (record: Omit<IntakeAuditRecord, 'id' | 'confirmedAt'>) => {
    return saveStorageIntakeAuditRecord(record);
  };

  const updateReferenceDictionaries = (dict: CrmReferenceDictionaries, toastTitle?: string) => {
    const saved = saveStorageReferenceDictionaries(dict);
    setReferenceDictionaries(saved);
    addToast({
      type: 'success',
      title: toastTitle || 'Справочники обновлены',
    });
    return saved;
  };

  const addReferenceDictionaryItem = (
    key: ReferenceDictionaryKey,
    value: string,
    options?: { typicalName?: string; industryCode?: string }
  ) => {
    const result = addStorageReferenceDictionaryItem(key, value, options);
    setReferenceDictionaries(result.dictionaries);
    if (result.added) {
      addToast({
        type: 'success',
        title: 'Значение добавлено в справочник',
        message: result.value,
      });
    } else if (options?.typicalName || options?.industryCode) {
      addToast({
        type: 'success',
        title: 'Связь автозаполнения ОПО обновлена',
        message: result.value,
      });
    }
    return result;
  };

  const resetData = () => {
    resetStorageDemoData();
    addToast({
      type: 'info',
      title: 'Данные восстановлены',
      message: 'Загружена типовая база промышленных предприятий и экспертиз',
    });
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        currentUser,
        setCurrentUser: handleSetCurrentUser,
        users,
        organizations,
        tasks,
        projects,
        hazardObjects,
        documents,
        expertises,
        zepbRegistry,
        importReports,
        auditLogs,
        notificationSettings,
        userNotifications,
        unreadNotificationsCount,
        uiConfig,
        npaDocuments,
        npaDictionaries,
        referenceDictionaries,
        nomenclatureItems,
        docxTemplates,
        selectedOrgId,
        setSelectedOrgId,
        selectedOrgSubTab,
        setSelectedOrgSubTab,
        openOrganizationDetail,
        selectedTaskId,
        setSelectedTaskId,
        selectedProjectId,
        setSelectedProjectId,
        selectedProjectTab,
        setSelectedProjectTab,
        openProjectDetail,
        isNewOrgOpen,
        setIsNewOrgOpen,
        isNewTaskOpen,
        setIsNewTaskOpen,
        taskDraftPreset,
        openNewTaskDialog,
        isProjectTemplateOpen,
        setIsProjectTemplateOpen,
        isProjectCreateOpen,
        setIsProjectCreateOpen,
        isNewExpertiseOpen,
        setIsNewExpertiseOpen,
        openNewExpertiseDialog,
        pendingExpertiseCardKey,
        setPendingExpertiseCardKey,
        globalSearch,
        setGlobalSearch,
        orgQuickViewFilter,
        setOrgQuickViewFilter,
        toasts,
        addToast,
        removeToast,
        createOrUpdateOrg,
        deleteOrg,
        orgContacts,
        createOrUpdateOrgContact,
        deleteOrgContact,
        setOrgArchived,
        createOrUpdateTask,
        deleteTask,
        bulkUpdateTasksStatus,
        bulkUpdateTasksAssignee,
        bulkDeleteTasks,
        cloneTask,
        setTaskArchived,
        setTaskWaiting,
        registerTaskReceivedDocument,
        linkExistingDocumentToTask,
        unlinkDocumentFromTask,
        toggleChecklist,
        setAllTaskSubtasks,
        addTaskChecklistGroup,
        renameTaskChecklistGroup,
        deleteTaskChecklistGroup,
        addTaskSubtask,
        updateTaskSubtask,
        deleteTaskSubtask,
        reorderTaskSubtask,
        appendTaskTemplateSubtasks,
        clearCompletedTaskSubtasks,
        createOrUpdateOpo,
        deleteOpo,
        createOrUpdateDoc,
        deleteDoc,
        createOrUpdateExp,
        deleteExp,
        bulkUpdateExpertisesStatus,
        bulkDeleteExpertisesAndRegistry,
        importZepbRecords,
        createOrganizationsFromZepb,
        deleteZepbRecord,
        applyTemplate,
        createProject,
        updateProject,
        setProjectStatus,
        addProjectTask,
        activateProjectStage,
        skipProjectStage,
        reorderProjectStages,
        updateSettings,
        markNotificationRead,
        markAllNotificationsRead,
        updateUiConfig,
        resetUiConfig,
        createOrUpdateNpa,
        updateNpaDictionaries,
        createOrUpdateNomenclature,
        toggleArchiveNomenclature,
        issueNomenclatureNumber,
        createOrUpdateDocxTemplate,
        deleteDocxTemplate,
        calendarEvents,
        createOrUpdateCalendarEvent,
        deleteCalendarEvent,
        calendarTaskColors,
        updateCalendarTaskColors,
        resetCalendarTaskColors,
        emailTemplates,
        createOrUpdateEmailTemplate,
        restoreEmailTemplateVersion,
        deleteEmailTemplate,
        resetEmailTemplates,
        logEmailCompose,
        documentLibrary,
        createOrUpdateLibraryDocument,
        deleteLibraryDocument,
        syncLibraryDocumentTemplates,
        expertOrgProfile,
        expertOrgEmployees,
        intakeHistory,
        updateExpertOrgProfile,
        createOrUpdateExpertOrgEmployee,
        deleteExpertOrgEmployee,
        recordIntakeAudit,
        updateReferenceDictionaries,
        addReferenceDictionaryItem,
        resetData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};
