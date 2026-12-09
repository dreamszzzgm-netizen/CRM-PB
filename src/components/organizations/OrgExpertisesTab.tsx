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
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Link2,
  Mail,
  MoreHorizontal,
  Paperclip,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { ToastMessage } from '../../context/AppContext';
import { getExpertiseTypeLabel } from '../../lib/expertise-draft';
import {
  buildExpertiseUnifiedRows,
  resolveExpertiseExperts,
} from '../../lib/expertise-unified';
import type { GenerateNomenclatureNumberOptions } from '../../lib/storage';
import { canExportEpbConclusion } from '../../lib/org-hub';
import { exportCrmExpertisesXLS } from '../../lib/export-xls';
import type {
  Expertise,
  ExpertiseStatusVerdict,
  HazardObject,
  NomenclatureItem,
  Organization,
  User,
  ZepbRegistryRecord,
} from '../../types';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ExpertiseCardModal } from '../expertises/ExpertiseCardModal';
import { ExpertiseEmailModal } from '../expertises/ExpertiseEmailModal';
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
  badgeClass: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'registered':
      return {
        label: 'В реестре РТН',
        badgeClass:
          'bg-emerald-50/90 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
        Icon: ShieldCheck,
      };
    case 'approved':
      return {
        label: 'Оформлено',
        badgeClass:
          'bg-[#E8EFF3] text-[#0358A1] border-[#0358A1]/25 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800/70',
        Icon: CheckCircle2,
      };
    case 'in_progress':
      return {
        label: 'На оформлении',
        badgeClass:
          'bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
        Icon: Clock,
      };
    case 'expired':
      return {
        label: 'Истёк срок',
        badgeClass:
          'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
        Icon: AlertTriangle,
      };
    case 'rejected':
      return {
        label: 'Отклонено',
        badgeClass:
          'bg-[#F5F7FA] text-[#345064] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        Icon: XCircle,
      };
  }
}

interface OrgExpertisesTabProps {
  org: Organization;
  orgOpos: HazardObject[];
  orgExps: Expertise[];
  orgZepbRecords: ZepbRegistryRecord[];
  nomenclatureItems?: NomenclatureItem[];
  existingConclusionNumbers?: string[];
  currentUser: User;
  users?: User[];
  isReadOnly: boolean;
  onSaveExp: (
    payload: Partial<Expertise> & { organizationId: string; name: string }
  ) => void;
  onDeleteExp: (id: string) => void;
  onIssueNomenclatureNumber?: (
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

export const OrgExpertisesTab: React.FC<OrgExpertisesTabProps> = ({
  org,
  orgOpos,
  orgExps,
  orgZepbRecords,
  currentUser,
  isReadOnly,
  onSaveExp,
  onDeleteExp,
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

  // Unified Create Dialog + Unified Expertise Card Modal
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [activeCardExpId, setActiveCardExpId] = useState<string | null>(null);
  const [emailTargetExp, setEmailTargetExp] = useState<Expertise | null>(null);

  const [conclusionExportState, setConclusionExportState] = useState<{
    isOpen: boolean;
    cardExp?: Expertise;
    draft: EpbConclusionDraftInput | null;
  }>({ isOpen: false, draft: null });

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

  const unifiedRows = useMemo(
    () =>
      buildExpertiseUnifiedRows({
        expertises: orgExps,
        zepbRegistry: orgZepbRecords,
        organizations: [org],
        hazardObjects: orgOpos,
      }),
    [orgExps, orgZepbRecords, org, orgOpos]
  );

  const activeCardRow = useMemo(() => {
    if (!activeCardExpId) return null;
    return (
      unifiedRows.find((r) => r.expertise?.id === activeCardExpId) ?? null
    );
  }, [unifiedRows, activeCardExpId]);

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

  const handleAttachFileToExistingExp = (exp: Expertise, file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXP_EXTENSIONS.includes(ext)) {
      setExpUploadError(
        'Неподдерживаемый формат файла. Допустимы: PNG, PDF, DOC, DOCX.'
      );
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
          fileDataUrl:
            typeof reader.result === 'string' ? reader.result : undefined,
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

  const openConclusionExportForExp = (
    exp: Expertise,
    customerOrg: Organization = org,
    linkedOpo?: HazardObject
  ) => {
    setConclusionExportState({
      isOpen: true,
      cardExp: exp,
      draft: {
        expertiseId: exp.id,
        name: exp.name,
        type: exp.type,
        conclusionNumber: exp.conclusionNumber,
        date: exp.date,
        regNumber: exp.regNumber,
        expertNames: resolveExpertiseExperts(exp),
        participants: exp.participants || [],
        opo: linkedOpo,
        customerOrg,
        orderNumber: exp.orderNumber,
        orderDate: exp.orderDate,
        objectSerialNumber: exp.objectSerialNumber,
        objectUsageMode: exp.objectUsageMode,
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Hidden input for quick file attach/replace via menu */}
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

      {/* Header + Segmented View Switch */}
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
              onClick={() => setIsQuickCreateOpen(true)}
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
                Зарегистрируйте экспертизу ЭПБ и заполните паспорт, реквизиты РТН и файлы в единой рабочей карточке.
              </p>
              {!isReadOnly && (
                <div className="pt-1">
                  <PearlButton
                    variant="primary"
                    size="xs"
                    onClick={() => setIsQuickCreateOpen(true)}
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
                const expertsList = resolveExpertiseExperts(exp);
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
                    onDoubleClick={() => setActiveCardExpId(exp.id)}
                    title="Дважды нажмите, чтобы открыть рабочую карточку экспертизы"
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
                          <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200 tabular-nums">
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
                              className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 tabular-nums"
                              title="Привязано записей из выписки ЗЭПБ"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>ЗЭПБ: {linkedZepb.length}</span>
                            </span>
                          )}
                        </div>

                        <h4 className="font-semibold text-[14.5px] text-[#15324B] dark:text-slate-100 leading-snug break-words">
                          <button
                            type="button"
                            onClick={() => setActiveCardExpId(exp.id)}
                            className="text-left hover:text-[#0358A1] dark:hover:text-sky-400 hover:underline cursor-pointer"
                          >
                            {exp.name}
                          </button>
                        </h4>
                      </div>

                      {/* Primary actions (Карточка, DOCX) + Secondary overflow menu */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          icon={<ExternalLink className="w-3.5 h-3.5 text-[#0358A1]" />}
                          onClick={() => setActiveCardExpId(exp.id)}
                          title="Открыть рабочую карточку экспертизы"
                        >
                          Карточка
                        </PearlButton>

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
                              setOpenMenuId((prev) =>
                                prev === exp.id ? null : exp.id
                              )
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
                                    {exp.fileName
                                      ? 'Заменить файл'
                                      : 'Прикрепить файл'}
                                  </span>
                                </button>
                              )}

                              {canExportConclusion && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    openConclusionExportForExp(
                                      exp,
                                      org,
                                      linkedOpo
                                    );
                                  }}
                                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <FileCheck2 className="w-3.5 h-3.5 text-[#0358A1]" />
                                  <span>Заключение ЭПБ (DOCX)</span>
                                </button>
                              )}

                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEmailTargetExp(exp);
                                }}
                                className="w-full px-3 py-1.5 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>Письмо клиенту</span>
                              </button>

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
                                <span className="text-[10.5px] text-slate-400 shrink-0 tabular-nums">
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

      {/* Unified Expertise Creation & Workspace Card Modal */}
      <ExpertiseCardModal
        isOpen={isQuickCreateOpen || Boolean(activeCardRow)}
        mode={activeCardRow ? 'card' : 'create'}
        row={activeCardRow}
        defaultOrganizationId={org.id}
        zIndexClass="z-[70]"
        onClose={() => {
          setIsQuickCreateOpen(false);
          setActiveCardExpId(null);
        }}
        onCreated={(created, { keepOpen }) => {
          setIsQuickCreateOpen(false);
          if (keepOpen) {
            setActiveCardExpId(created.id);
          }
        }}
        onOpenDocx={(exp) => onOpenDocx(exp)}
        onOpenConclusionExport={(exp, customerOrg, opo) =>
          openConclusionExportForExp(exp, customerOrg, opo)
        }
        onOpenEmail={(exp) => setEmailTargetExp(exp)}
        onRequestDeleteExpertise={(exp) => setExpToDelete(exp)}
        onOpenPreview={(preview) => onOpenPreview(preview)}
      />

      <ExpertiseEmailModal
        isOpen={Boolean(emailTargetExp)}
        initialExpertise={emailTargetExp}
        onClose={() => setEmailTargetExp(null)}
      />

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
            if (conclusionExportState.cardExp && !isReadOnly) {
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

      {/* Delete Confirmation Dialog (Portal to stay above modals) */}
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
                if (activeCardExpId === expToDelete.id) {
                  setActiveCardExpId(null);
                }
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
