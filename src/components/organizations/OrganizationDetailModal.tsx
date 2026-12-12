import React, { useState, useEffect, useMemo } from 'react';
import { useApp, OrgDetailSubTab } from '../../context/AppContext';
import { HazardObject, DocumentItem, Expertise, HazardClass, OrgContact, OrgContactType, ORG_CONTACT_TYPE_LABELS, ORG_TYPE_LABELS, getOrgType } from '../../types';
import { exportOrganizationPassportPDF } from '../../lib/export-pdf';
import { isShortNameApplicable } from '../../lib/organization-fields';
import { buildOrgCalendarEntries, buildOrgContracts, buildOrgHistoryTimeline } from '../../lib/org-hub';
import { SmartImportModal } from '../expertises/SmartImportModal';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import { OrgContactsTab, OrgCalendarTab, OrgContractsTab, OrgHistoryTab } from './OrgLinkedSectionsTabs';
import { OrgExpertisesTab } from './OrgExpertisesTab';
import { OpoAssetsModal, OpoAssetSection } from './OpoAssetsModal';
import { OpoCharacterizingModal } from './OpoCharacterizingModal';
import { OpoRegistryLookupModal } from './OpoRegistryLookupModal';
import { fetchOpoFromRegistryApi } from '../../lib/opo-registry-lookup';
import { getOpoRtnStatus } from '../../lib/opo-assets';
import { DictionaryComboInput } from '../common/DictionaryComboInput';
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
  Printer,
  Calendar,
  AlertTriangle,
  FilePlus,
  Award,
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
  Copy,
  Check,
  Cpu,
  Database,
  Loader2,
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
      badgeClass: 'bg-[#F5F7FA] text-[#15324B] border border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    };
  }
  if (ext === 'pdf') {
    return {
      label: 'PDF',
      badgeClass: 'bg-rose-50/90 text-[#BA2138] border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    };
  }
  if (ext === 'doc' || ext === 'docx') {
    return {
      label: ext.toUpperCase(),
      badgeClass: 'bg-[#E8EFF3] text-[#0358A1] border border-[#0358A1]/20 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800',
    };
  }
  if (ext === 'xls' || ext === 'xlsx') {
    return {
      label: ext.toUpperCase(),
      badgeClass: 'bg-emerald-50/90 text-[#0E7354] border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    };
  }
  return {
    label: ext ? ext.toUpperCase() : 'FILE',
    badgeClass: 'bg-[#F5F7FA] text-[#345064] border border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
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
    referenceDictionaries,
    addReferenceDictionaryItem,
    addToast,
    openNewTaskDialog,
    setSelectedTaskId,
    setActiveTab,
    selectedOrgSubTab,
  } = useApp();

  const [activeSubTab, setActiveSubTab] = useState<DetailTab>(selectedOrgSubTab || 'overview');
  const [isMoreTabsOpen, setIsMoreTabsOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [openAccordions, setOpenAccordions] = useState<{
    addresses: boolean;
    bank: boolean;
    contacts: boolean;
  }>({
    addresses: false,
    bank: false,
    contacts: true,
  });

  useEffect(() => {
    if (isOpen && orgId) {
      setActiveSubTab(selectedOrgSubTab || 'overview');
      setIsMoreTabsOpen(false);
      setCopiedField(null);
      setOpenAccordions({
        addresses: false,
        bank: false,
        contacts: true,
      });
      setOpoAssetsState(null);
      setCharacterizingOpoId(null);
      setIsOpoRegistryLookupOpen(false);
    }
  }, [isOpen, orgId, selectedOrgSubTab]);

  // New OPO form state
  const [isAddingOpo, setIsAddingOpo] = useState(false);
  const [editingOpoId, setEditingOpoId] = useState<string | null>(null);
  const [opoName, setOpoName] = useState('');
  const [opoAddress, setOpoAddress] = useState('');
  const [opoRegNumber, setOpoRegNumber] = useState('');
  const [opoHazardClass, setOpoHazardClass] = useState<HazardClass>('II');
  const [isOpoRegistryLookupOpen, setIsOpoRegistryLookupOpen] = useState(false);
  const [isLoadingOpoRegistry, setIsLoadingOpoRegistry] = useState(false);
  const [opoAssetsState, setOpoAssetsState] = useState<{
    opoId: string;
    section: OpoAssetSection;
  } | null>(null);
  const [characterizingOpoId, setCharacterizingOpoId] = useState<string | null>(null);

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

  const orgZepbRecords = zepbRegistry.filter(
    (z) =>
      Boolean(org.inn) &&
      (z.applicantInnOrg === org.inn || z.applicantInnIp === org.inn)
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
    setOpenAccordions((prev) => ({ ...prev, contacts: true }));
  };

  const toggleAccordion = (section: 'addresses' | 'bank' | 'contacts') => {
    setOpenAccordions((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleCopyValue = async (key: string, value: string, label: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      addToast({ type: 'success', title: `${label}: скопировано` });
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      addToast({ type: 'error', title: 'Не удалось скопировать в буфер обмена' });
    }
  };

  const legalOrHomeAddress =
    (orgType === 'individual_entrepreneur'
      ? org.homeAddress
      : org.legalAddress || org.address) || '';

  const primaryContact =
    orgContactsList.find((c) => c.isPrimary) || orgContactsList[0];

  const hasBankDetails = Boolean(
    org.bankDetails?.bank ||
      org.bankDetails?.bik ||
      org.bankDetails?.settlementAccount ||
      org.bankDetails?.correspondentAccount
  );

  const handleCopyBankDetails = () => {
    const lines = [
      org.bankDetails?.bank ? `Банк: ${org.bankDetails.bank}` : null,
      org.bankDetails?.bik ? `БИК: ${org.bankDetails.bik}` : null,
      org.bankDetails?.settlementAccount ? `Р/С: ${org.bankDetails.settlementAccount}` : null,
      org.bankDetails?.correspondentAccount ? `К/С: ${org.bankDetails.correspondentAccount}` : null,
    ].filter(Boolean);
    if (lines.length === 0) return;
    void handleCopyValue('bank_all', lines.join('\n'), 'Банковские реквизиты');
  };

  const handleCopyAllRequisites = () => {
    const lines = [
      `Наименование: ${org.name}`,
      isShortNameApplicable({ orgType }) && org.shortName ? `Краткое наименование: ${org.shortName}` : null,
      `Тип: ${ORG_TYPE_LABELS[orgType]}`,
      org.legalForm ? `ОПФ: ${org.legalForm}` : null,
      org.inn ? `ИНН: ${org.inn}` : null,
      orgType !== 'individual_entrepreneur' && org.kpp ? `КПП: ${org.kpp}` : null,
      orgType === 'individual_entrepreneur' && org.ogrnip ? `ОГРНИП: ${org.ogrnip}` : null,
      orgType === 'legal_entity' && org.ogrn ? `ОГРН: ${org.ogrn}` : null,
      legalOrHomeAddress
        ? `${orgType === 'individual_entrepreneur' ? 'Адрес места жительства' : 'Юридический адрес'}: ${legalOrHomeAddress}`
        : null,
      orgType !== 'individual_entrepreneur' && org.actualAddress
        ? `Фактический адрес: ${org.actualAddress}`
        : null,
      orgType !== 'individual_entrepreneur' && org.director
        ? `Руководитель: ${[org.director, org.directorPosition].filter(Boolean).join(' — ')}`
        : null,
      org.phone ? `Телефон: ${org.phone}` : null,
      org.email ? `Email: ${org.email}` : null,
      org.bankDetails?.bank ? `Банк: ${org.bankDetails.bank}` : null,
      org.bankDetails?.bik ? `БИК: ${org.bankDetails.bik}` : null,
      org.bankDetails?.settlementAccount ? `Р/С: ${org.bankDetails.settlementAccount}` : null,
      org.bankDetails?.correspondentAccount ? `К/С: ${org.bankDetails.correspondentAccount}` : null,
    ].filter(Boolean);
    void handleCopyValue('all_requisites', lines.join('\n'), 'Реквизиты организации');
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] min-h-[420px] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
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

        {/* Sub-tab Navigation — 6 Primary Tabs + "Ещё" Menu */}
        {(() => {
          const primaryTabs: { id: DetailTab; label: string; count?: number }[] = [
            { id: 'overview', label: 'Основная карточка' },
            { id: 'opos', label: 'Объекты ОПО', count: orgOpos.length },
            { id: 'expertises', label: 'Экспертизы ПБ', count: orgExps.length },
            { id: 'tasks', label: 'Задачи', count: orgTasks.length },
            { id: 'documents', label: 'Документы', count: orgDocs.length },
            { id: 'contacts', label: 'Контакты', count: orgContactsList.length },
          ];
          const secondaryTabs: { id: DetailTab; label: string; count?: number }[] = [
            { id: 'calendar', label: 'Календарь', count: orgCalendarEntries.length },
            { id: 'contracts', label: 'Договоры', count: orgContractsList.length },
            { id: 'history', label: 'История работы', count: orgHistoryList.length },
          ];
          const activeSecondaryTab = secondaryTabs.find((t) => t.id === activeSubTab);

          return (
            <div className="flex items-center justify-between gap-2 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
              <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                {primaryTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveSubTab(tab.id);
                      setIsMoreTabsOpen(false);
                    }}
                    className={`py-2.5 px-3 border-b-2 text-[13px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                      activeSubTab === tab.id
                        ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {typeof tab.count === 'number' && (
                      <span className="text-[11px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold tabular-nums">
                        {tab.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  aria-expanded={isMoreTabsOpen}
                  aria-haspopup="menu"
                  onClick={() => setIsMoreTabsOpen((prev) => !prev)}
                  className={`py-2.5 px-3 border-b-2 text-[13px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    activeSecondaryTab
                      ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{activeSecondaryTab ? `Ещё · ${activeSecondaryTab.label}` : 'Ещё'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isMoreTabsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isMoreTabsOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setIsMoreTabsOpen(false)}
                    />
                    <div
                      role="menu"
                      aria-label="Дополнительные разделы организации"
                      className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 z-30"
                    >
                      {secondaryTabs.map((tab) => {
                        const isSelected = activeSubTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setActiveSubTab(tab.id);
                              setIsMoreTabsOpen(false);
                            }}
                            className={`w-full px-3 py-2 text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#E8EFF3] dark:bg-sky-950/50 text-[#0358A1] dark:text-sky-300 font-semibold'
                                : 'text-[#15324B] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span>{tab.label}</span>
                            {typeof tab.count === 'number' && (
                              <span className="text-[11px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold tabular-nums">
                                {tab.count}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })()}

        {/* Tab Content Body */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30">
          
          {/* TAB 1: OVERVIEW — Компактный «Паспорт контрагента» (Bento-сетка + аккордеоны) */}
          {activeSubTab === 'overview' && (() => {
            const registeredExpsCount = orgExps.filter((e) => e.status === 'registered').length;
            const nowMs = new Date().setHours(0, 0, 0, 0);
            const attentionExpsCount = orgExps.filter((e) => {
              if (e.status === 'expired') return true;
              if (!e.endDate) return false;
              const endMs = new Date(e.endDate).setHours(0, 0, 0, 0);
              if (Number.isNaN(endMs)) return false;
              const diffDays = Math.ceil((endMs - nowMs) / (1000 * 60 * 60 * 24));
              return diffDays <= 60;
            }).length;
            const activeTasksCount = orgTasks.filter(
              (t) => t.status !== 'done' && t.status !== 'cancelled'
            ).length;
            const hazardClassesSummary = Array.from(new Set(orgOpos.map((o) => o.hazardClass)))
              .sort()
              .map((cls) => `${cls} кл.`)
              .join(', ');
            const displayPhone = primaryContact?.phone || org.phone;
            const displayEmail = primaryContact?.email || org.email;
            const ogrnValue = orgType === 'individual_entrepreneur' ? org.ogrnip : org.ogrn;
            const ogrnLabel = orgType === 'individual_entrepreneur' ? 'ОГРНИП' : 'ОГРН';

            return (
              <div className="space-y-4">
                {/* 1. Top 3-Card Bento Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-stretch">
                  {/* Bento Card 1: Идентификация */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Идентификация
                        </h4>
                        <span className="text-[11px] font-semibold text-[#0358A1] dark:text-sky-400 whitespace-nowrap">
                          {ORG_TYPE_LABELS[orgType]}
                        </span>
                      </div>

                      <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                        <div className="py-2 first:pt-0 flex items-center justify-between gap-2">
                          <dt className="text-xs text-slate-500 dark:text-slate-400 shrink-0">ИНН</dt>
                          <dd className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {org.inn || '—'}
                            </span>
                            {org.inn && (
                              <button
                                type="button"
                                onClick={() => void handleCopyValue('inn', org.inn, 'ИНН')}
                                className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Копировать ИНН"
                                aria-label="Копировать ИНН"
                              >
                                {copiedField === 'inn' ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </dd>
                        </div>

                        {orgType !== 'individual_entrepreneur' && (
                          <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-xs text-slate-500 dark:text-slate-400 shrink-0">КПП</dt>
                            <dd className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                {org.kpp || '—'}
                              </span>
                              {org.kpp && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyValue('kpp', org.kpp!, 'КПП')}
                                  className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  title="Копировать КПП"
                                  aria-label="Копировать КПП"
                                >
                                  {copiedField === 'kpp' ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </dd>
                          </div>
                        )}

                        {orgType !== 'branch' && (
                          <div className="py-2 flex items-center justify-between gap-2">
                            <dt className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                              {ogrnLabel}
                            </dt>
                            <dd className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                {ogrnValue || '—'}
                              </span>
                              {ogrnValue && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyValue('ogrn', ogrnValue, ogrnLabel)}
                                  className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                  title={`Копировать ${ogrnLabel}`}
                                  aria-label={`Копировать ${ogrnLabel}`}
                                >
                                  {copiedField === 'ogrn' ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                            </dd>
                          </div>
                        )}

                        <div className="py-2 last:pb-0 flex items-start justify-between gap-3">
                          <dt className="text-xs text-slate-500 dark:text-slate-400 shrink-0 pt-0.5">
                            ОПФ
                          </dt>
                          <dd className="text-xs font-semibold text-slate-800 dark:text-slate-200 text-right leading-snug">
                            {org.legalForm || 'Не указана'}
                          </dd>
                        </div>

                        {orgType === 'branch' && parentOrg && (
                          <div className="py-2 last:pb-0 flex items-start justify-between gap-3">
                            <dt className="text-xs text-slate-500 dark:text-slate-400 shrink-0 pt-0.5">
                              Головная орг.
                            </dt>
                            <dd className="text-xs font-semibold text-slate-800 dark:text-slate-200 text-right leading-snug">
                              {parentOrg.name}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  </section>

                  {/* Bento Card 2: Руководитель и связь */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Руководитель и связь
                        </h4>
                        <span
                          className={`text-[11px] font-medium whitespace-nowrap ${
                            org.allowNotifications
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {org.allowNotifications ? '● Рассылка вкл.' : 'Рассылка выкл.'}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-start gap-2.5">
                          <User className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-400">
                              {orgType === 'individual_entrepreneur'
                                ? 'Предприниматель (ИП)'
                                : 'Руководитель'}
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {orgType === 'individual_entrepreneur'
                                ? org.name
                                : org.director || 'Не указан'}
                            </div>
                            {orgType !== 'individual_entrepreneur' && org.directorPosition && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {org.directorPosition}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <UserCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-400">
                              {primaryContact ? 'Основной контакт' : 'Контактное лицо'}
                            </div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                              {primaryContact?.fullName || org.contactPerson || 'Не указано'}
                            </div>
                            {primaryContact?.position && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {primaryContact.position}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {displayPhone ? (
                            <a
                              href={`tel:${displayPhone}`}
                              className="font-semibold font-mono tabular-nums text-[#0358A1] dark:text-sky-400 hover:underline truncate"
                            >
                              {displayPhone}
                            </a>
                          ) : (
                            <span className="text-slate-400">Телефон не указан</span>
                          )}
                        </div>
                        {displayPhone && (
                          <button
                            type="button"
                            onClick={() => void handleCopyValue('phone', displayPhone, 'Телефон')}
                            className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            title="Копировать телефон"
                            aria-label="Копировать телефон"
                          >
                            {copiedField === 'phone' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {displayEmail ? (
                            onComposeEmail ? (
                              <button
                                type="button"
                                onClick={() => onComposeEmail(org.id)}
                                className="font-semibold text-[#0358A1] dark:text-sky-400 hover:underline truncate text-left cursor-pointer"
                                title="Написать письмо через CRM"
                              >
                                {displayEmail}
                              </button>
                            ) : (
                              <a
                                href={`mailto:${displayEmail}?subject=Вопросы промышленной безопасности`}
                                className="font-semibold text-[#0358A1] dark:text-sky-400 hover:underline truncate"
                              >
                                {displayEmail}
                              </a>
                            )
                          ) : (
                            <span className="text-slate-400">Email не указан</span>
                          )}
                        </div>
                        {displayEmail && (
                          <button
                            type="button"
                            onClick={() => void handleCopyValue('email', displayEmail, 'Email')}
                            className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            title="Копировать email"
                            aria-label="Копировать email"
                          >
                            {copiedField === 'email' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Bento Card 3: Контур ПБ (интерактивная сводка) */}
                  <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Контур ПБ
                      </h4>
                      <span className="text-[11px] text-slate-400">Перейти в раздел</span>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('opos')}
                        className="w-full py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ShieldCheck className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Объекты ОПО
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {hazardClassesSummary || 'Объекты не добавлены'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {orgOpos.length}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSubTab('expertises')}
                        className="w-full py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Экспертизы ПБ
                            </div>
                            <div className="text-[11px] text-slate-400 truncate tabular-nums">
                              РТН: {registeredExpsCount}
                              {attentionExpsCount > 0 && (
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  {' '}
                                  · Истекает/проср.: {attentionExpsCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {orgExps.length}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSubTab('tasks')}
                        className="w-full py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Задачи
                            </div>
                            <div className="text-[11px] text-slate-400 truncate tabular-nums">
                              Всего в карточке: {orgTasks.length}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {activeTasksCount}
                          </span>
                          <span className="text-[10px] text-slate-400">акт.</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveSubTab('contracts')}
                        className="w-full py-2 px-2 -mx-2 flex items-center justify-between gap-2 text-left rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Calendar className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                              Договоры и сроки
                            </div>
                            <div className="text-[11px] text-slate-400 truncate tabular-nums">
                              Событий календаря: {orgCalendarEntries.length}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {orgContractsList.length}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      </button>
                    </div>
                  </section>
                </div>

                {/* 2. Compact Quick Actions Bar */}
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 flex items-center justify-between flex-wrap gap-3">
                  <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 min-w-0">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Быстрые операции:
                    </span>{' '}
                    реквизиты в один клик, постановка задачи или экспорт паспорта ПБ
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={handleCopyAllRequisites}
                      icon={
                        copiedField === 'all_requisites' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      {copiedField === 'all_requisites' ? 'Скопировано' : 'Копировать реквизиты'}
                    </PearlButton>
                    <PearlButton
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        onClose();
                        openNewTaskDialog({ organizationId: org.id });
                      }}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Поставить задачу
                    </PearlButton>
                  </div>
                </div>

                {/* 3. Collapsible Accordions */}
                <div className="space-y-3">
                  {/* Accordion 1: Адреса и полное наименование */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleAccordion('addresses')}
                      aria-expanded={openAccordions.addresses}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 shrink-0">
                          Адреса и полное наименование
                        </span>
                        {!openAccordions.addresses && (
                          <span className="text-xs text-slate-400 truncate hidden sm:inline">
                            · {legalOrHomeAddress || 'Адрес не указан'}
                          </span>
                        )}
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                          openAccordions.addresses ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {openAccordions.addresses && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div className="md:col-span-2 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">Полное наименование</div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {org.name}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyValue('full_name', org.name, 'Наименование')
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            title="Копировать наименование"
                          >
                            {copiedField === 'full_name' ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        {isShortNameApplicable({ orgType }) && (
                          <div>
                            <div className="text-xs text-slate-400 mb-0.5">
                              Сокращённое наименование
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {org.shortName || 'Не указано'}
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="text-xs text-slate-400 mb-0.5">
                            Организационно-правовая форма
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {org.legalForm || 'Не указана'}
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">
                              {orgType === 'individual_entrepreneur'
                                ? 'Адрес места жительства'
                                : 'Юридический адрес'}
                            </div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {legalOrHomeAddress || 'Не указан'}
                            </div>
                          </div>
                          {legalOrHomeAddress && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyValue('legal_addr', legalOrHomeAddress, 'Адрес')
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                              title="Копировать адрес"
                            >
                              {copiedField === 'legal_addr' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {orgType !== 'individual_entrepreneur' && (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs text-slate-400 mb-0.5">Фактический адрес</div>
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {org.actualAddress || 'Не указан'}
                              </div>
                            </div>
                            {org.actualAddress && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyValue(
                                    'actual_addr',
                                    org.actualAddress!,
                                    'Фактический адрес'
                                  )
                                }
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                                title="Копировать фактический адрес"
                              >
                                {copiedField === 'actual_addr' ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion 2: Банковские реквизиты */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleAccordion('bank')}
                        aria-expanded={openAccordions.bank}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <Landmark className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 shrink-0">
                          Банковские реквизиты
                        </span>
                        {!openAccordions.bank && (
                          <span className="text-xs text-slate-400 truncate hidden sm:inline font-mono tabular-nums">
                            ·{' '}
                            {hasBankDetails
                              ? [
                                  org.bankDetails?.bank,
                                  org.bankDetails?.bik ? `БИК ${org.bankDetails.bik}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : 'Не заполнены'}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {hasBankDetails && (
                          <PearlButton
                            variant="secondary"
                            size="xs"
                            onClick={handleCopyBankDetails}
                            icon={
                              copiedField === 'bank_all' ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )
                            }
                          >
                            {copiedField === 'bank_all' ? 'Скопировано' : 'Копировать'}
                          </PearlButton>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleAccordion('bank')}
                          aria-label="Развернуть банковские реквизиты"
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-150 ${
                              openAccordions.bank ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {openAccordions.bank && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">Банк</div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {org.bankDetails?.bank || '—'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">БИК</div>
                            <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {org.bankDetails?.bik || '—'}
                            </div>
                          </div>
                          {org.bankDetails?.bik && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyValue('bik', org.bankDetails!.bik, 'БИК')
                              }
                              className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                              title="Копировать БИК"
                            >
                              {copiedField === 'bik' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">Расчётный счёт</div>
                            <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 break-all">
                              {org.bankDetails?.settlementAccount || '—'}
                            </div>
                          </div>
                          {org.bankDetails?.settlementAccount && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyValue(
                                  'rs',
                                  org.bankDetails!.settlementAccount,
                                  'Расчётный счёт'
                                )
                              }
                              className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                              title="Копировать расчётный счёт"
                            >
                              {copiedField === 'rs' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs text-slate-400 mb-0.5">
                              Корреспондентский счёт
                            </div>
                            <div className="font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 break-all">
                              {org.bankDetails?.correspondentAccount || '—'}
                            </div>
                          </div>
                          {org.bankDetails?.correspondentAccount && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyValue(
                                  'ks',
                                  org.bankDetails!.correspondentAccount,
                                  'Корреспондентский счёт'
                                )
                              }
                              className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                              title="Копировать корреспондентский счёт"
                            >
                              {copiedField === 'ks' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 3: Контактные лица */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleAccordion('contacts')}
                        aria-expanded={openAccordions.contacts}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 shrink-0">
                          Контактные лица
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-slate-400">
                          ({orgContactsList.length})
                        </span>
                        {!openAccordions.contacts && primaryContact && (
                          <span className="text-xs text-slate-400 truncate hidden sm:inline">
                            · {primaryContact.fullName}
                          </span>
                        )}
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        {canEditContacts && !isContactFormOpen && (
                          <PearlButton
                            variant="primary"
                            size="xs"
                            onClick={() => {
                              setOpenAccordions((prev) => ({ ...prev, contacts: true }));
                              setIsContactFormOpen(true);
                              setEditingContactId(null);
                              resetContactFields();
                            }}
                            icon={<Plus className="w-3.5 h-3.5" />}
                          >
                            Добавить контактное лицо
                          </PearlButton>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleAccordion('contacts')}
                          aria-label="Развернуть список контактов"
                          className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-150 ${
                              openAccordions.contacts ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {openAccordions.contacts && (
                      <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                        {isContactFormOpen && (
                          <form
                            onSubmit={handleSaveContact}
                            className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-blue-200 dark:border-blue-800 rounded-xl space-y-3"
                          >
                            <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                              {editingContactId ? 'Редактирование контакта' : 'Новый контакт'}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                                  ФИО *
                                </label>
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
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                                  Должность
                                </label>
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
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                                  Телефон
                                </label>
                                <input
                                  type="text"
                                  value={contactPhone}
                                  onChange={(e) => setContactPhone(e.target.value)}
                                  placeholder="+7 (900) 000-00-00"
                                  className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                                  Email
                                </label>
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
                                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                                  Тип контакта
                                </label>
                                <select
                                  value={contactType}
                                  onChange={(e) =>
                                    setContactType(e.target.value as OrgContactType)
                                  }
                                  className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                                >
                                  {Object.entries(ORG_CONTACT_TYPE_LABELS).map(([k, label]) => (
                                    <option key={k} value={k}>
                                      {label}
                                    </option>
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
                                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                                    Основной контакт (может быть только один)
                                  </span>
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
                              <PearlButton type="submit" variant="primary" size="xs">
                                Сохранить контакт
                              </PearlButton>
                            </div>
                          </form>
                        )}

                        {orgContactsList.length === 0 && !isContactFormOpen ? (
                          <div className="py-5 text-center text-slate-400 text-xs">
                            Контактные лица не добавлены
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {orgContactsList.map((contact) => (
                              <div
                                key={contact.id}
                                className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                                      {contact.fullName}
                                    </span>
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      · {ORG_CONTACT_TYPE_LABELS[contact.contactType]}
                                    </span>
                                    {contact.isPrimary && (
                                      <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                        ★ Основной
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 flex-wrap">
                                    {contact.position && <span>{contact.position}</span>}
                                    {contact.phone && (
                                      <a
                                        href={`tel:${contact.phone}`}
                                        className="inline-flex items-center gap-1 font-mono tabular-nums hover:text-[#0358A1] dark:hover:text-sky-400"
                                      >
                                        <Phone className="w-3 h-3 text-slate-400" />
                                        {contact.phone}
                                      </a>
                                    )}
                                    {contact.email && (
                                      <a
                                        href={`mailto:${contact.email}`}
                                        className="inline-flex items-center gap-1 hover:text-[#0358A1] dark:hover:text-sky-400"
                                      >
                                        <Mail className="w-3 h-3 text-slate-400" />
                                        {contact.email}
                                      </a>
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
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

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
                {!isReadOnly && !org.archived && !isAddingOpo && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setEditingOpoId(null);
                        setOpoRegNumber('');
                        setIsOpoRegistryLookupOpen(true);
                      }}
                      icon={<Database className="w-3.5 h-3.5 text-[#0358A1]" />}
                    >
                      Загрузить из реестра
                    </PearlButton>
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
                  </div>
                )}
              </div>

              {/* Add / Edit OPO inline form */}
              {isAddingOpo && (
                <form
                  onSubmit={handleSaveOpo}
                  className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3 shadow-md animate-in fade-in"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {editingOpoId ? 'Редактирование объекта' : 'Новый опасный производственный объект'}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Наименование ОПО *
                      </label>
                      <DictionaryComboInput
                        required
                        readOnly={isReadOnly}
                        value={opoName}
                        onChange={setOpoName}
                        options={referenceDictionaries.opoFullNames}
                        dictionaryLabel="Полное наименование ОПО"
                        onSaveToDictionary={(val) =>
                          addReferenceDictionaryItem('opoFullNames', val)
                        }
                        placeholder="Сеть газопотребления"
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
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opoRegNumber}
                          onChange={(e) => setOpoRegNumber(e.target.value)}
                          placeholder="А01-12490-0001"
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          disabled={isLoadingOpoRegistry}
                          onClick={async () => {
                            const query = opoRegNumber.trim();
                            if (!query) {
                              setIsOpoRegistryLookupOpen(true);
                              return;
                            }
                            setIsLoadingOpoRegistry(true);
                            try {
                              const res = await fetchOpoFromRegistryApi({
                                regNumber: query,
                                organization: org,
                                hazardObjects,
                                zepbRegistry,
                                expertises,
                              });
                              if (res.record) {
                                setOpoRegNumber(res.record.regNumber);
                                if (res.record.name) setOpoName(res.record.name);
                                if (res.record.address) setOpoAddress(res.record.address);
                                setOpoHazardClass(res.record.hazardClass);
                                addToast({
                                  type: 'success',
                                  title: res.message,
                                });
                              } else {
                                addToast({
                                  type: 'info',
                                  title: res.message,
                                });
                                setIsOpoRegistryLookupOpen(true);
                              }
                            } catch {
                              setIsOpoRegistryLookupOpen(true);
                            } finally {
                              setIsLoadingOpoRegistry(false);
                            }
                          }}
                          icon={
                            isLoadingOpoRegistry ? (
                              <Loader2 className="w-3.5 h-3.5 text-[#0358A1] animate-spin" />
                            ) : (
                              <Database className="w-3.5 h-3.5 text-[#0358A1]" />
                            )
                          }
                          className="shrink-0"
                          title="Запросить и заполнить данные ОПО по номеру из реестра Ростехнадзора"
                        >
                          {isLoadingOpoRegistry ? 'Загрузка...' : 'Загрузить из реестра'}
                        </PearlButton>
                      </div>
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
                <div className="p-5 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                  Объекты промышленной безопасности пока не добавлены
                </div>
              ) : (
                <div className="space-y-3">
                  {orgOpos.map((opo) => {
                    const devicesCount = opo.technicalDevices?.length || 0;
                    const buildingsCount = opo.buildingsStructures?.length || 0;
                    const rtnStatus = getOpoRtnStatus({
                      opo,
                      expertises: orgExps,
                      zepbRegistry: orgZepbRecords,
                    });
                    const rtnToneClasses =
                      rtnStatus.tone === 'green'
                        ? {
                            box: 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300',
                            dot: 'bg-emerald-500',
                          }
                        : rtnStatus.tone === 'yellow'
                        ? {
                            box: 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300',
                            dot: 'bg-amber-500',
                          }
                        : rtnStatus.tone === 'red'
                        ? {
                            box: 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-800 dark:text-rose-300',
                            dot: 'bg-rose-500',
                          }
                        : {
                            box: 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300',
                            dot: 'bg-slate-400',
                          };
                    return (
                      <div
                        key={opo.id}
                        className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1 min-w-0">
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
                            <div className="text-xs text-slate-500 flex items-center gap-4 flex-wrap pt-1">
                              <span>
                                Рег. номер:{' '}
                                <code className="font-mono text-slate-700 dark:text-slate-300">
                                  {opo.regNumber || 'б/н'}
                                </code>
                              </span>
                              <span>•</span>
                              <span>Адрес: {opo.address || 'Не указан'}</span>
                            </div>
                          </div>

                          {!isReadOnly && !org.archived && (
                            <div className="flex items-center gap-1.5 shrink-0">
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

                        <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2.5 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <PearlButton
                              variant="secondary"
                              size="xs"
                              onClick={() =>
                                setOpoAssetsState({ opoId: opo.id, section: 'devices' })
                              }
                              icon={<Cpu className="w-3.5 h-3.5 text-[#0358A1]" />}
                            >
                              Технические устройства
                              {devicesCount > 0 ? ` (${devicesCount})` : ''}
                            </PearlButton>
                            <PearlButton
                              variant="secondary"
                              size="xs"
                              onClick={() =>
                                setOpoAssetsState({ opoId: opo.id, section: 'buildings' })
                              }
                              icon={<Building2 className="w-3.5 h-3.5 text-[#0358A1]" />}
                            >
                              Здания и сооружения
                              {buildingsCount > 0 ? ` (${buildingsCount})` : ''}
                            </PearlButton>
                            <PearlButton
                              variant="secondary"
                              size="xs"
                              onClick={() => setCharacterizingOpoId(opo.id)}
                              icon={<FileText className="w-3.5 h-3.5 text-[#0358A1]" />}
                              title="Заполнить, просмотреть и экспортировать Сведения, характеризующие ОПО"
                            >
                              Сформировать Сведения, характеризующие ОПО
                            </PearlButton>
                            {!isReadOnly && !org.archived && (
                              <PearlButton
                                variant="secondary"
                                size="xs"
                                onClick={() => {
                                  onClose();
                                  openNewTaskDialog({ organizationId: org.id, opoId: opo.id });
                                }}
                                icon={<Plus className="w-3.5 h-3.5 text-[#0358A1]" />}
                                title="Создать задачу с привязкой к этому ОПО"
                              >
                                Поставить задачу
                              </PearlButton>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setActiveSubTab('expertises')}
                            className={`px-2.5 py-1 rounded-lg border text-xs flex items-center gap-2 transition-opacity hover:opacity-85 cursor-pointer ${rtnToneClasses.box}`}
                            title="Перейти ко вкладке «Экспертизы ПБ»"
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${rtnToneClasses.dot}`}
                              aria-hidden="true"
                            />
                            <span className="font-semibold whitespace-nowrap">
                              {rtnStatus.label}
                            </span>
                            <span className="opacity-80 tabular-nums whitespace-nowrap">
                              · {rtnStatus.detail}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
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
              existingConclusionNumbers={[
                ...expertises.map((e) => e.conclusionNumber || '').filter(Boolean),
                ...tasks.map((t) => t.expertiseNumber || '').filter(Boolean),
              ]}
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
                      openNewTaskDialog({ organizationId: org.id });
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
                openNewTaskDialog({ organizationId: org.id, taskType: 'dogovor' });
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
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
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
      {/* OPO Technical Devices & Buildings Modal */}
      <OpoAssetsModal
        isOpen={Boolean(opoAssetsState)}
        onClose={() => setOpoAssetsState(null)}
        opo={
          opoAssetsState
            ? orgOpos.find((item) => item.id === opoAssetsState.opoId) || null
            : null
        }
        initialSection={opoAssetsState?.section || 'devices'}
        isReadOnly={isReadOnly || Boolean(org.archived)}
        onSaveOpo={createOrUpdateOpo}
        onNotify={(title) => addToast({ type: 'success', title })}
      />

      {/* OPO Characterizing Info (Сведения, характеризующие ОПО) */}
      <OpoCharacterizingModal
        isOpen={Boolean(characterizingOpoId)}
        onClose={() => setCharacterizingOpoId(null)}
        opo={
          characterizingOpoId
            ? orgOpos.find((item) => item.id === characterizingOpoId) || null
            : null
        }
        org={org}
        isReadOnly={isReadOnly || Boolean(org.archived)}
        onSaveOpo={createOrUpdateOpo}
        onNotify={(title, type = 'success') => addToast({ type, title })}
      />

      {/* OPO Registry Lookup Modal */}
      <OpoRegistryLookupModal
        isOpen={isOpoRegistryLookupOpen}
        onClose={() => setIsOpoRegistryLookupOpen(false)}
        initialRegNumber={opoRegNumber}
        organization={org}
        hazardObjects={hazardObjects}
        zepbRegistry={zepbRegistry}
        expertises={expertises}
        onApplyRecord={(data) => {
          setOpoRegNumber(data.regNumber);
          if (data.name) setOpoName(data.name);
          if (data.address) setOpoAddress(data.address);
          setOpoHazardClass(data.hazardClass);
          setIsAddingOpo(true);
          addToast({
            type: 'success',
            title: data.name
              ? `Данные ОПО заполнены (${data.regNumber || 'из реестра'})`
              : `Регистрационный номер ${data.regNumber} подставлен`,
          });
        }}
        onNotify={(title, type = 'info') => addToast({ type, title })}
      />
    </div>
  );
};
