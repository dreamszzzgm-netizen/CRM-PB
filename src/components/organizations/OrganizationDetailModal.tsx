import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { HazardObject, DocumentItem, Expertise, HazardClass, ExpertiseType, ExpertiseParticipant, LEGAL_FORM_OPTIONS, OrgContact, OrgContactType, ORG_CONTACT_TYPE_LABELS, ORG_TYPE_LABELS, getOrgType } from '../../types';
import { exportOrganizationPassportPDF } from '../../lib/export-pdf';
import { isShortNameApplicable, normalizeOrganizationShortName } from '../../lib/organization-fields';
import { EXPERTISE_TYPE_OPTIONS } from '../../lib/expertise-draft';
import { SmartImportModal } from '../expertises/SmartImportModal';
import { ZepbRegistrySection } from '../expertises/ZepbRegistrySection';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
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
  Sparkles,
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

const ALLOWED_EXP_EXTENSIONS = ['png', 'pdf', 'doc', 'docx'];
const ACCEPT_EXP_FILES =
  '.png,.pdf,.doc,.docx,image/png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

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
}

type DetailTab = 'overview' | 'opos' | 'expertises' | 'documents' | 'tasks';

export const OrganizationDetailModal: React.FC<OrganizationDetailModalProps> = ({
  isOpen,
  onClose,
  orgId,
  onEditOrg,
}) => {
  const {
    organizations,
    hazardObjects,
    documents,
    expertises,
    zepbRegistry,
    tasks,
    currentUser,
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

  // New Expertise form state
  const [isAddingExp, setIsAddingExp] = useState(false);
  const [expName, setExpName] = useState('');
  const [expType, setExpType] = useState<ExpertiseType>('ТУ');
  const [expConclusionNumber, setExpConclusionNumber] = useState('');
  const [expDate, setExpDate] = useState(new Date().toISOString().split('T')[0]);
  const [expTerm, setExpTerm] = useState(5);
  const [expExpertName, setExpExpertName] = useState(currentUser.fullName);
  const [expOpoId, setExpOpoId] = useState('');
  const [expVerdict, setExpVerdict] = useState('Соответствует требованиям промышленной безопасности');
  const [expStatus, setExpStatus] = useState<'in_progress' | 'approved' | 'registered'>('approved');
  const [expRegNumber, setExpRegNumber] = useState('');
  const [expFileName, setExpFileName] = useState('');
  const [expFileSize, setExpFileSize] = useState<number | undefined>(undefined);
  const [expFileType, setExpFileType] = useState<string | undefined>(undefined);
  const [expFileDataUrl, setExpFileDataUrl] = useState<string | undefined>(undefined);
  const [expUploadError, setExpUploadError] = useState('');
  const [isDraggingExp, setIsDraggingExp] = useState(false);
  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [expNomenclatureId, setExpNomenclatureId] = useState('');
  const [expNomenclatureIndex, setExpNomenclatureIndex] = useState('');
  const [expParticipants, setExpParticipants] = useState<ExpertiseParticipant[]>([]);
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantRole, setNewParticipantRole] = useState('Эксперт по ПБ');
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

  if (!isOpen || !orgId) return null;

  const org = organizations.find((o) => o.id === orgId);
  if (!org) return null;

  const orgOpos = hazardObjects.filter((o) => o.organizationId === orgId);
  const orgDocs = documents.filter((d) => d.organizationId === orgId);
  const orgExps = expertises.filter((e) => e.organizationId === orgId);
  const orgExpIds = new Set(orgExps.map((e) => e.id));
  const orgZepbRecords = zepbRegistry.filter(
    (z) =>
      (z.linkedExpertiseId && orgExpIds.has(z.linkedExpertiseId)) ||
      (org.inn && (z.applicantInnOrg === org.inn || z.applicantInnIp === org.inn))
  );
  const orgTasks = tasks.filter((t) => t.organizationId === orgId);

  const isReadOnly = currentUser.role === 'viewer';
  const orgType = getOrgType(org);
  const parentOrg = org.parentOrganizationId
    ? organizations.find((o) => o.id === org.parentOrganizationId)
    : undefined;
  const orgContactsList = orgContacts.filter((c) => c.organizationId === orgId);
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

  const resetExpFileFields = () => {
    setExpFileName('');
    setExpFileSize(undefined);
    setExpFileType(undefined);
    setExpFileDataUrl(undefined);
    setExpUploadError('');
    setIsDraggingExp(false);
  };

  const handleExpFileSelect = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      setExpUploadError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX.');
      return;
    }

    setExpUploadError('');
    setExpFileName(file.name);
    setExpFileSize(file.size);
    setExpFileType(file.type || '');

    if (!expName.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ');
      setExpName(baseName);
    }

    if (file.size <= 3 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setExpFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setExpFileDataUrl(undefined);
    }
  };

  const handleAttachFileToExistingExp = (exp: Expertise, file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      setExpUploadError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX.');
      return;
    }
    setExpUploadError('');

    if (file.size <= 3 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        createOrUpdateExp({
          id: exp.id,
          organizationId: exp.organizationId,
          name: exp.name,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || '',
          fileDataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      createOrUpdateExp({
        id: exp.id,
        organizationId: exp.organizationId,
        name: exp.name,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || '',
        fileDataUrl: undefined,
      });
    }
  };

  const handleSaveExp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expName.trim()) return;
    const endDate = new Date(new Date(expDate).getTime() + expTerm * 365 * 24 * 60 * 60 * 1000)
      .toISOString()
      .split('T')[0];

    createOrUpdateExp({
      organizationId: orgId,
      hazardObjectId: expOpoId || undefined,
      name: expName.trim(),
      type: expType,
      conclusionNumber: expConclusionNumber.trim() || undefined,
      date: expDate,
      term: Number(expTerm),
      endDate,
      expertName: expExpertName.trim() || currentUser.fullName,
      verdict: expVerdict.trim(),
      status: expStatus,
      regNumber: expRegNumber.trim() || undefined,
      regDate: expStatus === 'registered' ? expDate : undefined,
      fileName: expFileName.trim() || undefined,
      fileSize: expFileSize,
      fileType: expFileType,
      fileDataUrl: expFileDataUrl,
      nomenclatureId: expNomenclatureId || undefined,
      nomenclatureIndex: expNomenclatureIndex || undefined,
      participants: expParticipants.length > 0 ? expParticipants : undefined,
    });

    setIsAddingExp(false);
    setExpName('');
    setExpConclusionNumber('');
    setExpRegNumber('');
    setExpOpoId('');
    setExpNomenclatureId('');
    setExpNomenclatureIndex('');
    setExpParticipants([]);
    resetExpFileFields();
  };

  const handleExportPassport = () => {
    exportOrganizationPassportPDF(org, orgOpos, orgExps, orgDocs);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-start justify-between">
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
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-3">
                <span>В системе с: {new Date(org.addedDate).toLocaleDateString('ru-RU')}</span>
                <span>•</span>
                <span>ОПО: {orgOpos.length} ед.</span>
                <span>•</span>
                <span>Экспертиз: {orgExps.length}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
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

        {/* Sub-tab Navigation */}
        <div className="flex items-center gap-2 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            onClick={() => setActiveSubTab('overview')}
            className={`py-3 px-3 border-b-2 text-sm font-semibold transition-colors ${
              activeSubTab === 'overview'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Общие сведения
          </button>
          <button
            onClick={() => setActiveSubTab('opos')}
            className={`py-3 px-3 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSubTab === 'opos'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>ОПО</span>
            <span className="text-xs px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold">
              {orgOpos.length}
            </span>
          </button>
          <button
            onClick={() => setActiveSubTab('expertises')}
            className={`py-3 px-3 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSubTab === 'expertises'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Экспертизы (ЭПБ)</span>
            <span className="text-xs px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold">
              {orgExps.length}
            </span>
          </button>
          <button
            onClick={() => setActiveSubTab('documents')}
            className={`py-3 px-3 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSubTab === 'documents'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Документы</span>
            <span className="text-xs px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold">
              {orgDocs.length}
            </span>
          </button>
          <button
            onClick={() => setActiveSubTab('tasks')}
            className={`py-3 px-3 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeSubTab === 'tasks'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Задачи</span>
            <span className="text-xs px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold">
              {orgTasks.length}
            </span>
          </button>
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
              {/* Status Summary & OPO Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Объекты ОПО</span>
                    <ShieldCheck className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                    {orgOpos.length}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    {orgOpos.map((o) => `${o.hazardClass} кл.`).join(', ') || 'Нет зарегистрированных'}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Экспертизы ПБ</span>
                    <Award className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                    {orgExps.length}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    В реестре РТН: {orgExps.filter((e) => e.status === 'registered').length}
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500 font-semibold">Задачи в работе</span>
                    <CheckSquare className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                    {orgTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length}
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Всего задач по клиенту: {orgTasks.length}
                  </div>
                </div>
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
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                    Экспертизы промышленной безопасности (ЭПБ)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Заключения ЭПБ технических устройств (ТУ) и зданий/сооружений (ЗС)
                  </p>
                </div>
                {!isReadOnly && !isAddingExp && (
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={() => {
                      setIsAddingExp(true);
                      setExpName('');
                      setExpConclusionNumber('');
                      setExpRegNumber('');
                      resetExpFileFields();
                    }}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Добавить / Импорт ЭПБ
                  </PearlButton>
                )}
              </div>

              {expUploadError && !isAddingExp && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{expUploadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpUploadError('')}
                    className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md"
                    aria-label="Скрыть ошибку"
                  >
                    <X className="w-3.5 h-3.5 relative z-10" />
                  </button>
                </div>
              )}

              {/* Add Expertise Form */}
              {isAddingExp && (
                <form
                  onSubmit={handleSaveExp}
                  className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3 shadow-md animate-in fade-in"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      Новое заключение экспертизы ПБ
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      {['PNG', 'PDF', 'DOC / DOCX'].map((fmt) => (
                        <span
                          key={fmt}
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Expertise File Import Dropzone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingExp(true);
                    }}
                    onDragLeave={() => setIsDraggingExp(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingExp(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleExpFileSelect(file);
                    }}
                    className={`border-2 border-dashed rounded-xl p-3.5 text-center transition-colors ${
                      isDraggingExp
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/30 hover:border-blue-400'
                    }`}
                  >
                    <label className="cursor-pointer flex flex-col items-center gap-1">
                      <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        Импорт файла заключения ЭПБ — перетащите сюда или{' '}
                        <span className="text-blue-600 dark:text-blue-400 underline">
                          выберите на компьютере
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Допустимые форматы: PNG, PDF, DOC, DOCX
                      </div>
                      <input
                        type="file"
                        accept={ACCEPT_EXP_FILES}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleExpFileSelect(file);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {expUploadError && (
                    <div className="flex items-center gap-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{expUploadError}</span>
                    </div>
                  )}

                  {expFileName && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            getFileFormatMeta(expFileName).badgeClass
                          }`}
                        >
                          {getFileFormatMeta(expFileName).label}
                        </span>
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {expFileName}
                        </span>
                        {expFileSize ? (
                          <span className="text-[11px] text-slate-400 shrink-0">
                            ({formatFileSize(expFileSize)})
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={resetExpFileFields}
                        className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md hover:text-rose-600"
                        title="Убрать файл"
                      >
                        <X className="w-3.5 h-3.5 relative z-10" />
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Наименование экспертизы *
                      </label>
                      <input
                        type="text"
                        required
                        value={expName}
                        onChange={(e) => setExpName(e.target.value)}
                        placeholder="ЭПБ парового котла ДКВР-10/13 ст. №2"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Тип объекта
                      </label>
                      <select
                        value={expType}
                        onChange={(e) => setExpType(e.target.value as ExpertiseType)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        {EXPERTISE_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        ОПО объекта
                      </label>
                      <select
                        value={expOpoId}
                        onChange={(e) => setExpOpoId(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="">Не привязан к ОПО</option>
                        {orgOpos.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} ({o.regNumber || 'б/н'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Дело номенклатуры
                      </label>
                      <select
                        value={expNomenclatureId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setExpNomenclatureId(id);
                          const found = nomenclatureItems.find((n) => n.id === id);
                          setExpNomenclatureIndex(found?.index || '');
                        }}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="">Выберите позицию номенклатуры...</option>
                        {nomenclatureItems
                          .filter((n) => n.status === 'active')
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.index} — {n.title}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Номер заключения (внутренний)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={expConclusionNumber}
                          onChange={(e) => setExpConclusionNumber(e.target.value)}
                          placeholder="ЭПБ-03-01-012/2026"
                          className="flex-1 min-w-0 px-3 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                        />
                        <PearlButton
                          type="button"
                          variant="amber"
                          size="xs"
                          icon={<Sparkles className="w-3.5 h-3.5" />}
                          onClick={() => {
                            const targetId =
                              expNomenclatureId ||
                              nomenclatureItems.find((n) => n.status === 'active' && n.taskType === 'expertiza_pb')?.id;
                            if (!targetId) {
                              addToast({ type: 'warning', title: 'Выберите позицию номенклатуры' });
                              return;
                            }
                            try {
                              const res = issueNomenclatureNumber(targetId);
                              setExpNomenclatureId(res.item.id);
                              setExpNomenclatureIndex(res.item.index);
                              setExpConclusionNumber(res.number);
                            } catch (err: any) {
                              addToast({ type: 'error', title: 'Ошибка нумерации', message: err.message });
                            }
                          }}
                          title="Присвоить номер по номенклатуре"
                        >
                          Номер
                        </PearlButton>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Дата заключения
                      </label>
                      <input
                        type="date"
                        value={expDate}
                        onChange={(e) => setExpDate(e.target.value)}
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
                        value={expTerm}
                        onChange={(e) => setExpTerm(Number(e.target.value))}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Участники экспертизы */}
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase">
                      Участники экспертизы ({expParticipants.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={newParticipantName}
                        onChange={(e) => setNewParticipantName(e.target.value)}
                        placeholder="ФИО участника..."
                        className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={newParticipantRole}
                        onChange={(e) => setNewParticipantRole(e.target.value)}
                        placeholder="Роль (напр. Эксперт 1 категории)"
                        className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                      <PearlButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        className="sm:col-span-2 justify-center"
                        icon={<Plus className="w-3.5 h-3.5" />}
                        onClick={() => {
                          if (!newParticipantName.trim()) return;
                          setExpParticipants((prev) => [
                            ...prev,
                            {
                              id: `part-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                              fullName: newParticipantName.trim(),
                              role: newParticipantRole.trim() || 'Участник',
                            },
                          ]);
                          setNewParticipantName('');
                        }}
                      >
                        Добавить
                      </PearlButton>
                    </div>
                    {expParticipants.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {expParticipants.map((p) => (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            <span className="font-semibold text-slate-800 dark:text-slate-100">{p.fullName}</span>
                            <span className="text-slate-400">({p.role})</span>
                            <button
                              type="button"
                              onClick={() => setExpParticipants((prev) => prev.filter((x) => x.id !== p.id))}
                              className="text-slate-400 hover:text-rose-500"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Статус регистрации в РТН
                      </label>
                      <select
                        value={expStatus}
                        onChange={(e) => setExpStatus(e.target.value as any)}
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      >
                        <option value="in_progress">На оформлении</option>
                        <option value="approved">Заключение оформлено</option>
                        <option value="registered">Внесено в реестр Ростехнадзора</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Рег. номер Ростехнадзора
                      </label>
                      <input
                        type="text"
                        value={expRegNumber}
                        onChange={(e) => setExpRegNumber(e.target.value)}
                        placeholder="77-ТУ-04918-2026"
                        className="w-full px-3 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setIsAddingExp(false);
                        resetExpFileFields();
                      }}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton
                      type="submit"
                      variant="primary"
                      size="xs"
                    >
                      Сохранить ЭПБ
                    </PearlButton>
                  </div>
                </form>
              )}

              {/* Expertises List */}
              {orgExps.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400">
                  Экспертизы промышленной безопасности пока не добавлены
                </div>
              ) : (
                <div className="space-y-3">
                  {orgExps.map((exp) => {
                    const expFmt = exp.fileName ? getFileFormatMeta(exp.fileName) : null;
                    const isExpPng =
                      exp.fileType === 'image/png' ||
                      (exp.fileName || '').toLowerCase().endsWith('.png');

                    return (
                      <div
                        key={exp.id}
                        className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex items-start justify-between gap-4 shadow-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300">
                              {exp.conclusionNumber || 'б/н'}
                            </span>
                            <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                              {exp.name}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                              {exp.type}
                            </span>
                          </div>
                          {exp.verdict && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                              {exp.verdict}
                            </p>
                          )}
                          <div className="text-xs text-slate-500 flex items-center gap-4 pt-1 flex-wrap">
                            <span>Эксперт: <strong>{exp.expertName}</strong></span>
                            <span>•</span>
                            <span>Рег. номер РТН: <code className="font-mono text-slate-800 dark:text-slate-200">{exp.regNumber || 'На оформлении'}</code></span>
                            <span>•</span>
                            <span>Срок действия: <strong>до {new Date(exp.endDate).toLocaleDateString('ru-RU')}</strong></span>
                          </div>
                          {exp.fileName && expFmt && (
                            <div className="flex items-center gap-2 pt-1.5 flex-wrap">
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${expFmt.badgeClass}`}>
                                {expFmt.label}
                              </span>
                              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-[320px]">
                                {exp.fileName}
                              </span>
                              {exp.fileSize ? (
                                <span className="text-[11px] text-slate-400">
                                  ({formatFileSize(exp.fileSize)})
                                </span>
                              ) : null}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <PearlButton
                            variant="primary"
                            size="xs"
                            icon={<FileText className="w-3.5 h-3.5" />}
                            onClick={() => setDocxExpertise(exp)}
                            title="Сформировать документ DOCX по шаблону"
                          >
                            DOCX
                          </PearlButton>
                          {exp.fileDataUrl && isExpPng && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewFile({
                                  fileName: exp.fileName || 'ЭПБ.png',
                                  subtitle: exp.name,
                                  fileDataUrl: exp.fileDataUrl!,
                                })
                              }
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                              title="Просмотр PNG"
                            >
                              <Eye className="w-3.5 h-3.5 relative z-10" />
                            </button>
                          )}
                          {exp.fileDataUrl && (
                            <a
                              href={exp.fileDataUrl}
                              download={exp.fileName || `${exp.name}`}
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-emerald-600"
                              title="Скачать файл ЭПБ"
                            >
                              <Download className="w-3.5 h-3.5 relative z-10" />
                            </a>
                          )}
                          {!isReadOnly && (
                            <label
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600 cursor-pointer"
                              title={
                                exp.fileName
                                  ? 'Заменить файл (PNG, PDF, DOC, DOCX)'
                                  : 'Импортировать файл (PNG, PDF, DOC, DOCX)'
                              }
                            >
                              <Upload className="w-3.5 h-3.5 relative z-10" />
                              <input
                                type="file"
                                accept={ACCEPT_EXP_FILES}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleAttachFileToExistingExp(exp, file);
                                  e.target.value = '';
                                }}
                                className="hidden"
                              />
                            </label>
                          )}
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={() => deleteExp(exp.id)}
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

              {/* Separate List: Imported ZEPB Registry Records */}
              <div className="pt-2">
                <ZepbRegistrySection
                  compact
                  records={orgZepbRecords}
                  title="Импортированные записи реестра ЗЭПБ (по ИНН организации и привязкам)"
                  subtitle="Отдельный список записей из выписки «выписка ЭПБ.xlsx». Записи не меняют экспертизы автоматически и привязываются вручную."
                  onOpenSmartImport={() => setIsSmartImportOpen(true)}
                />
              </div>
            </div>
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
