import React, { useState, useEffect, useMemo } from 'react';
import { useApp, OrgDetailSubTab } from '../../context/AppContext';
import { HazardObject, DocumentItem, Expertise, HazardClass, LEGAL_FORM_OPTIONS, OrgContact, OrgContactType, ORG_CONTACT_TYPE_LABELS, ORG_TYPE_LABELS, getOrgType } from '../../types';
import { exportOrganizationPassportPDF } from '../../lib/export-pdf';
import { isShortNameApplicable, normalizeOrganizationShortName } from '../../lib/organization-fields';
import { buildOrgCalendarEntries, buildOrgContracts, buildOrgHistoryTimeline } from '../../lib/org-hub';
import { SmartImportModal } from '../expertises/SmartImportModal';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import { OrgContactsTab, OrgCalendarTab, OrgContractsTab, OrgHistoryTab } from './OrgLinkedSectionsTabs';
import { OrgExpertisesTab } from './OrgExpertisesTab';
import { PearlButton } from '../ui/pearl-button';
import {
  Building2,
  X,
  Phone,
  Mail,
  MapPin,
  UserCheck,
  ShieldCheck,
  FileText,
  CheckSquare,
  Plus,
  Trash2,
  Edit2,
  ExternalLink,
  Printer,
  Calendar,
  AlertTriangle,
  FilePlus,
  Award,
  Briefcase,
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  Upload,
  Download,
  Eye,
  AlertCircle,
  Archive,
  ArchiveRestore,
  Landmark,
  User,
} from 'lucide-react';

// Локализация статусов задач для вкладки «Задачи» (те же метки, что в канбане/поиске)
const TASK_STATUS_LABELS: Record<string, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  waiting: 'Ожидание',
  review: 'На проверке',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

const DOC_TYPE_SUGGESTIONS = [
  'Лицензия Ростехнадзора на эксплуатацию ОПО',
  'Свидетельство о регистрации ОПО',
  'Положение о производственном контроле (ППК)',
  'План мероприятий по локализации и ликвидации аварий (ПМЛА)',
  'Договор с аварийно-спасательным формированием (ПАСФ)',
  'Страховой полис ОСОПО',
  'Декларация промышленной безопасности',
  'Прочие документы',
];

const ALLOWED_DOC_EXTENSIONS = ['png', 'pdf', 'doc', 'docx', 'xls', 'xlsx'];
const ACCEPT_DOC_FILES =
  '.png,.pdf,.doc,.docx,.xls,.xlsx,image/png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function getFileFormatMeta(fileName: string): { label: string; badgeClass: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') {
    return {
      label: 'PNG',
      badgeClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
    };
  }
  if (ext === 'pdf') {
    return {
      label: 'PDF',
      badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    };
  }
  if (ext === 'doc' || ext === 'docx') {
    return {
      label: ext.toUpperCase(),
      badgeClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    };
  }
  if (ext === 'xls' || ext === 'xlsx') {
    return {
      label: ext.toUpperCase(),
      badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    };
  }
  return {
    label: ext ? ext.toUpperCase() : 'FILE',
    badgeClass: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  };
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

interface OrganizationDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string | null;
  onEditOrg: () => void;
  onComposeEmail?: (orgId: string) => void;
}

type DetailTab = OrgDetailSubTab;

export const OrganizationDetailModal: React.FC<OrganizationDetailModalProps> = ({
  isOpen,
  onClose,
  orgId,
  onEditOrg,
  onComposeEmail,
}) => {
  const {
    organizations,
    hazardObjects,
    documents,
    expertises,
    zepbRegistry,
    tasks,
    auditLogs,
    calendarEvents,
    createOrUpdateCalendarEvent,
    currentUser,
    users,
    createOrUpdateOrg,
    orgContacts,
    createOrUpdateOrgContact,
    deleteOrgContact,
    setOrgArchived,
    createOrUpdateOpo,
    deleteOpo,
    createOrUpdateDoc,
    deleteDoc,
    createOrUpdateExp,
    deleteExp,
    nomenclatureItems,
    issueNomenclatureNumber,
    addToast,
    setIsNewTaskOpen,
    setSelectedTaskId,
    setActiveTab,
    selectedOrgSubTab,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<DetailTab>(selectedOrgSubTab || 'overview');

  useEffect(() => {
    if (isOpen && orgId) {
      setActiveSubTab(selectedOrgSubTab || 'overview');
    }
  }, [isOpen, orgId, selectedOrgSubTab]);

  // New OPO form state
  const [isAddingOpo, setIsAddingOpo] = useState(false);
  const [editingOpoId, setEditingOpoId] = useState<string | null>(null);
  const [opoName, setOpoName] = useState('');
  const [opoAddress, setOpoAddress] = useState('');
  const [opoRegNumber, setOpoRegNumber] = useState('');
  const [opoHazardClass, setOpoHazardClass] = useState<HazardClass>('II');

  // New Document form state
  const [isAddingDoc, setIsAddingDoc] = useState(false);
  const [docType, setDocType] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docFileSize, setDocFileSize] = useState<number | undefined>(undefined);
  const [docFileType, setDocFileType] = useState<string | undefined>(undefined);
  const [docFileDataUrl, setDocFileDataUrl] = useState<string | undefined>(undefined);
  const [docUploadError, setDocUploadError] = useState('');
  const [isDraggingDoc, setIsDraggingDoc] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    fileName: string;
    subtitle: string;
    fileDataUrl: string;
  } | null>(null);
  const [docDate, setDocDate] = useState(new Date().toISOString().split('T')[0]);
  const [docTerm, setDocTerm] = useState(5);
  const [docOpoId, setDocOpoId] = useState('');
  const [expandedDocTypes, setExpandedDocTypes] = useState<Record<string, boolean>>({});

  // Expertise modals state
  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [docxExpertise, setDocxExpertise] = useState<Expertise | null>(null);

  // Контактные лица: встроенная форма добавления/редактирования
  const [isContactFormOpen, setIsContactFormOpen] = useState(false);
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactFullName, setContactFullName] = useState('');
  const [contactPosition, setContactPosition] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactType, setContactType] = useState<OrgContactType>('other');
  const [contactPrimary, setContactPrimary] = useState(false);

  const org = organizations.find((o) => o.id === orgId);

  const orgOpos = useMemo(
    () => (orgId ? hazardObjects.filter((o) => o.organizationId === orgId) : []),
    [hazardObjects, orgId]
  );
  const orgDocs = useMemo(
    () => (orgId ? documents.filter((d) => d.organizationId === orgId) : []),
    [documents, orgId]
  );
  const orgExps = useMemo(
    () => (orgId ? expertises.filter((e) => e.organizationId === orgId) : []),
    [expertises, orgId]
  );
  const orgTasks = useMemo(
    () => (orgId ? tasks.filter((t) => t.organizationId === orgId) : []),
    [tasks, orgId]
  );
  const orgContactsList = useMemo(
    () =>
      orgId
        ? orgContacts.filter((c) => c.organizationId === orgId && !c.deletedAt)
        : [],
    [orgContacts, orgId]
  );

  const orgCalendarEntries = useMemo(
    () =>
      orgId
        ? buildOrgCalendarEntries({
            orgId,
            calendarEvents,
            tasks,
            documents,
            expertises,
          })
        : [],
    [orgId, calendarEvents, tasks, documents, expertises]
  );

  const orgContractsList = useMemo(
    () =>
      orgId
        ? buildOrgContracts({ orgId, tasks, documents })
        : [],
    [orgId, tasks, documents]
  );

  const orgHistoryList = useMemo(
    () =>
      org
        ? buildOrgHistoryTimeline({
            org,
            auditLogs,
            hazardObjects,
            expertises,
            documents,
            tasks,
            orgContacts,
            calendarEvents,
          })
        : [],
    [org, auditLogs, hazardObjects, expertises, documents, tasks, orgContacts, calendarEvents]
  );

  if (!isOpen || !orgId || !org) return null;

  const orgExpIds = new Set(orgExps.map((e) => e.id));
  const orgZepbRecords = zepbRegistry.filter(
    (z) =>
      (z.linkedExpertiseId && orgExpIds.has(z.linkedExpertiseId)) ||
      (org.inn && (z.applicantInnOrg === org.inn || z.applicantInnIp === org.inn))
  );

  const isReadOnly = currentUser.role === 'viewer';
  const orgType = getOrgType(org);
  const parentOrg = org.parentOrganizationId
    ? organizations.find((o) => o.id === org.parentOrganizationId)
    : undefined;
  const canEditContacts = !isReadOnly && !org.archived;

  // Контактные лица: сброс и сохранение встроенной формы
  const resetContactFields = () => {
    setContactFullName('');
    setContactPosition('');
    setContactPhone('');
    setContactEmail('');
    setContactType('other');
    setContactPrimary(false);
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactFullName.trim()) return;
    createOrUpdateOrgContact({
      id: editingContactId || undefined,
      organizationId: orgId,
      fullName: contactFullName.trim(),
      position: contactPosition.trim(),
      phone: contactPhone.trim(),
      email: contactEmail.trim(),
      contactType,
      isPrimary: contactPrimary,
    });
    setIsContactFormOpen(false);
    setEditingContactId(null);
    resetContactFields();
  };

  const handleEditContact = (contact: OrgContact) => {
    setEditingContactId(contact.id);
    setContactFullName(contact.fullName);
    setContactPosition(contact.position || '');
    setContactPhone(contact.phone || '');
    setContactEmail(contact.email || '');
    setContactType(contact.contactType);
    setContactPrimary(contact.isPrimary);
    setIsContactFormOpen(true);
  };

  const handleSaveOpo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!opoName.trim()) return;
    createOrUpdateOpo({
      id: editingOpoId || undefined,
      organizationId: orgId,
      name: opoName.trim(),
      address: opoAddress.trim(),
      regNumber: opoRegNumber.trim(),
      hazardClass: opoHazardClass,
    });
    setIsAddingOpo(false);
    setEditingOpoId(null);
    setOpoName('');
    setOpoAddress('');
    setOpoRegNumber('');
  };

  const resetDocFormFields = (prefillType = '') => {
    setDocType(prefillType);
    setDocFileName('');
    setDocFileSize(undefined);
    setDocFileType(undefined);
    setDocFileDataUrl(undefined);
    setDocUploadError('');
    setIsDraggingDoc(false);
    setDocOpoId('');
  };

  const handleDocFileSelect = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_DOC_EXTENSIONS.includes(ext)) {
      setDocUploadError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX, XLS, XLSX.');
      return;
    }

    setDocUploadError('');
    setDocFileName(file.name);
    setDocFileSize(file.size);
    setDocFileType(file.type || '');

    if (file.size <= 3 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setDocFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setDocFileDataUrl(undefined);
    }
  };

  const handleSaveDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docType.trim() || !docFileName.trim()) return;
    const trimmedType = docType.trim();
    const endDate = new Date(new Date(docDate).getTime() + docTerm * 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    createOrUpdateDoc({
      organizationId: orgId,
      hazardObjectId: docOpoId || undefined,
      docType: trimmedType,
      fileName: docFileName.trim(),
      fileSize: docFileSize,
      fileType: docFileType,
      fileDataUrl: docFileDataUrl,
      date: docDate,
      term: Number(docTerm),
      endDate,
      version: 1,
    });

    setExpandedDocTypes((prev) => ({ ...prev, [trimmedType]: true }));
    setIsAddingDoc(false);
    resetDocFormFields();
  };

  const handleExportPassport = () => {
    exportOrganizationPassportPDF(org, orgOpos, orgExps, orgDocs);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-6xl w-full h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 shrink-0">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{org.name}</h2>
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                  ИНН: {org.inn}
                </span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold">
                  {ORG_TYPE_LABELS[orgType]}
                </span>
                {org.archived && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold">
                    В архиве
                  </span>
                )}
                {org.allowNotifications && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                    Уведомления активны
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-3 flex-wrap">
                <span>В системе с: {new Date(org.addedDate).toLocaleDateString('ru-RU')}</span>
                <span>•</span>
                <span>ОПО: {orgOpos.length} ед.</span>
                <span>•</span>
                <span>Экспертиз: {orgExps.length}</span>
                <span>•</span>
                <span>Задач: {orgTasks.length}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
            {onComposeEmail && (
              <PearlButton
                variant="secondary"
                size="xs"
                onClick={() => onComposeEmail(org.id)}
                icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
                title="Написать письмо организации"
              >
                Написать письмо
              </PearlButton>
            )}
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={handleExportPassport}
              icon={<Printer className="w-3.5 h-3.5" />}
              title="Печать официального паспорта организации"
            >
              Паспорт ПБ
            </PearlButton>
            {!isReadOnly && !org.archived && (
              <PearlButton
                variant="primary"
                size="xs"
                onClick={onEditOrg}
                icon={<Edit2 className="w-3.5 h-3.5" />}
              >
                Редактировать
              </PearlButton>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg ml-1"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* Archived notice */}
        {org.archived && (
          <div className="px-6 py-3 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
              <Archive className="w-4 h-4 shrink-0" />
              <span>
                Организация в архиве — реквизиты, контакты и связанные данные недоступны для редактирования. Сначала восстановите её.
              </span>
            </div>
            {!isReadOnly && (
              <PearlButton
                variant="amber"
                size="xs"
                onClick={() => setOrgArchived(org.id, false)}
                icon={<ArchiveRestore className="w-3.5 h-3.5" />}
                className="shrink-0"
              >
                Восстановить
              </PearlButton>
            )}
          </div>
        )}

        {/* Sub-tab Navigation — 9 Linked Sections */}
        <div className="flex items-center gap-1 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto shrink-0">
          {(
            [
              { id: 'overview', label: 'Основная карточка' },
              { id: 'opos', label: 'Объекты ОПО', count: orgOpos.length },
              { id: 'expertises', label: 'Экспертизы ПБ', count: orgExps.length },
              { id: 'tasks', label: 'Задачи', count: orgTasks.length },
              { id: 'documents', label: 'Документы', count: orgDocs.length },
              { id: 'calendar', label: 'Календарь', count: orgCalendarEntries.length },
              { id: 'contacts', label: 'Контакты', count: orgContactsList.length },
              { id: 'contracts', label: 'Договоры', count: orgContractsList.length },
              { id: 'history', label: 'История работы', count: orgHistoryList.length },
            ] as { id: DetailTab; label: string; count?: number }[]
          ).map((tab, index) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`py-2.5 px-3 border-b-2 text-[13px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === tab.id
                  ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span
                className={
                  index === 0
                    ? "font-bold font-['Times_New_Roman'] text-[#000000]"
                    : undefined
                }
              >
                {tab.label}
              </span>
              {typeof tab.count === 'number' && (
                <span className="text-[11px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold tabular-nums">
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30">
          
          {/* TAB 1: OVERVIEW */}
          {activeSubTab === 'overview' && (
            <div className="space-y-6">
              
              {/* Contact Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                  Реквизиты и контакты организации
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3 md:col-span-2">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-slate-400 mb-1">Организационно-правовая форма</div>
                      {isReadOnly ? (
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {org.legalForm || 'Не указана'}
                        </div>
                      ) : (
                        <select
                          value={org.legalForm || ''}
                          onChange={(e) =>
                            createOrUpdateOrg({
                              id: org.id,
                              name: org.name,
                              inn: org.inn,
                              legalForm: e.target.value,
                            })
                          }
                          className="w-full max-w-md px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="">— Выберите организационно-правовую форму —</option>
                          {LEGAL_FORM_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Тип организации</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ORG_TYPE_LABELS[orgType]}
                        {orgType === 'branch' && parentOrg && (
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            • Головная организация: {parentOrg.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isShortNameApplicable({ orgType }) && (
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-slate-400">Сокращённое наименование</div>
                        {isReadOnly ? (
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {org.shortName || 'Не указано'}
                          </div>
                        ) : (
                          <input
                            type="text"
                            key={`${org.id}-${org.shortName || ''}`}
                            defaultValue={org.shortName || ''}
                            placeholder="Не указано"
                            aria-label="Сокращённое наименование"
                            className="w-full max-w-md mt-0.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            onBlur={(e) => {
                              const next = normalizeOrganizationShortName(
                                orgType,
                                e.target.value
                              );
                              if (next !== (org.shortName || '')) {
                                createOrUpdateOrg({
                                  id: org.id,
                                  name: org.name,
                                  inn: org.inn,
                                  shortName: next,
                                });
                              }
                            }}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">ИНН</div>
                      <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                        {org.inn || '—'}
                      </div>
                    </div>
                  </div>

                  {orgType !== 'individual_entrepreneur' && (
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">КПП</div>
                        <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                          {org.kpp || '—'}
                        </div>
                      </div>
                    </div>
                  )}

                  {orgType !== 'branch' && (
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">{orgType === 'individual_entrepreneur' ? 'ОГРНИП' : 'ОГРН'}</div>
                        <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">
                          {orgType === 'individual_entrepreneur' ? (org.ogrnip || '—') : (org.ogrn || '—')}
                        </div>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">{orgType === 'individual_entrepreneur' ? 'Руководитель (сам ИП)' : 'Руководитель'}</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {orgType === 'individual_entrepreneur'
                            ? org.name
                            : [org.director, org.directorPosition].filter(Boolean).join(' — ') || 'Не указан'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Контактное лицо</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {org.contactPerson || 'Не указано'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Телефон</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {org.phone ? (
                          <a href={`tel:${org.phone}`} className="text-blue-600 hover:underline">
                            {org.phone}
                          </a>
                        ) : (
                          'Не указан'
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Электронная почта</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {org.email ? (
                          <a
                            href={`mailto:${org.email}?subject=Вопросы промышленной безопасности (ПБ-Эксперт CRM)`}
                            className="text-blue-600 hover:underline inline-flex items-center gap-1"
                          >
                            <span>{org.email}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : (
                          'Не указана'
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">{orgType === 'individual_entrepreneur' ? 'Адрес места жительства' : 'Юридический адрес'}</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {(orgType === 'individual_entrepreneur' ? org.homeAddress : (org.legalAddress || org.address)) || 'Не указан'}
                      </div>
                    </div>
                  </div>

                  {orgType !== 'individual_entrepreneur' && (
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        <MapPin className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs text-slate-400">Фактический адрес</div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {org.actualAddress || 'Не указан'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Bank Details Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-4">
                  Банковские реквизиты
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-slate-400">Банк</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{org.bankDetails?.bank || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">БИК</div>
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">{org.bankDetails?.bik || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Расчётный счёт</div>
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">{org.bankDetails?.settlementAccount || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Корреспондентский счёт</div>
                    <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100">{org.bankDetails?.correspondentAccount || '—'}</div>
                  </div>
                </div>
              </div>

              {/* Contact Persons Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Контактные лица
                  </h4>
                  {canEditContacts && !isContactFormOpen && (
                    <PearlButton
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        setIsContactFormOpen(true);
                        setEditingContactId(null);
                        resetContactFields();
                      }}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Добавить контактное лицо
                    </PearlButton>
                  )}
                </div>

                {isContactFormOpen && (
                  <form onSubmit={handleSaveContact} className="mb-4 p-4 bg-slate-50 dark:bg-slate-900/60 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {editingContactId ? 'Редактирование контакта' : 'Новый контакт'}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">ФИО *</label>
                        <input
                          type="text"
                          required
                          value={contactFullName}
                          onChange={(e) => setContactFullName(e.target.value)}
                          placeholder="Смирнов А.В."
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Должность</label>
                        <input
                          type="text"
                          value={contactPosition}
                          onChange={(e) => setContactPosition(e.target.value)}
                          placeholder="Специалист по ПБ"
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Телефон</label>
                        <input
                          type="text"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+7 (900) 000-00-00"
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Email</label>
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="contact@company.ru"
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">Тип контакта</label>
                        <select
                          value={contactType}
                          onChange={(e) => setContactType(e.target.value as OrgContactType)}
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          {Object.entries(ORG_CONTACT_TYPE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>{label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={contactPrimary}
                            onChange={(e) => setContactPrimary(e.target.checked)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                          />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Основной контакт (может быть только один)</span>
                        </label>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <PearlButton
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          setIsContactFormOpen(false);
                          setEditingContactId(null);
                          resetContactFields();
                        }}
                      >
                        Отмена
                      </PearlButton>
                      <PearlButton
                        type="submit"
                        variant="primary"
                        size="xs"
                      >
                        Сохранить контакт
                      </PearlButton>
                    </div>
                  </form>
                )}

                {orgContactsList.length === 0 && !isContactFormOpen ? (
                  <div className="p-6 text-center bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl text-slate-400 text-xs">
                    Контактные лица не добавлены
                  </div>
                ) : (
                  <div className="space-y-2">
                    {orgContactsList.map((contact) => (
                      <div key={contact.id} className="p-3.5 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 dark:text-slate-100">{contact.fullName}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                              {ORG_CONTACT_TYPE_LABELS[contact.contactType]}
                            </span>
                            {contact.isPrimary && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold">
                                ★ Основной
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 flex items-center gap-3 flex-wrap">
                            {contact.position && <span>{contact.position}</span>}
                            {contact.phone && (
                              <span className="flex items-center gap-1">
                                <Phone className="w-3 h-3 text-slate-400" />
                                <a href={`tel:${contact.phone}`} className="hover:text-blue-600">{contact.phone}</a>
                              </span>
                            )}
                            {contact.email && (
                              <span className="flex items-center gap-1">
                                <Mail className="w-3 h-3 text-slate-400" />
                                <a href={`mailto:${contact.email}`} className="hover:text-blue-600">{contact.email}</a>
                              </span>
                            )}
                          </div>
                        </div>
                        {canEditContacts && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleEditContact(contact)}
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                              title="Редактировать контакт"
                            >
                              <Edit2 className="w-3.5 h-3.5 relative z-10" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteOrgContact(contact.id)}
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                              title="Удалить контакт (данные останутся в архиве)"
                            >
                              <Trash2 className="w-3.5 h-3.5 relative z-10" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {/* Status Summary & Hub Navigation Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveSubTab('opos')}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0358A1]/50 rounded-xl p-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Объекты ОПО</span>
                    <ShieldCheck className="w-4 h-4 text-[#0358A1]" />
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                    {orgOpos.length}
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5 truncate">
                    {orgOpos.map((o) => `${o.hazardClass} кл.`).join(', ') || 'Перейти к ОПО'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('expertises')}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0358A1]/50 rounded-xl p-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Экспертизы ПБ</span>
                    <Award className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                    {orgExps.length}
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">
                    В реестре РТН: {orgExps.filter((e) => e.status === 'registered').length}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('tasks')}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0358A1]/50 rounded-xl p-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Задачи в работе</span>
                    <CheckSquare className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                    {orgTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length}
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">
                    Всего задач: {orgTasks.length}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSubTab('contracts')}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#0358A1]/50 rounded-xl p-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Договоры / Сроки</span>
                    <Calendar className="w-4 h-4 text-[#0358A1]" />
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                    {orgContractsList.length}
                  </div>
                  <div className="text-[11.5px] text-slate-400 mt-0.5">
                    Событий календаря: {orgCalendarEntries.length}
                  </div>
                </button>
              </div>

              {/* Quick Actions Bar */}
              <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
                <div className="text-sm text-blue-900 dark:text-blue-200">
                  <span className="font-semibold">Быстрые операции:</span> Сформируйте паспорт ПБ или поставьте экспертную задачу для {org.name}
                </div>
                <div className="flex items-center gap-2">
                  <PearlButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      onClose();
                      setIsNewTaskOpen(true);
                    }}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Поставить задачу
                  </PearlButton>
                  <PearlButton
                    variant="secondary"
                    size="sm"
                    onClick={handleExportPassport}
                    icon={<Printer className="w-3.5 h-3.5" />}
                  >
                    Печать / PDF Паспорт
                  </PearlButton>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: HAZARD OBJECTS (ОПО) */}
          {activeSubTab === 'opos' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                    Опасные производственные объекты (ОПО)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Учет опасных объектов предприятия согласно классификации 116-ФЗ
                  </p>
                </div>
                {!isReadOnly && !isAddingOpo && (
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={() => {
                      setIsAddingOpo(true);
                      setEditingOpoId(null);
                      setOpoName('');
                      setOpoAddress('');
                      setOpoRegNumber('');
                    }}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Добавить ОПО
                  </PearlButton>
                )}
              </div>

              {/* Add / Edit OPO inline form */}
              {isAddingOpo && (
                <form
                  onSubmit={handleSaveOpo}
                  className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3 shadow-md animate-in fade-in"
                >
                  <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {editingOpoId ? 'Редактирование объекта' : 'Новый опасный производственный объект'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Наименование ОПО *
                      </label>
                      <input
                        type="text"
                        required
                        value={opoName}
                        onChange={(e) => setOpoName(e.target.value)}
                        placeholder="Цех электролиза с участком плавильных печей"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Класс опасности
                      </label>
                      <select
                        value={opoHazardClass}
                        onChange={(e) => setOpoHazardClass(e.target.value as HazardClass)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="I">I класс (Чрезвычайно высокая)</option>
                        <option value="II">II класс (Высокая опасность)</option>
                        <option value="III">III класс (Средняя опасность)</option>
                        <option value="IV">IV класс (Низкая опасность)</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Регистрационный номер ОПО в реестре РТН
                      </label>
                      <input
                        type="text"
                        value={opoRegNumber}
                        onChange={(e) => setOpoRegNumber(e.target.value)}
                        placeholder="А01-12490-0001"
                        className="w-full px-3 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Фактический адрес объекта
                      </label>
                      <input
                        type="text"
                        value={opoAddress}
                        onChange={(e) => setOpoAddress(e.target.value)}
                        placeholder="Промплощадка №2, корпус 4"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => setIsAddingOpo(false)}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton
                      type="submit"
                      variant="primary"
                      size="xs"
                    >
                      Сохранить ОПО
                    </PearlButton>
                  </div>
                </form>
              )}

              {/* OPO List */}
              {orgOpos.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                  Объекты промышленной безопасности пока не добавлены
                </div>
              ) : (
                <div className="space-y-3">
                  {orgOpos.map((opo) => (
                    <div
                      key={opo.id}
                      className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-start justify-between gap-4 shadow-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase ${
                              opo.hazardClass === 'I'
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : opo.hazardClass === 'II'
                                ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300'
                                : opo.hazardClass === 'III'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {opo.hazardClass} класс опасности
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                            {opo.name}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-4 pt-1">
                          <span>
                            Рег. номер: <code className="font-mono text-slate-700 dark:text-slate-300">{opo.regNumber || 'б/н'}</code>
                          </span>
                          <span>•</span>
                          <span>Адрес: {opo.address || 'Не указан'}</span>
                        </div>
                      </div>

                      {!isReadOnly && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOpoId(opo.id);
                              setOpoName(opo.name);
                              setOpoAddress(opo.address);
                              setOpoRegNumber(opo.regNumber);
                              setOpoHazardClass(opo.hazardClass);
                              setIsAddingOpo(true);
                            }}
                            className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                            title="Редактировать"
                          >
                            <Edit2 className="w-3.5 h-3.5 relative z-10" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteOpo(opo.id)}
                            className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5 relative z-10" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: EXPERTISES (ЭПБ) */}
          {activeSubTab === 'expertises' && (
            <OrgExpertisesTab
              org={org}
              orgOpos={orgOpos}
              orgExps={orgExps}
              orgZepbRecords={orgZepbRecords}
              nomenclatureItems={nomenclatureItems}
              currentUser={currentUser}
              users={users}
              isReadOnly={isReadOnly}
              onSaveExp={createOrUpdateExp}
              onDeleteExp={deleteExp}
              onIssueNomenclatureNumber={issueNomenclatureNumber}
              onAddToast={addToast}
              onOpenDocx={(exp) => setDocxExpertise(exp)}
              onOpenPreview={(preview) => setPreviewFile(preview)}
              onOpenSmartImport={() => setIsSmartImportOpen(true)}
            />
          )}

          {/* TAB 4: DOCUMENTS */}
          {activeSubTab === 'documents' && (() => {
            const groupedDocsMap: Record<string, DocumentItem[]> = {};
            orgDocs.forEach((doc) => {
              const key = doc.docType?.trim() || 'Прочие документы';
              if (!groupedDocsMap[key]) groupedDocsMap[key] = [];
              groupedDocsMap[key].push(doc);
            });
            const docGroups: [string, DocumentItem[]][] = Object.entries(groupedDocsMap);
            const allExpanded =
              docGroups.length > 0 &&
              docGroups.every(([type], idx) => expandedDocTypes[type] ?? idx === 0);

            const toggleDocGroup = (type: string, idx: number) => {
              const current = expandedDocTypes[type] ?? idx === 0;
              setExpandedDocTypes((prev) => ({ ...prev, [type]: !current }));
            };

            const toggleAllDocGroups = () => {
              const nextState: Record<string, boolean> = {};
              docGroups.forEach(([type]) => {
                nextState[type] = !allExpanded;
              });
              setExpandedDocTypes(nextState);
            };

            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                      Документы и разрешительная база
                    </h3>
                    <p className="text-xs text-slate-500">
                      Лицензии, свидетельства ОПО, ППК, договоры с ПАСФ и страховые полисы (сгруппированы по типам)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {docGroups.length > 1 && (
                      <PearlButton
                        variant="secondary"
                        size="xs"
                        onClick={toggleAllDocGroups}
                      >
                        {allExpanded ? 'Свернуть все' : 'Развернуть все'}
                      </PearlButton>
                    )}
                    {!isReadOnly && !isAddingDoc && (
                      <PearlButton
                        variant="primary"
                        size="xs"
                        onClick={() => {
                          resetDocFormFields('');
                          setIsAddingDoc(true);
                        }}
                        icon={<FilePlus className="w-3.5 h-3.5" />}
                      >
                        Импорт / Прикрепить
                      </PearlButton>
                    )}
                  </div>
                </div>

                {/* Add / Import Doc Form */}
                {isAddingDoc && (
                  <form
                    onSubmit={handleSaveDoc}
                    className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3 shadow-md animate-in fade-in"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                        Импорт и прикрепление документа
                      </div>
                      <div className="flex items-center gap-1 flex-wrap">
                        {['PNG', 'PDF', 'DOC / DOCX', 'XLS / XLSX'].map((fmt) => (
                          <span
                            key={fmt}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          >
                            {fmt}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* File Dropzone */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingDoc(true);
                      }}
                      onDragLeave={() => setIsDraggingDoc(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingDoc(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleDocFileSelect(file);
                      }}
                      className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                        isDraggingDoc
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 hover:border-blue-400'
                      }`}
                    >
                      <label className="cursor-pointer flex flex-col items-center gap-1.5">
                        <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                          <Upload className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          Перетащите файл сюда или{' '}
                          <span className="text-blue-600 dark:text-blue-400 underline">
                            выберите на компьютере
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Поддерживаются форматы: PNG, PDF, DOC, DOCX, XLS, XLSX
                        </div>
                        <input
                          type="file"
                          accept={ACCEPT_DOC_FILES}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleDocFileSelect(file);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {docUploadError && (
                      <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{docUploadError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                          Тип документа *
                        </label>
                        <input
                          type="text"
                          required
                          list="doc-type-suggestions"
                          value={docType}
                          onChange={(e) => setDocType(e.target.value)}
                          placeholder="Лицензия Ростехнадзора / Положение о ПК"
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <datalist id="doc-type-suggestions">
                          {DOC_TYPE_SUGGESTIONS.map((suggestion) => (
                            <option key={suggestion} value={suggestion} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                          Имя файла * {docFileSize ? `(${formatFileSize(docFileSize)})` : ''}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            required
                            value={docFileName}
                            onChange={(e) => setDocFileName(e.target.value)}
                            placeholder="Лицензия_РТН_2026.pdf"
                            className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                          />
                          {docFileName && (
                            <span
                              className={`text-[10px] font-bold px-2 py-1 rounded-lg shrink-0 ${
                                getFileFormatMeta(docFileName).badgeClass
                              }`}
                            >
                              {getFileFormatMeta(docFileName).label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                          Дата выдачи
                        </label>
                        <input
                          type="date"
                          value={docDate}
                          onChange={(e) => setDocDate(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                          Срок действия (лет)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          value={docTerm}
                          onChange={(e) => setDocTerm(Number(e.target.value))}
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                          Объект ОПО (опционально)
                        </label>
                        <select
                          value={docOpoId}
                          onChange={(e) => setDocOpoId(e.target.value)}
                          className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        >
                          <option value="">Общий документ организации</option>
                          {orgOpos.map((opo) => (
                            <option key={opo.id} value={opo.id}>
                              {opo.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <PearlButton
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          setIsAddingDoc(false);
                          resetDocFormFields();
                        }}
                      >
                        Отмена
                      </PearlButton>
                      <PearlButton
                        type="submit"
                        variant="primary"
                        size="xs"
                      >
                        Сохранить документ
                      </PearlButton>
                    </div>
                  </form>
                )}

                {/* Documents Accordions by Type */}
                {orgDocs.length === 0 ? (
                  <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                    Документы пока не прикреплены
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {docGroups.map(([type, docs], idx) => {
                      const isExpanded = expandedDocTypes[type] ?? idx === 0;
                      const expiredCount = docs.filter(
                        (d) => d.endDate && new Date(d.endDate) < new Date()
                      ).length;

                      return (
                        <div
                          key={type}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs"
                        >
                          {/* Accordion Header */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleDocGroup(type, idx)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                toggleDocGroup(type, idx);
                              }
                            }}
                            aria-expanded={isExpanded}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-slate-400 shrink-0">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </span>
                              <span
                                className={`p-1.5 rounded-lg shrink-0 ${
                                  isExpanded
                                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {isExpanded ? (
                                  <FolderOpen className="w-4 h-4" />
                                ) : (
                                  <Folder className="w-4 h-4" />
                                )}
                              </span>
                              <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                                {type}
                              </span>
                              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold shrink-0">
                                {docs.length}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {expiredCount > 0 ? (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold">
                                  Истёк: {expiredCount}
                                </span>
                              ) : (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium">
                                  Актуально
                                </span>
                              )}
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    resetDocFormFields(type);
                                    setIsAddingDoc(true);
                                  }}
                                  className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md hover:text-blue-600"
                                  title={`Импортировать документ типа «${type}»`}
                                >
                                  <Plus className="w-3.5 h-3.5 relative z-10" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Accordion Body */}
                          {isExpanded && (
                            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200/80 dark:border-slate-800">
                              {docs.map((doc) => {
                                const isExpired = doc.endDate && new Date(doc.endDate) < new Date();
                                const linkedOpo = doc.hazardObjectId
                                  ? orgOpos.find((o) => o.id === doc.hazardObjectId)
                                  : undefined;
                                const formatMeta = getFileFormatMeta(doc.fileName);
                                const isPng =
                                  doc.fileType === 'image/png' ||
                                  doc.fileName.toLowerCase().endsWith('.png');

                                return (
                                  <div
                                    key={doc.id}
                                    className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                                  >
                                    <div className="flex items-start gap-3 min-w-0">
                                      <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                                        <FileText className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span
                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${formatMeta.badgeClass}`}
                                          >
                                            {formatMeta.label}
                                          </span>
                                          <span className="font-medium text-slate-900 dark:text-slate-100 text-sm truncate">
                                            {doc.fileName}
                                          </span>
                                        </div>
                                        <div className="text-xs text-slate-500 flex items-center gap-2.5 mt-0.5 flex-wrap">
                                          {doc.fileSize ? (
                                            <>
                                              <span>{formatFileSize(doc.fileSize)}</span>
                                              <span>•</span>
                                            </>
                                          ) : null}
                                          <span>Выдан: {new Date(doc.date).toLocaleDateString('ru-RU')}</span>
                                          <span>•</span>
                                          <span>Срок: {doc.term} лет</span>
                                          <span>•</span>
                                          <span
                                            className={
                                              isExpired
                                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                                : 'text-emerald-600 dark:text-emerald-400 font-medium'
                                            }
                                          >
                                            {isExpired
                                              ? `Истёк (${new Date(doc.endDate).toLocaleDateString('ru-RU')})`
                                              : `Действует до ${new Date(doc.endDate).toLocaleDateString('ru-RU')}`}
                                          </span>
                                          {linkedOpo && (
                                            <>
                                              <span>•</span>
                                              <span className="text-slate-600 dark:text-slate-300 truncate max-w-[260px]">
                                                ОПО: {linkedOpo.name}
                                              </span>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {doc.fileDataUrl && isPng && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setPreviewFile({
                                              fileName: doc.fileName,
                                              subtitle: doc.docType,
                                              fileDataUrl: doc.fileDataUrl!,
                                            })
                                          }
                                          className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                                          title="Просмотр PNG"
                                        >
                                          <Eye className="w-3.5 h-3.5 relative z-10" />
                                        </button>
                                      )}
                                      {doc.fileDataUrl && (
                                        <a
                                          href={doc.fileDataUrl}
                                          download={doc.fileName}
                                          className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-emerald-600"
                                          title="Скачать файл"
                                        >
                                          <Download className="w-3.5 h-3.5 relative z-10" />
                                        </a>
                                      )}
                                      {!isReadOnly && (
                                        <button
                                          type="button"
                                          onClick={() => deleteDoc(doc.id)}
                                          className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                                          title="Удалить"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 relative z-10" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* TAB 5: TASKS */}
          {activeSubTab === 'tasks' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                    Задачи по организации ({orgTasks.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Экспертные задачи, договоры и выезды для {org.name}
                  </p>
                </div>
                {!isReadOnly && (
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={() => {
                      onClose();
                      setIsNewTaskOpen(true);
                    }}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Поставить задачу
                  </PearlButton>
                )}
              </div>

              {orgTasks.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                  Задачи для данной организации пока отсутствуют
                </div>
              ) : (
                <div className="space-y-3">
                  {orgTasks.map((t) => (
                    <div
                      key={t.id}
                      onClick={() => {
                        onClose();
                        setSelectedTaskId(t.id);
                        setActiveTab('tasks');
                      }}
                      className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 rounded-2xl flex items-center justify-between gap-4 cursor-pointer transition-all shadow-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                          {t.title}
                        </div>
                        <div className="text-xs text-slate-500 flex items-center gap-3 mt-1">
                          <span className="font-semibold">{TASK_STATUS_LABELS[t.status] || t.status}</span>
                          <span>•</span>
                          <span>Дедлайн: {t.deadline ? new Date(t.deadline).toLocaleDateString('ru-RU') : '—'}</span>
                          {t.expertiseNumber && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-blue-600 dark:text-blue-400">{t.expertiseNumber}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <PearlButton variant="secondary" size="xs">
                        Открыть задачу →
                      </PearlButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: CALENDAR */}
          {activeSubTab === 'calendar' && (
            <OrgCalendarTab
              org={org}
              calendarEvents={calendarEvents}
              tasks={tasks}
              documents={documents}
              expertises={expertises}
              isReadOnly={isReadOnly}
              onCreateCalendarEvent={(ev) => createOrUpdateCalendarEvent(ev)}
              onOpenCalendarSection={() => {
                onClose();
                setActiveTab('calendar');
              }}
              onOpenTask={(taskId) => {
                onClose();
                setSelectedTaskId(taskId);
                setActiveTab('tasks');
              }}
            />
          )}

          {/* TAB 7: CONTACTS */}
          {activeSubTab === 'contacts' && (
            <OrgContactsTab
              org={org}
              orgContactsList={orgContactsList}
              canEditContacts={canEditContacts}
              onSaveContact={(input) => createOrUpdateOrgContact(input)}
              onDeleteContact={(id) => deleteOrgContact(id)}
              onComposeEmail={onComposeEmail ? () => onComposeEmail(org.id) : undefined}
            />
          )}

          {/* TAB 8: CONTRACTS */}
          {activeSubTab === 'contracts' && (
            <OrgContractsTab
              org={org}
              tasks={tasks}
              documents={documents}
              isReadOnly={isReadOnly}
              onOpenTask={(taskId) => {
                onClose();
                setSelectedTaskId(taskId);
                setActiveTab('tasks');
              }}
              onCreateContractTask={() => {
                onClose();
                setIsNewTaskOpen(true);
              }}
              onAddContractDoc={() => {
                resetDocFormFields('Договор с аварийно-спасательным формированием (ПАСФ)');
                setIsAddingDoc(true);
                setActiveSubTab('documents');
              }}
            />
          )}

          {/* TAB 9: HISTORY */}
          {activeSubTab === 'history' && (
            <OrgHistoryTab
              org={org}
              auditLogs={auditLogs}
              hazardObjects={hazardObjects}
              expertises={expertises}
              documents={documents}
              tasks={tasks}
              orgContacts={orgContacts}
              calendarEvents={calendarEvents}
            />
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end">
          <PearlButton
            variant="secondary"
            size="md"
            onClick={onClose}
          >
            Закрыть
          </PearlButton>
        </div>

      </div>

      {/* Inline PNG Preview Modal */}
      {previewFile?.fileDataUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {previewFile.fileName}
                </div>
                <div className="text-xs text-slate-400 truncate">{previewFile.subtitle}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.fileDataUrl}
                  download={previewFile.fileName}
                  className="pearl-btn pearl-btn-primary h-7 px-2.5 text-[11px] gap-1.5 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5 relative z-10" />
                  <span className="relative z-10">Скачать</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg"
                  aria-label="Закрыть предпросмотр"
                >
                  <X className="w-4 h-4 relative z-10" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-50 dark:bg-slate-950">
              <img
                src={previewFile.fileDataUrl}
                alt={previewFile.fileName}
                className="max-w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Smart Import Modal */}
      <SmartImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
      />

      {/* DOCX Generation Modal for Expertise */}
      {docxExpertise && (
        <DocxGenerateModal
          scope="expertise"
          taskType="expertiza_pb"
          org={org}
          opo={hazardObjects.find((o) => o.id === docxExpertise.hazardObjectId) || orgOpos[0]}
          expertise={docxExpertise}
          nomenclature={nomenclatureItems.find((n) => n.id === docxExpertise.nomenclatureId)}
          participants={docxExpertise.participants}
          onClose={() => setDocxExpertise(null)}
        />
      )}
    </div>
  );
};
