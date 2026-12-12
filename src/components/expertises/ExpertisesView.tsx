import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  exportExpertisesXLS,
  resolveExpertiseExportSelection,
  type ExpertiseExportColumnsMode,
  type ExpertiseExportFormat,
  type ExpertiseExportScope,
} from '../../lib/export-xls';
import { exportExpertisesCSV } from '../../lib/export-csv';
import { getExpertiseTypeLabel } from '../../lib/expertise-draft';
import { formatZepbDate } from '../../lib/zepb-import';
import { getVisibleConfigItems } from '../../lib/ui-config';
import {
  EXPERTISE_STATUS_TOKENS,
  PRIMARY_STATUS_TILES,
  SECONDARY_STATUS_FILTERS,
} from '../../lib/status-tokens';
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
  formatDeadlineRelativeCaption,
  isInteractiveTableTarget,
  resolveExpertiseDeadlineIndicator,
  resolveExpertiseExperts,
  sortExpertiseUnifiedRows,
  type ExpertiseSortDirection,
  type ExpertiseSortKey,
  type ExpertiseUnifiedRow,
  type ExpertiseUnifiedSource,
  type ExpertiseUnifiedSourceFilter,
  type ExpertiseUnifiedStatusFilter,
} from '../../lib/expertise-unified';
import {
  AccessConfigItem,
  Expertise,
  ExpertiseStatusVerdict,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../../types';
import { SmartImportModal } from './SmartImportModal';
import { ExpertiseCardModal } from './ExpertiseCardModal';
import {
  ExpertiseEmailModal,
  type ExpertiseBulkEmailTarget,
} from './ExpertiseEmailModal';
import { ExpertiseMonthlyWorkloadChart } from './ExpertiseMonthlyWorkloadChart';
import { ExpertiseBulkActionBar } from './ExpertiseBulkActionBar';
import { ExpertiseExportModal } from './ExpertiseExportModal';
import { ZepbOrgSyncModal } from './ZepbOrgSyncModal';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import {
  EpbConclusionExportModal,
  type EpbConclusionDraftInput,
} from '../organizations/EpbConclusionExportModal';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CopyableMonospaceNumber } from '../common/CopyableMonospaceNumber';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  FileSpreadsheet,
  FileText,
  Upload,
  Building2,
  ExternalLink,
  SlidersHorizontal,
  Plus,
  Mail,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Trash2,
  X,
  Search,
  MoreHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Rows3,
  Download,
  FileCheck2,
  UserPlus,
} from 'lucide-react';

const DENSITY_STORAGE_KEY = 'pb_exp_density_v1';
const PAGE_SIZE_STORAGE_KEY = 'pb_exp_page_size_v1';
const VALID_PAGE_SIZES = [10, 25, 50, 100] as const;

type TableDensity = 'normal' | 'compact';

const SORTABLE_COLUMN_TO_KEY: Record<string, ExpertiseSortKey> = {
  status: 'status',
  conclusionNumber: 'conclusionNumber',
  applicantName: 'applicantName',
  expertiseObject: 'expertiseObject',
  signingDate: 'signingDate',
  termUntil: 'termUntil',
  regNumber: 'regNumber',
  regDate: 'regDate',
};

const VALID_SORT_KEYS = new Set<ExpertiseSortKey>([
  'urgency',
  'status',
  'conclusionNumber',
  'applicantName',
  'expertiseObject',
  'signingDate',
  'termUntil',
  'regNumber',
  'regDate',
]);

const ZEPB_GROUP_COLUMN_IDS = new Set([
  'regNumber',
  'regDate',
  'registryStatus',
  'tempNumber',
  'tempNumberDate',
  'erulNumber',
  'exclusionDate',
]);

const COLUMN_HEADER_META: Record<string, { label: string; tooltip?: string }> = {
  status: { label: 'Статус' },
  conclusionNumber: {
    label: '№ заключения',
    tooltip: 'Регистрационный номер заключения экспертной организации и вид объекта ЭПБ',
  },
  applicantName: { label: 'Заявитель' },
  expertiseObject: { label: 'Объект экспертизы' },
  signingDate: {
    label: 'Подписано',
    tooltip: 'Дата подписания заключения экспертизы промышленной безопасности (ЗЭПБ)',
  },
  termUntil: {
    label: 'Срок действия',
    tooltip: 'Срок дальнейшей безопасной эксплуатации объекта',
  },
  regNumber: {
    label: 'Рег. №',
    tooltip: 'Регистрационный номер в реестре Ростехнадзора (РТН)',
  },
  regDate: {
    label: 'Дата рег.',
    tooltip: 'Дата внесения заключения в реестр Ростехнадзора (РТН)',
  },
  registryStatus: {
    label: 'Статус реестра',
    tooltip: 'Статус записи в выписке реестра ЗЭПБ Ростехнадзора',
  },
  tempNumber: {
    label: 'ВР №',
    tooltip: 'Временный регистрационный номер (ВР №) до внесения в реестр РТН',
  },
  tempNumberDate: {
    label: 'Дата ВР №',
    tooltip: 'Дата присвоения временного номера (ВР №)',
  },
  erulNumber: {
    label: 'ЕРУЛ',
    tooltip: 'Номер в Едином реестре учёта лицензий и заключений (ЕРУЛ)',
  },
  expertOrgInn: { label: 'ИНН экспертной орг.' },
  conclusionVerdict: { label: 'Вывод заключения' },
  applicantInn: { label: 'ИНН заявителя' },
  zepbName: {
    label: 'Наименование ЗЭПБ',
    tooltip: 'Полное наименование заключения экспертизы промышленной безопасности',
  },
  expertOrgName: { label: 'Экспертная организация' },
  exclusionDate: { label: 'Исключено из реестра' },
  source: { label: 'Источник' },
  actions: { label: 'Действия' },
};

const SOURCE_BADGE: Record<ExpertiseUnifiedSource, { label: string; cls: string }> = {
  own: {
    label: 'Своя CRM',
    cls: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
  },
  imported: {
    label: 'Импорт ЗЭПБ',
    cls: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/10 dark:text-sky-300 dark:ring-blue-500/25',
  },
};

function readInitialDensity(): TableDensity {
  if (typeof window === 'undefined') return 'normal';
  try {
    return window.localStorage.getItem(DENSITY_STORAGE_KEY) === 'compact' ? 'compact' : 'normal';
  } catch {
    return 'normal';
  }
}

function readInitialPageSize(): number {
  if (typeof window === 'undefined') return 25;
  try {
    const raw = Number(window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if ((VALID_PAGE_SIZES as readonly number[]).includes(raw)) return raw;
  } catch {
    // Ignore storage error
  }
  return 25;
}

function readInitialUrlState(): {
  source: ExpertiseUnifiedSourceFilter;
  status: ExpertiseUnifiedStatusFilter;
  q: string;
  sort: ExpertiseSortKey;
  dir: ExpertiseSortDirection;
  page: number;
  pageSize?: number;
  id: string | null;
} {
  if (typeof window === 'undefined') {
    return { source: 'all', status: 'all', q: '', sort: 'urgency', dir: 'asc', page: 1, id: null };
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const sourceRaw = params.get('source');
    const source: ExpertiseUnifiedSourceFilter =
      sourceRaw === 'own' || sourceRaw === 'imported' ? sourceRaw : 'all';

    const statusRaw = params.get('status');
    const validStatuses: ExpertiseUnifiedStatusFilter[] = [
      'all',
      'in_progress',
      'approved',
      'registered',
      'expired',
      'rejected',
      'excluded',
    ];
    const status: ExpertiseUnifiedStatusFilter =
      statusRaw && validStatuses.includes(statusRaw as ExpertiseUnifiedStatusFilter)
        ? (statusRaw as ExpertiseUnifiedStatusFilter)
        : 'all';

    const q = params.get('q') || '';
    const sortRaw = params.get('sort') as ExpertiseSortKey | null;
    const sort: ExpertiseSortKey =
      sortRaw && VALID_SORT_KEYS.has(sortRaw) ? sortRaw : 'urgency';
    const dir: ExpertiseSortDirection = params.get('dir') === 'desc' ? 'desc' : 'asc';
    const pageRaw = Number(params.get('page'));
    const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
    const sizeRaw = Number(params.get('pageSize'));
    const pageSize = (VALID_PAGE_SIZES as readonly number[]).includes(sizeRaw)
      ? sizeRaw
      : undefined;
    const id = params.get('id') || null;

    return { source, status, q, sort, dir, page, pageSize, id };
  } catch {
    return { source: 'all', status: 'all', q: '', sort: 'urgency', dir: 'asc', page: 1, id: null };
  }
}

function formatExpertisePlural(count: number): string {
  const abs = Math.abs(count);
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return 'экспертиз';
  if (mod10 === 1) return 'экспертиза';
  if (mod10 >= 2 && mod10 <= 4) return 'экспертизы';
  return 'экспертиз';
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed || !text) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    const regex = new RegExp(`(${escaped})`, 'gi');
    const parts = text.split(regex);
    if (parts.length <= 1) return text;
    return parts.map((part, idx) =>
      idx % 2 === 1 ? (
        <mark
          key={idx}
          className="bg-amber-200/75 dark:bg-amber-500/30 text-inherit rounded-xs px-0.5"
        >
          {part}
        </mark>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  } catch {
    return text;
  }
}

export const ExpertisesTableSkeleton: React.FC = () => (
  <div className="p-4 space-y-2.5 animate-pulse" aria-hidden="true">
    {Array.from({ length: 6 }).map((_, idx) => (
      <div
        key={idx}
        className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/60"
      />
    ))}
  </div>
);

interface HeaderSegment {
  type: 'single' | 'group';
  col?: AccessConfigItem<string>;
  groupTitle?: string;
  cols?: AccessConfigItem<string>[];
}

function buildHeaderSegments(columns: AccessConfigItem<string>[]): HeaderSegment[] {
  const segments: HeaderSegment[] = [];
  let idx = 0;
  while (idx < columns.length) {
    const current = columns[idx];
    if (ZEPB_GROUP_COLUMN_IDS.has(current.id)) {
      const grouped: AccessConfigItem<string>[] = [current];
      let j = idx + 1;
      while (j < columns.length && ZEPB_GROUP_COLUMN_IDS.has(columns[j].id)) {
        grouped.push(columns[j]);
        j += 1;
      }
      if (grouped.length >= 2) {
        segments.push({
          type: 'group',
          groupTitle: 'Реестр ЗЭПБ',
          cols: grouped,
        });
        idx = j;
        continue;
      }
    }
    segments.push({ type: 'single', col: current });
    idx += 1;
  }
  return segments;
}

export const ExpertisesView: React.FC = () => {
  const {
    expertises,
    zepbRegistry,
    importReports,
    organizations,
    hazardObjects,
    currentUser,
    uiConfig,
    isNewExpertiseOpen,
    setIsNewExpertiseOpen,
    pendingExpertiseCardKey,
    setPendingExpertiseCardKey,
    openOrganizationDetail,
    setActiveTab,
    createOrUpdateExp,
    deleteExp,
    bulkUpdateExpertisesStatus,
    bulkDeleteExpertisesAndRegistry,
    deleteZepbRecord,
    addToast,
  } = useApp();

  const initialUrl = useMemo(() => readInitialUrlState(), []);

  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [isCrmColumnsOpen, setIsCrmColumnsOpen] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [exportModalConfig, setExportModalConfig] = useState<{
    open: boolean;
    initialScope: ExpertiseExportScope;
    initialFormat: ExpertiseExportFormat;
  }>({
    open: false,
    initialScope: 'filtered',
    initialFormat: 'xlsx',
  });
  const [isMoreStatusesOpen, setIsMoreStatusesOpen] = useState(false);
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);

  const [activeCardKey, setActiveCardKey] = useState<string | null>(initialUrl.id);
  const [sourceFilter, setSourceFilter] = useState<ExpertiseUnifiedSourceFilter>(initialUrl.source);
  const [expStatusFilter, setExpStatusFilter] = useState<ExpertiseUnifiedStatusFilter>(
    initialUrl.status
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialUrl.q);
  const [sortKey, setSortKey] = useState<ExpertiseSortKey>(initialUrl.sort);
  const [sortDir, setSortDir] = useState<ExpertiseSortDirection>(initialUrl.dir);
  const [page, setPage] = useState<number>(initialUrl.page);
  const [pageSize, setPageSize] = useState<number>(
    () => initialUrl.pageSize || readInitialPageSize()
  );
  const [density, setDensity] = useState<TableDensity>(readInitialDensity);

  const [emailModalState, setEmailModalState] = useState<{
    isOpen: boolean;
    expertise: Expertise | null;
    bulkTargets?: ExpertiseBulkEmailTarget[] | null;
  }>({ isOpen: false, expertise: null, bulkTargets: null });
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

  const [rawSelectedKeys, setRawSelectedKeys] = useState<string[]>([]);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [orgSyncRecords, setOrgSyncRecords] = useState<ZepbRegistryRecord[] | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<ZepbRegistryRecord | null>(null);
  const [expertiseToDelete, setExpertiseToDelete] = useState<Expertise | null>(null);

  const canEdit = currentUser.role !== 'viewer';
  const isCompact = density === 'compact';

  const visibleColumns = useMemo(() => {
    const base = getVisibleConfigItems(uiConfig.tables.expertises_crm, currentUser.role);
    // Скрываем столбец «Источник» на вкладках «Свои» и «Импортированные» для экономии места
    if (sourceFilter !== 'all') {
      return base.filter((col) => col.id !== 'source');
    }
    return base;
  }, [uiConfig.tables.expertises_crm, currentUser.role, sourceFilter]);

  const headerSegments = useMemo(() => buildHeaderSegments(visibleColumns), [visibleColumns]);
  const hasGroupedHeader = useMemo(
    () => headerSegments.some((seg) => seg.type === 'group'),
    [headerSegments]
  );

  // Consume Spotlight card navigation request
  useEffect(() => {
    if (!pendingExpertiseCardKey) return;
    setActiveCardKey(pendingExpertiseCardKey);
    setPendingExpertiseCardKey(null);
  }, [pendingExpertiseCardKey, setPendingExpertiseCardKey]);

  // Sync URL query params for shareable filters/sorting/drawer state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'expertises');
      if (sourceFilter !== 'all') url.searchParams.set('source', sourceFilter);
      else url.searchParams.delete('source');

      if (expStatusFilter !== 'all') url.searchParams.set('status', expStatusFilter);
      else url.searchParams.delete('status');

      if (searchQuery.trim()) url.searchParams.set('q', searchQuery.trim());
      else url.searchParams.delete('q');

      if (sortKey !== 'urgency') url.searchParams.set('sort', sortKey);
      else url.searchParams.delete('sort');

      if (sortDir !== 'asc') url.searchParams.set('dir', sortDir);
      else url.searchParams.delete('dir');

      if (page > 1) url.searchParams.set('page', String(page));
      else url.searchParams.delete('page');

      if (pageSize !== 25) url.searchParams.set('pageSize', String(pageSize));
      else url.searchParams.delete('pageSize');

      if (activeCardKey) url.searchParams.set('id', activeCardKey);
      else url.searchParams.delete('id');

      window.history.replaceState(null, '', url.toString());
    } catch {
      // Ignore URL update errors
    }
  }, [sourceFilter, expStatusFilter, searchQuery, sortKey, sortDir, page, pageSize, activeCardKey]);

  // Escape closes table popovers
  useEffect(() => {
    if (!isExportMenuOpen && !isMoreStatusesOpen && !openRowMenuKey) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsExportMenuOpen(false);
        setIsMoreStatusesOpen(false);
        setOpenRowMenuKey(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isExportMenuOpen, isMoreStatusesOpen, openRowMenuKey]);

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

  // Count status breakdown within active source tab so KPI tiles always match filtered counts
  const sourceScopedRows = useMemo(
    () => filterExpertiseUnifiedRows(rows, { source: sourceFilter, status: 'all', query: '' }),
    [rows, sourceFilter]
  );

  const statusCounts = useMemo(
    () => countUnifiedStatusBreakdown(sourceScopedRows),
    [sourceScopedRows]
  );

  const filteredRows = useMemo(() => {
    return filterExpertiseUnifiedRows(rows, {
      source: sourceFilter,
      status: expStatusFilter,
      query: searchQuery,
    });
  }, [rows, sourceFilter, expStatusFilter, searchQuery]);

  const sortedRows = useMemo(
    () => sortExpertiseUnifiedRows(filteredRows, sortKey, sortDir),
    [filteredRows, sortKey, sortDir]
  );

  const allSortedRows = useMemo(
    () => sortExpertiseUnifiedRows(rows, sortKey, sortDir),
    [rows, sortKey, sortDir]
  );

  const exportFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (sourceFilter === 'own') parts.push('Источник: Свои');
    if (sourceFilter === 'imported') parts.push('Источник: Импортированные');
    if (expStatusFilter !== 'all') {
      parts.push(`Статус: ${EXPERTISE_STATUS_TOKENS[expStatusFilter]?.label || expStatusFilter}`);
    }
    if (searchQuery.trim()) {
      parts.push(`Поиск: «${searchQuery.trim()}»`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Все записи с текущей сортировкой';
  }, [sourceFilter, expStatusFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, safePage, pageSize]);

  const rangeStart = sortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, sortedRows.length);

  const lastImportSummary = useMemo(() => {
    if (!importReports || importReports.length === 0) return null;
    const latest = [...importReports].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    )[0];
    if (!latest) return null;
    return {
      dateLabel: new Date(latest.createdAt).toLocaleDateString('ru-RU'),
      added: latest.added,
      updated: latest.updated,
    };
  }, [importReports]);

  const selectedKeys = useMemo(
    () => pruneSelectedRowKeys(rawSelectedKeys, sortedRows),
    [rawSelectedKeys, sortedRows]
  );
  const selectedKeySet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const selectedRows = useMemo(
    () => sortedRows.filter((row) => selectedKeySet.has(row.key)),
    [sortedRows, selectedKeySet]
  );
  const partitionedSelection = useMemo(
    () => partitionSelectedExpertiseRows(selectedRows),
    [selectedRows]
  );
  const allFilteredSelected = useMemo(
    () => areAllRowsSelected(selectedKeys, sortedRows),
    [selectedKeys, sortedRows]
  );
  const someFilteredSelected = useMemo(
    () => areSomeRowsSelected(selectedKeys, sortedRows),
    [selectedKeys, sortedRows]
  );

  const selectAllRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someFilteredSelected;
    }
  }, [someFilteredSelected]);

  const hasActiveFilters =
    sourceFilter !== 'all' || expStatusFilter !== 'all' || Boolean(searchQuery.trim());

  const resetTableFilters = () => {
    setSourceFilter('all');
    setExpStatusFilter('all');
    setSearchQuery('');
    setPage(1);
  };

  const handleSourceChange = (nextSource: ExpertiseUnifiedSourceFilter) => {
    setSourceFilter(nextSource);
    setPage(1);
  };

  const handleStatusChange = (nextStatus: ExpertiseUnifiedStatusFilter) => {
    setExpStatusFilter(nextStatus);
    setPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setPage(1);
  };

  const handleSortToggle = (nextKey: ExpertiseSortKey) => {
    setPage(1);
    if (sortKey !== nextKey) {
      setSortKey(nextKey);
      setSortDir('asc');
      return;
    }
    if (sortDir === 'asc') {
      setSortDir('desc');
      return;
    }
    setSortKey('urgency');
    setSortDir('asc');
  };

  const toggleDensity = () => {
    setDensity((prev) => {
      const next: TableDensity = prev === 'normal' ? 'compact' : 'normal';
      try {
        window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
    try {
      window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(nextSize));
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleSelectRow = (rowKey: string) => {
    setRawSelectedKeys((prev) =>
      toggleRowKeySelection(pruneSelectedRowKeys(prev, sortedRows), rowKey)
    );
  };

  const handleToggleSelectAllRows = () => {
    setRawSelectedKeys((prev) =>
      toggleSelectAllRowKeys(pruneSelectedRowKeys(prev, sortedRows), sortedRows)
    );
  };

  const handleSelectAllFiltered = () => {
    setRawSelectedKeys(sortedRows.map((row) => row.key));
  };

  const handleClearSelection = () => {
    setRawSelectedKeys([]);
  };

  const exportVisibleColumnIds = useMemo(
    () =>
      visibleColumns
        .map((c) => c.id)
        .filter((id) => id !== 'actions' && id !== 'expand'),
    [visibleColumns]
  );

  const runExpertisesExport = (params: {
    scope: ExpertiseExportScope;
    format: ExpertiseExportFormat;
    columnsMode: ExpertiseExportColumnsMode;
  }) => {
    const { rows: targetRows, scopeLabel } = resolveExpertiseExportSelection({
      scope: params.scope,
      filteredRows: sortedRows,
      selectedRows,
      allRows: allSortedRows,
      hasActiveFilters,
    });

    if (targetRows.length === 0) {
      addToast({
        type: 'warning',
        title: 'Нет записей для выгрузки',
        message:
          params.scope === 'selected'
            ? 'Отметьте строки чекбоксами в таблице'
            : 'Измените параметры фильтра или добавьте экспертизы в реестр',
      });
      return;
    }

    const opts = {
      scopeLabel,
      columnsMode: params.columnsMode,
      visibleColumnIds: exportVisibleColumnIds,
    };

    const result =
      params.format === 'xlsx'
        ? exportExpertisesXLS(targetRows, opts)
        : exportExpertisesCSV(targetRows, opts);

    const scopeText =
      params.scope === 'selected'
        ? 'выбранных записей'
        : params.scope === 'filtered' && hasActiveFilters
        ? 'отфильтрованных записей'
        : 'записей реестра';

    addToast({
      type: 'success',
      title: `Экспорт в ${params.format === 'xlsx' ? 'Excel (.xlsx)' : 'CSV (.csv)'} выполнен`,
      message: `Выгружено ${scopeText}: ${result.count} (${result.fileName})`,
    });
  };

  const handleBulkExport = (format: ExpertiseExportFormat) => {
    runExpertisesExport({
      scope: 'selected',
      format,
      columnsMode: 'visible',
    });
  };

  const handleBulkStatusChange = (status: ExpertiseStatusVerdict) => {
    if (partitionedSelection.expertiseIds.length === 0) return;
    bulkUpdateExpertisesStatus(partitionedSelection.expertiseIds, status);
  };

  const handleOpenBulkEmail = () => {
    if (selectedRows.length === 0) return;
    if (selectedRows.length === 1 && selectedRows[0].expertise) {
      setEmailModalState({
        isOpen: true,
        expertise: selectedRows[0].expertise,
        bulkTargets: null,
      });
      return;
    }

    const targets: ExpertiseBulkEmailTarget[] = selectedRows.map((row) => ({
      key: row.key,
      label:
        row.fields.conclusionNumber ||
        row.fields.regNumber ||
        row.fields.zepbName ||
        row.fields.expertiseObject ||
        'Экспертиза ПБ',
      expertise: row.expertise || null,
      registryRecord: row.primaryRegistryRecord || null,
      organization: row.organization || null,
      applicantName: row.fields.applicantName || undefined,
    }));

    setEmailModalState({
      isOpen: true,
      expertise: null,
      bulkTargets: targets,
    });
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

  const handleExportAll = (format: ExpertiseExportFormat) => {
    setIsExportMenuOpen(false);
    runExpertisesExport({
      scope: 'filtered',
      format,
      columnsMode: 'visible',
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

  const activeRowIndex = useMemo(() => {
    if (!activeCardRow) return -1;
    return sortedRows.findIndex((r) => r.key === activeCardRow.key);
  }, [sortedRows, activeCardRow]);

  const openOrganization = (organizationId: string) => {
    openOrganizationDetail(organizationId, 'expertises');
    setActiveTab('organizations');
  };

  const renderDash = (tooltip = 'Нет данных в карточке и выписке ЗЭПБ') => (
    <span className="text-slate-400 dark:text-slate-500 select-none" title={tooltip}>
      —
    </span>
  );

  const formatCellDate = (value?: string, emptyTooltip?: string) =>
    value ? (
      <span className="tabular-nums">{formatZepbDate(value)}</span>
    ) : (
      renderDash(emptyTooltip)
    );

  const renderMonospaceWithCopy = (value: string, _cellId: string, bold = false) => {
    if (!value) return renderDash();
    return (
      <CopyableMonospaceNumber
        value={value}
        textClassName={`font-mono tabular-nums ${
          bold
            ? 'font-semibold text-[#0F172A] dark:text-slate-100'
            : 'text-slate-800 dark:text-slate-200'
        }`}
        onCopied={(copiedValue) =>
          addToast({
            type: 'success',
            title: 'Скопировано в буфер',
            message: copiedValue,
          })
        }
        onCopyFailed={() =>
          addToast({
            type: 'warning',
            title: 'Не удалось скопировать номер',
          })
        }
      >
        {renderHighlightedText(value, searchQuery)}
      </CopyableMonospaceNumber>
    );
  };

  const rowPadding = isCompact ? 'py-2' : 'py-3';
  const showStickyStatus = visibleColumns[0]?.id === 'status';

  const renderCell = (
    row: ExpertiseUnifiedRow,
    colId: string,
    isRowSelected: boolean,
    isOverdue: boolean
  ) => {
    const statusToken = EXPERTISE_STATUS_TOKENS[row.status.tone];
    const StatusIcon = statusToken.Icon;
    const relativeDeadline = formatDeadlineRelativeCaption(row.fields.termUntil, row.status.tone);
    const sourceBadge = SOURCE_BADGE[row.source];
    const stickyBg = isRowSelected
      ? 'bg-blue-50/95 dark:bg-sky-950/85'
      : isOverdue
      ? 'bg-red-50/60 dark:bg-red-950/35'
      : 'bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/75';

    switch (colId) {
      case 'status':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 whitespace-nowrap ${
              showStickyStatus
                ? `sticky left-10 z-10 ${stickyBg} shadow-[6px_0_10px_-8px_rgba(15,23,42,0.18)]`
                : ''
            }`}
          >
            <span
              title={statusToken.hint}
              className={`inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-0.5 rounded-full font-medium ${statusToken.badgeClass}`}
            >
              <StatusIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{row.status.label}</span>
            </span>
          </td>
        );

      case 'conclusionNumber':
        return (
          <td key={colId} className={`${rowPadding} px-3 whitespace-nowrap`}>
            <div className="flex items-center gap-1.5">
              {row.fields.conclusionNumber ? (
                renderMonospaceWithCopy(
                  row.fields.conclusionNumber,
                  `${row.key}-concl`,
                  true
                )
              ) : (
                <span className="font-mono text-slate-400 dark:text-slate-500">б/н</span>
              )}
              {row.source === 'imported' && (
                <span title="Импортировано из реестра ЗЭПБ">
                  <Download className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                </span>
              )}
            </div>
            {row.expertise && (
              <div className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {getExpertiseTypeLabel(row.expertise.type)}
              </div>
            )}
          </td>
        );

      case 'applicantName':
        return (
          <td key={colId} className={`${rowPadding} px-3 min-w-[200px] max-w-[280px]`}>
            {row.organization ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openOrganization(row.organization!.id);
                }}
                className="inline-flex items-start gap-1.5 text-[#0358A1] dark:text-sky-400 hover:underline font-medium text-left cursor-pointer group/org"
              >
                <Building2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span className="line-clamp-2">
                  {row.fields.applicantName
                    ? renderHighlightedText(row.fields.applicantName, searchQuery)
                    : renderDash()}
                </span>
                <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 opacity-0 group-hover/org:opacity-75 transition-opacity" />
              </button>
            ) : row.fields.applicantName ? (
              <div className="line-clamp-2 text-[#0F172A] dark:text-slate-200 font-medium">
                {renderHighlightedText(row.fields.applicantName, searchQuery)}
              </div>
            ) : (
              renderDash()
            )}
          </td>
        );

      case 'expertiseObject':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 min-w-[210px] max-w-[300px] text-slate-700 dark:text-slate-300`}
          >
            {row.fields.expertiseObject ? (
              <div className="line-clamp-2" title={row.fields.expertiseObject}>
                {renderHighlightedText(row.fields.expertiseObject, searchQuery)}
              </div>
            ) : (
              renderDash()
            )}
          </td>
        );

      case 'signingDate':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {formatCellDate(row.fields.signingDate, 'Дата подписания не указана')}
          </td>
        );

      case 'termUntil':
        return (
          <td key={colId} className={`${rowPadding} px-3 whitespace-nowrap`}>
            {relativeDeadline?.label === 'Бессрочно' ? (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Бессрочно
              </span>
            ) : row.fields.termUntil ? (
              <div className="space-y-0.5">
                <div className="tabular-nums font-medium text-[#0F172A] dark:text-slate-100">
                  {formatZepbDate(row.fields.termUntil)}
                </div>
                {relativeDeadline && (
                  <div
                    className={`text-[11px] font-medium tabular-nums ${
                      relativeDeadline.tone === 'red'
                        ? 'text-red-600 dark:text-red-400'
                        : relativeDeadline.tone === 'amber'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {relativeDeadline.label}
                  </div>
                )}
              </div>
            ) : (
              renderDash('Срок действия не задан')
            )}
          </td>
        );

      case 'regNumber':
        return (
          <td key={colId} className={`${rowPadding} px-3 whitespace-nowrap`}>
            {renderMonospaceWithCopy(row.fields.regNumber, `${row.key}-reg`)}
          </td>
        );

      case 'regDate':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {formatCellDate(row.fields.regDate, 'Не внесено в реестр РТН')}
          </td>
        );

      case 'source':
        return (
          <td key={colId} className={`${rowPadding} px-3 whitespace-nowrap`}>
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full font-medium ${sourceBadge.cls}`}
            >
              {sourceBadge.label}
            </span>
          </td>
        );

      case 'registryStatus':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 whitespace-nowrap text-slate-600 dark:text-slate-300`}
          >
            {row.fields.registryStatus || renderDash()}
          </td>
        );

      case 'tempNumber':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {row.fields.tempNumber || renderDash()}
          </td>
        );

      case 'tempNumberDate':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {formatCellDate(row.fields.tempNumberDate)}
          </td>
        );

      case 'erulNumber':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {row.fields.erulNumber || renderDash()}
          </td>
        );

      case 'expertOrgInn':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {row.fields.expertOrgInn || renderDash()}
          </td>
        );

      case 'conclusionVerdict':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 min-w-[200px] max-w-[260px] text-slate-600 dark:text-slate-300`}
          >
            {row.fields.conclusionVerdict ? (
              <div className="line-clamp-2" title={row.fields.conclusionVerdict}>
                {row.fields.conclusionVerdict}
              </div>
            ) : (
              renderDash()
            )}
          </td>
        );

      case 'applicantInn':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap`}
          >
            {row.fields.applicantInn || renderDash()}
          </td>
        );

      case 'zepbName':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 min-w-[220px] max-w-[300px] font-medium text-[#0F172A] dark:text-slate-100`}
          >
            {row.fields.zepbName ? (
              <div className="line-clamp-2" title={row.fields.zepbName}>
                {renderHighlightedText(row.fields.zepbName, searchQuery)}
              </div>
            ) : (
              renderDash()
            )}
          </td>
        );

      case 'expertOrgName':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 min-w-[190px] max-w-[250px] text-slate-600 dark:text-slate-300`}
          >
            {row.fields.expertOrgName ? (
              <div className="line-clamp-2" title={row.fields.expertOrgName}>
                {row.fields.expertOrgName}
              </div>
            ) : (
              renderDash()
            )}
          </td>
        );

      case 'exclusionDate':
        return (
          <td
            key={colId}
            className={`${rowPadding} px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap`}
          >
            {formatCellDate(row.fields.exclusionDate)}
          </td>
        );

      case 'actions': {
        const isRowMenuOpen = openRowMenuKey === row.key;
        return (
          <td
            key={colId}
            onClick={(e) => e.stopPropagation()}
            className={`${isCompact ? 'py-1.5' : 'py-2'} px-2.5 text-right whitespace-nowrap sticky right-0 z-20 ${stickyBg} border-l border-[#E2E8F0]/80 dark:border-slate-800 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.18)]`}
          >
            <div className="inline-flex items-center justify-end gap-1 relative">
              {row.expertise && (
                <button
                  type="button"
                  onClick={() =>
                    setEmailModalState({ isOpen: true, expertise: row.expertise ?? null })
                  }
                  title="Подготовить письмо клиенту"
                  aria-label="Подготовить письмо клиенту"
                  className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-600 dark:text-slate-300 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setOpenRowMenuKey((prev) => (prev === row.key ? null : row.key))
                }
                aria-label="Дополнительные действия"
                aria-expanded={isRowMenuOpen}
                aria-haspopup="menu"
                title="Действия"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isRowMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOpenRowMenuKey(null)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1 w-52 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-xl py-1 z-40 text-left"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenRowMenuKey(null);
                        setActiveCardKey(row.key);
                      }}
                      className="w-full px-3 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                      <span>Открыть карточку</span>
                    </button>

                    {row.expertise && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenRowMenuKey(null);
                          setEmailModalState({ isOpen: true, expertise: row.expertise ?? null });
                        }}
                        className="w-full px-3 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                        <span>Письмо клиенту</span>
                      </button>
                    )}

                    {row.source === 'imported' && row.primaryRegistryRecord && (
                      row.organization ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenRowMenuKey(null);
                            openOrganization(row.organization!.id);
                          }}
                          className="w-full px-3 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                          <span>Открыть организацию</span>
                        </button>
                      ) : canEdit ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenRowMenuKey(null);
                            setOrgSyncRecords([row.primaryRegistryRecord!]);
                          }}
                          className="w-full px-3 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-[#0E7354] dark:text-emerald-400 shrink-0" />
                          <span>Добавить в организации</span>
                        </button>
                      ) : null
                    )}

                    {canEdit && (row.expertise || row.source === 'imported') && (
                      <>
                        <div className="my-1 border-t border-[#E2E8F0] dark:border-slate-800" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenRowMenuKey(null);
                            if (row.expertise) {
                              setExpertiseToDelete(row.expertise);
                            } else if (row.primaryRegistryRecord) {
                              setRecordToDelete(row.primaryRegistryRecord);
                            }
                          }}
                          className="w-full px-3 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Удалить</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </td>
        );
      }

      default:
        return null;
    }
  };

  const renderColumnHeaderCell = (col: AccessConfigItem<string>, rowSpan?: number) => {
    const meta = COLUMN_HEADER_META[col.id] || { label: col.label };
    const mappedSortKey = SORTABLE_COLUMN_TO_KEY[col.id];
    const isSorted = Boolean(mappedSortKey && sortKey === mappedSortKey);
    const isCentered = col.id === 'source';
    const isRight = col.id === 'actions';
    const isStickyStatusHeader = col.id === 'status' && showStickyStatus;
    const isStickyActionsHeader = col.id === 'actions';

    const ariaSort: 'ascending' | 'descending' | 'none' | undefined = mappedSortKey
      ? isSorted
        ? sortDir === 'asc'
          ? 'ascending'
          : 'descending'
        : 'none'
      : undefined;

    return (
      <th
        key={col.id}
        scope="col"
        rowSpan={rowSpan}
        aria-sort={ariaSort}
        title={meta.tooltip}
        className={`py-2.5 px-3 whitespace-nowrap text-[12px] font-semibold text-slate-600 dark:text-slate-300 bg-[#F5F7FB] dark:bg-slate-800/90 border-b border-[#E2E8F0] dark:border-slate-800 ${
          isCentered ? 'text-center' : isRight ? 'text-right' : 'text-left'
        } ${
          isStickyStatusHeader
            ? 'sticky left-10 z-30 shadow-[6px_0_10px_-8px_rgba(15,23,42,0.18)]'
            : ''
        } ${
          isStickyActionsHeader
            ? 'sticky right-0 z-30 border-l border-[#E2E8F0] dark:border-slate-700/70 shadow-[-8px_0_12px_-10px_rgba(15,23,42,0.18)]'
            : ''
        }`}
      >
        {mappedSortKey ? (
          <button
            type="button"
            onClick={() => handleSortToggle(mappedSortKey)}
            className={`inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-white transition-colors cursor-pointer ${
              isSorted ? 'text-[#0358A1] dark:text-sky-400' : ''
            }`}
          >
            <span>{meta.label}</span>
            {isSorted ? (
              sortDir === 'asc' ? (
                <ArrowUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )
            ) : (
              <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" aria-hidden="true" />
            )}
          </button>
        ) : (
          <span>{meta.label}</span>
        )}
      </th>
    );
  };

  const isSecondaryStatusActive = SECONDARY_STATUS_FILTERS.some(
    (item) => item.id === expStatusFilter
  );

  return (
    <div className={`w-full space-y-4 ${selectedKeys.length > 0 ? 'pb-24' : ''}`}>
      {/* Page Title & Right Actions */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[22px] sm:text-[24px] leading-tight font-semibold tracking-tight text-[#0F172A] dark:text-slate-100">
              Экспертизы ПБ
            </h1>
            <span
              aria-live="polite"
              className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700"
            >
              {sortedRows.length} {formatExpertisePlural(sortedRows.length)}
            </span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1">
            Единый реестр экспертиз промышленной безопасности и записей ЗЭПБ
            {lastImportSummary && (
              <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
                {' '}
                · Импорт от {lastImportSummary.dateLabel} (+{lastImportSummary.added}
                {lastImportSummary.updated > 0 ? `, обновлено ${lastImportSummary.updated}` : ''})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Export Dropdown */}
          <div className="relative">
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              aria-expanded={isExportMenuOpen}
              aria-haspopup="menu"
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
              trailingIcon={<ChevronDown className="w-3.5 h-3.5 opacity-70" />}
            >
              Экспорт
            </PearlButton>

            {isExportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setIsExportMenuOpen(false)}
                />
                <div
                  role="menu"
                  aria-label="Экспорт реестра"
                  className="absolute right-0 mt-1.5 w-64 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30"
                >
                  {selectedRows.length > 0 && (
                    <>
                      <div className="px-3.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Выбранные ({selectedRows.length})
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          handleBulkExport('xlsx');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          Excel (.xlsx) —{' '}
                          <strong className="tabular-nums">{selectedRows.length}</strong>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          handleBulkExport('csv');
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                        <span>
                          CSV (.csv) —{' '}
                          <strong className="tabular-nums">{selectedRows.length}</strong>
                        </span>
                      </button>
                      <div className="my-1 border-t border-[#E2E8F0] dark:border-slate-800" />
                    </>
                  )}

                  <div className="px-3.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {hasActiveFilters
                      ? `Отфильтрованные (${sortedRows.length})`
                      : `Весь реестр (${sortedRows.length})`}
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportAll('xlsx')}
                    className="w-full px-3.5 py-2 text-left text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      Excel (.xlsx) —{' '}
                      <strong className="tabular-nums">{sortedRows.length}</strong>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExportAll('csv')}
                    className="w-full px-3.5 py-2 text-left text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                    <span>
                      CSV (.csv) —{' '}
                      <strong className="tabular-nums">{sortedRows.length}</strong>
                    </span>
                  </button>

                  <div className="my-1 border-t border-[#E2E8F0] dark:border-slate-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      setExportModalConfig({
                        open: true,
                        initialScope: selectedRows.length > 0 ? 'selected' : 'filtered',
                        initialFormat: 'xlsx',
                      });
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>Параметры экспорта...</span>
                  </button>
                </div>
              </>
            )}
          </div>

          {canEdit && (
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsSmartImportOpen(true)}
              icon={<Upload className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />}
            >
              Импорт из реестра
            </PearlButton>
          )}

          {canEdit && (
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => setIsNewExpertiseOpen(true)}
              icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
            >
              Новая экспертиза
            </PearlButton>
          )}
        </div>
      </div>

      {/* Compact Seasonal Workload Strip (collapsed by default) */}
      <ExpertiseMonthlyWorkloadChart rows={rows} defaultCollapsed={true} />

      {/* Main Unified Workspace Card */}
      <div className="bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-xl shadow-[var(--shadow-card)] overflow-hidden">
        {/* Level 1: Underlined Source Tabs */}
        <div className="px-4 sm:px-5 border-b border-[#E2E8F0] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6 overflow-x-auto" role="tablist" aria-label="Источник экспертиз">
            {(
              [
                { id: 'all', label: 'Все', count: counts.total },
                { id: 'own', label: 'Свои', count: counts.own },
                { id: 'imported', label: 'Импортированные', count: counts.imported },
              ] as const
            ).map((tab) => {
              const isActive = sourceFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSourceChange(tab.id)}
                  className={`py-3 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-2 ${
                    isActive
                      ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
                      isActive
                        ? 'bg-blue-50 text-[#0358A1] dark:bg-sky-500/15 dark:text-sky-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 py-2 tabular-nums hidden sm:block">
            {sortedRows.length > 0
              ? `Показано ${rangeStart}–${rangeEnd} из ${sortedRows.length}`
              : 'Записей: 0'}
          </div>
        </div>

        {/* Level 2: 5 Interactive KPI Status Tiles (Desktop) + Select (Mobile) */}
        <div className="p-4 border-b border-[#E2E8F0] dark:border-slate-800 space-y-3.5 bg-[#F5F7FB]/40 dark:bg-slate-900/40">
          <div
            className="hidden md:grid grid-cols-5 gap-2.5"
            role="group"
            aria-label="Фильтр по статусу экспертизы"
          >
            {PRIMARY_STATUS_TILES.map((tile) => {
              const count = statusCounts[tile.id];
              const isSelected = expStatusFilter === tile.id;
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() =>
                    handleStatusChange(isSelected && tile.id !== 'all' ? 'all' : tile.id)
                  }
                  aria-pressed={isSelected}
                  className={`text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? tile.activeClass
                      : 'bg-white dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${tile.dotClass}`}
                    />
                    <span className="truncate">{tile.label}</span>
                  </div>
                  <div className="mt-1 text-[22px] leading-tight font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                    {count}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mobile Status Filter Select */}
          <div className="md:hidden">
            <select
              aria-label="Фильтр по статусу экспертизы"
              value={expStatusFilter}
              onChange={(e) =>
                handleStatusChange(e.target.value as ExpertiseUnifiedStatusFilter)
              }
              className="w-full h-11 px-3 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl text-sm font-medium text-[#0F172A] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
            >
              <option value="all">Все статусы ({statusCounts.all})</option>
              <option value="in_progress">На оформлении ({statusCounts.in_progress})</option>
              <option value="approved">Оформлено ({statusCounts.approved})</option>
              <option value="registered">В реестре ({statusCounts.registered})</option>
              <option value="expired">Просрочено ({statusCounts.expired})</option>
              <option value="rejected">Отклонено ({statusCounts.rejected})</option>
              <option value="excluded">Исключено ({statusCounts.excluded})</option>
            </select>
          </div>

          {/* Search & Table Utility Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {/* Dedicated In-Page Search */}
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Поиск по №, организации, объекту..."
                  aria-label="Поиск в таблице экспертиз"
                  className="w-full h-9 pl-9 pr-10 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-[13px] text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    aria-label="Очистить поиск в таблице"
                    className="absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Rare Statuses "Ещё" Popover (desktop) */}
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setIsMoreStatusesOpen((prev) => !prev)}
                  aria-expanded={isMoreStatusesOpen}
                  aria-haspopup="menu"
                  className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isSecondaryStatusActive
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-700 dark:border-slate-600'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>
                    {isSecondaryStatusActive
                      ? SECONDARY_STATUS_FILTERS.find((s) => s.id === expStatusFilter)?.label
                      : 'Ещё'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>

                {isMoreStatusesOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setIsMoreStatusesOpen(false)}
                    />
                    <div
                      role="menu"
                      aria-label="Дополнительные статусы"
                      className="absolute left-0 mt-1.5 w-52 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30"
                    >
                      {SECONDARY_STATUS_FILTERS.map((item) => {
                        const count = statusCounts[item.id];
                        const isSelected = expStatusFilter === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isSelected}
                            onClick={() => {
                              handleStatusChange(isSelected ? 'all' : item.id);
                              setIsMoreStatusesOpen(false);
                            }}
                            className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer ${
                              isSelected
                                ? 'font-semibold text-[#0358A1] dark:text-sky-400 bg-blue-50/50 dark:bg-sky-950/30'
                                : 'text-[#0F172A] dark:text-slate-200'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${item.dotClass}`} />
                              <span>{item.label}</span>
                            </span>
                            <span className="tabular-nums text-slate-500 dark:text-slate-400">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetTableFilters}
                  className="h-9 px-2.5 text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  Сбросить фильтры
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {sortKey !== 'urgency' && (
                <button
                  type="button"
                  onClick={() => {
                    setSortKey('urgency');
                    setSortDir('asc');
                    setPage(1);
                  }}
                  title="Вернуть сортировку по срочности сроков"
                  className="hidden sm:inline-flex items-center gap-1 h-9 px-2.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-[#E2E8F0] dark:hover:border-slate-700 cursor-pointer"
                >
                  По срочности
                </button>
              )}

              <button
                type="button"
                onClick={toggleDensity}
                aria-pressed={isCompact}
                title={isCompact ? 'Обычная плотность строк' : 'Компактный режим таблицы'}
                className={`hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  isCompact
                    ? 'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Rows3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Компактно</span>
              </button>

              {canEdit && counts.imported > 0 && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const scopeRecords =
                      sourceFilter === 'imported'
                        ? filteredRows
                            .map((r) => r.primaryRegistryRecord)
                            .filter((r): r is ZepbRegistryRecord => Boolean(r))
                        : zepbRegistry;
                    setOrgSyncRecords(scopeRecords);
                  }}
                  icon={<UserPlus className="w-3.5 h-3.5 text-[#0E7354] dark:text-emerald-400" />}
                  title="Проверить и добавить организации из импортированных ЗЭПБ"
                >
                  В базу организаций
                </PearlButton>
              )}

              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => setIsCrmColumnsOpen(true)}
                icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />}
                title="Настроить порядок и видимость столбцов"
              >
                Столбцы
              </PearlButton>
            </div>
          </div>
        </div>

        {/* Content Body */}
        {visibleColumns.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-300">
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
          <div className="p-10 text-center space-y-3">
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-200">
              Экспертиз пока нет
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Создайте новую карточку экспертизы ПБ вручную или импортируйте выписку из реестра ЗЭПБ Ростехнадзора.
            </p>
            {canEdit && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <PearlButton
                  variant="primary"
                  size="sm"
                  onClick={() => setIsNewExpertiseOpen(true)}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Создать экспертизу
                </PearlButton>
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsSmartImportOpen(true)}
                  icon={<Upload className="w-3.5 h-3.5" />}
                >
                  Импортировать из реестра
                </PearlButton>
              </div>
            )}
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <div className="text-sm font-medium text-[#0F172A] dark:text-slate-200">
              Ничего не найдено
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              По заданным условиям поиска и фильтрации записей нет.
            </p>
            {hasActiveFilters && (
              <PearlButton variant="secondary" size="sm" onClick={resetTableFilters}>
                Сбросить фильтры
              </PearlButton>
            )}
          </div>
        ) : (
          <div>
            {/* Desktop Table */}
            <div className="hidden md:block">
              <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
                <table className="w-full text-left text-[13px] border-collapse">
                  <thead className="bg-[#F5F7FB] dark:bg-slate-800/90">
                    <tr>
                      <th
                        scope="col"
                        rowSpan={hasGroupedHeader ? 2 : undefined}
                        className="w-10 py-2.5 pl-3.5 pr-1.5 sticky left-0 z-30 bg-[#F5F7FB] dark:bg-slate-800/95 border-b border-[#E2E8F0] dark:border-slate-800"
                      >
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allFilteredSelected}
                          onChange={handleToggleSelectAllRows}
                          aria-label="Выбрать все экспертизы в таблице"
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] cursor-pointer align-middle"
                        />
                      </th>

                      {headerSegments.map((segment, segIdx) =>
                        segment.type === 'group' && segment.cols ? (
                          <th
                            key={`group-${segIdx}`}
                            scope="colgroup"
                            colSpan={segment.cols.length}
                            className="py-1.5 px-3 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 border-b border-l border-[#E2E8F0] dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800"
                          >
                            {segment.groupTitle}
                          </th>
                        ) : segment.col ? (
                          renderColumnHeaderCell(
                            segment.col,
                            hasGroupedHeader ? 2 : undefined
                          )
                        ) : null
                      )}
                    </tr>

                    {hasGroupedHeader && (
                      <tr>
                        {headerSegments
                          .filter((seg) => seg.type === 'group' && seg.cols)
                          .flatMap((seg) => seg.cols!)
                          .map((col) => renderColumnHeaderCell(col))}
                      </tr>
                    )}
                  </thead>

                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800/80">
                    {paginatedRows.map((row) => {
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

                      const stickyBg = isRowSelected
                        ? 'bg-blue-50/95 dark:bg-sky-950/85'
                        : isOverdue
                        ? 'bg-red-50/60 dark:bg-red-950/35'
                        : 'bg-white dark:bg-slate-900 group-hover/row:bg-slate-50 dark:group-hover/row:bg-slate-800/75';

                      return (
                        <tr
                          key={row.key}
                          tabIndex={0}
                          onClick={(e) => {
                            if (isInteractiveTableTarget(e.target)) return;
                            setActiveCardKey(row.key);
                          }}
                          onDoubleClick={(e) => {
                            if (isInteractiveTableTarget(e.target)) return;
                            setActiveCardKey(row.key);
                          }}
                          onKeyDown={(e) => {
                            if (isInteractiveTableTarget(e.target)) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveCardKey(row.key);
                            }
                          }}
                          title="Нажмите, чтобы открыть карточку экспертизы"
                          className={`group/row transition-colors align-middle cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0358A1] ${
                            isRowSelected
                              ? 'bg-blue-50/70 dark:bg-sky-950/35 hover:bg-blue-50 dark:hover:bg-sky-950/45'
                              : isOverdue
                              ? 'bg-red-50/35 dark:bg-red-950/15 hover:bg-red-50/60 dark:hover:bg-red-950/25'
                              : 'bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td
                            className={`w-10 ${rowPadding} pl-3.5 pr-1.5 sticky left-0 z-10 ${stickyBg}`}
                            onClick={(e) => e.stopPropagation()}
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
                              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] cursor-pointer align-middle"
                            />
                          </td>

                          {visibleColumns.map((col) =>
                            renderCell(row, col.id, isRowSelected, isOverdue)
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScrollArea>
            </div>

            {/* Mobile Card List (< 768px) */}
            <div className="md:hidden divide-y divide-[#E2E8F0] dark:divide-slate-800">
              {paginatedRows.map((row) => {
                const isRowSelected = selectedKeySet.has(row.key);
                const statusToken = EXPERTISE_STATUS_TOKENS[row.status.tone];
                const StatusIcon = statusToken.Icon;
                const relativeDeadline = formatDeadlineRelativeCaption(
                  row.fields.termUntil,
                  row.status.tone
                );

                return (
                  <div
                    key={row.key}
                    className={`p-4 space-y-2.5 transition-colors ${
                      isRowSelected
                        ? 'bg-blue-50/60 dark:bg-sky-950/30'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveCardKey(row.key)}
                        className="flex-1 min-w-0 text-left space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-0.5 rounded-full font-medium ${statusToken.badgeClass}`}
                          >
                            <StatusIcon className="w-3 h-3 shrink-0" />
                            <span>{row.status.label}</span>
                          </span>
                          <span className="font-mono font-semibold text-xs text-[#0F172A] dark:text-slate-100 tabular-nums">
                            {row.fields.conclusionNumber || row.fields.regNumber || 'б/н'}
                          </span>
                          {row.expertise && (
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                              {getExpertiseTypeLabel(row.expertise.type)}
                            </span>
                          )}
                        </div>

                        <div className="text-sm font-semibold text-[#0F172A] dark:text-slate-100 line-clamp-2">
                          {row.fields.applicantName || 'Заявитель не указан'}
                        </div>

                        {row.fields.expertiseObject && (
                          <div className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                            {row.fields.expertiseObject}
                          </div>
                        )}
                      </button>

                      <label className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] -mr-2 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => handleToggleSelectRow(row.key)}
                          aria-label="Выбрать запись"
                          className="w-5 h-5 rounded border-slate-300 dark:border-slate-600 text-[#0358A1]"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <div className="space-y-0.5">
                        {row.fields.regNumber && (
                          <div className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            РТН: {row.fields.regNumber}
                          </div>
                        )}
                        {row.fields.termUntil && (
                          <div className="flex items-center gap-1.5 tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              до {formatZepbDate(row.fields.termUntil)}
                            </span>
                            {relativeDeadline && (
                              <span
                                className={`font-medium ${
                                  relativeDeadline.tone === 'red'
                                    ? 'text-red-600 dark:text-red-400'
                                    : relativeDeadline.tone === 'amber'
                                    ? 'text-amber-700 dark:text-amber-300'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                ({relativeDeadline.label})
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {row.expertise && (
                          <button
                            type="button"
                            onClick={() =>
                              setEmailModalState({ isOpen: true, expertise: row.expertise ?? null })
                            }
                            aria-label="Подготовить письмо клиенту"
                            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-[#0358A1] dark:text-sky-400 bg-white dark:bg-slate-800 cursor-pointer"
                          >
                            <Mail className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveCardKey(row.key)}
                          className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-xl border border-[#E2E8F0] dark:border-slate-700 text-xs font-semibold text-[#0F172A] dark:text-slate-100 bg-[#F5F7FB] dark:bg-slate-800 cursor-pointer"
                        >
                          Открыть
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 border-t border-[#E2E8F0] dark:border-slate-800 bg-[#F5F7FB]/50 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="tabular-nums">
                  {rangeStart}–{rangeEnd} из {sortedRows.length}
                </span>
                <label className="inline-flex items-center gap-1.5">
                  <span>Строк:</span>
                  <select
                    aria-label="Количество строк на странице"
                    value={pageSize}
                    onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                    className="h-8 px-2 rounded-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 cursor-pointer"
                  >
                    {VALID_PAGE_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Предыдущая страница"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 tabular-nums font-medium text-[#0F172A] dark:text-slate-200">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Следующая страница"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {selectedKeys.length > 0 && (
        <ExpertiseBulkActionBar
          selectedCount={selectedKeys.length}
          totalFilteredCount={sortedRows.length}
          ownExpertiseCount={partitionedSelection.ownExpertises.length}
          importedRecordCount={partitionedSelection.importedRecordIds.length}
          isReadOnly={!canEdit}
          onExportSelected={handleBulkExport}
          onOpenExportModal={() =>
            setExportModalConfig({
              open: true,
              initialScope: 'selected',
              initialFormat: 'xlsx',
            })
          }
          onChangeStatus={handleBulkStatusChange}
          onComposeEmail={handleOpenBulkEmail}
          onSyncOrganizations={() => {
            const recs = selectedRows
              .map((r) => r.primaryRegistryRecord)
              .filter((r): r is ZepbRegistryRecord => Boolean(r));
            if (recs.length > 0) setOrgSyncRecords(recs);
          }}
          onDeleteSelected={() => setIsBulkDeleteOpen(true)}
          onSelectAllFiltered={handleSelectAllFiltered}
          onClearSelection={handleClearSelection}
        />
      )}

      <ExpertiseExportModal
        isOpen={exportModalConfig.open}
        onClose={() =>
          setExportModalConfig((prev) => ({ ...prev, open: false }))
        }
        initialScope={exportModalConfig.initialScope}
        initialFormat={exportModalConfig.initialFormat}
        filteredCount={sortedRows.length}
        selectedCount={selectedRows.length}
        totalCount={rows.length}
        ownCount={rows.filter((r) => r.source === 'own').length}
        importedCount={rows.filter((r) => r.source === 'imported').length}
        filterSummary={exportFilterSummary}
        onConfirmExport={runExpertisesExport}
      />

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
        bulkTargets={emailModalState.bulkTargets}
        onClose={() =>
          setEmailModalState({ isOpen: false, expertise: null, bulkTargets: null })
        }
      />

      <ZepbOrgSyncModal
        isOpen={Boolean(orgSyncRecords)}
        records={orgSyncRecords || []}
        onClose={() => setOrgSyncRecords(null)}
        onOpenOrganization={openOrganization}
      />

      <ExpertiseCardModal
        isOpen={isNewExpertiseOpen || Boolean(activeCardRow)}
        mode={activeCardRow ? 'card' : 'create'}
        row={activeCardRow}
        hasPrev={activeRowIndex > 0}
        hasNext={activeRowIndex >= 0 && activeRowIndex < sortedRows.length - 1}
        positionLabel={
          activeRowIndex >= 0 ? `${activeRowIndex + 1} / ${sortedRows.length}` : undefined
        }
        onNavigatePrev={() => {
          if (activeRowIndex > 0) {
            setActiveCardKey(sortedRows[activeRowIndex - 1].key);
          }
        }}
        onNavigateNext={() => {
          if (activeRowIndex >= 0 && activeRowIndex < sortedRows.length - 1) {
            setActiveCardKey(sortedRows[activeRowIndex + 1].key);
          }
        }}
        onClose={() => {
          setIsNewExpertiseOpen(false);
          setActiveCardKey(null);
        }}
        onCreated={(created, { keepOpen }) => {
          setIsNewExpertiseOpen(false);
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
        onAddOrgFromRecord={(rec) => setOrgSyncRecords([rec])}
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
            className="bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  {previewFile.fileName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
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
            <div className="p-4 overflow-auto flex-1 flex items-center justify-center bg-[#F5F7FB] dark:bg-slate-950">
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
        message={`Запись «${recordToDelete?.regNumber || ''}» будет удалена из импортированного реестра.`}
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
        message={`Заключение «${expertiseToDelete?.name || ''}» будет удалено из реестра.`}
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
            return `Вы действительно хотите удалить выбранные экспертизы CRM (${expCount} шт.) и импортированные записи реестра ЗЭПБ (${zepbCount} шт.)?`;
          }
          if (expCount > 0) {
            return `Вы действительно хотите удалить выбранные экспертизы CRM (${expCount} шт.)?`;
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
