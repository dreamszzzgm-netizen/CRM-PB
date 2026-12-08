import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit2,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Link2,
  MoreHorizontal,
  Paperclip,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { ToastMessage } from '../../context/AppContext';
import {
  defaultExpertiseEndDate,
  deriveTermYears,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  getExpertiseTypeLabel,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
import {
  computeNextExpertiseConclusionNumber,
  pickNomenclatureForExpertise,
} from '../../lib/nomenclature-pick';
import type { GenerateNomenclatureNumberOptions } from '../../lib/storage';
import { canExportEpbConclusion } from '../../lib/org-hub';
import { exportCrmExpertisesXLS } from '../../lib/export-xls';
import type {
  Expertise,
  ExpertiseParticipant,
  ExpertiseStatusVerdict,
  ExpertiseType,
  HazardObject,
  NomenclatureItem,
  Organization,
  User,
  ZepbRegistryRecord,
} from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ZepbRegistrySection } from '../expertises/ZepbRegistrySection';
import {
  EpbConclusionDraftInput,
  EpbConclusionExportModal,
} from './EpbConclusionExportModal';
import { PearlButton } from '../ui/pearl-button';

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
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('ru-RU');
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

interface OrgExpertisesTabProps {
  org: Organization;
  orgOpos: HazardObject[];
  orgExps: Expertise[];
  orgZepbRecords: ZepbRegistryRecord[];
  nomenclatureItems: NomenclatureItem[];
  existingConclusionNumbers?: string[];
  currentUser: User;
  users?: User[];
  isReadOnly: boolean;
  onSaveExp: (
    payload: Partial<Expertise> & { organizationId: string; name: string }
  ) => void;
  onDeleteExp: (id: string) => void;
  onIssueNomenclatureNumber: (
    itemId: string,
    options?: GenerateNomenclatureNumberOptions
  ) => {
    item: NomenclatureItem;
    number: string;
  };
  onAddToast: (toast: Omit<ToastMessage, 'id'>) => void;
  onOpenDocx: (exp: Expertise) => void;
  onOpenPreview: (preview: {
    fileName: string;
    subtitle: string;
    fileDataUrl: string;
  }) => void;
  onOpenSmartImport: () => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const OrgExpertisesTab: React.FC<OrgExpertisesTabProps> = ({
  org,
  orgOpos,
  orgExps,
  orgZepbRecords,
  nomenclatureItems,
  existingConclusionNumbers = [],
  currentUser,
  users = [],
  isReadOnly,
  onSaveExp,
  onDeleteExp,
  onIssueNomenclatureNumber,
  onAddToast,
  onOpenDocx,
  onOpenPreview,
  onOpenSmartImport,
}) => {
  const canExportConclusion = canExportEpbConclusion(currentUser.role);
  const [viewMode, setViewMode] = useState<'crm' | 'zepb'>('crm');
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [expUploadError, setExpUploadError] = useState('');
  const [expToDelete, setExpToDelete] = useState<Expertise | null>(null);

  // Modal Add / Edit state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingExp, setEditingExp] = useState<Expertise | null>(null);
  const [formTab, setFormTab] = useState<'main' | 'rtn' | 'extra'>('main');
  const [expName, setExpName] = useState('');
  const [expType, setExpType] = useState<ExpertiseType | ''>('');
  const [expOpoId, setExpOpoId] = useState('');
  const [expDate, setExpDate] = useState(todayIso);
  const [expEndDate, setExpEndDate] = useState(() =>
    defaultExpertiseEndDate(todayIso())
  );
  const [expEndDateTouched, setExpEndDateTouched] = useState(false);
  const [expExperts, setExpExperts] = useState<string[]>([
    currentUser.fullName || '',
  ]);
  const [expStatus, setExpStatus] = useState<ExpertiseStatusVerdict>('approved');
  const [expConclusionNumber, setExpConclusionNumber] = useState('');
  const [expRegNumber, setExpRegNumber] = useState('');
  const [expRegDate, setExpRegDate] = useState('');
  const [expVerdict, setExpVerdict] = useState(
    'Соответствует требованиям промышленной безопасности'
  );
  const [expNomenclatureId, setExpNomenclatureId] = useState('');
  const [expNomenclatureIndex, setExpNomenclatureIndex] = useState('');
  const [isConclusionManual, setIsConclusionManual] = useState(false);
  const [isNomenclatureManual, setIsNomenclatureManual] = useState(false);
  const [expFileName, setExpFileName] = useState('');
  const [expFileSize, setExpFileSize] = useState<number | undefined>(undefined);
  const [expFileType, setExpFileType] = useState<string | undefined>(undefined);
  const [expFileDataUrl, setExpFileDataUrl] = useState<string | undefined>(undefined);
  const [isDraggingExp, setIsDraggingExp] = useState(false);
  const [expParticipants, setExpParticipants] = useState<ExpertiseParticipant[]>([]);
  const [expOrderNumber, setExpOrderNumber] = useState('');
  const [expOrderDate, setExpOrderDate] = useState('');
  const [expObjectSerialNumber, setExpObjectSerialNumber] = useState('');
  const [expObjectUsageMode, setExpObjectUsageMode] = useState<
    'planned' | 'operating'
  >('planned');
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantRole, setNewParticipantRole] = useState('Эксперт по ПБ');
  const [formError, setFormError] = useState('');
  const [conclusionExportState, setConclusionExportState] = useState<{
    isOpen: boolean;
    source: 'form' | 'card';
    cardExp?: Expertise;
    draft: EpbConclusionDraftInput | null;
  }>({ isOpen: false, source: 'form', draft: null });

  const fileReplaceInputRef = useRef<HTMLInputElement | null>(null);
  const [fileTargetExp, setFileTargetExp] = useState<Expertise | null>(null);

  const opoMap = useMemo(
    () => new Map(orgOpos.map((o) => [o.id, o])),
    [orgOpos]
  );

  const zepbByExpertiseId = useMemo(() => {
    const map = new Map<string, ZepbRegistryRecord[]>();
    for (const rec of orgZepbRecords) {
      if (!rec.linkedExpertiseId) continue;
      const list = map.get(rec.linkedExpertiseId) || [];
      list.push(rec);
      map.set(rec.linkedExpertiseId, list);
    }
    return map;
  }, [orgZepbRecords]);

  const unlinkedZepbCount = useMemo(
    () => orgZepbRecords.filter((z) => !z.linkedExpertiseId).length,
    [orgZepbRecords]
  );

  const activeNomenclature = useMemo(
    () => nomenclatureItems.filter((n) => n.status === 'active'),
    [nomenclatureItems]
  );

  const allExistingNumbers = useMemo(() => {
    const nums = [...existingConclusionNumbers];
    orgExps.forEach((e) => {
      if (e.conclusionNumber) nums.push(e.conclusionNumber);
    });
    return nums;
  }, [existingConclusionNumbers, orgExps]);

  // Close action dropdown on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = () => setOpenMenuId(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('click', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('click', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenuId]);

  // Close Add/Edit modal on Escape
  useEffect(() => {
    if (!isFormOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFormOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isFormOpen]);

  const openCreateModal = () => {
    const today = todayIso();
    setEditingExp(null);
    setFormTab('main');
    setExpName('');
    setExpType('');
    setExpOpoId('');
    setExpDate(today);
    setExpEndDate(defaultExpertiseEndDate(today));
    setExpEndDateTouched(false);
    setExpExperts([currentUser.fullName || '']);
    setExpStatus('approved');
    setExpConclusionNumber('');
    setExpRegNumber('');
    setExpRegDate('');
    setExpVerdict('Соответствует требованиям промышленной безопасности');
    setExpNomenclatureId('');
    setExpNomenclatureIndex('');
    setIsConclusionManual(false);
    setIsNomenclatureManual(false);
    setExpFileName('');
    setExpFileSize(undefined);
    setExpFileType(undefined);
    setExpFileDataUrl(undefined);
    setIsDraggingExp(false);
    setExpParticipants([]);
    setExpOrderNumber('');
    setExpOrderDate('');
    setExpObjectSerialNumber('');
    setExpObjectUsageMode('planned');
    setNewParticipantName('');
    setNewParticipantRole('Эксперт по ПБ');
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (exp: Expertise) => {
    const initialExperts =
      exp.expertNames && exp.expertNames.length > 0
        ? exp.expertNames
        : exp.expertName
        ? exp.expertName
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [currentUser.fullName || ''];

    setEditingExp(exp);
    setFormTab('main');
    setExpName(exp.name);
    setExpType(exp.type || 'ТУ');
    setExpOpoId(exp.hazardObjectId || '');
    setExpDate(exp.date || todayIso());
    setExpEndDate(exp.endDate || defaultExpertiseEndDate(exp.date || todayIso()));
    setExpEndDateTouched(true);
    setExpExperts(initialExperts.length > 0 ? initialExperts : ['']);
    setExpStatus(exp.status || 'approved');
    setExpConclusionNumber(exp.conclusionNumber || '');
    setExpRegNumber(exp.regNumber || '');
    setExpRegDate(exp.regDate || '');
    setExpVerdict(exp.verdict || '');
    setExpNomenclatureId(exp.nomenclatureId || '');
    setExpNomenclatureIndex(exp.nomenclatureIndex || '');
    setIsConclusionManual(Boolean(exp.conclusionNumber));
    setIsNomenclatureManual(Boolean(exp.nomenclatureId));
    setExpFileName(exp.fileName || '');
    setExpFileSize(exp.fileSize);
    setExpFileType(exp.fileType);
    setExpFileDataUrl(exp.fileDataUrl);
    setIsDraggingExp(false);
    setExpParticipants(exp.participants ? [...exp.participants] : []);
    setExpOrderNumber(exp.orderNumber || '');
    setExpOrderDate(exp.orderDate || '');
    setExpObjectSerialNumber(exp.objectSerialNumber || '');
    setExpObjectUsageMode(exp.objectUsageMode || 'planned');
    setNewParticipantName('');
    setNewParticipantRole('Эксперт по ПБ');
    setFormError('');
    setIsFormOpen(true);
  };

  const resetFormFile = () => {
    setExpFileName('');
    setExpFileSize(undefined);
    setExpFileType(undefined);
    setExpFileDataUrl(undefined);
  };

  const handleExpFileSelect = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      setFormError('Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX.');
      return;
    }

    setFormError('');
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
        onSaveExp({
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
      onSaveExp({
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

  const applyAutoConclusionNumber = (
    nextType: ExpertiseType | '',
    nextRegDate: string,
    nextDate: string,
    nextNomId: string,
    manualNom: boolean
  ) => {
    if (!nextType) {
      setExpConclusionNumber('');
      if (!manualNom) {
        setExpNomenclatureId('');
        setExpNomenclatureIndex('');
      }
      return;
    }

    const computed = computeNextExpertiseConclusionNumber({
      expertiseType: nextType,
      regDate: nextRegDate,
      date: nextDate,
      nomenclatureItems: activeNomenclature,
      selectedNomenclatureId: manualNom ? nextNomId : undefined,
      existingNumbers: allExistingNumbers,
    });

    setExpConclusionNumber(computed?.number || '');
    if (!manualNom) {
      setExpNomenclatureId(computed?.nomenclatureItem?.id || '');
      setExpNomenclatureIndex(computed?.nomenclatureItem?.index || '');
    }
  };

  const handleExpTypeChange = (nextType: ExpertiseType | '') => {
    setExpType(nextType);
    setFormError('');
    if (!editingExp && !isConclusionManual) {
      applyAutoConclusionNumber(
        nextType,
        expRegDate,
        expDate,
        expNomenclatureId,
        isNomenclatureManual
      );
    }
  };

  const handleIssueNumber = () => {
    if (!expType) {
      setFormError('Сначала выберите тип экспертизы — номер присвоится автоматически');
      return;
    }

    if (!editingExp) {
      setIsConclusionManual(false);
      applyAutoConclusionNumber(
        expType,
        expRegDate,
        expDate,
        expNomenclatureId,
        isNomenclatureManual
      );
      setFormError('');
      return;
    }

    const selected = activeNomenclature.find((item) => item.id === expNomenclatureId);
    const target =
      selected || pickNomenclatureForExpertise(activeNomenclature, expType);

    if (!target) {
      const computed = computeNextExpertiseConclusionNumber({
        expertiseType: expType,
        regDate: expRegDate,
        date: expDate,
        nomenclatureItems: activeNomenclature,
        existingNumbers: allExistingNumbers,
      });
      if (computed) {
        setExpConclusionNumber(computed.number);
        setFormError('');
      } else {
        setFormError('Нет активной позиции номенклатуры для выдачи номера');
      }
      return;
    }

    try {
      const res = onIssueNomenclatureNumber(target.id, {
        expertiseType: expType,
        regDate: expRegDate,
        date: expDate,
      });
      setExpNomenclatureId(res.item.id);
      setExpNomenclatureIndex(res.item.index);
      setExpConclusionNumber(res.number);
      setFormError('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Не удалось присвоить номер'
      );
    }
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedExperts = expExperts.map((s) => s.trim()).filter(Boolean);
    const joinedExperts = cleanedExperts.join(', ');

    const draft = {
      organizationId: org.id,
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

    let finalConclusionNumber = expConclusionNumber.trim();
    let finalNomenclatureId = expNomenclatureId || undefined;
    let finalNomenclatureIndex = expNomenclatureIndex || undefined;

    if (!editingExp && !isConclusionManual && expType) {
      const target =
        (isNomenclatureManual
          ? activeNomenclature.find((item) => item.id === expNomenclatureId)
          : undefined) || pickNomenclatureForExpertise(activeNomenclature, expType);

      if (target) {
        try {
          const issued = onIssueNomenclatureNumber(target.id, {
            expertiseType: expType,
            regDate: expRegDate,
            date: expDate,
          });
          finalConclusionNumber = issued.number;
          finalNomenclatureId = issued.item.id;
          finalNomenclatureIndex = issued.item.index;
        } catch (err) {
          setFormError(
            err instanceof Error ? err.message : 'Не удалось присвоить номер'
          );
          setFormTab('main');
          return;
        }
      }
    }

    const derivedTerm = deriveTermYears(expDate, expEndDate) || 5;

    onSaveExp({
      id: editingExp?.id,
      organizationId: org.id,
      hazardObjectId: expOpoId || undefined,
      name: expName.trim(),
      type: expType as ExpertiseType,
      conclusionNumber: finalConclusionNumber || undefined,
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
      nomenclatureId: finalNomenclatureId,
      nomenclatureIndex: finalNomenclatureIndex,
      participants: expParticipants.length > 0 ? expParticipants : undefined,
      orderNumber: expOrderNumber.trim() || undefined,
      orderDate: expOrderDate.trim() || undefined,
      objectSerialNumber: expObjectSerialNumber.trim() || undefined,
      objectUsageMode: expObjectUsageMode,
    });

    setIsFormOpen(false);
    setEditingExp(null);
    onAddToast({
      type: 'success',
      title: editingExp ? 'Экспертиза обновлена' : 'Экспертиза добавлена',
      message: expName.trim(),
    });
  };

  const toggleDetails = (id: string) => {
    setExpandedDetails((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleExportOrgExpertisesXls = () => {
    if (orgExps.length === 0 && orgZepbRecords.length === 0) {
      onAddToast({
        type: 'warning',
        title: 'Нет данных для выгрузки',
        message: 'У организации пока нет экспертиз или записей реестра ЗЭПБ',
      });
      return;
    }

    const result = exportCrmExpertisesXLS({
      expertises: orgExps,
      organizations: [org],
      hazardObjects: orgOpos,
      zepbRegistry: orgZepbRecords,
      scopeLabel: org.name,
    });
    onAddToast({
      type: 'success',
      title: 'Выгружено в Excel (.xlsx)',
      message: `Записей: ${result.count} (${result.fileName})`,
    });
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0358A1]/40 focus:border-[#0358A1]';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400 mb-1';

  return (
    <div className="space-y-4">
      {/* Hidden input for quick file attach/replace via ⋯ menu */}
      <input
        ref={fileReplaceInputRef}
        type="file"
        accept={ACCEPT_EXP_FILES}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && fileTargetExp) {
            handleAttachFileToExistingExp(fileTargetExp, file);
          }
          setFileTargetExp(null);
          e.target.value = '';
        }}
      />

      {/* Clean Header + Segmented View Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-[#15324B] dark:text-slate-100 text-base">
            Экспертизы промышленной безопасности
          </h3>
          <p className="text-xs text-[#345064] dark:text-slate-400 mt-0.5">
            Заключения ЭПБ и сопоставленные записи выписки реестра ЗЭПБ
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="tablist"
            aria-label="Режим просмотра ЭПБ"
            className="inline-flex items-center p-0.5 rounded-xl bg-[#E8EFF3] dark:bg-slate-800/90 border border-[#DFE6ED] dark:border-slate-700"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'crm'}
              onClick={() => setViewMode('crm')}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'crm'
                  ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-xs'
                  : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
              }`}
            >
              <span>Заключения ЭПБ</span>
              <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300 tabular-nums">
                {orgExps.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'zepb'}
              onClick={() => setViewMode('zepb')}
              className={`px-3 py-1.5 rounded-[10px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'zepb'
                  ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-xs'
                  : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
              }`}
            >
              <span>Реестр ЗЭПБ</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[11px] tabular-nums ${
                  unlinkedZepbCount > 0
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300'
                }`}
              >
                {orgZepbRecords.length}
              </span>
            </button>
          </div>

          {(orgExps.length > 0 || orgZepbRecords.length > 0) && (
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={handleExportOrgExpertisesXls}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />}
              title="Выгрузить список экспертиз организации в Excel (.xlsx)"
            >
              Excel
            </PearlButton>
          )}

          {!isReadOnly && viewMode === 'crm' && (
            <PearlButton
              variant="primary"
              size="xs"
              onClick={openCreateModal}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Добавить ЭПБ
            </PearlButton>
          )}
        </div>
      </div>

      {expUploadError && (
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

      {/* VIEW 1: CRM EXPERTISE CARDS */}
      {viewMode === 'crm' && (
        <>
          {orgExps.length === 0 ? (
            <div className="p-6 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl space-y-2.5">
              <FileText className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
              <div className="text-sm font-semibold text-[#15324B] dark:text-slate-200">
                Экспертизы промышленной безопасности пока не добавлены
              </div>
              <p className="text-xs text-[#345064] dark:text-slate-400 max-w-md mx-auto">
                Добавьте карточку заключения ЭПБ вручную или загрузите файл заключения.
              </p>
              {!isReadOnly && (
                <div className="pt-1">
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={openCreateModal}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Добавить ЭПБ
                  </PearlButton>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {orgExps.map((exp) => {
                const statusMeta = getStatusMeta(exp.status);
                const StatusIcon = statusMeta.Icon;
                const deadlineMeta = getDeadlineMeta(exp.endDate);
                const linkedOpo = exp.hazardObjectId
                  ? opoMap.get(exp.hazardObjectId)
                  : undefined;
                const linkedZepb = zepbByExpertiseId.get(exp.id) || [];
                const expFmt = exp.fileName ? getFileFormatMeta(exp.fileName) : null;
                const isExpPng =
                  exp.fileType === 'image/png' ||
                  (exp.fileName || '').toLowerCase().endsWith('.png');
                const isExpanded = Boolean(expandedDetails[exp.id]);
                const expertsList =
                  exp.expertNames && exp.expertNames.length > 0
                    ? exp.expertNames
                    : exp.expertName
                    ? exp.expertName
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean)
                    : [];
                const hasExtraDetails = Boolean(
                  exp.verdict ||
                    exp.date ||
                    exp.regDate ||
                    expertsList.length > 1 ||
                    exp.nomenclatureIndex ||
                    (exp.participants && exp.participants.length > 0) ||
                    linkedZepb.length > 0
                );

                return (
                  <article
                    key={exp.id}
                    className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 hover:border-[#0358A1]/35 dark:hover:border-slate-700 rounded-xl transition-colors shadow-2xs"
                  >
                    {/* LEVEL 1: Status + Conclusion Number + Title + Compact Actions */}
                    <div className="px-4 pt-3.5 pb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusMeta.badgeClass}`}
                          >
                            <StatusIcon className="w-3 h-3 shrink-0" />
                            <span>{statusMeta.label}</span>
                          </span>
                          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200">
                            {exp.conclusionNumber || 'б/н'}
                          </span>
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300"
                            title={getExpertiseTypeLabel(exp.type)}
                          >
                            {exp.type}
                          </span>
                          {linkedZepb.length > 0 && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                              title="Привязано записей из выписки ЗЭПБ"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>ЗЭПБ: {linkedZepb.length}</span>
                            </span>
                          )}
                        </div>

                        <h4 className="font-semibold text-[14.5px] text-[#15324B] dark:text-slate-100 leading-snug break-words">
                          {exp.name}
                        </h4>
                      </div>

                      {/* Primary action (DOCX) + Secondary overflow menu (⋯) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PearlButton
                          variant="primary"
                          size="xs"
                          icon={<FileText className="w-3.5 h-3.5" />}
                          onClick={() => onOpenDocx(exp)}
                          title="Сформировать документ DOCX по шаблону"
                        >
                          DOCX
                        </PearlButton>

                        <div className="relative" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === exp.id ? null : exp.id))
                            }
                            aria-haspopup="menu"
                            aria-expanded={openMenuId === exp.id}
                            aria-label={`Действия для ${exp.name}`}
                            className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg"
                            title="Дополнительные действия"
                          >
                            <MoreHorizontal className="w-4 h-4 relative z-10" />
                          </button>

                          {openMenuId === exp.id && (
                            <div
                              role="menu"
                              className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 shadow-xl py-1.5 z-30 text-xs"
                            >
                              {exp.fileDataUrl && isExpPng && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onOpenPreview({
                                      fileName: exp.fileName || 'ЭПБ.png',
                                      subtitle: exp.name,
                                      fileDataUrl: exp.fileDataUrl!,
                                    });
                                  }}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5 text-[#0358A1]" />
                                  <span>Просмотр файла (PNG)</span>
                                </button>
                              )}

                              {exp.fileDataUrl && (
                                <a
                                  role="menuitem"
                                  href={exp.fileDataUrl}
                                  download={exp.fileName || exp.name}
                                  onClick={() => setOpenMenuId(null)}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800"
                                >
                                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Скачать файл ЭПБ</span>
                                </a>
                              )}

                              {!isReadOnly && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    setFileTargetExp(exp);
                                    fileReplaceInputRef.current?.click();
                                  }}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Upload className="w-3.5 h-3.5 text-[#0358A1]" />
                                  <span>
                                    {exp.fileName ? 'Заменить файл' : 'Прикрепить файл'}
                                  </span>
                                </button>
                              )}

                              {canExportConclusion && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    const cardExperts =
                                    exp.expertNames && exp.expertNames.length > 0
                                      ? exp.expertNames
                                      : exp.expertName
                                      ? exp.expertName
                                          .split(',')
                                          .map((s) => s.trim())
                                          .filter(Boolean)
                                      : [];
                                  setConclusionExportState({
                                    isOpen: true,
                                    source: 'card',
                                    cardExp: exp,
                                    draft: {
                                      expertiseId: exp.id,
                                      name: exp.name,
                                      type: exp.type,
                                      conclusionNumber: exp.conclusionNumber,
                                      date: exp.date,
                                      regNumber: exp.regNumber,
                                      expertNames: cardExperts,
                                      participants: exp.participants || [],
                                      opo: linkedOpo,
                                      customerOrg: org,
                                      orderNumber: exp.orderNumber,
                                      orderDate: exp.orderDate,
                                      objectSerialNumber: exp.objectSerialNumber,
                                      objectUsageMode: exp.objectUsageMode,
                                    },
                                  });
                                }}
                                className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <FileCheck2 className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>Заключение ЭПБ (DOCX)</span>
                              </button>
                              )}

                              {!isReadOnly && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    openEditModal(exp);
                                  }}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-[#345064]" />
                                  <span>Редактировать карточку</span>
                                </button>
                              )}

                              {!isReadOnly && (
                                <>
                                  <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      setExpToDelete(exp);
                                    }}
                                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Удалить экспертизу</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* LEVEL 2: 4-Column Structured Key Facts Grid */}
                    <div className="px-4 py-2.5 bg-[#F5F7FA]/75 dark:bg-slate-800/40 border-t border-[#DFE6ED]/80 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[10.5px] font-medium text-[#345064]/80 dark:text-slate-400">
                          ОПО / Объект
                        </div>
                        <div
                          title={linkedOpo ? linkedOpo.name : 'Не привязан'}
                          className="mt-0.5 font-medium text-[#15324B] dark:text-slate-200 truncate"
                        >
                          {linkedOpo ? linkedOpo.name : 'Не привязан'}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="text-[10.5px] font-medium text-[#345064]/80 dark:text-slate-400">
                          {expertsList.length > 1
                            ? `Эксперты (${expertsList.length})`
                            : 'Эксперт'}
                        </div>
                        <div
                          className="mt-0.5 font-medium text-[#15324B] dark:text-slate-200 line-clamp-2"
                          title={expertsList.join(', ') || exp.expertName || '—'}
                        >
                          {expertsList.length > 0
                            ? expertsList.join(', ')
                            : exp.expertName || '—'}
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="text-[10.5px] font-medium text-[#345064]/80 dark:text-slate-400">
                          Рег. № РТН
                        </div>
                        <div
                          title={exp.regNumber || 'Не внесён'}
                          className="mt-0.5 font-mono font-semibold text-[#15324B] dark:text-slate-200 truncate"
                        >
                          {exp.regNumber || (
                            <span className="font-sans font-normal text-slate-400">
                              Не внесён
                            </span>
                          )}
                        </div>
                        {exp.regDate && (
                          <div className="text-[10.5px] text-[#345064] dark:text-slate-400 tabular-nums mt-0.5">
                            от {formatDateRu(exp.regDate)}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="text-[10.5px] font-medium text-[#345064]/80 dark:text-slate-400">
                          Действует до
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 flex-wrap tabular-nums">
                          <span className="font-semibold text-[#15324B] dark:text-slate-100">
                            {formatDateRu(exp.endDate)}
                          </span>
                          {deadlineMeta.tone === 'expired' && (
                            <span className="text-[10.5px] font-semibold text-[#BA2138] dark:text-rose-400">
                              · {deadlineMeta.label}
                            </span>
                          )}
                          {deadlineMeta.tone === 'expiring' && (
                            <span className="text-[10.5px] font-semibold text-[#965510] dark:text-amber-400">
                              · {deadlineMeta.label}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* LEVEL 3: Compact Footer (Attachment + Details Toggle) */}
                    {(exp.fileName || hasExtraDetails) && (
                      <div className="px-4 py-2 border-t border-[#DFE6ED]/80 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          {exp.fileName && expFmt ? (
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 max-w-full">
                              <Paperclip className="w-3 h-3 text-[#345064] dark:text-slate-400 shrink-0" />
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.2 rounded shrink-0 ${expFmt.badgeClass}`}
                              >
                                {expFmt.label}
                              </span>
                              <span
                                title={exp.fileName}
                                className="text-xs font-medium text-[#15324B] dark:text-slate-200 truncate max-w-[220px] sm:max-w-[300px]"
                              >
                                {exp.fileName}
                              </span>
                              {exp.fileSize ? (
                                <span className="text-[10.5px] text-slate-400 shrink-0">
                                  ({formatFileSize(exp.fileSize)})
                                </span>
                              ) : null}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              Файл заключения не прикреплён
                            </span>
                          )}
                        </div>

                        {hasExtraDetails && (
                          <button
                            type="button"
                            onClick={() => toggleDetails(exp.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                          >
                            <span>{isExpanded ? 'Свернуть' : 'Подробнее'}</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Expandable Details Drawer */}
                    {isExpanded && hasExtraDetails && (
                      <div className="px-4 py-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/50 dark:bg-slate-950/40 space-y-3 text-xs">
                        {exp.verdict && (
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                              Вывод заключения
                            </div>
                            <p className="mt-1 text-[#15324B] dark:text-slate-200 leading-relaxed">
                              {exp.verdict}
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                              Дата заключения
                            </div>
                            <div className="mt-0.5 font-medium text-[#15324B] dark:text-slate-200 tabular-nums">
                              {formatDateRu(exp.date)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                              Срок действия
                            </div>
                            <div className="mt-0.5 font-medium text-[#15324B] dark:text-slate-200">
                              {exp.term ? `${exp.term} л.` : '—'}
                            </div>
                          </div>
                          {exp.regDate && (
                            <div>
                              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                                Дата внесения в реестр
                              </div>
                              <div className="mt-0.5 font-medium text-[#15324B] dark:text-slate-200 tabular-nums">
                                {formatDateRu(exp.regDate)}
                              </div>
                            </div>
                          )}
                          {exp.nomenclatureIndex && (
                            <div>
                              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                                Индекс номенклатуры
                              </div>
                              <div className="mt-0.5 font-mono font-medium text-[#15324B] dark:text-slate-200">
                                {exp.nomenclatureIndex}
                              </div>
                            </div>
                          )}
                        </div>

                        {expertsList.length > 1 && (
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                              Эксперты ({expertsList.length})
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {expertsList.map((name, idx) => (
                                <span
                                  key={`${name}-${idx}`}
                                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px] font-medium text-[#15324B] dark:text-slate-100"
                                >
                                  <span className="text-[10px] text-slate-400 tabular-nums">
                                    {idx + 1}.
                                  </span>
                                  <span>{name}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {exp.participants && exp.participants.length > 0 && (
                          <div>
                            <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400 flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              <span>Участники ({exp.participants.length})</span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {exp.participants.map((p) => (
                                <span
                                  key={p.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px]"
                                >
                                  <span className="font-semibold text-[#15324B] dark:text-slate-100">
                                    {p.fullName}
                                  </span>
                                  <span className="text-[#345064] dark:text-slate-400">
                                    · {p.role}
                                  </span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* VIEW 2: ZEPB REGISTRY */}
      {viewMode === 'zepb' && (
        <>
          {orgZepbRecords.length === 0 ? (
            <div className="px-4 py-3.5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                    Записи выписки ЗЭПБ для организации не найдены
                  </div>
                  <div className="text-[11px] text-[#345064] dark:text-slate-400">
                    Загрузите файл «выписка ЭПБ.xlsx» через Smart Import для ручной сверки и привязки
                  </div>
                </div>
              </div>
              {!isReadOnly && (
                <PearlButton
                  variant="secondary"
                  size="xs"
                  onClick={onOpenSmartImport}
                  icon={<Upload className="w-3.5 h-3.5 text-[#0358A1]" />}
                  className="shrink-0"
                >
                  Smart Import (XLSX)
                </PearlButton>
              )}
            </div>
          ) : (
            <ZepbRegistrySection
              compact
              records={orgZepbRecords}
              title="Выписка реестра ЗЭПБ по организации"
              subtitle="Сопоставление по ИНН и привязанным экспертизам. Записи привязываются вручную."
              onOpenSmartImport={onOpenSmartImport}
            />
          )}
        </>
      )}

      {/* ADD / EDIT EXPERTISE MODAL (Portal to avoid modal stacking clipping) */}
      {isFormOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
            onClick={() => setIsFormOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={
                editingExp
                  ? 'Редактирование заключения ЭПБ'
                  : 'Новое заключение ЭПБ'
              }
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
            >
              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/60 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-400 shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-[#15324B] dark:text-slate-100 truncate">
                      {editingExp
                        ? 'Редактировать заключение ЭПБ'
                        : 'Новое заключение ЭПБ'}
                    </h3>
                    <p className="text-xs text-[#345064] dark:text-slate-400 truncate">
                      {org.name}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
                  aria-label="Закрыть окно"
                >
                  <X className="w-4 h-4 relative z-10" />
                </button>
              </div>

              {/* Modal Sub-Tabs */}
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

              {/* Modal Form Body */}
              <form
                onSubmit={handleSubmitForm}
                className="flex flex-col flex-1 min-h-0"
              >
                <datalist id="org-exp-users-datalist">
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
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className={labelClass} htmlFor="org-exp-name">
                            Наименование экспертизы *
                          </label>
                          <input
                            id="org-exp-name"
                            type="text"
                            required
                            value={expName}
                            onChange={(e) => setExpName(e.target.value)}
                            placeholder="ЭПБ парового котла ДКВР-10/13 ст. №2"
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass} htmlFor="org-exp-type">
                            Тип экспертизы *
                          </label>
                          <select
                            id="org-exp-type"
                            required
                            value={expType}
                            onChange={(e) =>
                              handleExpTypeChange(
                                e.target.value as ExpertiseType | ''
                              )
                            }
                            className={inputClass}
                          >
                            <option value="">— Выберите тип —</option>
                            {EXPERTISE_TYPE_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass} htmlFor="org-exp-opo">
                          ОПО объекта
                        </label>
                        <select
                          id="org-exp-opo"
                          value={expOpoId}
                          onChange={(e) => setExpOpoId(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">Не привязан к ОПО</option>
                          {orgOpos.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name} ({o.regNumber || 'б/н'})
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Эксперты (поддержка 2 и более) */}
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
                                id={idx === 0 ? 'org-exp-expert' : `org-exp-expert-${idx}`}
                                type="text"
                                list="org-exp-users-datalist"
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
                          <label className={labelClass} htmlFor="org-exp-date">
                            Дата заключения *
                          </label>
                          <input
                            id="org-exp-date"
                            type="date"
                            required
                            value={expDate}
                            onChange={(e) => {
                              const next = e.target.value;
                              setExpDate(next);
                              if (!expEndDateTouched) {
                                setExpEndDate(defaultExpertiseEndDate(next));
                              }
                              if (!editingExp && !isConclusionManual && expType && !expRegDate) {
                                applyAutoConclusionNumber(
                                  expType,
                                  expRegDate,
                                  next,
                                  expNomenclatureId,
                                  isNomenclatureManual
                                );
                              }
                            }}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label
                            className={labelClass}
                            htmlFor="org-exp-end-date"
                          >
                            Действует до *
                          </label>
                          <input
                            id="org-exp-end-date"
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
                          htmlFor="org-exp-conclusion-number"
                        >
                          № заключения (номенклатура)
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            id="org-exp-conclusion-number"
                            type="text"
                            value={expConclusionNumber}
                            onChange={(e) => {
                              setExpConclusionNumber(e.target.value);
                              setIsConclusionManual(true);
                            }}
                            placeholder={
                              expType
                                ? '1/01-ЗС-2026'
                                : 'Выберите тип экспертизы для автономера'
                            }
                            className={`${inputClass} font-mono flex-1 min-w-0`}
                          />
                          <PearlButton
                            type="button"
                            variant="amber"
                            size="sm"
                            icon={<Sparkles className="w-3.5 h-3.5" />}
                            onClick={handleIssueNumber}
                            disabled={!expType}
                            title={
                              expType
                                ? 'Присвоить номер по номенклатуре дел'
                                : 'Сначала выберите тип экспертизы'
                            }
                          >
                            Номер
                          </PearlButton>
                        </div>
                        <p className="mt-1 text-[11px] text-[#345064] dark:text-slate-400">
                          {!expType
                            ? 'Номер не присваивается, пока не выбран тип экспертизы.'
                            : !editingExp && !isConclusionManual
                            ? `Автономер (${expType}): №/ММ-${expType}-ГГГГ — код подставлен автоматически.`
                            : 'Нажмите «Номер», чтобы сформировать номер по номенклатуре дел.'}
                        </p>
                        <select
                          aria-label="Дело номенклатуры"
                          value={expNomenclatureId}
                          onChange={(e) => {
                            const id = e.target.value;
                            const manualNom = Boolean(id);
                            setExpNomenclatureId(id);
                            setIsNomenclatureManual(manualNom);
                            const found = nomenclatureItems.find(
                              (n) => n.id === id
                            );
                            setExpNomenclatureIndex(found?.index || '');
                            if (!editingExp && !isConclusionManual && expType) {
                              applyAutoConclusionNumber(
                                expType,
                                expRegDate,
                                expDate,
                                id,
                                manualNom
                              );
                            }
                          }}
                          className="mt-1.5 w-full px-2.5 py-1.5 text-[11px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30"
                        >
                          <option value="">
                            Дело номенклатуры: подобрать автоматически
                          </option>
                          {activeNomenclature.map((n) => (
                            <option key={n.id} value={n.id}>
                              {n.index} — {n.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className={labelClass} htmlFor="org-exp-verdict">
                          Вывод заключения
                        </label>
                        <textarea
                          id="org-exp-verdict"
                          rows={2}
                          value={expVerdict}
                          onChange={(e) => setExpVerdict(e.target.value)}
                          placeholder="Соответствует требованиям промышленной безопасности..."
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
                        <label className={labelClass} htmlFor="org-exp-status">
                          Статус в РТН
                        </label>
                        <select
                          id="org-exp-status"
                          value={expStatus}
                          onChange={(e) =>
                            setExpStatus(
                              e.target.value as ExpertiseStatusVerdict
                            )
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
                          <label
                            className={labelClass}
                            htmlFor="org-exp-reg-number"
                          >
                            Рег. номер Ростехнадзора
                          </label>
                          <input
                            id="org-exp-reg-number"
                            type="text"
                            value={expRegNumber}
                            onChange={(e) => setExpRegNumber(e.target.value)}
                            placeholder="77-ТУ-04918-2026"
                            className={`${inputClass} font-mono`}
                          />
                        </div>
                        <div>
                          <label
                            className={labelClass}
                            htmlFor="org-exp-reg-date"
                          >
                            Дата внесения в реестр
                          </label>
                          <input
                            id="org-exp-reg-date"
                            type="date"
                            value={expRegDate}
                            onChange={(e) => {
                              const nextRegDate = e.target.value;
                              setExpRegDate(nextRegDate);
                              if (!editingExp && !isConclusionManual && expType) {
                                applyAutoConclusionNumber(
                                  expType,
                                  nextRegDate,
                                  expDate,
                                  expNomenclatureId,
                                  isNomenclatureManual
                                );
                              }
                            }}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* File Upload Dropzone */}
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
                            setIsDraggingExp(true);
                          }}
                          onDragLeave={() => setIsDraggingExp(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setIsDraggingExp(false);
                            const file = e.dataTransfer.files?.[0];
                            if (file) handleExpFileSelect(file);
                          }}
                          className={`border-2 border-dashed rounded-xl p-4 text-center transition-colors ${
                            isDraggingExp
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
                                if (file) handleExpFileSelect(file);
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
                              onClick={resetFormFile}
                              className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md hover:text-rose-600"
                              title="Убрать файл"
                            >
                              <X className="w-3.5 h-3.5 relative z-10" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Participants */}
                      <div className="p-3.5 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/60 dark:bg-slate-800/40 space-y-2.5">
                        <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300 uppercase tracking-wider">
                          Участники экспертизы ({expParticipants.length})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            value={newParticipantName}
                            onChange={(e) =>
                              setNewParticipantName(e.target.value)
                            }
                            placeholder="ФИО участника..."
                            className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-white"
                          />
                          <input
                            type="text"
                            value={newParticipantRole}
                            onChange={(e) =>
                              setNewParticipantRole(e.target.value)
                            }
                            placeholder="Роль (напр. Эксперт 1 категории)"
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
                                <span className="text-slate-400">
                                  ({p.role})
                                </span>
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

                <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-900 flex items-center justify-between gap-2 flex-wrap shrink-0">
                  {canExportConclusion && (
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<FileCheck2 className="w-4 h-4 text-[#0358A1]" />}
                      onClick={() => {
                        const cleanedExperts = expExperts
                        .map((s) => s.trim())
                        .filter(Boolean);
                      setConclusionExportState({
                        isOpen: true,
                        source: 'form',
                        draft: {
                          expertiseId: editingExp?.id,
                          name: expName.trim(),
                          type: expType,
                          conclusionNumber: expConclusionNumber.trim() || undefined,
                          date: expDate,
                          regNumber: expRegNumber.trim() || undefined,
                          expertNames: cleanedExperts,
                          participants: expParticipants,
                          opo: expOpoId ? opoMap.get(expOpoId) : undefined,
                          customerOrg: org,
                          orderNumber: expOrderNumber,
                          orderDate: expOrderDate,
                          objectSerialNumber: expObjectSerialNumber,
                          objectUsageMode: expObjectUsageMode,
                        },
                      });
                    }}
                  >
                    Сформировать заключение
                  </PearlButton>
                  )}

                  <div className="flex items-center gap-2">
                    <PearlButton
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsFormOpen(false)}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton type="submit" variant="primary" size="sm">
                      {editingExp ? 'Сохранить изменения' : 'Сохранить ЭПБ'}
                    </PearlButton>
                  </div>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* Formatted EPB Conclusion DOCX Export Modal */}
      {conclusionExportState.isOpen && conclusionExportState.draft && (
        <EpbConclusionExportModal
          isOpen={conclusionExportState.isOpen}
          onClose={() =>
            setConclusionExportState((prev) => ({ ...prev, isOpen: false }))
          }
          draft={conclusionExportState.draft}
          onAddToast={onAddToast}
          onApplyDraftUpdates={(updates) => {
            if (conclusionExportState.source === 'form') {
              setExpOrderNumber(updates.orderNumber || '');
              setExpOrderDate(updates.orderDate || '');
              setExpObjectSerialNumber(updates.objectSerialNumber || '');
              if (updates.objectUsageMode) {
                setExpObjectUsageMode(updates.objectUsageMode);
              }
              setExpParticipants(updates.participants);
            } else if (conclusionExportState.cardExp && !isReadOnly) {
              const cardExp = conclusionExportState.cardExp;
              onSaveExp({
                id: cardExp.id,
                organizationId: cardExp.organizationId,
                name: cardExp.name,
                orderNumber: updates.orderNumber,
                orderDate: updates.orderDate,
                objectSerialNumber: updates.objectSerialNumber,
                objectUsageMode: updates.objectUsageMode,
                participants:
                  updates.participants.length > 0
                    ? updates.participants
                    : cardExp.participants,
              });
            }
          }}
        />
      )}

      {/* Delete Confirmation Dialog (Portal to stay above OrganizationDetailModal) */}
      {expToDelete &&
        createPortal(
          <div className="fixed inset-0 z-[80]">
            <ConfirmDialog
              isOpen={Boolean(expToDelete)}
              title="Удалить экспертизу?"
              message={`Заключение «${expToDelete.name}» будет удалено из карточки организации. Привязанные записи реестра ЗЭПБ останутся в реестре без привязки.`}
              confirmText="Удалить"
              isDestructive
              onCancel={() => setExpToDelete(null)}
              onConfirm={() => {
                onDeleteExp(expToDelete.id);
                setExpToDelete(null);
                onAddToast({
                  type: 'info',
                  title: 'Экспертиза удалена',
                });
              }}
            />
          </div>,
          document.body
        )}
    </div>
  );
};
