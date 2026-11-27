import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  Organization,
  Task,
  HazardObject,
  DocumentItem,
  Expertise,
  User,
  AuditLog,
  NotificationSettings,
  ZepbRegistryRecord,
  ImportReport,
  UiConfigState,
  OrgContact,
  ORG_CONTACT_TYPE_LABELS,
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
  getHazardObjects,
  getDocuments,
  getExpertises,
  getAuditLogs,
  getNotificationSettings,
  getZepbRegistry,
  getImportReports,
  getUiConfig,
  saveOrganization,
  deleteOrganization as deleteStorageOrganization,
  saveOrgContact,
  deleteOrgContact as deleteStorageOrgContact,
  setOrganizationArchived as archiveStorageOrganization,
  saveTask,
  deleteTask as deleteStorageTask,
  toggleTaskChecklistItem as toggleStorageChecklistItem,
  saveHazardObject,
  deleteHazardObject as deleteStorageHazardObject,
  saveDocument,
  deleteDocument as deleteStorageDocument,
  saveExpertise,
  deleteExpertise as deleteStorageExpertise,
  applyProjectTemplate as applyStorageProjectTemplate,
  saveNotificationSettings,
  saveUiConfig as saveStorageUiConfig,
  resetUiConfig as resetStorageUiConfig,
  importZepbRegistry as importStorageZepbRegistry,
  linkZepbRegistryRecord as linkStorageZepbRegistryRecord,
  deleteZepbRegistryRecord as deleteStorageZepbRegistryRecord,
  resetToDemoData as resetStorageDemoData,
} from '../lib/storage';
import { getDefaultUiConfig, getVisibleConfigItems } from '../lib/ui-config';
import { ZepbParsedRow } from '../lib/zepb-import';

export type ActiveTab = 'organizations' | 'tasks' | 'expertises' | 'calendar' | 'reports' | 'settings';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

interface AppContextType {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  currentUser: User;
  setCurrentUser: (user: User) => void;
  users: User[];
  organizations: Organization[];
  tasks: Task[];
  hazardObjects: HazardObject[];
  documents: DocumentItem[];
  expertises: Expertise[];
  zepbRegistry: ZepbRegistryRecord[];
  importReports: ImportReport[];
  auditLogs: AuditLog[];
  notificationSettings: NotificationSettings;
  uiConfig: UiConfigState;
  
  // Selected items for modals
  selectedOrgId: string | null;
  setSelectedOrgId: (id: string | null) => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  
  // Modal states
  isNewOrgOpen: boolean;
  setIsNewOrgOpen: (open: boolean) => void;
  isNewTaskOpen: boolean;
  setIsNewTaskOpen: (open: boolean) => void;
  isProjectTemplateOpen: boolean;
  setIsProjectTemplateOpen: (open: boolean) => void;

  // Global search
  globalSearch: string;
  setGlobalSearch: (s: string) => void;

  // Toast
  toasts: ToastMessage[];
  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  removeToast: (id: string) => void;

  // Actions
  createOrUpdateOrg: (org: Partial<Organization> & { name: string; inn: string }) => Organization;
  deleteOrg: (id: string) => void;
  orgContacts: OrgContact[];
  createOrUpdateOrgContact: (contact: Partial<OrgContact> & { organizationId: string; fullName: string }) => OrgContact;
  deleteOrgContact: (id: string) => void;
  setOrgArchived: (id: string, archived: boolean) => void;
  createOrUpdateTask: (task: Partial<Task> & { title: string; organizationId: string }) => Task;
  deleteTask: (id: string) => void;
  toggleChecklist: (taskId: string, itemId: string) => void;
  createOrUpdateOpo: (opo: Partial<HazardObject> & { organizationId: string; name: string }) => HazardObject;
  deleteOpo: (id: string) => void;
  createOrUpdateDoc: (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }) => DocumentItem;
  deleteDoc: (id: string) => void;
  createOrUpdateExp: (exp: Partial<Expertise> & { organizationId: string; name: string }) => Expertise;
  deleteExp: (id: string) => void;
  importZepbRecords: (
    rows: ZepbParsedRow[],
    fileName: string
  ) => { report: ImportReport; added: number; updated: number; duplicates: number; errors: number };
  linkZepbToExpertise: (recordId: string, expertiseId: string | null) => void;
  deleteZepbRecord: (recordId: string) => void;
  applyTemplate: (templateId: string, orgId: string, assigneeId?: string) => Task[];
  updateSettings: (settings: NotificationSettings) => void;
  updateUiConfig: (config: UiConfigState) => void;
  resetUiConfig: () => void;
  resetData: () => void;
}

const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('organizations');
  const [currentUser, setCurUser] = useState<User>(getCurrentUser());
  const [users, setUsers] = useState<User[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [orgContacts, setOrgContacts] = useState<OrgContact[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [hazardObjects, setHazardObjects] = useState<HazardObject[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [expertises, setExpertises] = useState<Expertise[]>([]);
  const [zepbRegistry, setZepbRegistry] = useState<ZepbRegistryRecord[]>([]);
  const [importReports, setImportReports] = useState<ImportReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notificationSettings, setNotificationSettingsState] = useState<NotificationSettings>(getNotificationSettings());
  const [uiConfig, setUiConfigState] = useState<UiConfigState>(() => getDefaultUiConfig());

  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isNewOrgOpen, setIsNewOrgOpen] = useState<boolean>(false);
  const [isNewTaskOpen, setIsNewTaskOpen] = useState<boolean>(false);
  const [isProjectTemplateOpen, setIsProjectTemplateOpen] = useState<boolean>(false);
  const [globalSearch, setGlobalSearch] = useState<string>('');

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
    setHazardObjects(getHazardObjects());
    setDocuments(getDocuments());
    setExpertises(getExpertises());
    setZepbRegistry(getZepbRegistry());
    setImportReports(getImportReports());
    setAuditLogs(getAuditLogs());
    setNotificationSettingsState(getNotificationSettings());
    setUiConfigState(getUiConfig());
    setCurUser(getCurrentUser());
  }, []);

  useEffect(() => {
    initStorage();
    refreshData();
    const unsub = subscribeStorage(() => {
      refreshData();
    });
    return unsub;
  }, [refreshData]);

  // Redirect activeTab automatically if current section is disabled or hidden for active role
  useEffect(() => {
    const visibleSections = getVisibleConfigItems(uiConfig.sections, currentUser.role, {
      protectAdminSettingsId: 'settings',
    });
    if (visibleSections.length > 0 && !visibleSections.some((s) => s.id === activeTab)) {
      setActiveTab(visibleSections[0].id);
    }
  }, [activeTab, currentUser.role, uiConfig]);

  const handleSetCurrentUser = (user: User) => {
    setStorageCurrentUser(user);
    setCurUser(user);
    addToast({
      type: 'info',
      title: 'Смена пользователя',
      message: `Вы вошли как: ${user.fullName} (${user.role.toUpperCase()})`,
    });
  };

  const createOrUpdateOrg = (org: Partial<Organization> & { name: string; inn: string }) => {
    const isNew = !org.id;
    const res = saveOrganization(org);
    addToast({
      type: 'success',
      title: isNew ? 'Организация добавлена' : 'Данные сохранены',
      message: res.name,
    });
    return res;
  };

  const deleteOrg = (id: string) => {
    deleteStorageOrganization(id);
    if (selectedOrgId === id) setSelectedOrgId(null);
    addToast({
      type: 'info',
      title: 'Организация удалена',
      message: 'Все связанные объекты и документы перемещены в архив',
    });
  };

  const createOrUpdateOrgContact = (contact: Partial<OrgContact> & { organizationId: string; fullName: string }) => {
    const isNew = !contact.id;
    const res = saveOrgContact(contact);
    addToast({
      type: 'success',
      title: isNew ? 'Контактное лицо добавлено' : 'Контакт обновлён',
      message: res.fullName,
    });
    return res;
  };

  const deleteOrgContact = (id: string) => {
    deleteStorageOrgContact(id);
    addToast({
      type: 'info',
      title: 'Контактное лицо удалено',
      message: 'Данные контакта сохранены в архиве данных',
    });
  };

  const setOrgArchived = (id: string, archived: boolean) => {
    archiveStorageOrganization(id, archived);
    const org = organizations.find((o) => o.id === id);
    addToast({
      type: archived ? 'info' : 'success',
      title: archived ? 'Организация помещена в архив' : 'Организация восстановлена из архива',
      message: org?.name,
    });
  };

  const createOrUpdateTask = (taskData: Partial<Task> & { title: string; organizationId: string }) => {
    const isNew = !taskData.id;
    const res = saveTask(taskData);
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

  const toggleChecklist = (taskId: string, itemId: string) => {
    toggleStorageChecklistItem(taskId, itemId);
  };

  const createOrUpdateOpo = (opo: Partial<HazardObject> & { organizationId: string; name: string }) => {
    const res = saveHazardObject(opo);
    addToast({
      type: 'success',
      title: 'ОПО сохранен',
      message: `${res.name} (Класс ${res.hazardClass})`,
    });
    return res;
  };

  const deleteOpo = (id: string) => {
    deleteStorageHazardObject(id);
    addToast({
      type: 'info',
      title: 'ОПО удален',
    });
  };

  const createOrUpdateDoc = (doc: Partial<DocumentItem> & { organizationId: string; docType: string; fileName: string }) => {
    const res = saveDocument(doc);
    addToast({
      type: 'success',
      title: 'Документ прикреплен',
      message: res.fileName,
    });
    return res;
  };

  const deleteDoc = (id: string) => {
    deleteStorageDocument(id);
    addToast({
      type: 'info',
      title: 'Документ удален',
    });
  };

  const createOrUpdateExp = (exp: Partial<Expertise> & { organizationId: string; name: string }) => {
    const res = saveExpertise(exp);
    addToast({
      type: 'success',
      title: 'Экспертиза сохранена',
      message: res.conclusionNumber || res.name,
    });
    return res;
  };

  const deleteExp = (id: string) => {
    deleteStorageExpertise(id);
    addToast({
      type: 'info',
      title: 'Экспертиза удалена',
    });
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

  const linkZepbToExpertise = (recordId: string, expertiseId: string | null) => {
    const updated = linkStorageZepbRegistryRecord(recordId, expertiseId);
    if (updated) {
      addToast({
        type: expertiseId ? 'success' : 'info',
        title: expertiseId ? 'Запись реестра ЗЭПБ привязана' : 'Привязка снята',
        message: `Рег. № ${updated.regNumber}`,
      });
    }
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
        hazardObjects,
        documents,
        expertises,
        zepbRegistry,
        importReports,
        auditLogs,
        notificationSettings,
        uiConfig,
        selectedOrgId,
        setSelectedOrgId,
        selectedTaskId,
        setSelectedTaskId,
        isNewOrgOpen,
        setIsNewOrgOpen,
        isNewTaskOpen,
        setIsNewTaskOpen,
        isProjectTemplateOpen,
        setIsProjectTemplateOpen,
        globalSearch,
        setGlobalSearch,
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
        toggleChecklist,
        createOrUpdateOpo,
        deleteOpo,
        createOrUpdateDoc,
        deleteDoc,
        createOrUpdateExp,
        deleteExp,
        importZepbRecords,
        linkZepbToExpertise,
        deleteZepbRecord,
        applyTemplate,
        updateSettings,
        updateUiConfig,
        resetUiConfig,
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
