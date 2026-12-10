import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Link2,
  Mail,
  Maximize2,
  Minimize2,
  Paperclip,
  Plus,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  buildExpertisePayload,
  defaultExpertiseEndDate,
  deriveTermYears,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  EXPERTISE_VERDICT_OPTIONS,
  getExpertiseTypeLabel,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
import {
  resolveExpertiseExperts,
  type ExpertiseUnifiedRow,
} from '../../lib/expertise-unified';
import {
  computeNextExpertiseConclusionNumber,
  pickNomenclatureForExpertise,
} from '../../lib/nomenclature-pick';
import {
  getExpertiseDictionaryKeyByType,
  getExpertiseNameSuggestions,
} from '../../lib/reference-dictionaries';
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
import { DictionaryComboInput } from '../common/DictionaryComboInput';
import { RegistryApplicationModal } from '../tasks/RegistryApplicationModal';
import { PearlButton } from '../ui/pearl-button';
import { ZepbRecordFieldsGrid } from './ZepbRecordFieldsGrid';

const ALLOWED_EXP_EXTENSIONS = ['png', 'pdf', 'doc', 'docx'];
const ACCEPT_EXP_FILES =
  '.png,.pdf,.doc,.docx,image/png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface ExpertiseCardModalProps {
  isOpen: boolean;
  mode?: 'create' | 'card';
  row: ExpertiseUnifiedRow | null;
  defaultOrganizationId?: string;
  onClose: () => void;
  onCreated?: (expertise: Expertise, options: { keepOpen: boolean }) => void;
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
  onOpenRegistryApplication?: (expertise: Expertise) => void;
  onOpenEmail?: (expertise: Expertise) => void;
  onBindRecord?: (record: ZepbRegistryRecord) => void;
  onRequestDeleteExpertise?: (expertise: Expertise) => void;
  onRequestDeleteRecord?: (record: ZepbRegistryRecord) => void;
  onOpenPreview?: (preview: {
    fileName: string;
    subtitle: string;
    fileDataUrl: string;
  }) => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  positionLabel?: string;
  onNavigatePrev?: () => void;
  onNavigateNext?: () => void;
}

type CardTabId = 'passport' | 'registry' | 'documents';

const todayIso = () => new Date().toISOString().slice(0, 10);

function getFileFormatMeta(fileName: string): { label: string; badgeClass: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') {
    return {
      label: 'PNG',
      badgeClass:
        'bg-[#F5F7FA] text-[#15324B] border border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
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
  const diffDays = Math.ceil(
    (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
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
  textClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'registered':
      return {
        label: 'В реестре РТН',
        textClass: 'text-[#0E7354] dark:text-emerald-400',
        Icon: ShieldCheck,
      };
    case 'approved':
      return {
        label: 'Оформлено',
        textClass: 'text-[#0358A1] dark:text-sky-400',
        Icon: CheckCircle2,
      };
    case 'in_progress':
      return {
        label: 'На оформлении',
        textClass: 'text-[#965510] dark:text-amber-400',
        Icon: Clock,
      };
    case 'expired':
      return {
        label: 'Истёк срок',
        textClass: 'text-[#BA2138] dark:text-rose-400',
        Icon: AlertTriangle,
      };
    case 'rejected':
      return {
        label: 'Отклонено',
        textClass: 'text-[#345064] dark:text-slate-400',
        Icon: XCircle,
      };
  }
}

export const ExpertiseCardModal: React.FC<ExpertiseCardModalProps> = ({
  isOpen,
  mode,
  row,
  defaultOrganizationId = '',
  onClose,
  onCreated,
  zIndexClass = 'z-[55]',
  onOpenOrganization,
  onOpenDocx,
  onOpenConclusionExport,
  onOpenRegistryApplication,
  onOpenEmail,
  onBindRecord,
  onRequestDeleteExpertise,
  onRequestDeleteRecord,
  onOpenPreview,
  hasPrev = false,
  hasNext = false,
  positionLabel,
  onNavigatePrev,
  onNavigateNext,
}) => {
  const {
    organizations,
    hazardObjects,
    expertises,
    tasks,
    users,
    nomenclatureItems,
    currentUser,
    createOrUpdateExp,
    issueNomenclatureNumber,
    linkZepbToExpertise,
    referenceDictionaries,
    addReferenceDictionaryItem,
    addToast,
  } = useApp();

  const canEdit = currentUser.role !== 'viewer';
  const canExportConclusion = canExportEpbConclusion(currentUser.role);

  const expertise = row?.expertise;
  const importedRecord = !expertise ? row?.primaryRegistryRecord : undefined;
  const isCreateMode =
    !expertise && !importedRecord && (mode === 'create' || !row);
  const rowKey = row?.key || null;

  const [activeCardTab, setActiveCardTab] = useState<CardTabId>('passport');
  const [isExpandedFull, setIsExpandedFull] = useState(false);
  const [expandedZepbIds, setExpandedZepbIds] = useState<Record<string, boolean>>(
    {}
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);
  const prevRowKeyRef = useRef<string | null>(null);
  const justCreatedIdRef = useRef<string | null>(null);

  // Unified workspace form fields (shared across creation and editing)
  const [expOrgId, setExpOrgId] = useState('');
  const [expName, setExpName] = useState('');
  const [expObjectPurpose, setExpObjectPurpose] = useState('');
  const [expType, setExpType] = useState<ExpertiseType | ''>('');
  const [expOpoId, setExpOpoId] = useState('');
  const [expDate, setExpDate] = useState(todayIso);
  const [expEndDate, setExpEndDate] = useState(() =>
    defaultExpertiseEndDate(todayIso())
  );
  const [expEndDateTouched, setExpEndDateTouched] = useState(false);
  const [expExperts, setExpExperts] = useState<string[]>(['']);
  const [expStatus, setExpStatus] = useState<ExpertiseStatusVerdict>('in_progress');
  const [expConclusionNumber, setExpConclusionNumber] = useState('');
  const [isConclusionManual, setIsConclusionManual] = useState(false);
  const [expRegNumber, setExpRegNumber] = useState('');
  const [expRegDate, setExpRegDate] = useState('');
  const [expVerdict, setExpVerdict] = useState('');
  const [expNomenclatureId, setExpNomenclatureId] = useState('');
  const [expNomenclatureIndex, setExpNomenclatureIndex] = useState('');
  const [isNomenclatureManual, setIsNomenclatureManual] = useState(false);
  const [expFileName, setExpFileName] = useState('');
  const [expFileSize, setExpFileSize] = useState<number | undefined>(undefined);
  const [expFileType, setExpFileType] = useState<string | undefined>(undefined);
  const [expFileDataUrl, setExpFileDataUrl] = useState<string | undefined>(
    undefined
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [expParticipants, setExpParticipants] = useState<ExpertiseParticipant[]>(
    []
  );
  const [expOrderNumber, setExpOrderNumber] = useState('');
  const [expOrderDate, setExpOrderDate] = useState('');
  const [expObjectSerialNumber, setExpObjectSerialNumber] = useState('');
  const [expObjectUsageMode, setExpObjectUsageMode] = useState<
    'planned' | 'operating'
  >('planned');
  const [newParticipantName, setNewParticipantName] = useState('');
  const [newParticipantRole, setNewParticipantRole] = useState('Эксперт по ПБ');
  const [isVerdictAccordionOpen, setIsVerdictAccordionOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [registryAppExp, setRegistryAppExp] = useState<Expertise | null>(null);

  const serializeFields = (state: {
    orgId: string;
    name: string;
    objectPurpose: string;
    type: ExpertiseType | '';
    opoId: string;
    date: string;
    endDate: string;
    experts: string[];
    status: ExpertiseStatusVerdict;
    conclusionNumber: string;
    regNumber: string;
    regDate: string;
    verdict: string;
    nomenclatureId: string;
    nomenclatureIndex: string;
    fileName: string;
    fileSize?: number;
    participants: ExpertiseParticipant[];
    orderNumber: string;
    orderDate: string;
    objectSerialNumber: string;
    objectUsageMode: 'planned' | 'operating';
  }) => JSON.stringify(state);

  // Sync tab & transient UI state when modal opens or switches between distinct items
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      prevRowKeyRef.current = null;
      justCreatedIdRef.current = null;
      setRegistryAppExp(null);
      return;
    }

    const isFreshOpen = !wasOpenRef.current;
    const isSeamlessCreateToCard =
      Boolean(expertise?.id) && justCreatedIdRef.current === expertise?.id;
    const isRowChanged =
      prevRowKeyRef.current !== rowKey && !isSeamlessCreateToCard;

    if (isFreshOpen || isRowChanged) {
      setActiveCardTab('passport');
      setFormError('');
      setExpandedZepbIds({});
      setIsDraggingFile(false);
      setIsVerdictAccordionOpen(false);
      setNewParticipantName('');
      setNewParticipantRole('Эксперт по ПБ');
      if (isFreshOpen) {
        setIsExpandedFull(false);
      }
    }

    wasOpenRef.current = true;
    prevRowKeyRef.current = rowKey;
  }, [isOpen, rowKey, expertise?.id]);

  // Initialize form for Creation Mode vs Existing Expertise Card Mode
  useEffect(() => {
    if (!isOpen) {
      setSavedSnapshot('');
      return;
    }

    if (expertise) {
      if (justCreatedIdRef.current === expertise.id) {
        justCreatedIdRef.current = null;
      }

      const initialExperts = resolveExpertiseExperts(expertise);
      const normalizedExperts =
        initialExperts.length > 0 ? initialExperts : [currentUser.fullName || ''];
      const initDate = expertise.date || todayIso();
      const initEndDate = expertise.endDate || defaultExpertiseEndDate(initDate);
      const initUsage = expertise.objectUsageMode || 'planned';
      const initParticipants = expertise.participants
        ? [...expertise.participants]
        : [];

      setExpOrgId(expertise.organizationId || '');
      setExpName(expertise.name || '');
      setExpObjectPurpose(expertise.objectPurpose || '');
      setExpType(expertise.type || 'ТУ');
      setExpOpoId(expertise.hazardObjectId || '');
      setExpDate(initDate);
      setExpEndDate(initEndDate);
      setExpEndDateTouched(Boolean(expertise.endDate));
      setExpExperts(normalizedExperts);
      setExpStatus(expertise.status || 'in_progress');
      setExpConclusionNumber(expertise.conclusionNumber || '');
      setIsConclusionManual(Boolean(expertise.conclusionNumber));
      setExpRegNumber(expertise.regNumber || '');
      setExpRegDate(expertise.regDate || '');
      setExpVerdict(expertise.verdict || '');
      setExpNomenclatureId(expertise.nomenclatureId || '');
      setExpNomenclatureIndex(expertise.nomenclatureIndex || '');
      setIsNomenclatureManual(Boolean(expertise.nomenclatureId));
      setExpFileName(expertise.fileName || '');
      setExpFileSize(expertise.fileSize);
      setExpFileType(expertise.fileType);
      setExpFileDataUrl(expertise.fileDataUrl);
      setExpParticipants(initParticipants);
      setExpOrderNumber(expertise.orderNumber || '');
      setExpOrderDate(expertise.orderDate || '');
      setExpObjectSerialNumber(expertise.objectSerialNumber || '');
      setExpObjectUsageMode(initUsage);

      setSavedSnapshot(
        serializeFields({
          orgId: expertise.organizationId || '',
          name: expertise.name || '',
          objectPurpose: expertise.objectPurpose || '',
          type: expertise.type || 'ТУ',
          opoId: expertise.hazardObjectId || '',
          date: initDate,
          endDate: initEndDate,
          experts: normalizedExperts,
          status: expertise.status || 'in_progress',
          conclusionNumber: expertise.conclusionNumber || '',
          regNumber: expertise.regNumber || '',
          regDate: expertise.regDate || '',
          verdict: expertise.verdict || '',
          nomenclatureId: expertise.nomenclatureId || '',
          nomenclatureIndex: expertise.nomenclatureIndex || '',
          fileName: expertise.fileName || '',
          fileSize: expertise.fileSize,
          participants: initParticipants,
          orderNumber: expertise.orderNumber || '',
          orderDate: expertise.orderDate || '',
          objectSerialNumber: expertise.objectSerialNumber || '',
          objectUsageMode: initUsage,
        })
      );
      return;
    }

    if (isCreateMode) {
      const initDate = todayIso();
      setExpOrgId(defaultOrganizationId || '');
      setExpName('');
      setExpObjectPurpose('');
      setExpType('');
      setExpOpoId('');
      setExpDate(initDate);
      setExpEndDate(defaultExpertiseEndDate(initDate));
      setExpEndDateTouched(false);
      setExpExperts([currentUser.fullName || '']);
      setExpStatus('in_progress');
      setExpConclusionNumber('');
      setIsConclusionManual(false);
      setExpRegNumber('');
      setExpRegDate('');
      setExpVerdict('');
      setExpNomenclatureId('');
      setExpNomenclatureIndex('');
      setIsNomenclatureManual(false);
      setExpFileName('');
      setExpFileSize(undefined);
      setExpFileType(undefined);
      setExpFileDataUrl(undefined);
      setExpParticipants([]);
      setExpOrderNumber('');
      setExpOrderDate('');
      setExpObjectSerialNumber('');
      setExpObjectUsageMode('planned');
      setSavedSnapshot('');
      return;
    }

    setSavedSnapshot('');
  }, [isOpen, expertise, isCreateMode, defaultOrganizationId, currentUser.fullName]);

  const { containerRef: dialogContainerRef } = useDialogA11y<HTMLDivElement>({
    isOpen,
    onClose: () => {
      if (!registryAppExp) {
        onClose();
      }
    },
  });

  const activeNomenclature = useMemo(
    () => nomenclatureItems.filter((item) => item.status === 'active'),
    [nomenclatureItems]
  );

  const existingNumbers = useMemo(() => {
    const nums: string[] = [];
    expertises.forEach((e) => {
      if (e.conclusionNumber) nums.push(e.conclusionNumber);
    });
    tasks.forEach((t) => {
      if (t.expertiseNumber) nums.push(t.expertiseNumber);
    });
    return nums;
  }, [expertises, tasks]);

  const orgOptions = useMemo(() => {
    const active = organizations.filter((org) => !org.archived);
    const targetId = expOrgId || defaultOrganizationId;
    if (targetId && !active.some((org) => org.id === targetId)) {
      const targetOrg = organizations.find((org) => org.id === targetId);
      if (targetOrg) return [targetOrg, ...active];
    }
    return active;
  }, [organizations, expOrgId, defaultOrganizationId]);

  const opoOptions = useMemo(
    () => hazardObjects.filter((opo) => opo.organizationId === expOrgId),
    [hazardObjects, expOrgId]
  );

  const currentOrganization = useMemo(
    () =>
      organizations.find((org) => org.id === expOrgId) || row?.organization,
    [organizations, expOrgId, row?.organization]
  );

  const currentHazardObject = useMemo(
    () =>
      hazardObjects.find((opo) => opo.id === expOpoId) || row?.hazardObject,
    [hazardObjects, expOpoId, row?.hazardObject]
  );

  const currentSnapshot = useMemo(() => {
    if (!expertise) return '';
    return serializeFields({
      orgId: expOrgId,
      name: expName,
      objectPurpose: expObjectPurpose,
      type: expType,
      opoId: expOpoId,
      date: expDate,
      endDate: expEndDate,
      experts: expExperts,
      status: expStatus,
      conclusionNumber: expConclusionNumber,
      regNumber: expRegNumber,
      regDate: expRegDate,
      verdict: expVerdict,
      nomenclatureId: expNomenclatureId,
      nomenclatureIndex: expNomenclatureIndex,
      fileName: expFileName,
      fileSize: expFileSize,
      participants: expParticipants,
      orderNumber: expOrderNumber,
      orderDate: expOrderDate,
      objectSerialNumber: expObjectSerialNumber,
      objectUsageMode: expObjectUsageMode,
    });
  }, [
    expertise,
    expOrgId,
    expName,
    expObjectPurpose,
    expType,
    expOpoId,
    expDate,
    expEndDate,
    expExperts,
    expStatus,
    expConclusionNumber,
    expRegNumber,
    expRegDate,
    expVerdict,
    expNomenclatureId,
    expNomenclatureIndex,
    expFileName,
    expFileSize,
    expParticipants,
    expOrderNumber,
    expOrderDate,
    expObjectSerialNumber,
    expObjectUsageMode,
  ]);

  const isDirty = Boolean(
    canEdit && expertise && savedSnapshot && currentSnapshot !== savedSnapshot
  );

  if (!isOpen) return null;
  if (!expertise && !importedRecord && (!isCreateMode || !canEdit)) return null;

  const isWorkspaceForm = Boolean(expertise || isCreateMode);

  const applyAutoConclusionNumberPreview = (
    nextType: ExpertiseType | '',
    nextDate: string,
    nextNomId: string,
    manualNom: boolean,
    nextRegDate?: string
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
      regDate: nextRegDate ?? expRegDate,
      date: nextDate,
      nomenclatureItems: activeNomenclature,
      selectedNomenclatureId: manualNom ? nextNomId : undefined,
      existingNumbers,
    });

    setExpConclusionNumber(computed?.number || '');
    if (!manualNom) {
      setExpNomenclatureId(computed?.nomenclatureItem?.id || '');
      setExpNomenclatureIndex(computed?.nomenclatureItem?.index || '');
    }
  };

  const handleTypeChange = (nextType: ExpertiseType | '') => {
    setExpType(nextType);
    setFormError('');
    if (isCreateMode && !isConclusionManual) {
      applyAutoConclusionNumberPreview(
        nextType,
        expDate,
        expNomenclatureId,
        isNomenclatureManual
      );
    }
  };

  const handleNomenclatureSelect = (nextNomId: string) => {
    const manualNom = Boolean(nextNomId);
    const found = nomenclatureItems.find((n) => n.id === nextNomId);
    setExpNomenclatureId(nextNomId);
    setExpNomenclatureIndex(found?.index || '');
    setIsNomenclatureManual(manualNom);

    if (isCreateMode && !isConclusionManual && expType) {
      applyAutoConclusionNumberPreview(expType, expDate, nextNomId, manualNom);
    }
  };

  const handleFileSelect = (file: File) => {
    if (!canEdit) return;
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

  const handleIssueNumber = () => {
    if (!canEdit) return;
    if (!expType) {
      setFormError('Сначала выберите тип экспертизы — номер присвоится автоматически');
      return;
    }

    if (isCreateMode) {
      setIsConclusionManual(false);
      applyAutoConclusionNumberPreview(
        expType,
        expDate,
        expNomenclatureId,
        isNomenclatureManual
      );
      setFormError('');
      return;
    }

    const selected = activeNomenclature.find(
      (item) => item.id === expNomenclatureId
    );
    const target =
      selected || pickNomenclatureForExpertise(activeNomenclature, expType);

    if (!target) {
      const computed = computeNextExpertiseConclusionNumber({
        expertiseType: expType,
        regDate: expRegDate,
        date: expDate,
        nomenclatureItems: activeNomenclature,
        existingNumbers,
      });
      if (computed) {
        setExpConclusionNumber(computed.number);
        setIsConclusionManual(false);
        setFormError('');
      } else {
        setFormError('Нет активной позиции номенклатуры для выдачи номера');
      }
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
      setIsConclusionManual(false);
      setFormError('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Не удалось присвоить номер'
      );
    }
  };

  const persistWorkspace = (options?: {
    silentToast?: boolean;
    keepOpen?: boolean;
  }): Expertise | null => {
    if (!canEdit) return expertise || null;

    const cleanedExperts = expExperts.map((s) => s.trim()).filter(Boolean);
    const joinedExperts = cleanedExperts.join(', ');

    const draft = {
      organizationId: expOrgId,
      hazardObjectId: expOpoId || undefined,
      name: expName,
      objectPurpose: expObjectPurpose,
      type: expType,
      date: expDate,
      endDate: expEndDate,
      expertName: joinedExperts,
      status: expStatus,
      conclusionNumber: expConclusionNumber,
    };

    const validation = validateExpertiseDraft(
      draft,
      isCreateMode ? currentUser.fullName : ''
    );
    if (!validation.ok) {
      setFormError(validation.errors.join(' '));
      setActiveCardTab('passport');
      return null;
    }

    if (isCreateMode) {
      let finalConclusionNumber = expConclusionNumber.trim();
      let finalNomenclatureId = expNomenclatureId || undefined;
      let finalNomenclatureIndex =
        expNomenclatureIndex ||
        activeNomenclature.find((n) => n.id === finalNomenclatureId)?.index;

      if (!isConclusionManual && expType) {
        const target =
          (isNomenclatureManual
            ? activeNomenclature.find((item) => item.id === expNomenclatureId)
            : undefined) ||
          pickNomenclatureForExpertise(activeNomenclature, expType);

        if (target) {
          try {
            const issued = issueNomenclatureNumber(target.id, {
              expertiseType: expType,
              regDate: expRegDate || undefined,
              date: expDate,
            });
            finalConclusionNumber = issued.number;
            finalNomenclatureId = issued.item.id;
            finalNomenclatureIndex = issued.item.index;
          } catch (err) {
            setErrorWithFocus(
              err instanceof Error ? err.message : 'Не удалось присвоить номер'
            );
            return null;
          }
        }
      }

      const payload = buildExpertisePayload(
        { ...draft, conclusionNumber: finalConclusionNumber },
        currentUser.fullName
      );
      if (!payload) {
        setFormError('Проверьте данные экспертизы');
        return null;
      }

      const keepOpen = Boolean(options?.keepOpen);
      const created = createOrUpdateExp({
        ...payload,
        expertNames:
          cleanedExperts.length > 0
            ? cleanedExperts
            : payload.expertName
              ? [payload.expertName]
              : [],
        verdict: expVerdict.trim(),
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

      setFormError('');
      if (keepOpen) {
        justCreatedIdRef.current = created.id;
        setExpConclusionNumber(created.conclusionNumber || '');
        setExpNomenclatureId(created.nomenclatureId || '');
        setExpNomenclatureIndex(created.nomenclatureIndex || '');
      }

      if (!options?.silentToast) {
        addToast({
          type: 'success',
          title: 'Экспертиза создана',
          message: `${created.conclusionNumber ? `${created.conclusionNumber} · ` : ''}${created.name}`,
        });
      }

      onCreated?.(created, { keepOpen });
      if (!keepOpen) {
        onClose();
      }
      return created;
    }

    if (!expertise) return null;

    const derivedTerm = deriveTermYears(expDate, expEndDate) || expertise.term || 5;

    const saved = createOrUpdateExp({
      id: expertise.id,
      organizationId: expOrgId,
      hazardObjectId: expOpoId || undefined,
      name: expName.trim(),
      type: (expType || expertise.type) as ExpertiseType,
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
      orderNumber: expOrderNumber.trim() || undefined,
      orderDate: expOrderDate.trim() || undefined,
      objectSerialNumber: expObjectSerialNumber.trim() || undefined,
      objectUsageMode: expObjectUsageMode,
      objectPurpose: expObjectPurpose.trim() || undefined,
    });

    setSavedSnapshot(currentSnapshot);
    setFormError('');

    if (!options?.silentToast) {
      addToast({
        type: 'success',
        title: 'Карточка экспертизы сохранена',
        message: saved.name,
      });
    }
    return saved;
  };

  function setErrorWithFocus(msg: string) {
    setFormError(msg);
    setActiveCardTab('passport');
  }

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    persistWorkspace({ keepOpen: false });
  };

  const handleExportAction = (
    callback: (
      exp: Expertise,
      org?: Organization,
      opo?: HazardObject
    ) => void
  ) => {
    if (!expertise) return;
    const targetExp = isDirty
      ? persistWorkspace({ silentToast: true })
      : expertise;
    if (!targetExp) return;
    callback(targetExp, currentOrganization, currentHazardObject);
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-[#0358A1]/40 focus:border-[#0358A1] disabled:bg-[#F5F7FA] dark:disabled:bg-slate-800/50 disabled:opacity-90';
  const labelClass =
    'block text-[11px] font-semibold text-[#345064] dark:text-slate-400 mb-1';

  const statusMeta = isWorkspaceForm ? getStatusMeta(expStatus) : null;
  const StatusIcon = statusMeta?.Icon;
  const deadlineMeta = isWorkspaceForm ? getDeadlineMeta(expEndDate) : null;
  const derivedTermYears = isWorkspaceForm
    ? deriveTermYears(expDate, expEndDate) || expertise?.term || 5
    : 5;
  const expFileMeta = expFileName ? getFileFormatMeta(expFileName) : null;
  const isExpPng = Boolean(
    expFileName &&
      (expFileType === 'image/png' || expFileName.toLowerCase().endsWith('.png'))
  );

  const effectiveRegNumber = expRegNumber.trim() || row?.fields.regNumber;
  const registryRecords = row?.registryRecords || [];

  const isDrawerMode = !isCreateMode && !isExpandedFull;

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150 ${
        isDrawerMode
          ? 'flex justify-end p-0'
          : 'flex items-center justify-center p-2 sm:p-4'
      }`}
      onClick={onClose}
    >
      <div
        ref={dialogContainerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={
          isCreateMode
            ? 'Новая экспертиза промышленной безопасности'
            : expertise
            ? `Карточка экспертизы: ${expName || expertise.name}`
            : `Карточка записи реестра ЗЭПБ: ${importedRecord?.regNumber || ''}`
        }
        onClick={(e) => e.stopPropagation()}
        className={`bg-white dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800 flex flex-col shadow-2xl overflow-hidden focus:outline-none ${
          isDrawerMode
            ? 'w-full md:w-[740px] max-w-full h-full max-h-screen md:border-l md:rounded-l-2xl rounded-none'
            : isExpandedFull
            ? 'w-full max-w-6xl h-full sm:h-[94vh] border rounded-none sm:rounded-2xl'
            : 'border rounded-2xl max-w-4xl w-full max-h-[92vh] animate-in zoom-in-95 duration-150'
        }`}
      >
        {/* UNIFIED WORKSPACE HEADER */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] dark:border-slate-800 bg-[#F5F7FB] dark:bg-slate-900/80 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-400 shrink-0 mt-0.5">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              {/* Quiet metadata line without pill sandwiches */}
              <div className="flex items-center gap-2 flex-wrap text-xs">
                {isCreateMode ? (
                  <>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0358A1] dark:text-sky-400">
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Создание ЭПБ</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-[#15324B] dark:text-slate-200 tabular-nums">
                      {expConclusionNumber || 'Номер по типу ЭПБ'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-[#345064] dark:text-slate-300">
                      {expType ? getExpertiseTypeLabel(expType) : 'Тип не выбран'}
                    </span>
                  </>
                ) : expertise && statusMeta && StatusIcon ? (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${statusMeta.textClass}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{statusMeta.label}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-[#15324B] dark:text-slate-200 tabular-nums">
                      {expConclusionNumber || 'б/н'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-[#345064] dark:text-slate-300">
                      {getExpertiseTypeLabel(expType)}
                    </span>
                    {effectiveRegNumber && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="font-mono text-[#345064] dark:text-slate-300 tabular-nums">
                          РТН: {effectiveRegNumber}
                        </span>
                      </>
                    )}
                    {registryRecords.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#0E7354] dark:text-emerald-400 font-medium tabular-nums">
                          <Link2 className="w-3 h-3" />
                          <span>ЗЭПБ: {registryRecords.length}</span>
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        importedRecord?.exclusionDate
                          ? 'text-[#BA2138] dark:text-rose-400'
                          : 'text-[#0358A1] dark:text-sky-400'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>{row?.status.label || 'Запись ЗЭПБ'}</span>
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-[#15324B] dark:text-slate-200 tabular-nums">
                      Рег. №: {importedRecord?.regNumber || '—'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-[#345064] dark:text-slate-400">
                      Импорт ЗЭПБ
                    </span>
                  </>
                )}
              </div>

              <h2 className="font-bold text-base sm:text-lg text-[#15324B] dark:text-slate-100 leading-snug break-words">
                {isCreateMode
                  ? expName.trim() || 'Новая экспертиза промышленной безопасности'
                  : expertise
                  ? expName || expertise.name
                  : importedRecord?.zepbName ||
                    importedRecord?.expertiseObject ||
                    'Запись реестра ЗЭПБ'}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#345064] dark:text-slate-400">
                {currentOrganization ? (
                  onOpenOrganization && expertise ? (
                    <button
                      type="button"
                      onClick={() => onOpenOrganization(currentOrganization.id)}
                      className="inline-flex items-center gap-1 text-[#0358A1] dark:text-sky-400 hover:underline font-medium cursor-pointer text-left"
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{currentOrganization.name}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-medium text-[#15324B] dark:text-slate-200">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{currentOrganization.name}</span>
                    </span>
                  )
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {row?.fields.applicantName ||
                        (isCreateMode
                          ? 'Организация не выбрана'
                          : 'Заявитель не указан')}
                    </span>
                  </span>
                )}
                {(currentOrganization?.inn || row?.fields.applicantInn) && (
                  <span className="font-mono text-[11px] tabular-nums">
                    ИНН: {currentOrganization?.inn || row?.fields.applicantInn}
                  </span>
                )}
                {isDirty && (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-medium">
                    <span aria-hidden="true">·</span>
                    <span>Есть несохранённые изменения</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isCreateMode && (onNavigatePrev || onNavigateNext) && (
              <div className="inline-flex items-center gap-1 mr-1">
                {positionLabel && (
                  <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums mr-1">
                    {positionLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={onNavigatePrev}
                  disabled={!hasPrev}
                  aria-label="Предыдущая запись"
                  title="Предыдущая запись"
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4 relative z-10" />
                </button>
                <button
                  type="button"
                  onClick={onNavigateNext}
                  disabled={!hasNext}
                  aria-label="Следующая запись"
                  title="Следующая запись"
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4 relative z-10" />
                </button>
              </div>
            )}

            {!isCreateMode && (
              <button
                type="button"
                onClick={() => setIsExpandedFull((prev) => !prev)}
                aria-label={isExpandedFull ? 'Свернуть в боковую панель' : 'Открыть на всю страницу'}
                title={isExpandedFull ? 'Боковая панель' : 'Открыть на всю страницу'}
                className="hidden md:inline-flex pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
              >
                {isExpandedFull ? (
                  <Minimize2 className="w-4 h-4 relative z-10" />
                ) : (
                  <Maximize2 className="w-4 h-4 relative z-10" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
              aria-label="Закрыть карточку"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* CRM EXPERTISE UNIFIED WORKSPACE (CREATE OR EDIT) */}
        {isWorkspaceForm ? (
          <form
            noValidate
            onSubmit={handleSaveSubmit}
            className="flex flex-col flex-1 min-h-0"
          >
            {/* Stage Navigation Tabs */}
            <div
              role="tablist"
              aria-label="Разделы карточки экспертизы"
              className="px-5 pt-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center gap-6 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeCardTab === 'passport'}
                onClick={() => setActiveCardTab('passport')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  activeCardTab === 'passport'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                }`}
              >
                1. Паспорт и реквизиты
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeCardTab === 'registry'}
                onClick={() => setActiveCardTab('registry')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  activeCardTab === 'registry'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                }`}
              >
                <span>2. Ростехнадзор и ЗЭПБ</span>
                {(expRegNumber.trim() ||
                  expRegDate ||
                  registryRecords.length > 0) && (
                  <span className="text-[11px] font-mono tabular-nums opacity-80">
                    ({registryRecords.length > 0 ? registryRecords.length : 'РТН'})
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeCardTab === 'documents'}
                onClick={() => setActiveCardTab('documents')}
                className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none ${
                  activeCardTab === 'documents'
                    ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                    : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                }`}
              >
                <span>3. Файлы и участники</span>
                {(expFileName || expParticipants.length > 0) && (
                  <span className="text-[11px] font-mono tabular-nums opacity-80">
                    ({(expFileName ? 1 : 0) + expParticipants.length})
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
                <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs animate-in fade-in duration-150">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* TAB 1: PASSPORT & REQUISITES */}
              {activeCardTab === 'passport' && (
                <div className="space-y-4 animate-in fade-in duration-150">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className={labelClass} htmlFor="card-exp-org">
                        Организация-заказчик *
                      </label>
                      <select
                        id="card-exp-org"
                        disabled={!canEdit}
                        value={expOrgId}
                        onChange={(e) => {
                          setExpOrgId(e.target.value);
                          setExpOpoId('');
                          setFormError('');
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

                    <div>
                      <label className={labelClass} htmlFor="card-exp-opo">
                        ОПО объекта
                      </label>
                      <select
                        id="card-exp-opo"
                        value={expOpoId}
                        onChange={(e) => setExpOpoId(e.target.value)}
                        disabled={!canEdit || !expOrgId}
                        className={inputClass}
                      >
                        <option value="">Не привязан к ОПО</option>
                        {opoOptions.map((opo) => (
                          <option key={opo.id} value={opo.id}>
                            {opo.name} ({opo.regNumber || 'б/н'})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className={labelClass} htmlFor="card-exp-name">
                        Наименование объекта экспертизы *
                      </label>
                      <DictionaryComboInput
                        id="card-exp-name"
                        disabled={!canEdit}
                        readOnly={!canEdit}
                        value={expName}
                        onChange={(val) => {
                          setExpName(val);
                          if (formError) setFormError('');
                        }}
                        options={getExpertiseNameSuggestions(
                          referenceDictionaries,
                          expType
                        )}
                        dictionaryLabel={
                          expType ? `ЭПБ (${expType})` : 'справочник ЭПБ'
                        }
                        onSaveToDictionary={
                          canEdit && getExpertiseDictionaryKeyByType(expType)
                            ? (val) =>
                                addReferenceDictionaryItem(
                                  getExpertiseDictionaryKeyByType(expType)!,
                                  val
                                )
                            : undefined
                        }
                        savePromptText={
                          expType
                            ? `Сохранить в справочник ${expType}`
                            : undefined
                        }
                        placeholder="Выберите из справочника или введите наименование..."
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="card-exp-type">
                        Тип экспертизы *
                      </label>
                      <select
                        id="card-exp-type"
                        disabled={!canEdit}
                        value={expType}
                        onChange={(e) =>
                          handleTypeChange(e.target.value as ExpertiseType | '')
                        }
                        className={inputClass}
                      >
                        {(isCreateMode || !expType) && (
                          <option value="">— Выберите тип —</option>
                        )}
                        {EXPERTISE_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        className={labelClass}
                        htmlFor="card-exp-conclusion-number"
                      >
                        Номер заключения (сквозная нумерация)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="card-exp-conclusion-number"
                          type="text"
                          disabled={!canEdit}
                          value={expConclusionNumber}
                          onChange={(e) => {
                            setExpConclusionNumber(e.target.value);
                            setIsConclusionManual(true);
                          }}
                          placeholder={
                            expType
                              ? '1/01-ЗС-2026'
                              : 'Присвоится после выбора типа ЭПБ'
                          }
                          className={`${inputClass} font-mono tabular-nums flex-1 min-w-0`}
                        />
                        {canEdit && (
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
                        )}
                      </div>
                    </div>

                    <div>
                      <label className={labelClass} htmlFor="card-exp-nomenclature">
                        Дело номенклатуры
                      </label>
                      <select
                        id="card-exp-nomenclature"
                        disabled={!canEdit}
                        value={expNomenclatureId}
                        onChange={(e) => handleNomenclatureSelect(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">
                          Подобрать автоматически по типу ЭПБ
                        </option>
                        {activeNomenclature.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.index} — {item.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className={labelClass} htmlFor="card-exp-purpose">
                      Назначение объекта экспертизы
                    </label>
                    <DictionaryComboInput
                      id="card-exp-purpose"
                      disabled={!canEdit}
                      readOnly={!canEdit}
                      value={expObjectPurpose}
                      onChange={setExpObjectPurpose}
                      options={referenceDictionaries.expertisePurposes}
                      dictionaryLabel="Назначение объекта"
                      onSaveToDictionary={
                        canEdit
                          ? (val) =>
                              addReferenceDictionaryItem('expertisePurposes', val)
                          : undefined
                      }
                      placeholder="Например: Для хранения сжиженных углеводородных газов"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className={labelClass} htmlFor="card-exp-date">
                        Дата заключения *
                      </label>
                      <input
                        id="card-exp-date"
                        type="date"
                        disabled={!canEdit}
                        value={expDate}
                        onChange={(e) => {
                          const next = e.target.value;
                          setExpDate(next);
                          if (!expEndDateTouched) {
                            setExpEndDate(defaultExpertiseEndDate(next));
                          }
                          if (isCreateMode && !isConclusionManual && expType) {
                            applyAutoConclusionNumberPreview(
                              expType,
                              next,
                              expNomenclatureId,
                              isNomenclatureManual
                            );
                          }
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          className="text-[11px] font-semibold text-[#345064] dark:text-slate-400"
                          htmlFor="card-exp-end-date"
                        >
                          Действует до *
                        </label>
                        {deadlineMeta && deadlineMeta.tone !== 'none' && (
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              deadlineMeta.tone === 'expired'
                                ? 'text-[#BA2138] dark:text-rose-400'
                                : deadlineMeta.tone === 'expiring'
                                ? 'text-[#965510] dark:text-amber-400'
                                : 'text-[#0E7354] dark:text-emerald-400'
                            }`}
                          >
                            {deadlineMeta.label}
                          </span>
                        )}
                      </div>
                      <input
                        id="card-exp-end-date"
                        type="date"
                        disabled={!canEdit}
                        value={expEndDate}
                        min={expDate || undefined}
                        max={defaultExpertiseEndDate(expDate) || undefined}
                        onChange={(e) => {
                          setExpEndDate(e.target.value);
                          setExpEndDateTouched(true);
                        }}
                        className={`${inputClass} tabular-nums`}
                      />
                    </div>
                    <div>
                      <span className={labelClass}>Срок действия</span>
                      <div className="h-[38px] px-3 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center text-sm font-medium text-[#15324B] dark:text-slate-200 tabular-nums">
                        {derivedTermYears} л. (до {formatDateRu(expEndDate)})
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold text-[#345064] dark:text-slate-400">
                        {expExperts.length > 1
                          ? `Эксперты (${expExperts.length}) *`
                          : 'Ответственный эксперт *'}
                      </label>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setExpExperts((prev) => [...prev, ''])}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Добавить эксперта</span>
                        </button>
                      )}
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
                            disabled={!canEdit}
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
                          {canEdit && expExperts.length > 1 && (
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

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold text-[#345064] dark:text-slate-400">
                        Вывод заключения
                      </label>
                      {canEdit && expVerdict.trim() && (
                        <button
                          type="button"
                          onClick={() => setExpVerdict('')}
                          className="text-[11px] font-medium text-[#345064] dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          Очистить
                        </button>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden transition-colors focus-within:ring-2 focus-within:ring-[#0358A1]/40 focus-within:border-[#0358A1]">
                      <button
                        type="button"
                        aria-expanded={isVerdictAccordionOpen}
                        onClick={() =>
                          setIsVerdictAccordionOpen((prev) => !prev)
                        }
                        className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left text-sm hover:bg-[#F5F7FA] dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
                      >
                        <span
                          className={`leading-snug ${
                            expVerdict.trim()
                              ? 'font-medium text-[#15324B] dark:text-white'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {expVerdict.trim() || 'Выберите вывод заключения...'}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                            isVerdictAccordionOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {isVerdictAccordionOpen && (
                        <div className="border-t border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/70 dark:bg-slate-900/40 animate-in fade-in duration-150">
                          <div className="divide-y divide-[#DFE6ED]/80 dark:divide-slate-700/80">
                            {EXPERTISE_VERDICT_OPTIONS.map((option) => {
                              const isSelected = expVerdict.trim() === option;
                              return (
                                <button
                                  key={option}
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() => {
                                    setExpVerdict(option);
                                    setIsVerdictAccordionOpen(false);
                                  }}
                                  className={`w-full px-3.5 py-2 text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                                    isSelected
                                      ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 font-semibold'
                                      : 'text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800/70'
                                  }`}
                                >
                                  <span>{option}</span>
                                  {isSelected && (
                                    <Check className="w-4 h-4 shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          <div className="p-3 border-t border-[#DFE6ED] dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 space-y-1.5">
                            <label
                              className="block text-[11px] font-medium text-[#345064] dark:text-slate-400"
                              htmlFor="card-exp-verdict"
                            >
                              Уточнить или ввести текст вручную
                            </label>
                            <textarea
                              id="card-exp-verdict"
                              rows={2}
                              disabled={!canEdit}
                              value={expVerdict}
                              onChange={(e) => setExpVerdict(e.target.value)}
                              placeholder="При необходимости дополните формулировку или условия эксплуатации..."
                              className={`${inputClass} resize-none text-xs sm:text-sm`}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Additional details for EPB conclusion template */}
                  <div className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300">
                      Дополнительные сведения для оформления Заключения ЭПБ
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className={labelClass} htmlFor="card-exp-order-num">
                          Приказ №
                        </label>
                        <input
                          id="card-exp-order-num"
                          type="text"
                          disabled={!canEdit}
                          value={expOrderNumber}
                          onChange={(e) => setExpOrderNumber(e.target.value)}
                          placeholder="№ приказа"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="card-exp-order-date">
                          Дата приказа
                        </label>
                        <input
                          id="card-exp-order-date"
                          type="date"
                          disabled={!canEdit}
                          value={expOrderDate}
                          onChange={(e) => setExpOrderDate(e.target.value)}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="card-exp-serial">
                          Зав. / инв. № объекта
                        </label>
                        <input
                          id="card-exp-serial"
                          type="text"
                          disabled={!canEdit}
                          value={expObjectSerialNumber}
                          onChange={(e) =>
                            setExpObjectSerialNumber(e.target.value)
                          }
                          placeholder="Зав. №"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="card-exp-usage">
                          Режим объекта
                        </label>
                        <select
                          id="card-exp-usage"
                          disabled={!canEdit}
                          value={expObjectUsageMode}
                          onChange={(e) =>
                            setExpObjectUsageMode(
                              e.target.value as 'planned' | 'operating'
                            )
                          }
                          className={inputClass}
                        >
                          <option value="planned">Планируемая эксплуатация</option>
                          <option value="operating">В эксплуатации</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ROSTEKHNADZOR & ZEPB REGISTRY */}
              {activeCardTab === 'registry' && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  <div className="space-y-3.5">
                    <p className="text-xs text-[#345064] dark:text-slate-300">
                      Реквизиты регистрации заключения ЭПБ в реестре Ростехнадзора. Регистрационный номер и дата внесения заполняются вручную или подтягиваются из привязанной выписки ЗЭПБ.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelClass} htmlFor="card-exp-status">
                          Статус в РТН
                        </label>
                        <select
                          id="card-exp-status"
                          disabled={!canEdit}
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

                      <div>
                        <label
                          className={labelClass}
                          htmlFor="card-exp-reg-number"
                        >
                          Рег. номер Ростехнадзора
                        </label>
                        <input
                          id="card-exp-reg-number"
                          type="text"
                          disabled={!canEdit}
                          value={expRegNumber}
                          onChange={(e) => setExpRegNumber(e.target.value)}
                          placeholder="77-ТУ-04918-2026"
                          className={`${inputClass} font-mono tabular-nums`}
                        />
                      </div>

                      <div>
                        <label
                          className={labelClass}
                          htmlFor="card-exp-reg-date"
                        >
                          Дата внесения в реестр
                        </label>
                        <input
                          id="card-exp-reg-date"
                          type="date"
                          disabled={!canEdit}
                          value={expRegDate}
                          onChange={(e) => setExpRegDate(e.target.value)}
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Linked ZEPB Records */}
                  <div className="pt-4 border-t border-[#DFE6ED] dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-semibold text-[#15324B] dark:text-slate-200">
                      Связанные записи реестра ЗЭПБ ({registryRecords.length})
                    </div>
                    {isCreateMode ? (
                      <div className="p-4 rounded-xl border border-dashed border-[#DFE6ED] dark:border-slate-700 text-xs text-[#345064] dark:text-slate-400">
                        После создания экспертизы к ней можно привязать записи из выписки реестра ЗЭПБ в разделе «Экспертизы и ЗЭПБ» или через Smart Import.
                      </div>
                    ) : registryRecords.length === 0 ? (
                      <div className="p-4 rounded-xl border border-dashed border-[#DFE6ED] dark:border-slate-700 text-xs text-[#345064] dark:text-slate-400">
                        К этой экспертизе пока не привязаны записи из выписки реестра ЗЭПБ. Связать запись можно в разделе «Экспертизы и ЗЭПБ» или через Smart Import.
                      </div>
                    ) : (
                      registryRecords.map((record) => {
                        const isZepbExpanded = Boolean(expandedZepbIds[record.id]);
                        return (
                          <div
                            key={record.id}
                            className="rounded-xl bg-[#F5F7FA]/70 dark:bg-slate-800/40 border border-[#DFE6ED] dark:border-slate-800 p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-wrap text-xs">
                                <span className="font-mono font-semibold text-[#15324B] dark:text-slate-100 tabular-nums">
                                  {record.regNumber || '—'}
                                </span>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                  ·
                                </span>
                                <span className="font-medium text-[#345064] dark:text-slate-300">
                                  {record.exclusionDate
                                    ? record.registryStatus || 'Исключено'
                                    : record.registryStatus || 'В реестре'}
                                </span>
                                {record.erulNumber && (
                                  <>
                                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                                      ·
                                    </span>
                                    <span className="font-mono text-[#345064] dark:text-slate-400 tabular-nums">
                                      ЕРУЛ: {record.erulNumber}
                                    </span>
                                  </>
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

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px] tabular-nums">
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
                      })
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: FILES & PARTICIPANTS */}
              {activeCardTab === 'documents' && (
                <div className="space-y-5 animate-in fade-in duration-150">
                  {/* Attachment Dropzone / Current File */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={labelClass}>Файл заключения ЭПБ</span>
                      <span className="text-[11px] text-slate-400">
                        PNG, PDF, DOC, DOCX
                      </span>
                    </div>

                    {canEdit && (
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
                          if (file) handleFileSelect(file);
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
                            ref={fileInputRef}
                            type="file"
                            accept={ACCEPT_EXP_FILES}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileSelect(file);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    {expFileName && expFileMeta ? (
                      <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/70 border border-[#DFE6ED] dark:border-slate-700 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <Paperclip className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
                          <span className="text-[11px] font-mono font-semibold text-[#0358A1] dark:text-sky-300 shrink-0">
                            {expFileMeta.label}
                          </span>
                          <span className="text-xs font-medium text-[#15324B] dark:text-slate-200 truncate">
                            {expFileName}
                          </span>
                          {expFileSize ? (
                            <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                              ({formatFileSize(expFileSize)})
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {expFileDataUrl && isExpPng && onOpenPreview && (
                            <PearlButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              icon={<Eye className="w-3.5 h-3.5 text-[#0358A1]" />}
                              onClick={() =>
                                onOpenPreview({
                                  fileName: expFileName || 'ЭПБ.png',
                                  subtitle: expName || expertise?.name || 'ЭПБ',
                                  fileDataUrl: expFileDataUrl,
                                })
                              }
                            >
                              Просмотр
                            </PearlButton>
                          )}
                          {expFileDataUrl && (
                            <a
                              href={expFileDataUrl}
                              download={expFileName || expertise?.name || 'file'}
                              className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-lg text-xs inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5 relative z-10 text-emerald-600" />
                              <span className="relative z-10">Скачать</span>
                            </a>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpFileName('');
                                setExpFileSize(undefined);
                                setExpFileType(undefined);
                                setExpFileDataUrl(undefined);
                              }}
                              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                              title="Убрать файл"
                              aria-label="Убрать файл"
                            >
                              <X className="w-3.5 h-3.5 relative z-10" />
                            </button>
                          )}
                        </div>
                      </div>
                    ) : !canEdit ? (
                      <div className="text-xs text-slate-400">
                        Файл заключения не прикреплён
                      </div>
                    ) : null}
                  </div>

                  {/* Participants */}
                  <div className="pt-4 border-t border-[#DFE6ED] dark:border-slate-800 space-y-2.5">
                    <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300">
                      Участники экспертизы ({expParticipants.length})
                    </div>
                    {canEdit && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          list="exp-card-users-datalist"
                          value={newParticipantName}
                          onChange={(e) => setNewParticipantName(e.target.value)}
                          placeholder="ФИО участника..."
                          className="sm:col-span-5 px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-white"
                        />
                        <input
                          type="text"
                          value={newParticipantRole}
                          onChange={(e) => setNewParticipantRole(e.target.value)}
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
                    )}

                    {expParticipants.length === 0 ? (
                      <div className="text-xs text-slate-400">
                        Участники комиссии не добавлены
                      </div>
                    ) : (
                      <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                        {expParticipants.map((p) => (
                          <div
                            key={p.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-semibold text-[#15324B] dark:text-slate-100">
                                {p.fullName}
                              </span>
                              <span className="text-[#345064] dark:text-slate-400">
                                {' '}
                                · {p.role}
                              </span>
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpParticipants((prev) =>
                                    prev.filter((x) => x.id !== p.id)
                                  )
                                }
                                className="text-slate-400 hover:text-rose-500 cursor-pointer shrink-0 p-1"
                                aria-label={`Удалить участника ${p.fullName}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {isCreateMode && (
                    <div className="p-3.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/50 border border-[#DFE6ED] dark:border-slate-800 text-xs text-[#345064] dark:text-slate-400">
                      Нажмите «Создать и продолжить» внизу окна, чтобы сразу перейти к формированию DOCX, Заключения ЭПБ и письма клиенту в этой же карточке.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* UNIFIED WORKSPACE FOOTER */}
            <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {expertise ? (
                  <>
                    {canExportConclusion &&
                      currentOrganization &&
                      onOpenConclusionExport && (
                        <PearlButton
                          type="button"
                          variant="secondary"
                          size="sm"
                          icon={<FileCheck2 className="w-3.5 h-3.5 text-[#0358A1]" />}
                          onClick={() =>
                            handleExportAction((exp, org, opo) => {
                              if (org) onOpenConclusionExport(exp, org, opo);
                            })
                          }
                        >
                          Заключение ЭПБ
                        </PearlButton>
                      )}
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      icon={<ScrollText className="w-3.5 h-3.5 text-[#0358A1]" />}
                      onClick={() =>
                        handleExportAction((exp) => {
                          if (onOpenRegistryApplication) {
                            onOpenRegistryApplication(exp);
                          } else {
                            setRegistryAppExp(exp);
                          }
                        })
                      }
                      title="Заявление для внесения в реестр экспертиз"
                    >
                      Заявление ЭПБ
                    </PearlButton>
                    {onOpenEmail && (
                      <PearlButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
                        onClick={() => handleExportAction((exp) => onOpenEmail(exp))}
                      >
                        Письмо
                      </PearlButton>
                    )}
                    {onOpenDocx && (
                      <PearlButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        icon={<FileText className="w-3.5 h-3.5 text-[#0358A1]" />}
                        onClick={() => handleExportAction(onOpenDocx)}
                        title="Сформировать документ по шаблону DOCX"
                      >
                        DOCX
                      </PearlButton>
                    )}
                  </>
                ) : (
                  <span className="text-[11.5px] text-[#345064] dark:text-slate-400">
                    Заполните паспорт и при необходимости вкладки РТН и Файлы
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canEdit && expertise && onRequestDeleteExpertise && (
                  <PearlButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="w-3.5 h-3.5" />}
                    className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    onClick={() => onRequestDeleteExpertise(expertise)}
                  >
                    Удалить
                  </PearlButton>
                )}
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onClose}
                >
                  {isCreateMode ? 'Отмена' : 'Закрыть'}
                </PearlButton>
                {canEdit && isCreateMode && (
                  <>
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => persistWorkspace({ keepOpen: true })}
                    >
                      Создать и продолжить
                    </PearlButton>
                    <PearlButton
                      type="submit"
                      variant="primary"
                      size="sm"
                      icon={<Check className="w-3.5 h-3.5" />}
                    >
                      Создать экспертизу
                    </PearlButton>
                  </>
                )}
                {canEdit && expertise && (
                  <PearlButton
                    type="submit"
                    variant={isDirty ? 'primary' : 'secondary'}
                    size="sm"
                    disabled={!isDirty}
                    icon={<Check className="w-3.5 h-3.5" />}
                  >
                    {isDirty ? 'Сохранить изменения' : 'Сохранено'}
                  </PearlButton>
                )}
              </div>
            </div>
          </form>
        ) : importedRecord ? (
          /* UNLINKED IMPORTED ZEPB RECORD VIEW */
          <>
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="p-3.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900/70 text-xs text-[#15324B] dark:text-sky-200 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0 mt-0.5" />
                <span>
                  Эта запись загружена из выписки реестра ЗЭПБ Ростехнадзора и пока не привязана к карточке экспертизы CRM. Вы можете просмотреть все реквизиты или привязать запись вручную.
                </span>
              </div>
              <ZepbRecordFieldsGrid record={importedRecord} />
            </div>

            <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                {canEdit && onBindRecord && (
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
                {canEdit && onRequestDeleteRecord && (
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
                <PearlButton variant="secondary" size="sm" onClick={onClose}>
                  Закрыть
                </PearlButton>
              </div>
            </div>
          </>
        ) : null}
      </div>
      {registryAppExp && (
        <RegistryApplicationModal
          expertise={registryAppExp}
          isOpen={Boolean(registryAppExp)}
          onClose={() => setRegistryAppExp(null)}
          zIndexClass="z-[80]"
        />
      )}
    </div>,
    document.body
  );
};

export default ExpertiseCardModal;
