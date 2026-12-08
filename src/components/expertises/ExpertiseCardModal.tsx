import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Link2,
  Mail,
  Paperclip,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  defaultExpertiseEndDate,
  deriveTermYears,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  getExpertiseTypeLabel,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
import {
  resolveExpertiseExperts,
  type ExpertiseUnifiedRow,
} from '../../lib/expertise-unified';
import { pickNomenclatureForExpertise } from '../../lib/nomenclature-pick';
import { canExportEpbConclusion } from '../../lib/org-hub';
import { formatZepbDate, isZepbUnlimitedDate } from '../../lib/zepb-import';
import type {
  Expertise,
  ExpertiseParticipant,
  ExpertiseStatusVerdict,
  ExpertiseType,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../../types';
import { PearlButton } from '../ui/pearl-button';
import { ZepbRecordFieldsGrid } from './ZepbRecordFieldsGrid';

const ALLOWED_EXP_EXTENSIONS = ['png', 'pdf', 'doc', 'docx'];
const ACCEPT_EXP_FILES =
  '.png,.pdf,.doc,.docx,image/png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface ExpertiseCardModalProps {
  isOpen: boolean;
  row: ExpertiseUnifiedRow | null;
  onClose: () => void;
  zIndexClass?: string;
  onOpenOrganization?: (organizationId: string) => void;
  onOpenDocx?: (
    expertise: Expertise,
    organization?: Organization,
    hazardObject?: HazardObject
  ) => void;
  onOpenConclusionExport?: (
    expertise: Expertise,
    organization: Organization,
    hazardObject?: HazardObject
  ) => void;
  onOpenEmail?: (expertise: Expertise) => void;
  onBindRecord?: (record: ZepbRegistryRecord) => void;
  onRequestDeleteExpertise?: (expertise: Expertise) => void;
  onRequestDeleteRecord?: (record: ZepbRegistryRecord) => void;
  onOpenPreview?: (preview: {
    fileName: string;
    subtitle: string;
    fileDataUrl: string;
  }) => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function getFileFormatMeta(fileName: string): { label: string; badgeClass: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') {
    return {
      label: 'PNG',
      badgeClass:
        'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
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

function formatDateRu(iso?: string): string {
  if (!iso) return '—';
  return formatZepbDate(iso) || '—';
}

function getDeadlineMeta(endDate?: string): {
  tone: 'ok' | 'expiring' | 'expired' | 'none';
  label: string;
} {
  if (!endDate) return { tone: 'none', label: 'Срок не указан' };
  const target = new Date(endDate);
  if (Number.isNaN(target.getTime())) return { tone: 'none', label: endDate };
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { tone: 'expired', label: 'Просрочено' };
  }
  if (diffDays <= 60) {
    return {
      tone: 'expiring',
      label: diffDays === 0 ? 'Истекает сегодня' : `Осталось ${diffDays} дн.`,
    };
  }
  return { tone: 'ok', label: 'Действует' };
}

function getStatusMeta(status: ExpertiseStatusVerdict): {
  label: string;
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'registered':
      return {
        label: 'В реестре РТН',
        badgeClass:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
        Icon: ShieldCheck,
      };
    case 'approved':
      return {
        label: 'Оформлено',
        badgeClass:
          'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800/70',
        Icon: CheckCircle2,
      };
    case 'in_progress':
      return {
        label: 'На оформлении',
        badgeClass:
          'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
        Icon: Clock,
      };
    case 'expired':
      return {
        label: 'Истёк срок',
        badgeClass:
          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
        Icon: AlertTriangle,
      };
    case 'rejected':
      return {
        label: 'Отклонено',
        badgeClass:
          'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        Icon: XCircle,
      };
  }
}

const InfoCell: React.FC<{
  label: string;
  children: React.ReactNode;
}> = ({ label, children }) => (
  <div className="p-3 rounded-xl bg-[#F5F7FA]/80 dark:bg-slate-800/45 border border-[#DFE6ED] dark:border-slate-800 min-w-0">
    <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
      {label}
    </div>
    <div className="mt-1 text-[13px] text-[#15324B] dark:text-slate-100 break-words">
      {children}
    </div>
  </div>
);

export const ExpertiseCardModal: React.FC<ExpertiseCardModalProps> = ({
  isOpen,
  row,
  onClose,
  zIndexClass = 'z-[55]',
  onOpenOrganization,
  onOpenDocx,
  onOpenConclusionExport,
  onOpenEmail,
  onBindRecord,
  onRequestDeleteExpertise,
  onRequestDeleteRecord,
  onOpenPreview,
}) => {
  const {
    organizations,
    hazardObjects,
    users,
    nomenclatureItems,
    currentUser,
    createOrUpdateExp,
    issueNomenclatureNumber,
    linkZepbToExpertise,
    addToast,
  } = useApp();

  const canEdit = currentUser.role !== 'viewer';
  const canExportConclusion = canExportEpbConclusion(currentUser.role);

  const [isEditing, setIsEditing] = useState(false);
  const [formTab, setFormTab] = useState<'main' | 'rtn' | 'extra'>('main');
  const [expandedZepbIds, setExpandedZepbIds] = useState<Record<string, boolean>>({});
  const quickFileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit form fields
  const [expOrgId, setExpOrgId] = useState('');
  const [expName, setExpName] = useState('');
  const [expType, setExpType] = useState<ExpertiseType>('ТУ');
  const [expOpoId, setExpOpoId] = useState('');
  const [expDate, setExpDate] = useState(todayIso);
  const [expEndDate, setExpEndDate] = useState(() =>
    defaultExpertiseEndDate(todayIso())
  );
  const [expEndDateTouched, setExpEndDateTouched] = useState(true);
  const [expExperts, setExpExperts] = useState<string[]>(['']);
  const [expStatus, setExpStatus] = useState<ExpertiseStatusVerdict>('approved');
  const [expConclusionNumber, setExpConclusionNumber] = useState('');
  const [expRegNumber, setExpRegNumber] = useState('');
  const [expRegDate, setExpRegDate] = useState('');
  const [expVerdict, setExpVerdict] = useState('');
  const [expNomenclatureId, setExpNomenclatureId] = useState('');
  const [expNomenclatureIndex, setExpNomenclatureIndex] = useState('');
  const [expFileName, setExpFileName] = useState('');
  const [expFileSize, setExpFileSize] = useState<number | undefined>(undefined);
  const [expFileType, setExpFileType] = useState<string | undefined>(undefined);
  const [expFileDataUrl, setExpFileDataUrl] = useState<string | undefined>(undefined);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [expParticipants, setExpParticipants] = useState<ExpertiseParticipant[]>([]);
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantRole, setNewParticipantRole] = useState('Эксперт по ПБ');
  const [formError, setFormError] = useState('');

  const rowKey = row?.key || null;

  useEffect(() => {
    setIsEditing(false);
    setFormTab('main');
    setFormError('');
    setExpandedZepbIds({});
  }, [isOpen, rowKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const activeNomenclature = useMemo(
    () => nomenclatureItems.filter((item) => item.status === 'active'),
    [nomenclatureItems]
  );

  const orgOptions = useMemo(() => {
    const active = organizations.filter((org) => !org.archived);
    if (
      expOrgId &&
      !active.some((org) => org.id === expOrgId)
    ) {
      const archivedOrg = organizations.find((org) => org.id === expOrgId);
      if (archivedOrg) return [archivedOrg, ...active];
    }
    return active;
  }, [organizations, expOrgId]);

  const opoOptions = useMemo(
    () => hazardObjects.filter((opo) => opo.organizationId === expOrgId),
    [hazardObjects, expOrgId]
  );

  if (!isOpen || !row) return null;

  const expertise = row.expertise;
  const importedRecord = !expertise ? row.primaryRegistryRecord : undefined;
  const expertsList = resolveExpertiseExperts(expertise);

  const startEditing = () => {
    if (!canEdit || !expertise) return;
    const initialExperts = resolveExpertiseExperts(expertise);
    setExpOrgId(expertise.organizationId || '');
    setExpName(expertise.name || '');
    setExpType(expertise.type || 'ТУ');
    setExpOpoId(expertise.hazardObjectId || '');
    setExpDate(expertise.date || todayIso());
    setExpEndDate(
      expertise.endDate || defaultExpertiseEndDate(expertise.date || todayIso())
    );
    setExpEndDateTouched(true);
    setExpExperts(
      initialExperts.length > 0 ? initialExperts : [currentUser.fullName || '']
    );
    setExpStatus(expertise.status || 'approved');
    setExpConclusionNumber(expertise.conclusionNumber || '');
    setExpRegNumber(expertise.regNumber || '');
    setExpRegDate(expertise.regDate || '');
    setExpVerdict(expertise.verdict || '');
    setExpNomenclatureId(expertise.nomenclatureId || '');
    setExpNomenclatureIndex(expertise.nomenclatureIndex || '');
    setExpFileName(expertise.fileName || '');
    setExpFileSize(expertise.fileSize);
    setExpFileType(expertise.fileType);
    setExpFileDataUrl(expertise.fileDataUrl);
    setIsDraggingFile(false);
    setExpParticipants(expertise.participants ? [...expertise.participants] : []);
    setNewParticipantName('');
    setNewParticipantRole('Эксперт по ПБ');
    setFormError('');
    setFormTab('main');
    setIsEditing(true);
  };

  const handleEditFileSelect = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      setFormError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX.');
      return;
    }

    setFormError('');
    setExpFileName(file.name);
    setExpFileSize(file.size);
    setExpFileType(file.type || '');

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

  const handleQuickAttachFile = (file: File) => {
    if (!canEdit || !expertise) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      addToast({
        type: 'error',
        title: 'Неподдерживаемый формат файла',
        message: 'Допустимы: PNG, PDF, DOC, DOCX.',
      });
      return;
    }

    if (file.size <= 3 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        createOrUpdateExp({
          id: expertise.id,
          organizationId: expertise.organizationId,
          name: expertise.name,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type || '',
          fileDataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      createOrUpdateExp({
        id: expertise.id,
        organizationId: expertise.organizationId,
        name: expertise.name,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || '',
        fileDataUrl: undefined,
      });
    }
  };

  const handleIssueNumber = () => {
    if (!expType) {
      setFormError('Сначала выберите тип экспертизы');
      return;
    }

    const selected = activeNomenclature.find((item) => item.id === expNomenclatureId);
    const target =
      selected || pickNomenclatureForExpertise(activeNomenclature, expType);

    if (!target) {
      setFormError('Нет активной позиции номенклатуры для выдачи номера');
      return;
    }

    try {
      const result = issueNomenclatureNumber(target.id, {
        expertiseType: expType,
        regDate: expRegDate,
        date: expDate,
      });
      setExpNomenclatureId(result.item.id);
      setExpNomenclatureIndex(result.item.index);
      setExpConclusionNumber(result.number);
      setFormError('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Не удалось присвоить номер'
      );
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !expertise) return;

    const cleanedExperts = expExperts.map((s) => s.trim()).filter(Boolean);
    const joinedExperts = cleanedExperts.join(', ');

    const draft = {
      organizationId: expOrgId,
      hazardObjectId: expOpoId || undefined,
      name: expName,
      type: expType,
      date: expDate,
      endDate: expEndDate,
      expertName: joinedExperts,
      status: expStatus,
      conclusionNumber: expConclusionNumber,
    };

    const validation = validateExpertiseDraft(draft, '');
    if (!validation.ok) {
      setFormError(validation.errors.join(' '));
      setFormTab('main');
      return;
    }

    const derivedTerm = deriveTermYears(expDate, expEndDate) || expertise.term || 5;

    createOrUpdateExp({
      id: expertise.id,
      organizationId: expOrgId,
      hazardObjectId: expOpoId || undefined,
      name: expName.trim(),
      type: expType,
      conclusionNumber: expConclusionNumber.trim() || undefined,
      date: expDate,
      term: derivedTerm,
      endDate: expEndDate,
      expertName: joinedExperts,
      expertNames: cleanedExperts,
      verdict: expVerdict.trim(),
      status: expStatus,
      regNumber: expRegNumber.trim() || undefined,
      regDate: expRegDate.trim() || undefined,
      fileName: expFileName.trim() || undefined,
      fileSize: expFileName.trim() ? expFileSize : undefined,
      fileType: expFileName.trim() ? expFileType : undefined,
      fileDataUrl: expFileName.trim() ? expFileDataUrl : undefined,
      nomenclatureId: expNomenclatureId || undefined,
      nomenclatureIndex: expNomenclatureIndex || undefined,
      participants: expParticipants.length > 0 ? expParticipants : undefined,
    });

    setIsEditing(false);
    setFormError('');
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0358A1]/40 focus:border-[#0358A1]';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400 mb-1';

  const statusMeta = expertise ? getStatusMeta(expertise.status) : null;
  const StatusIcon = statusMeta?.Icon;
  const deadlineMeta = expertise ? getDeadlineMeta(expertise.endDate) : null;
  const expFileMeta = expertise?.fileName ? getFileFormatMeta(expertise.fileName) : null;
  const isExpPng = Boolean(
    expertise &&
      (expertise.fileType === 'image/png' ||
        (expertise.fileName || '').toLowerCase().endsWith('.png'))
  );

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          expertise
            ? isEditing
              ? `Редактирование экспертизы: ${expertise.name}`
              : `Карточка экспертизы: ${expertise.name}`
            : `Карточка записи реестра ЗЭПБ: ${importedRecord?.regNumber || ''}`
        }
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
      >
        <input
          ref={quickFileInputRef}
          type="file"
          accept={ACCEPT_EXP_FILES}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleQuickAttachFile(file);
            e.target.value = '';
          }}
        />

        {/* MODAL HEADER */}
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/70 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-400 shrink-0 mt-0.5">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                {expertise && statusMeta && StatusIcon ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                    >
                      <StatusIcon className="w-3 h-3 shrink-0" />
                      <span>{statusMeta.label}</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200">
                      {expertise.conclusionNumber || 'б/н'}
                    </span>
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300"
                      title={getExpertiseTypeLabel(expertise.type)}
                    >
                      {expertise.type}
                    </span>
                    {row.registryRecords.length > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                        <Link2 className="w-3 h-3" />
                        <span>ЗЭПБ: {row.registryRecords.length}</span>
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                        importedRecord?.exclusionDate
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>{row.status.label}</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200">
                      Рег. №: {importedRecord?.regNumber || '—'}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-[#0358A1] dark:text-sky-300">
                      Импорт ЗЭПБ
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-bold text-base sm:text-lg text-[#15324B] dark:text-slate-100 leading-snug break-words">
                {expertise
                  ? expertise.name
                  : importedRecord?.zepbName ||
                    importedRecord?.expertiseObject ||
                    'Запись реестра ЗЭПБ'}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#345064] dark:text-slate-400">
                {row.organization ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenOrganization) {
                        onOpenOrganization(row.organization!.id);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[#0358A1] dark:text-sky-400 hover:underline font-medium cursor-pointer text-left"
                  >
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{row.organization.name}</span>
                    {onOpenOrganization && (
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                    )}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{row.fields.applicantName || 'Заявитель не указан'}</span>
                  </span>
                )}
                {row.fields.applicantInn && (
                  <span className="font-mono text-[11px]">
                    ИНН: {row.fields.applicantInn}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {canEdit && expertise && !isEditing && (
              <PearlButton
                variant="secondary"
                size="xs"
                icon={<Edit2 className="w-3.5 h-3.5" />}
                onClick={startEditing}
              >
                Редактировать
              </PearlButton>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть карточку"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* EDIT MODE (CRM Expertise) */}
        {expertise && isEditing ? (
          <form onSubmit={handleSaveEdit} className="flex flex-col flex-1 min-h-0">
            <div className="px-5 pt-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center gap-5 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setFormTab('main')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  formTab === 'main'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                }`}
              >
                Основные реквизиты
              </button>
              <button
                type="button"
                onClick={() => setFormTab('rtn')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  formTab === 'rtn'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                }`}
              >
                <span>Рег. номер Ростехнадзора</span>
                {(expRegNumber.trim() || expRegDate) && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setFormTab('extra')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  formTab === 'extra'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                }`}
              >
                <span>Файл и участники</span>
                {(expFileName || expParticipants.length > 0) && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300">
                    {(expFileName ? 1 : 0) + expParticipants.length}
                  </span>
                )}
              </button>
            </div>

            <datalist id="exp-card-users-datalist">
              {users.map((u) => (
                <option key={u.id} value={u.fullName} />
              ))}
            </datalist>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {formTab === 'main' ? (
                <>
                  <div>
                    <label className={labelClass} htmlFor="card-exp-org">
                      Организация *
                    </label>
                    <select
                      id="card-exp-org"
                      required
                      value={expOrgId}
                      onChange={(e) => {
                        setExpOrgId(e.target.value);
                        setExpOpoId('');
                      }}
                      className={inputClass}
                    >
                      <option value="">— Выберите организацию —</option>
                      {orgOptions.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} (ИНН: {org.inn})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className={labelClass} htmlFor="card-exp-name">
                        Наименование экспертизы *
                      </label>
                      <input
                        id="card-exp-name"
                        type="text"
                        required
                        value={expName}
                        onChange={(e) => setExpName(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="card-exp-type">
                        Тип объекта
                      </label>
                      <select
                        id="card-exp-type"
                        value={expType}
                        onChange={(e) => setExpType(e.target.value as ExpertiseType)}
                        className={inputClass}
                      >
                        {EXPERTISE_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="card-exp-opo">
                      ОПО объекта
                    </label>
                    <select
                      id="card-exp-opo"
                      value={expOpoId}
                      onChange={(e) => setExpOpoId(e.target.value)}
                      disabled={!expOrgId}
                      className={`${inputClass} disabled:opacity-60`}
                    >
                      <option value="">Не привязан к ОПО</option>
                      {opoOptions.map((opo) => (
                        <option key={opo.id} value={opo.id}>
                          {opo.name} ({opo.regNumber || 'б/н'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        {expExperts.length > 1
                          ? `Эксперты (${expExperts.length}) *`
                          : 'Эксперт *'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setExpExperts((prev) => [...prev, ''])}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Добавить эксперта</span>
                      </button>
                    </div>
                    <div className="space-y-2">
                      {expExperts.map((expertVal, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          {expExperts.length > 1 && (
                            <span className="w-6 h-6 rounded-md bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300 text-[11px] font-semibold inline-flex items-center justify-center shrink-0 tabular-nums">
                              {idx + 1}
                            </span>
                          )}
                          <input
                            type="text"
                            list="exp-card-users-datalist"
                            required={idx === 0}
                            value={expertVal}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setExpExperts((prev) =>
                                prev.map((item, i) => (i === idx ? nextVal : item))
                              );
                            }}
                            placeholder={
                              idx === 0
                                ? 'ФИО ответственного эксперта'
                                : `ФИО эксперта №${idx + 1}`
                            }
                            className={`${inputClass} flex-1 min-w-0`}
                          />
                          {expExperts.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpExperts((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="pearl-btn pearl-btn-secondary h-9 w-9 p-0 rounded-xl hover:text-rose-600 shrink-0"
                              title="Удалить эксперта"
                              aria-label={`Удалить эксперта ${idx + 1}`}
                            >
                              <X className="w-4 h-4 relative z-10" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="card-exp-date">
                        Дата заключения *
                      </label>
                      <input
                        id="card-exp-date"
                        type="date"
                        required
                        value={expDate}
                        onChange={(e) => {
                          const next = e.target.value;
                          setExpDate(next);
                          if (!expEndDateTouched) {
                            setExpEndDate(defaultExpertiseEndDate(next));
                          }
                        }}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="card-exp-end-date">
                        Действует до *
                      </label>
                      <input
                        id="card-exp-end-date"
                        type="date"
                        required
                        value={expEndDate}
                        min={expDate || undefined}
                        max={defaultExpertiseEndDate(expDate) || undefined}
                        onChange={(e) => {
                          setExpEndDate(e.target.value);
                          setExpEndDateTouched(true);
                        }}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      className={labelClass}
                      htmlFor="card-exp-conclusion-number"
                    >
                      № заключения (внутренний)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="card-exp-conclusion-number"
                        type="text"
                        value={expConclusionNumber}
                        onChange={(e) => setExpConclusionNumber(e.target.value)}
                        placeholder="1/01-ЗС-2026"
                        className={`${inputClass} font-mono flex-1 min-w-0`}
                      />
                      <PearlButton
                        type="button"
                        variant="amber"
                        size="sm"
                        icon={<Sparkles className="w-3.5 h-3.5" />}
                        onClick={handleIssueNumber}
                        disabled={!expType || activeNomenclature.length === 0}
                        title="Присвоить номер по номенклатуре дел"
                      >
                        Номер
                      </PearlButton>
                    </div>
                    <select
                      aria-label="Дело номенклатуры"
                      value={expNomenclatureId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setExpNomenclatureId(id);
                        const found = nomenclatureItems.find((n) => n.id === id);
                        setExpNomenclatureIndex(found?.index || '');
                      }}
                      className="mt-1.5 w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30"
                    >
                      <option value="">
                        Дело номенклатуры: подобрать автоматически
                      </option>
                      {activeNomenclature.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.index} — {item.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="card-exp-verdict">
                      Вывод заключения
                    </label>
                    <textarea
                      id="card-exp-verdict"
                      rows={2}
                      value={expVerdict}
                      onChange={(e) => setExpVerdict(e.target.value)}
                      className={`${inputClass} resize-none`}
                    />
                  </div>
                </>
              ) : formTab === 'rtn' ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700 text-xs text-[#345064] dark:text-slate-300">
                    Реквизиты регистрации заключения ЭПБ в реестре Ростехнадзора. Номер и дата внесения указываются вручную по данным реестра.
                  </div>
                  <div>
                    <label className={labelClass} htmlFor="card-exp-status">
                      Статус в РТН
                    </label>
                    <select
                      id="card-exp-status"
                      value={expStatus}
                      onChange={(e) =>
                        setExpStatus(e.target.value as ExpertiseStatusVerdict)
                      }
                      className={inputClass}
                    >
                      {EXPERTISE_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass} htmlFor="card-exp-reg-number">
                        Рег. номер Ростехнадзора
                      </label>
                      <input
                        id="card-exp-reg-number"
                        type="text"
                        value={expRegNumber}
                        onChange={(e) => setExpRegNumber(e.target.value)}
                        placeholder="77-ТУ-04918-2026"
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="card-exp-reg-date">
                        Дата внесения в реестр
                      </label>
                      <input
                        id="card-exp-reg-date"
                        type="date"
                        value={expRegDate}
                        onChange={(e) => setExpRegDate(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={labelClass}>Файл заключения ЭПБ</span>
                      <span className="text-[11px] text-slate-400">
                        PNG, PDF, DOC, DOCX
                      </span>
                    </div>
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleEditFileSelect(file);
                      }}
                      className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                        isDraggingFile
                          ? 'border-[#0358A1] bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/60 dark:bg-slate-800/30 hover:border-[#0358A1]/60'
                      }`}
                    >
                      <label className="cursor-pointer flex flex-col items-center gap-1.5">
                        <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-400">
                          <Upload className="w-4 h-4" />
                        </div>
                        <div className="text-xs font-medium text-[#15324B] dark:text-slate-200">
                          Перетащите файл сюда или{' '}
                          <span className="text-[#0358A1] dark:text-sky-400 underline">
                            выберите на компьютере
                          </span>
                        </div>
                        <input
                          type="file"
                          accept={ACCEPT_EXP_FILES}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleEditFileSelect(file);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {expFileName && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/70 border border-[#DFE6ED] dark:border-slate-700">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              getFileFormatMeta(expFileName).badgeClass
                            }`}
                          >
                            {getFileFormatMeta(expFileName).label}
                          </span>
                          <span className="text-xs font-medium text-[#15324B] dark:text-slate-200 truncate">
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
                          onClick={() => {
                            setExpFileName('');
                            setExpFileSize(undefined);
                            setExpFileType(undefined);
                            setExpFileDataUrl(undefined);
                          }}
                          className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md hover:text-rose-600"
                          title="Убрать файл"
                        >
                          <X className="w-3.5 h-3.5 relative z-10" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/60 dark:bg-slate-800/40 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300 uppercase tracking-wider">
                      Участники экспертизы ({expParticipants.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        value={newParticipantName}
                        onChange={(e) => setNewParticipantName(e.target.value)}
                        placeholder="ФИО участника..."
                        className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-white"
                      />
                      <input
                        type="text"
                        value={newParticipantRole}
                        onChange={(e) => setNewParticipantRole(e.target.value)}
                        placeholder="Роль"
                        className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-white"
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
                              id: `part-${Date.now()}-${Math.random()
                                .toString(36)
                                .slice(2, 5)}`,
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
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px]"
                          >
                            <span className="font-semibold text-[#15324B] dark:text-slate-100">
                              {p.fullName}
                            </span>
                            <span className="text-slate-400">({p.role})</span>
                            <button
                              type="button"
                              onClick={() =>
                                setExpParticipants((prev) =>
                                  prev.filter((x) => x.id !== p.id)
                                )
                              }
                              className="text-slate-400 hover:text-rose-500 cursor-pointer"
                              aria-label={`Удалить участника ${p.fullName}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0">
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setIsEditing(false);
                  setFormError('');
                }}
              >
                Отмена
              </PearlButton>
              <PearlButton type="submit" variant="primary" size="sm">
                Сохранить изменения
              </PearlButton>
            </div>
          </form>
        ) : (
          /* VIEW MODE */
          <>
            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {expertise ? (
                <>
                  {/* Key facts grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <InfoCell label="ОПО / Объект экспертизы">
                      <span className="font-medium">
                        {row.hazardObject?.name ||
                          expertise.expertiseObject ||
                          getExpertiseTypeLabel(expertise.type)}
                      </span>
                      {row.hazardObject?.regNumber && (
                        <div className="text-[11px] font-mono text-[#345064] dark:text-slate-400 mt-0.5">
                          Рег. ОПО: {row.hazardObject.regNumber}
                        </div>
                      )}
                    </InfoCell>

                    <InfoCell
                      label={
                        expertsList.length > 1
                          ? `Эксперты (${expertsList.length})`
                          : 'Эксперт'
                      }
                    >
                      <span className="font-medium">
                        {expertsList.length > 0
                          ? expertsList.join(', ')
                          : expertise.expertName || '—'}
                      </span>
                    </InfoCell>

                    <InfoCell label="Рег. № Ростехнадзора">
                      <span className="font-mono font-semibold">
                        {row.fields.regNumber || 'Не внесён'}
                      </span>
                      {row.fields.regDate && (
                        <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5 tabular-nums">
                          от {formatDateRu(row.fields.regDate)}
                        </div>
                      )}
                    </InfoCell>

                    <InfoCell label="Дата заключения">
                      <span className="font-medium tabular-nums">
                        {formatDateRu(expertise.date)}
                      </span>
                      <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                        Срок: {expertise.term} л.
                      </div>
                    </InfoCell>

                    <InfoCell label="Действует до">
                      <div className="flex items-center gap-1.5 flex-wrap tabular-nums">
                        <span className="font-semibold">
                          {formatDateRu(expertise.endDate)}
                        </span>
                        {deadlineMeta?.tone === 'expired' && (
                          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                            · {deadlineMeta.label}
                          </span>
                        )}
                        {deadlineMeta?.tone === 'expiring' && (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                            · {deadlineMeta.label}
                          </span>
                        )}
                        {deadlineMeta?.tone === 'ok' && (
                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            · {deadlineMeta.label}
                          </span>
                        )}
                      </div>
                    </InfoCell>

                    <InfoCell label="Внутренний № / Номенклатура">
                      <span className="font-mono font-semibold">
                        {expertise.conclusionNumber || 'б/н'}
                      </span>
                      {expertise.nomenclatureIndex && (
                        <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                          Дело: {expertise.nomenclatureIndex}
                        </div>
                      )}
                    </InfoCell>
                  </div>

                  {/* Verdict */}
                  <div className="p-3.5 rounded-xl bg-[#F5F7FA]/80 dark:bg-slate-800/45 border border-[#DFE6ED] dark:border-slate-800">
                    <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                      Вывод заключения
                    </div>
                    <p className="mt-1 text-[13px] text-[#15324B] dark:text-slate-100 leading-relaxed">
                      {row.fields.conclusionVerdict || 'Не указан'}
                    </p>
                  </div>

                  {/* Additional fields & participants */}
                  {(expertise.orderNumber ||
                    expertise.orderDate ||
                    expertise.objectSerialNumber ||
                    (expertise.participants && expertise.participants.length > 0)) && (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2.5 text-xs">
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                        Дополнительные сведения
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[#15324B] dark:text-slate-200">
                        {(expertise.orderNumber || expertise.orderDate) && (
                          <span>
                            Приказ: № {expertise.orderNumber || '—'}
                            {expertise.orderDate
                              ? ` от ${formatDateRu(expertise.orderDate)}`
                              : ''}
                          </span>
                        )}
                        {expertise.objectSerialNumber && (
                          <span>Зав. №: {expertise.objectSerialNumber}</span>
                        )}
                        {expertise.objectUsageMode && (
                          <span>
                            Режим:{' '}
                            {expertise.objectUsageMode === 'operating'
                              ? 'В эксплуатации'
                              : 'Планируемая эксплуатация'}
                          </span>
                        )}
                      </div>
                      {expertise.participants && expertise.participants.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {expertise.participants.map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-[11px]"
                            >
                              <span className="font-semibold text-[#15324B] dark:text-slate-100">
                                {p.fullName}
                              </span>
                              <span className="text-[#345064] dark:text-slate-400">
                                ({p.role})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Attachment */}
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
                      {expertise.fileName && expFileMeta ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${expFileMeta.badgeClass}`}
                          >
                            {expFileMeta.label}
                          </span>
                          <span className="text-xs font-medium text-[#15324B] dark:text-slate-100 truncate">
                            {expertise.fileName}
                          </span>
                          {expertise.fileSize ? (
                            <span className="text-[11px] text-slate-400 shrink-0">
                              ({formatFileSize(expertise.fileSize)})
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Файл заключения не прикреплён
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {expertise.fileDataUrl && isExpPng && onOpenPreview && (
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          icon={<Eye className="w-3.5 h-3.5 text-[#0358A1]" />}
                          onClick={() =>
                            onOpenPreview({
                              fileName: expertise.fileName || 'ЭПБ.png',
                              subtitle: expertise.name,
                              fileDataUrl: expertise.fileDataUrl!,
                            })
                          }
                        >
                          Просмотр
                        </PearlButton>
                      )}
                      {expertise.fileDataUrl && (
                        <a
                          href={expertise.fileDataUrl}
                          download={expertise.fileName || expertise.name}
                          className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-lg text-xs inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 relative z-10 text-emerald-600" />
                          <span className="relative z-10">Скачать</span>
                        </a>
                      )}
                      {canEdit && (
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          icon={<Upload className="w-3.5 h-3.5 text-[#0358A1]" />}
                          onClick={() => quickFileInputRef.current?.click()}
                        >
                          {expertise.fileName ? 'Заменить файл' : 'Прикрепить файл'}
                        </PearlButton>
                      )}
                    </div>
                  </div>

                  {/* Linked ZEPB Records */}
                  {row.registryRecords.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        Связанные записи реестра ЗЭПБ ({row.registryRecords.length})
                      </div>
                      {row.registryRecords.map((record) => {
                        const isZepbExpanded = Boolean(expandedZepbIds[record.id]);
                        return (
                          <div
                            key={record.id}
                            className="rounded-xl bg-[#F5F7FA]/70 dark:bg-slate-800/40 border border-[#DFE6ED] dark:border-slate-800 p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                                <span className="font-mono font-semibold text-xs text-[#15324B] dark:text-slate-100">
                                  {record.regNumber || '—'}
                                </span>
                                <span className="text-[10.5px] px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#345064] dark:text-slate-300 font-semibold">
                                  {record.exclusionDate
                                    ? record.registryStatus || 'Исключено'
                                    : record.registryStatus || 'В реестре'}
                                </span>
                                {record.erulNumber && (
                                  <span className="text-[11px] font-mono text-[#345064] dark:text-slate-400">
                                    ЕРУЛ: {record.erulNumber}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedZepbIds((prev) => ({
                                      ...prev,
                                      [record.id]: !prev[record.id],
                                    }))
                                  }
                                  className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px]"
                                >
                                  {isZepbExpanded ? (
                                    <ChevronUp className="w-3.5 h-3.5 relative z-10" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5 relative z-10" />
                                  )}
                                  <span className="relative z-10">
                                    {isZepbExpanded ? 'Скрыть поля' : 'Все поля ЗЭПБ'}
                                  </span>
                                </button>
                                {canEdit && onBindRecord && (
                                  <button
                                    type="button"
                                    onClick={() => onBindRecord(record)}
                                    className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px]"
                                  >
                                    <Link2 className="w-3 h-3 relative z-10 text-[#0E7354]" />
                                    <span className="relative z-10">Перепривязать</span>
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => linkZepbToExpertise(record.id, null)}
                                    className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px]"
                                    title="Отвязать запись от экспертизы"
                                  >
                                    <Unlink className="w-3 h-3 relative z-10" />
                                    <span className="relative z-10">Отвязать</span>
                                  </button>
                                )}
                                {canEdit && onRequestDeleteRecord && (
                                  <button
                                    type="button"
                                    onClick={() => onRequestDeleteRecord(record)}
                                    className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px] text-rose-600"
                                    title="Удалить запись из реестра"
                                  >
                                    <Trash2 className="w-3 h-3 relative z-10" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                              <div>
                                <span className="text-slate-400">Дата рег.: </span>
                                <span className="font-medium text-[#15324B] dark:text-slate-200">
                                  {formatDateRu(record.regDate)}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">Подписание: </span>
                                <span className="font-medium text-[#15324B] dark:text-slate-200">
                                  {formatDateRu(record.signingDate)}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">Срок до: </span>
                                <span className="font-medium text-[#15324B] dark:text-slate-200">
                                  {isZepbUnlimitedDate(record.termUntil)
                                    ? 'Бессрочно'
                                    : formatDateRu(record.termUntil)}
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-400">ВР №: </span>
                                <span className="font-mono text-[#15324B] dark:text-slate-200">
                                  {record.tempNumber || '—'}
                                </span>
                              </div>
                            </div>

                            {isZepbExpanded && (
                              <div className="pt-2 border-t border-[#DFE6ED] dark:border-slate-700">
                                <ZepbRecordFieldsGrid record={record} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : importedRecord ? (
                /* IMPORTED ZEPB RECORD (NO CRM EXPERTISE YET) */
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/70 text-xs text-[#15324B] dark:text-sky-200 flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0 mt-0.5" />
                    <span>
                      Эта запись загружена из выписки реестра ЗЭПБ Ростехнадзора и пока не привязана к карточке экспертизы CRM. Вы можете просмотреть все реквизиты или привязать запись вручную.
                    </span>
                  </div>
                  <ZepbRecordFieldsGrid record={importedRecord} />
                </div>
              ) : null}
            </div>

            {/* VIEW MODE FOOTER */}
            <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {expertise && onOpenDocx && (
                  <PearlButton
                    variant="secondary"
                    size="sm"
                    icon={<FileText className="w-3.5 h-3.5 text-[#0358A1]" />}
                    onClick={() =>
                      onOpenDocx(expertise, row.organization, row.hazardObject)
                    }
                  >
                    DOCX (шаблон)
                  </PearlButton>
                )}
                {expertise &&
                  canExportConclusion &&
                  row.organization &&
                  onOpenConclusionExport && (
                    <PearlButton
                      variant="secondary"
                      size="sm"
                      icon={<FileCheck2 className="w-3.5 h-3.5 text-[#0358A1]" />}
                      onClick={() =>
                        onOpenConclusionExport(
                          expertise,
                          row.organization!,
                          row.hazardObject
                        )
                      }
                    >
                      Заключение ЭПБ
                    </PearlButton>
                  )}
                {expertise && onOpenEmail && (
                  <PearlButton
                    variant="secondary"
                    size="sm"
                    icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
                    onClick={() => onOpenEmail(expertise)}
                  >
                    Письмо
                  </PearlButton>
                )}
                {importedRecord && canEdit && onBindRecord && (
                  <PearlButton
                    variant="primary"
                    size="sm"
                    icon={<Link2 className="w-3.5 h-3.5" />}
                    onClick={() => onBindRecord(importedRecord)}
                  >
                    Привязать к экспертизе
                  </PearlButton>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canEdit && expertise && onRequestDeleteExpertise && (
                  <PearlButton
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    onClick={() => onRequestDeleteExpertise(expertise)}
                  >
                    Удалить
                  </PearlButton>
                )}
                {canEdit && importedRecord && onRequestDeleteRecord && (
                  <PearlButton
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    onClick={() => onRequestDeleteRecord(importedRecord)}
                  >
                    Удалить запись
                  </PearlButton>
                )}
                {canEdit && expertise && (
                  <PearlButton
                    variant="primary"
                    size="sm"
                    icon={<Edit2 className="w-3.5 h-3.5" />}
                    onClick={startEditing}
                  >
                    Редактировать
                  </PearlButton>
                )}
                <PearlButton variant="secondary" size="sm" onClick={onClose}>
                  Закрыть
                </PearlButton>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export default ExpertiseCardModal;
