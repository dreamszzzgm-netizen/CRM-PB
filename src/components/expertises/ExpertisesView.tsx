import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { exportExpertisesXLS } from '../../lib/export-xls';
import { exportExpertisesCSV } from '../../lib/export-csv';
import { getExpertiseTypeLabel } from '../../lib/expertise-draft';
import { formatZepbDate, isZepbUnlimitedDate } from '../../lib/zepb-import';
import { getVisibleConfigItems } from '../../lib/ui-config';
import {
  areAllRowsSelected,
  areSomeRowsSelected,
  partitionSelectedExpertiseRows,
  pruneSelectedRowKeys,
  toggleRowKeySelection,
  toggleSelectAllRowKeys,
} from '../../lib/expertise-bulk';
import {
  buildExpertiseUnifiedRows,
  countExpertiseUnifiedRows,
  countUnifiedStatusBreakdown,
  filterExpertiseUnifiedRows,
  isInteractiveTableTarget,
  resolveExpertiseDeadlineIndicator,
  resolveExpertiseExperts,
  UNIFIED_STATUS_FILTER_OPTIONS,
  type ExpertiseUnifiedRow,
  type ExpertiseUnifiedSource,
  type ExpertiseUnifiedSourceFilter,
  type ExpertiseUnifiedStatusFilter,
  type ExpertiseUnifiedStatusTone,
} from '../../lib/expertise-unified';
import {
  Expertise,
  ExpertiseStatusVerdict,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../../types';
import { SmartImportModal } from './SmartImportModal';
import { ExpertiseCardModal } from './ExpertiseCardModal';
import { ExpertiseEmailModal } from './ExpertiseEmailModal';
import { ExpertiseUnifiedRowDetails } from './ExpertiseUnifiedRowDetails';
import { ExpertiseMonthlyWorkloadChart } from './ExpertiseMonthlyWorkloadChart';
import { ExpertiseBulkActionBar } from './ExpertiseBulkActionBar';
import { ZepbBindModal } from './ZepbBindModal';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import {
  EpbConclusionExportModal,
  type EpbConclusionDraftInput,
} from '../organizations/EpbConclusionExportModal';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  FileSpreadsheet,
  Upload,
  Building2,
  Link2,
  ShieldCheck,
  ExternalLink,
  SlidersHorizontal,
  Plus,
  Mail,
  ChevronDown,
  ChevronRight,
  Trash2,
  AlertTriangle,
  X,
  Clock,
  CheckCircle2,
  XCircle,
  Ban,
} from 'lucide-react';

interface StatusVisualMeta {
  badgeClass: string;
  dotClass: string;
  rowBorderClass: string;
  Icon: React.ComponentType<{ className?: string }>;
  hint: string;
}

const STATUS_VISUAL_META: Record<ExpertiseUnifiedStatusTone, StatusVisualMeta> = {
  in_progress: {
    badgeClass:
      'bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
    dotClass: 'bg-[#965510] dark:bg-amber-400',
    rowBorderClass: 'border-l-[#965510] dark:border-l-amber-500',
    Icon: Clock,
    hint: 'В работе / на оформлении',
  },
  approved: {
    badgeClass:
      'bg-[#E8EFF3] text-[#0358A1] border-[#0358A1]/25 dark:bg-blue-950/50 dark:text-sky-300 dark:border-blue-800/70',
    dotClass: 'bg-[#0358A1] dark:bg-sky-400',
    rowBorderClass: 'border-l-[#0358A1] dark:border-l-sky-400',
    Icon: CheckCircle2,
    hint: 'Завершена / оформлена',
  },
  registered: {
    badgeClass:
      'bg-emerald-50/90 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
    dotClass: 'bg-[#0E7354] dark:bg-emerald-400',
    rowBorderClass: 'border-l-[#0E7354] dark:border-l-emerald-500',
    Icon: ShieldCheck,
    hint: 'Завершена и внесена в реестр РТН',
  },
  registry: {
    badgeClass:
      'bg-sky-50 text-[#0358A1] border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70',
    dotClass: 'bg-[#0358A1] dark:bg-sky-400',
    rowBorderClass: 'border-l-[#0358A1] dark:border-l-sky-400',
    Icon: ShieldCheck,
    hint: 'Действующая запись реестра ЗЭПБ',
  },
  expired: {
    badgeClass:
      'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
    dotClass: 'bg-[#BA2138] dark:bg-rose-400',
    rowBorderClass: 'border-l-[#BA2138] dark:border-l-rose-500',
    Icon: AlertTriangle,
    hint: 'Просрочена / истёк срок действия',
  },
  excluded: {
    badgeClass:
      'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
    dotClass: 'bg-[#BA2138] dark:bg-rose-500',
    rowBorderClass: 'border-l-[#BA2138] dark:border-l-rose-600',
    Icon: Ban,
    hint: 'Исключена из реестра',
  },
  rejected: {
    badgeClass:
      'bg-[#F5F7FA] text-[#345064] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    dotClass: 'bg-[#345064]/65 dark:bg-slate-400',
    rowBorderClass: 'border-l-[#345064]/50 dark:border-l-slate-500',
    Icon: XCircle,
    hint: 'Отклонена',
  },
};

const STATUS_LEGEND_CHIPS: Array<{
  id: ExpertiseUnifiedStatusFilter;
  label: string;
  dotClass: string;
  activeClass: string;
}> = [
  {
    id: 'all',
    label: 'Все статусы',
    dotClass: 'bg-[#345064]/60 dark:bg-slate-400',
    activeClass:
      'bg-[#15324B] text-white border-[#15324B] dark:bg-sky-600 dark:border-sky-600',
  },
  {
    id: 'in_progress',
    label: 'На оформлении',
    dotClass: 'bg-[#965510] dark:bg-amber-400',
    activeClass:
      'bg-amber-50 text-[#965510] border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700',
  },
  {
    id: 'approved',
    label: 'Оформлено',
    dotClass: 'bg-[#0358A1] dark:bg-sky-400',
    activeClass:
      'bg-[#E8EFF3] text-[#0358A1] border-[#0358A1]/35 dark:bg-blue-950/70 dark:text-sky-200 dark:border-blue-700',
  },
  {
    id: 'registered',
    label: 'В реестре',
    dotClass: 'bg-[#0E7354] dark:bg-emerald-400',
    activeClass:
      'bg-emerald-50 text-[#0E7354] border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700',
  },
  {
    id: 'expired',
    label: 'Просрочена / истёк срок',
    dotClass: 'bg-[#BA2138] dark:bg-rose-400',
    activeClass:
      'bg-rose-50 text-[#BA2138] border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  },
  {
    id: 'rejected',
    label: 'Отклонено',
    dotClass: 'bg-[#345064]/65 dark:bg-slate-400',
    activeClass:
      'bg-[#E8EFF3] text-[#15324B] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600',
  },
  {
    id: 'excluded',
    label: 'Исключено',
    dotClass: 'bg-[#BA2138] dark:bg-rose-500',
    activeClass:
      'bg-rose-50 text-[#BA2138] border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-700',
  },
];

const SOURCE_BADGE: Record<ExpertiseUnifiedSource, { label: string; cls: string }> = {
  own: {
    label: 'Своя',
    cls: 'bg-[#F5F7FA] text-[#345064] border border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  merged: {
    label: 'Своя + импорт',
    cls: 'bg-emerald-50/90 text-[#0E7354] border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70',
  },
  imported: {
    label: 'Импорт',
    cls: 'bg-[#E8EFF3] text-[#0358A1] border border-[#0358A1]/25 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
  },
};

export const ExpertisesView: React.FC = () => {
  const {
    expertises,
    zepbRegistry,
    organizations,
    hazardObjects,
    currentUser,
    uiConfig,
    globalSearch,
    setGlobalSearch,
    setSelectedOrgId,
    openOrganizationDetail,
    setActiveTab,
    createOrUpdateExp,
    deleteExp,
    bulkUpdateExpertisesStatus,
    bulkDeleteExpertisesAndRegistry,
    linkZepbToExpertise,
    deleteZepbRecord,
    addToast,
  } = useApp();

  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCrmColumnsOpen, setIsCrmColumnsOpen] = useState(false);
  const [activeCardKey, setActiveCardKey] = useState<string | null>(null);
  const [emailModalState, setEmailModalState] = useState<{
    isOpen: boolean;
    expertise: Expertise | null;
  }>({ isOpen: false, expertise: null });
  const [docxTarget, setDocxTarget] = useState<{
    expertise: Expertise;
    organization?: Organization;
    hazardObject?: HazardObject;
  } | null>(null);
  const [conclusionExportState, setConclusionExportState] = useState<{
    isOpen: boolean;
    expertise?: Expertise;
    draft: EpbConclusionDraftInput | null;
  }>({ isOpen: false, draft: null });
  const [previewFile, setPreviewFile] = useState<{
    fileName: string;
    subtitle: string;
    fileDataUrl: string;
  } | null>(null);
  const [sourceFilter, setSourceFilter] = useState<ExpertiseUnifiedSourceFilter>('all');
  const [expStatusFilter, setExpStatusFilter] =
    useState<ExpertiseUnifiedStatusFilter>('all');
  const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
  const [rawSelectedKeys, setRawSelectedKeys] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [recordToBind, setRecordToBind] = useState<ZepbRegistryRecord | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<ZepbRegistryRecord | null>(null);
  const [expertiseToDelete, setExpertiseToDelete] = useState<Expertise | null>(null);

  const canEdit = currentUser.role !== 'viewer';

  const visibleColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.expertises_crm, currentUser.role),
    [uiConfig.tables.expertises_crm, currentUser.role]
  );

  const EMPTY_CELL = 'нет данных';
  const formatCellDate = (value?: string) => (value ? formatZepbDate(value) : EMPTY_CELL);

  const COLUMN_PRIORITY: Record<string, string> = {
    tempNumber: 'col-priority-low',
    tempNumberDate: 'col-priority-low',
    erulNumber: 'col-priority-low',
    expertOrgInn: 'col-priority-low',
    applicantInn: 'col-priority-low',
    exclusionDate: 'col-priority-low',
    zepbName: 'col-priority-low',
    expertOrgName: 'col-priority-low',
    conclusionVerdict: 'col-priority-low',
    source: 'col-priority-mid',
    conclusionNumber: 'col-priority-mid',
    signingDate: 'col-priority-mid',
    termUntil: 'col-priority-mid',
  };

  const rows = useMemo(
    () =>
      buildExpertiseUnifiedRows({
        expertises,
        zepbRegistry,
        organizations,
        hazardObjects,
      }),
    [expertises, zepbRegistry, organizations, hazardObjects]
  );

  const counts = useMemo(() => countExpertiseUnifiedRows(rows), [rows]);
  const statusCounts = useMemo(() => countUnifiedStatusBreakdown(rows), [rows]);

  const filteredRows = useMemo(() => {
    return filterExpertiseUnifiedRows(rows, {
      source: sourceFilter,
      status: expStatusFilter,
      query: globalSearch,
    });
  }, [rows, sourceFilter, expStatusFilter, globalSearch]);

  const selectedKeys = useMemo(
    () => pruneSelectedRowKeys(rawSelectedKeys, filteredRows),
    [rawSelectedKeys, filteredRows]
  );

  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const selectedRows = useMemo(
    () => filteredRows.filter((row) => selectedKeySet.has(row.key)),
    [filteredRows, selectedKeySet]
  );

  const partitionedSelection = useMemo(
    () => partitionSelectedExpertiseRows(selectedRows),
    [selectedRows]
  );

  const allFilteredSelected = useMemo(
    () => areAllRowsSelected(selectedKeys, filteredRows),
    [selectedKeys, filteredRows]
  );

  const someFilteredSelected = useMemo(
    () => areSomeRowsSelected(selectedKeys, filteredRows),
    [selectedKeys, filteredRows]
  );

  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const hasLocalFilters =
    sourceFilter !== 'all' ||
    expStatusFilter !== 'all';

  const hasActiveFilters = hasLocalFilters || Boolean(globalSearch.trim());

  const resetTableFilters = () => {
    setSourceFilter('all');
    setExpStatusFilter('all');
    if (globalSearch) setGlobalSearch('');
  };

  const handleToggleSelectRow = (rowKey: string) => {
    setRawSelectedKeys((prev) =>
      toggleRowKeySelection(pruneSelectedRowKeys(prev, filteredRows), rowKey)
    );
  };

  const handleToggleSelectAllRows = () => {
    setRawSelectedKeys((prev) =>
      toggleSelectAllRowKeys(pruneSelectedRowKeys(prev, filteredRows), filteredRows)
    );
  };

  const handleSelectAllFiltered = () => {
    setRawSelectedKeys(filteredRows.map((row) => row.key));
  };

  const handleClearSelection = () => {
    setRawSelectedKeys([]);
  };

  const handleBulkExport = (format: 'xlsx' | 'csv') => {
    if (selectedRows.length === 0) return;
    const result =
      format === 'xlsx'
        ? exportExpertisesXLS(selectedRows, { scopeLabel: 'выбранные' })
        : exportExpertisesCSV(selectedRows, { scopeLabel: 'выбранные' });

    addToast({
      type: 'success',
      title: `Экспорт в ${format === 'xlsx' ? 'Excel' : 'CSV'} выполнен`,
      message: `Выгружено записей: ${result.count} (${result.fileName})`,
    });
  };

  const handleBulkStatusChange = (status: ExpertiseStatusVerdict) => {
    if (partitionedSelection.expertiseIds.length === 0) return;
    bulkUpdateExpertisesStatus(partitionedSelection.expertiseIds, status);
  };

  const handleBulkDeleteConfirm = () => {
    const { expertiseIds, importedRecordIds } = partitionedSelection;
    if (expertiseIds.length === 0 && importedRecordIds.length === 0) {
      setIsBulkDeleteOpen(false);
      return;
    }
    const deleted = bulkDeleteExpertisesAndRegistry({
      expertiseIds,
      zepbRecordIds: importedRecordIds,
    });
    if (
      activeCardKey &&
      (deleted.deletedExpertiseIds.some((id) => activeCardKey === `exp:${id}`) ||
        deleted.deletedZepbIds.some((id) => activeCardKey === `zepb:${id}`))
    ) {
      setActiveCardKey(null);
    }
    setRawSelectedKeys([]);
    setIsBulkDeleteOpen(false);
  };

  const handleExportExcel = () => {
    const targetRows = hasActiveFilters ? filteredRows : rows;
    if (targetRows.length === 0) {
      addToast({
        type: 'warning',
        title: 'Нет записей для выгрузки',
        message: 'Измените параметры фильтра или добавьте экспертизы в реестр',
      });
      return;
    }

    const result = exportExpertisesXLS(targetRows, {
      scopeLabel: hasActiveFilters ? 'фильтр' : undefined,
    });
    addToast({
      type: 'success',
      title: 'Выгружено в Excel (.xlsx)',
      message: `Сохранено записей: ${result.count} (${result.fileName})`,
    });
  };

  const activeCardRow = useMemo(() => {
    if (!activeCardKey) return null;
    const direct = rows.find((r) => r.key === activeCardKey);
    if (direct) return direct;
    if (activeCardKey.startsWith('zepb:')) {
      const recordId = activeCardKey.slice(5);
      return (
        rows.find((r) => r.registryRecords.some((rec) => rec.id === recordId)) ?? null
      );
    }
    return null;
  }, [rows, activeCardKey]);

  const toggleExpanded = (key: string) =>
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));

  const openOrganization = (organizationId: string) => {
    openOrganizationDetail(organizationId, 'expertises');
    setActiveTab('organizations');
  };

  const sourceChips: Array<{ id: ExpertiseUnifiedSourceFilter; label: string; title?: string }> = [
    { id: 'all', label: `Все (${counts.total})` },
    {
      id: 'own',
      label: `Свои (${counts.own})`,
      title: 'Свои экспертизы, включая склеенные с импортированными записями',
    },
    { id: 'imported', label: `Импортированные (${counts.imported})` },
  ];

  const renderCell = (
    row: ExpertiseUnifiedRow,
    colId: string,
    deadline: ReturnType<typeof resolveExpertiseDeadlineIndicator>,
    isOverdue: boolean,
    isExpiringSoon: boolean
  ) => {
    const sourceBadge = SOURCE_BADGE[row.source];
    const statusMeta = STATUS_VISUAL_META[row.status.tone];
    const StatusIcon = statusMeta.Icon;
    const accentBorderClass = '';

    switch (colId) {
      case 'expand': {
        const isOpen = Boolean(expandedKeys[row.key]);
        return (
          <td key={colId} className={`py-3 px-2 text-center ${accentBorderClass}`}>
            <button
              type="button"
              onClick={() => toggleExpanded(row.key)}
              aria-expanded={isOpen}
              aria-label="Развернуть карточку"
              className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
          </td>
        );
      }
      case 'status':
        return (
          <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
            <div className="flex flex-col items-start gap-1">
              <span
                title={statusMeta.hint}
                className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full border font-semibold ${statusMeta.badgeClass}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`}
                />
                <StatusIcon className="w-3 h-3 shrink-0" />
                <span>{row.status.label}</span>
              </span>
              {isOverdue && row.status.tone !== 'expired' && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.2 rounded-full border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70 font-semibold">
                  <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                  <span>Просрочена</span>
                </span>
              )}
              {isExpiringSoon && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.2 rounded-full border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 font-semibold">
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  <span>{deadline.label}</span>
                </span>
              )}
            </div>
          </td>
        );
      case 'source':
        return (
          <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
            <span
              className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ${sourceBadge.cls}`}
            >
              {row.source === 'merged' && <Link2 className="w-3 h-3" />}
              {sourceBadge.label}
            </span>
          </td>
        );
      case 'registryStatus':
        return (
          <td key={colId} className={`py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
            {row.fields.registryStatus || EMPTY_CELL}
          </td>
        );
      case 'regNumber':
        return (
          <td
            key={colId}
            className={`py-3 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap ${accentBorderClass}`}
          >
            {row.fields.regNumber || EMPTY_CELL}
          </td>
        );
      case 'regDate':
        return (
          <td key={colId} className={`py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}>
            {formatCellDate(row.fields.regDate)}
          </td>
        );
      case 'tempNumber':
        return (
          <td
            key={colId}
            className={`py-3 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}
          >
            {row.fields.tempNumber || EMPTY_CELL}
          </td>
        );
      case 'tempNumberDate':
        return (
          <td key={colId} className={`py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}>
            {formatCellDate(row.fields.tempNumberDate)}
          </td>
        );
      case 'erulNumber':
        return (
          <td
            key={colId}
            className={`py-3 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}
          >
            {row.fields.erulNumber || EMPTY_CELL}
          </td>
        );
      case 'conclusionNumber':
        return (
          <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
            <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
              {row.fields.conclusionNumber || 'б/н'}
            </div>
            {row.expertise && (
              <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                {getExpertiseTypeLabel(row.expertise.type)}
              </span>
            )}
          </td>
        );
      case 'signingDate':
        return (
          <td key={colId} className={`py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}>
            {formatCellDate(row.fields.signingDate)}
          </td>
        );
      case 'termUntil':
        return (
          <td key={colId} className={`py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap ${accentBorderClass}`}>
            {deadline.state === 'unlimited' ? (
              <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full border border-sky-200 dark:border-sky-800/70 font-semibold bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>Бессрочно</span>
              </span>
            ) : (
              <div className="space-y-1">
                <div className="tabular-nums font-medium">
                  {formatCellDate(row.fields.termUntil)}
                </div>
                {deadline.state === 'expired' && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded-md border bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70 font-semibold">
                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                    <span>{deadline.label}</span>
                  </span>
                )}
                {deadline.state === 'expiring' && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded-md border bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 font-semibold">
                    <Clock className="w-2.5 h-2.5 shrink-0" />
                    <span>{deadline.label}</span>
                  </span>
                )}
                {deadline.state === 'ok' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                    <span>
                      {deadline.label}
                      {row.expertise?.term ? ` · ${row.expertise.term} л.` : ''}
                    </span>
                  </span>
                )}
              </div>
            )}
          </td>
        );
      case 'expertOrgInn':
        return (
          <td
            key={colId}
            className={`py-3 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}
          >
            {row.fields.expertOrgInn || EMPTY_CELL}
          </td>
        );
      case 'conclusionVerdict':
        return (
          <td
            key={colId}
            className={`py-3 px-3 min-w-[200px] max-w-[260px] text-slate-600 dark:text-slate-300 ${accentBorderClass}`}
          >
            <div className="line-clamp-2" title={row.fields.conclusionVerdict}>
              {row.fields.conclusionVerdict || EMPTY_CELL}
            </div>
          </td>
        );
      case 'applicantName':
        return (
          <td key={colId} className={`py-3 px-3 min-w-[190px] max-w-[250px] ${accentBorderClass}`}>
            {row.organization ? (
              <button
                type="button"
                onClick={() => openOrganization(row.organization!.id)}
                className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium text-left cursor-pointer"
              >
                <Building2 className="w-3 h-3 shrink-0" />
                <span className="line-clamp-2">{row.fields.applicantName || EMPTY_CELL}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
              </button>
            ) : (
              <span>{row.fields.applicantName || EMPTY_CELL}</span>
            )}
          </td>
        );
      case 'applicantInn':
        return (
          <td
            key={colId}
            className={`py-3 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}
          >
            {row.fields.applicantInn || EMPTY_CELL}
          </td>
        );
      case 'expertiseObject':
        return (
          <td
            key={colId}
            className={`py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300 ${accentBorderClass}`}
          >
            <div className="line-clamp-2" title={row.fields.expertiseObject}>
              {row.fields.expertiseObject || EMPTY_CELL}
            </div>
          </td>
        );
      case 'zepbName':
        return (
          <td
            key={colId}
            className={`py-3 px-3 min-w-[220px] max-w-[300px] font-medium text-slate-900 dark:text-slate-100 ${accentBorderClass}`}
          >
            <div className="line-clamp-2" title={row.fields.zepbName}>
              {row.fields.zepbName || EMPTY_CELL}
            </div>
          </td>
        );
      case 'expertOrgName':
        return (
          <td
            key={colId}
            className={`py-3 px-3 min-w-[190px] max-w-[250px] text-slate-600 dark:text-slate-300 ${accentBorderClass}`}
          >
            <div className="line-clamp-2" title={row.fields.expertOrgName}>
              {row.fields.expertOrgName || EMPTY_CELL}
            </div>
          </td>
        );
      case 'exclusionDate':
        return (
          <td key={colId} className={`py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap ${accentBorderClass}`}>
            {formatCellDate(row.fields.exclusionDate)}
          </td>
        );
      case 'linkedZepb':
        return (
          <td key={colId} className={`py-3 px-3 text-center whitespace-nowrap ${accentBorderClass}`}>
            {row.registryRecords.length > 0 ? (
              <span
                className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold"
                title={row.registryRecords.map((record) => record.regNumber).join(', ')}
              >
                <Link2 className="w-3 h-3" />
                {row.registryRecords.length}
              </span>
            ) : (
              <span className="text-slate-400">{EMPTY_CELL}</span>
            )}
          </td>
        );
      case 'actions':
        return (
          <td
            key={colId}
            className={`py-2.5 px-3 text-center whitespace-nowrap sticky right-0 z-20 bg-inherit border-l border-[#DFE6ED]/70 dark:border-slate-700/70 shadow-[-8px_0_12px_-10px_rgba(21,50,75,0.35)] ${accentBorderClass}`}
          >
            <div className="inline-flex items-center gap-1.5">
              {row.expertise && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setEmailModalState({ isOpen: true, expertise: row.expertise ?? null })
                  }
                  icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
                  title="Подготовить письмо клиенту по шаблону"
                >
                  Письмо
                </PearlButton>
              )}
              {row.primaryRegistryRecord && canEdit && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setRecordToBind(row.primaryRegistryRecord ?? null)}
                  icon={<Link2 className="w-3.5 h-3.5 text-[#0E7354]" />}
                  title="Привязать запись реестра к экспертизе CRM"
                >
                  {row.source === 'merged' ? 'Изменить' : 'Привязать'}
                </PearlButton>
              )}
              {row.source === 'imported' && canEdit && (
                <button
                  type="button"
                  onClick={() => setRecordToDelete(row.primaryRegistryRecord ?? null)}
                  className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                  title="Удалить запись из реестра ЗЭПБ"
                  aria-label="Удалить запись из реестра ЗЭПБ"
                >
                  <Trash2 className="w-3.5 h-3.5 relative z-10 text-rose-600" />
                </button>
              )}
            </div>
          </td>
        );
      default:
        return null;
    }
  };

  return (
    <div className="space-y-5 max-w-[1680px] mx-auto">
      {/* Page Title & KPI Strip */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
              Реестр экспертиз и ЗЭПБ
            </h1>
            <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
              Единый список: свои экспертизы CRM и импортированные записи реестра ЗЭПБ.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {canEdit && (
              <PearlButton
                variant="dark"
                size="sm"
                onClick={() => setIsCreateDialogOpen(true)}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Создать экспертизу
              </PearlButton>
            )}

            {expertises.length > 0 && (
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => setEmailModalState({ isOpen: true, expertise: null })}
                icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
              >
                Написать клиенту
              </PearlButton>
            )}

            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportExcel}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />}
              title={
                hasActiveFilters
                  ? `Выгрузить отфильтрованный список экспертиз в Excel (${filteredRows.length} из ${rows.length})`
                  : `Выгрузить весь реестр экспертиз в Excel (${rows.length})`
              }
            >
              {hasActiveFilters
                ? `Экспорт Excel (${filteredRows.length})`
                : 'Экспорт ЭПБ XLS'}
            </PearlButton>

            {canEdit && (
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => setIsSmartImportOpen(true)}
                icon={<Upload className="w-3.5 h-3.5 text-[#0358A1]" />}
              >
                Smart Import (ЗЭПБ XLSX)
              </PearlButton>
            )}
          </div>
        </div>

        {/* KPI Group */}
        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DFE6ED] dark:divide-slate-800">
          {[
            { label: 'Всего строк', value: counts.total, hint: 'Единый список' },
            { label: 'Склеено', value: counts.merged, hint: 'Своя + импорт' },
            { label: 'Свои без импорта', value: counts.ownOnly, hint: 'Только CRM' },
            {
              label: 'Импорт без своей экспертизы',
              value: counts.imported,
              hint: 'Только реестр',
            },
          ].map((card) => (
            <div
              key={card.label}
              className="p-4 flex flex-col justify-between min-h-[104px]"
            >
              <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
                {card.label}
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-[28px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
                  {card.value}
                </span>
                <span className="text-[12px] text-[#345064] dark:text-slate-400">
                  {card.hint}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Seasonal monthly workload Recharts visualization */}
      <ExpertiseMonthlyWorkloadChart rows={rows} />

      {/* Unified list */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-[16px] text-[#15324B] dark:text-slate-100">
                Экспертизы промышленной безопасности
              </h3>
              <span className="text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-blue-300">
                {filteredRows.length}
              </span>
            </div>
            <p className="text-[13px] text-[#345064] dark:text-slate-400 mt-0.5">
              Свои экспертизы и импортированные записи реестра ЗЭПБ в одном списке
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Фильтр по статусу экспертизы"
              value={expStatusFilter}
              onChange={(e) =>
                setExpStatusFilter(e.target.value as ExpertiseUnifiedStatusFilter)
              }
              className="h-9 px-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] text-[#15324B] dark:text-slate-300 focus:outline-none focus:border-[#0358A1]"
            >
              {UNIFIED_STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>

            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsCrmColumnsOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[#0358A1]" />}
              title="Настроить порядок, включение и скрытие столбцов по ролям"
            >
              Столбцы
            </PearlButton>
          </div>
        </div>

        {/* Active Filter & Search Status Strip (shown only when filtered) */}
        {hasActiveFilters && (
          <div className="px-4 py-2 bg-[#F5F7FA]/70 dark:bg-slate-900/50 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#345064] dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-2">
              {globalSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200 font-medium hover:bg-[#DFE6ED] dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <span>Поиск: «{globalSearch.trim()}»</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              <span className="tabular-nums">
                Найдено: <strong className="text-[#15324B] dark:text-slate-100">{filteredRows.length}</strong> из {rows.length}
              </span>
            </div>
            <button
              type="button"
              onClick={resetTableFilters}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Сбросить фильтры
            </button>
          </div>
        )}

        {/* Source chips & color-coded status indicators */}
        <div className="px-4 py-2.5 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {sourceChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setSourceFilter(chip.id)}
                title={chip.title}
                className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                  sourceFilter === chip.id ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <span className="relative z-10">{chip.label}</span>
              </button>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#DFE6ED]/60 dark:border-slate-800/80"
            role="group"
            aria-label="Цветовые индикаторы и быстрый фильтр по статусу"
          >
            <span className="text-[11px] font-medium text-[#345064] dark:text-slate-400 mr-1">
              Статусы:
            </span>
            {STATUS_LEGEND_CHIPS.map((chip) => {
              const count = statusCounts[chip.id];
              const isSelected = expStatusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    setExpStatusFilter((prev) =>
                      prev === chip.id && chip.id !== 'all' ? 'all' : chip.id
                    )
                  }
                  aria-pressed={isSelected}
                  className={`inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? chip.activeClass
                      : 'bg-[#F5F7FA] dark:bg-slate-800/60 text-[#345064] dark:text-slate-300 border-[#DFE6ED] dark:border-slate-700 hover:bg-[#E8EFF3] dark:hover:bg-slate-800'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isSelected && chip.id === 'all' ? 'bg-white' : chip.dotClass
                    }`}
                  />
                  <span>{chip.label}</span>
                  <span className="tabular-nums opacity-75">({count})</span>
                </button>
              );
            })}
          </div>
        </div>

        {counts.dangling > 0 && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[12px] text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>
              {counts.dangling} записей реестра ссылаются на удалённые экспертизы — показаны
              как импортированные, привязку можно снять в карточке строки.
            </span>
          </div>
        )}

        {visibleColumns.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
            <div className="text-sm font-medium text-[#15324B] dark:text-slate-300">
              Все столбцы таблицы скрыты или отключены для текущей роли
            </div>
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => setIsCrmColumnsOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            >
              Настроить столбцы
            </PearlButton>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[#345064] dark:text-slate-400">
            Записей нет. Создайте экспертизу или импортируйте выписку ЗЭПБ.
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="text-[13px] text-[#345064] dark:text-slate-400">
              По заданным параметрам поиска и фильтрации ничего не найдено
            </div>
            {hasActiveFilters && (
              <PearlButton variant="secondary" size="sm" onClick={resetTableFilters}>
                Сбросить поиск и фильтры
              </PearlButton>
            )}
          </div>
        ) : (
          <div>
            {selectedKeys.length > 0 && (
              <ExpertiseBulkActionBar
                selectedCount={selectedKeys.length}
                totalFilteredCount={filteredRows.length}
                ownExpertiseCount={partitionedSelection.ownExpertises.length}
                importedRecordCount={partitionedSelection.importedRecordIds.length}
                isReadOnly={!canEdit}
                onExportSelected={handleBulkExport}
                onChangeStatus={handleBulkStatusChange}
                onComposeEmailForSingle={
                  partitionedSelection.ownExpertises.length === 1
                    ? () =>
                        setEmailModalState({
                          isOpen: true,
                          expertise: partitionedSelection.ownExpertises[0],
                        })
                    : undefined
                }
                onDeleteSelected={() => setIsBulkDeleteOpen(true)}
                onSelectAllFiltered={handleSelectAllFiltered}
                onClearSelection={handleClearSelection}
              />
            )}
            <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
              <table className="w-full text-left text-[13px]">
                <colgroup>
                  <col className="w-9" />
                  {visibleColumns.map((col) => (
                    <col key={col.id} className={COLUMN_PRIORITY[col.id] || ''} />
                  ))}
                </colgroup>
                <thead className="bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-800 text-[12px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  <tr>
                    <th className="w-9 py-2.5 pl-3.5 pr-1.5">
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={handleToggleSelectAllRows}
                        aria-label="Выбрать все экспертизы в таблице"
                        className="w-4 h-4 rounded border-[#DFE6ED] dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] cursor-pointer align-middle"
                      />
                    </th>
                    {visibleColumns.map((col) => (
                      <th
                        key={col.id}
                        className={`py-2.5 px-3 whitespace-nowrap ${
                          col.id === 'linkedZepb' ||
                          col.id === 'actions' ||
                          col.id === 'expand' ||
                          col.id === 'source'
                            ? 'text-center'
                            : ''
                        } ${
                          col.id === 'actions'
                            ? 'sticky right-0 z-30 bg-[#F5F7FA] dark:bg-slate-800/95 border-l border-[#DFE6ED]/70 dark:border-slate-700/70 shadow-[-8px_0_12px_-10px_rgba(21,50,75,0.35)]'
                            : ''
                        }`}
                      >
                        {col.id === 'expand' ? '' : col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800/80">
                  {filteredRows.map((row) => {
                    const isExpanded = Boolean(expandedKeys[row.key]);
                    const isRowSelected = selectedKeySet.has(row.key);
                    const deadline = resolveExpertiseDeadlineIndicator(
                      row.fields.termUntil,
                      row.status.tone
                    );
                    const isOverdue =
                      row.status.tone === 'expired' ||
                      (row.status.tone !== 'rejected' &&
                        row.status.tone !== 'excluded' &&
                        deadline.state === 'expired');
                    const isExpiringSoon =
                      !isOverdue &&
                      row.status.tone !== 'rejected' &&
                      row.status.tone !== 'excluded' &&
                      deadline.state === 'expiring';
                    const statusMeta = STATUS_VISUAL_META[row.status.tone];
                    const rowAccentBorderClass = `border-l-[3px] ${
                      isOverdue
                        ? 'border-l-rose-500'
                        : isExpiringSoon
                        ? 'border-l-amber-500'
                        : statusMeta.rowBorderClass
                    }`;

                    return (
                      <React.Fragment key={row.key}>
                        <tr
                          onDoubleClick={(e) => {
                            if (isInteractiveTableTarget(e.target)) return;
                            setActiveCardKey(row.key);
                          }}
                          title={
                            row.expertise
                              ? 'Дважды нажмите на строку, чтобы открыть карточку экспертизы'
                              : 'Дважды нажмите на строку, чтобы открыть карточку записи ЗЭПБ'
                          }
                          className={`transition-colors align-top cursor-pointer ${
                            isRowSelected
                              ? 'bg-[#E8EFF3]/70 dark:bg-sky-950/35 hover:bg-[#E8EFF3] dark:hover:bg-sky-950/45'
                              : isOverdue
                              ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/60 dark:hover:bg-rose-950/25'
                              : 'bg-white dark:bg-slate-900 hover:bg-blue-50/25 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td
                            className={`w-9 py-3 pl-3.5 pr-1.5 ${rowAccentBorderClass}`}
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isRowSelected}
                              onChange={() => handleToggleSelectRow(row.key)}
                              aria-label={`Выбрать экспертизу «${
                                row.fields.zepbName ||
                                row.fields.conclusionNumber ||
                                row.fields.regNumber ||
                                row.key
                              }»`}
                              className="w-4 h-4 rounded border-[#DFE6ED] dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] cursor-pointer align-middle"
                            />
                          </td>
                          {visibleColumns.map((col) =>
                            renderCell(
                              row,
                              col.id,
                              deadline,
                              isOverdue,
                              isExpiringSoon
                            )
                          )}
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/80 dark:bg-slate-900/60">
                            <td
                              colSpan={Math.max(visibleColumns.length + 1, 1)}
                              className="px-6 py-4"
                            >
                              <ExpertiseUnifiedRowDetails
                                row={row}
                                canEdit={canEdit}
                                onUnlinkRecord={(recordId) =>
                                  linkZepbToExpertise(recordId, null)
                                }
                                onDeleteRecord={(recordId) => {
                                  const record = row.registryRecords.find(
                                    (item) => item.id === recordId
                                  );
                                  if (record) setRecordToDelete(record);
                                }}
                                onOpenOrganization={openOrganization}
                              />
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </TableScrollArea>
          </div>
        )}
      </div>

      <SmartImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
      />

      <TableColumnsConfigModal
        isOpen={isCrmColumnsOpen}
        onClose={() => setIsCrmColumnsOpen(false)}
        scope={{ type: 'table', tableId: 'expertises_crm' }}
        title="Столбцы таблицы «Экспертизы ПБ»"
      />

      <ExpertiseEmailModal
        isOpen={emailModalState.isOpen}
        initialExpertise={emailModalState.expertise}
        onClose={() => setEmailModalState({ isOpen: false, expertise: null })}
      />

      <ZepbBindModal record={recordToBind} onClose={() => setRecordToBind(null)} />

      <ExpertiseCardModal
        isOpen={isCreateDialogOpen || Boolean(activeCardRow)}
        mode={activeCardRow ? 'card' : 'create'}
        row={activeCardRow}
        onClose={() => {
          setIsCreateDialogOpen(false);
          setActiveCardKey(null);
        }}
        onCreated={(created, { keepOpen }) => {
          setIsCreateDialogOpen(false);
          if (keepOpen) {
            setActiveCardKey(`exp:${created.id}`);
          }
        }}
        onOpenOrganization={(organizationId) => {
          setActiveCardKey(null);
          openOrganization(organizationId);
        }}
        onOpenDocx={(exp, org, opo) =>
          setDocxTarget({ expertise: exp, organization: org, hazardObject: opo })
        }
        onOpenConclusionExport={(exp, org, opo) =>
          setConclusionExportState({
            isOpen: true,
            expertise: exp,
            draft: {
              expertiseId: exp.id,
              name: exp.name,
              type: exp.type,
              conclusionNumber: exp.conclusionNumber,
              date: exp.date,
              regNumber: exp.regNumber,
              expertNames: resolveExpertiseExperts(exp),
              participants: exp.participants || [],
              opo,
              customerOrg: org,
              orderNumber: exp.orderNumber,
              orderDate: exp.orderDate,
              objectSerialNumber: exp.objectSerialNumber,
              objectUsageMode: exp.objectUsageMode,
            },
          })
        }
        onOpenEmail={(exp) => setEmailModalState({ isOpen: true, expertise: exp })}
        onBindRecord={(rec) => setRecordToBind(rec)}
        onRequestDeleteExpertise={(exp) => setExpertiseToDelete(exp)}
        onRequestDeleteRecord={(rec) => setRecordToDelete(rec)}
        onOpenPreview={(preview) => setPreviewFile(preview)}
      />

      {docxTarget && (
        <DocxGenerateModal
          scope="expertise"
          org={docxTarget.organization}
          opo={docxTarget.hazardObject}
          expertise={docxTarget.expertise}
          participants={docxTarget.expertise.participants}
          onClose={() => setDocxTarget(null)}
        />
      )}

      {conclusionExportState.isOpen && conclusionExportState.draft && (
        <EpbConclusionExportModal
          isOpen={conclusionExportState.isOpen}
          onClose={() =>
            setConclusionExportState((prev) => ({ ...prev, isOpen: false }))
          }
          draft={conclusionExportState.draft}
          onAddToast={addToast}
          onApplyDraftUpdates={(updates) => {
            const targetExp = conclusionExportState.expertise;
            if (!targetExp || !canEdit) return;
            createOrUpdateExp({
              id: targetExp.id,
              organizationId: targetExp.organizationId,
              name: targetExp.name,
              orderNumber: updates.orderNumber,
              orderDate: updates.orderDate,
              objectSerialNumber: updates.objectSerialNumber,
              objectUsageMode: updates.objectUsageMode,
              participants:
                updates.participants.length > 0
                  ? updates.participants
                  : targetExp.participants,
            });
          }}
        />
      )}

      {previewFile && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#15324B] dark:text-slate-100 truncate">
                  {previewFile.fileName}
                </div>
                <div className="text-xs text-[#345064] dark:text-slate-400 truncate">
                  {previewFile.subtitle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                aria-label="Закрыть просмотр"
              >
                <X className="w-4 h-4 relative z-10" />
              </button>
            </div>
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-[#F5F7FA] dark:bg-slate-950">
              <img
                src={previewFile.fileDataUrl}
                alt={previewFile.fileName}
                className="max-w-full max-h-[75vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(recordToDelete)}
        zIndexClass="z-[80]"
        title="Удалить запись из реестра ЗЭПБ?"
        message={`Запись «${recordToDelete?.regNumber || ''}» будет удалена из реестра. Связанная экспертиза CRM затронута не будет.`}
        confirmText="Удалить"
        isDestructive
        onCancel={() => setRecordToDelete(null)}
        onConfirm={() => {
          if (recordToDelete) {
            deleteZepbRecord(recordToDelete.id);
          }
          setRecordToDelete(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(expertiseToDelete)}
        zIndexClass="z-[80]"
        title="Удалить экспертизу?"
        message={`Заключение «${expertiseToDelete?.name || ''}» будет удалено из реестра. Привязанные записи реестра ЗЭПБ останутся в реестре без привязки.`}
        confirmText="Удалить"
        isDestructive
        onCancel={() => setExpertiseToDelete(null)}
        onConfirm={() => {
          if (expertiseToDelete) {
            deleteExp(expertiseToDelete.id);
            if (activeCardKey === `exp:${expertiseToDelete.id}`) {
              setActiveCardKey(null);
            }
          }
          setExpertiseToDelete(null);
        }}
      />

      <ConfirmDialog
        isOpen={isBulkDeleteOpen}
        zIndexClass="z-[80]"
        title="Удаление выбранных записей"
        message={(() => {
          const expCount = partitionedSelection.expertiseIds.length;
          const zepbCount = partitionedSelection.importedRecordIds.length;
          if (expCount > 0 && zepbCount > 0) {
            return `Вы действительно хотите удалить выбранные экспертизы CRM (${expCount} шт.) и импортированные записи реестра ЗЭПБ (${zepbCount} шт.)? Привязанные к удаляемым экспертизам записи ЗЭПБ останутся в реестре без привязки.`;
          }
          if (expCount > 0) {
            return `Вы действительно хотите удалить выбранные экспертизы CRM (${expCount} шт.)? Привязанные записи реестра ЗЭПБ останутся в реестре без привязки.`;
          }
          return `Вы действительно хотите удалить выбранные записи из реестра ЗЭПБ (${zepbCount} шт.)?`;
        })()}
        confirmText={`Удалить (${selectedKeys.length})`}
        isDestructive
        onCancel={() => setIsBulkDeleteOpen(false)}
        onConfirm={handleBulkDeleteConfirm}
      />
    </div>
  );
};

export default ExpertisesView;
