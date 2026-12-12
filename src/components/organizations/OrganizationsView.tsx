import React, { useState, useMemo, useEffect } from 'react';
import { TableScrollArea } from '@/components/ui/table-scroll-area';
import { useApp, OrgDetailSubTab } from '../../context/AppContext';
import {
  Organization,
  HazardObject,
  DocumentItem,
  Expertise,
  HazardClass,
  OrgType,
  OrgContact,
  ORG_CONTACT_TYPE_LABELS,
  AuditLog,
  getOrgType,
  ORG_TYPE_SHORT_LABELS,
} from '../../types';
import {
  exportOrganizations,
  OrgExportFormat,
  OrgExportScope,
  OrgExportColumnsMode,
} from '../../lib/export-organizations';
import { computeOrgDeleteImpact } from '../../lib/org-hub';
import {
  getOrgSearchRank,
  matchesOrgSearch,
  normalizeOrgSearchText as normalizeSearchText,
} from '../../lib/org-search';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { DashboardView } from '../dashboard/DashboardView';
import {
  ExpertiseEmailModal,
  type ExpertiseBulkEmailTarget,
} from '../expertises/ExpertiseEmailModal';
import { OrganizationDialog } from './OrganizationDialog';
import { OrganizationDetailModal } from './OrganizationDetailModal';
import { OrgQuickPreviewDrawer } from './OrgQuickPreviewDrawer';
import { OrgExportModal } from './OrgExportModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { FloatingBulkActionBar } from '../common/FloatingBulkActionBar';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Building2,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Plus,
  FileSpreadsheet,
  FileText,
  Download,
  Phone,
  Mail,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Edit2,
  Trash2,
  ArrowUpDown,
  SlidersHorizontal,
  Archive,
  ArchiveRestore,
  X,
  Filter,
  MoreHorizontal,
  Bookmark,
  ExternalLink,
  Check,
  ShieldAlert,
  FileCheck2,
  LayoutGrid,
  Table as TableIcon,
  MapPin,
  Users,
  History,
  Landmark,
  CheckSquare,
  FileSignature,
  Search,
} from 'lucide-react';

type QuickView = 'all' | 'attention' | 'archived';
type DocStatusKind = 'ok' | 'expiring' | 'expired';
type PresenceFilter = 'all' | 'yes' | 'no';

interface OrgFiltersState {
  quickView: QuickView;
  orgType: 'all' | OrgType;
  docStatus: 'all' | DocStatusKind;
  hasOpo: PresenceFilter;
  hazardClass: 'all' | HazardClass;
  hasExp: PresenceFilter;
  sortBy: 'name' | 'date' | 'opos' | 'status';
  sortOrder: 'asc' | 'desc';
}

interface SavedOrgView {
  id: string;
  name: string;
  builtIn?: boolean;
  filters: Partial<OrgFiltersState>;
  search?: string;
}

const SAVED_VIEWS_STORAGE_KEY = 'pb_org_saved_views_v1';
const ORG_COLUMN_PREFS_STORAGE_KEY = 'pb_org_table_columns_v1';
const ORG_DENSITY_STORAGE_KEY = 'pb_orgs_table_density_v1';

export interface OrgTableColumnPrefs {
  inn: boolean;
  contacts: boolean;
  opo: boolean;
  expertises: boolean;
  docStatus: boolean;
}

const DEFAULT_COLUMN_PREFS: OrgTableColumnPrefs = {
  inn: true,
  contacts: true,
  opo: true,
  expertises: true,
  docStatus: true,
};

const COLUMN_PREF_OPTIONS: { key: keyof OrgTableColumnPrefs; label: string }[] = [
  { key: 'inn', label: 'ИНН' },
  { key: 'contacts', label: 'Контакты' },
  { key: 'opo', label: 'ОПО' },
  { key: 'expertises', label: 'Экспертизы' },
  { key: 'docStatus', label: 'Статус документов' },
];

const BUILTIN_SAVED_VIEWS: SavedOrgView[] = [
  {
    id: 'preset-class-1',
    name: 'Организации с ОПО I класса',
    builtIn: true,
    filters: { quickView: 'all', hazardClass: 'I', hasOpo: 'yes' },
  },
  {
    id: 'preset-expiring',
    name: 'Истекают документы',
    builtIn: true,
    filters: { quickView: 'all', docStatus: 'expiring' },
  },
  {
    id: 'preset-legal-epb',
    name: 'Юрлица с экспертизами ПБ',
    builtIn: true,
    filters: { quickView: 'all', orgType: 'legal_entity', hasExp: 'yes' },
  },
];

const DEFAULT_FILTERS: OrgFiltersState = {
  quickView: 'all',
  orgType: 'all',
  docStatus: 'all',
  hasOpo: 'all',
  hazardClass: 'all',
  hasExp: 'all',
  sortBy: 'date',
  sortOrder: 'desc',
};

const EXPIRING_SOON_DAYS = 60;

function pluralizeRu(count: number, one: string, few: string, many: string): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 19) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

interface OrgDocEvaluation {
  status: DocStatusKind;
  expiredCount: number;
  expiringCount: number;
  expiredItems: { label: string; endDate: string }[];
  expiringItems: { label: string; endDate: string }[];
}

function evaluateOrgDocStatus(
  orgDocs: DocumentItem[],
  orgExps: Expertise[],
  now: Date
): OrgDocEvaluation {
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const soonLimitMs = todayMs + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;

  const expiredItems: { label: string; endDate: string }[] = [];
  const expiringItems: { label: string; endDate: string }[] = [];

  for (const doc of orgDocs) {
    if (!doc.endDate) continue;
    const endMs = new Date(doc.endDate).getTime();
    if (Number.isNaN(endMs)) continue;
    if (endMs < todayMs) {
      expiredItems.push({ label: doc.docType || doc.fileName, endDate: doc.endDate });
    } else if (endMs <= soonLimitMs) {
      expiringItems.push({ label: doc.docType || doc.fileName, endDate: doc.endDate });
    }
  }

  for (const exp of orgExps) {
    if (!exp.endDate) continue;
    const endMs = new Date(exp.endDate).getTime();
    if (Number.isNaN(endMs)) continue;
    if (endMs < todayMs) {
      expiredItems.push({ label: exp.name, endDate: exp.endDate });
    } else if (endMs <= soonLimitMs) {
      expiringItems.push({ label: exp.name, endDate: exp.endDate });
    }
  }

  const status: DocStatusKind =
    expiredItems.length > 0 ? 'expired' : expiringItems.length > 0 ? 'expiring' : 'ok';

  return {
    status,
    expiredCount: expiredItems.length,
    expiringCount: expiringItems.length,
    expiredItems,
    expiringItems,
  };
}

const HAZARD_ORDER: Record<HazardClass, number> = { I: 1, II: 2, III: 3, IV: 4 };

export interface OrgMetaItem {
  opos: HazardObject[];
  docs: DocumentItem[];
  exps: Expertise[];
  docEval: OrgDocEvaluation;
  hazardClasses: HazardClass[];
  contacts?: OrgContact[];
  history?: AuditLog[];
}

export interface OrgBulkActionBarProps {
  selectedCount: number;
  totalFilteredCount?: number;
  isArchivedView?: boolean;
  hasActiveSelected?: boolean;
  hasArchivedSelected?: boolean;
  isReadOnly: boolean;
  onExportSelected?: (format?: OrgExportFormat) => void;
  onOpenExportModal?: () => void;
  onComposeEmail?: () => void;
  onArchiveSelected?: (archive: boolean) => void;
  onDeleteSelected?: () => void;
  onSelectAllFiltered?: () => void;
  onClearSelection?: () => void;
}

export const OrgBulkActionBar: React.FC<OrgBulkActionBarProps> = ({
  selectedCount,
  totalFilteredCount,
  isArchivedView = false,
  hasActiveSelected = true,
  hasArchivedSelected = false,
  isReadOnly,
  onExportSelected,
  onOpenExportModal,
  onComposeEmail,
  onArchiveSelected,
  onDeleteSelected,
  onSelectAllFiltered,
  onClearSelection,
}) => {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  if (selectedCount === 0) return null;

  const showArchiveAction =
    !isReadOnly && Boolean(onArchiveSelected) && (hasActiveSelected || !isArchivedView);
  const showRestoreAction =
    !isReadOnly && Boolean(onArchiveSelected) && (hasArchivedSelected || isArchivedView);

  return (
    <FloatingBulkActionBar
      selectedCount={selectedCount}
      totalFilteredCount={totalFilteredCount}
      ariaLabel="Массовые действия с выбранными организациями"
      onSelectAllFiltered={onSelectAllFiltered}
      onClearSelection={onClearSelection}
    >
      {/* Export dropdown (opens upward) */}
      {(onExportSelected || onOpenExportModal) && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsExportMenuOpen((prev) => !prev)}
            aria-expanded={isExportMenuOpen}
            aria-haspopup="menu"
            className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40"
          >
            <Download className="w-3.5 h-3.5 text-[#0E7354] dark:text-emerald-400 shrink-0" aria-hidden />
            <span>Экспорт</span>
            <ChevronUp
              className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                isExportMenuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden
            />
          </button>

          {isExportMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setIsExportMenuOpen(false)} />
              <div
                role="menu"
                aria-label="Формат экспорта выбранных организаций"
                className="absolute bottom-full left-0 mb-2 w-64 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded-xl shadow-xl py-1.5 z-30 text-left"
              >
                {onExportSelected && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        onExportSelected('xlsx');
                      }}
                      className="w-full px-3.5 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" aria-hidden />
                      <span>Excel (.xlsx) — {selectedCount}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        onExportSelected('csv');
                      }}
                      className="w-full px-3.5 py-2 text-xs text-[#0F172A] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
                      <span>CSV (.csv) — {selectedCount}</span>
                    </button>
                  </>
                )}

                {onOpenExportModal && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsExportMenuOpen(false);
                      onOpenExportModal();
                    }}
                    className="w-full px-3.5 py-2 text-xs text-[#0358A1] dark:text-sky-400 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer border-t border-[#E2E8F0] dark:border-slate-800 mt-1 pt-2"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" aria-hidden />
                    <span>Настроить столбцы экспорта...</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Compose email */}
      {onComposeEmail && (
        <button
          type="button"
          onClick={onComposeEmail}
          className="h-10 px-3.5 rounded-xl bg-[#0358A1] hover:bg-[#024785] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/50"
        >
          <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>{selectedCount > 1 ? 'Отправить письма' : 'Отправить письмо'}</span>
        </button>
      )}

      {/* Archive / Restore */}
      {showArchiveAction && !isArchivedView && (
        <button
          type="button"
          onClick={() => onArchiveSelected?.(true)}
          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Archive className="w-3.5 h-3.5 text-[#965510] dark:text-amber-400 shrink-0" aria-hidden />
          <span>В архив</span>
        </button>
      )}

      {showRestoreAction && (isArchivedView || hasArchivedSelected) && (
        <button
          type="button"
          onClick={() => onArchiveSelected?.(false)}
          className="h-10 px-3 rounded-xl bg-white dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" aria-hidden />
          <span>Восстановить</span>
        </button>
      )}

      {/* Delete selected */}
      {!isReadOnly && onDeleteSelected && (
        <button
          type="button"
          onClick={onDeleteSelected}
          className="h-10 px-3.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900/70 text-xs font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden />
          <span>Удалить</span>
        </button>
      )}
    </FloatingBulkActionBar>
  );
};

export interface OrganizationsTableProps {
  organizations: Organization[];
  orgMetaMap: Map<string, OrgMetaItem>;
  visibleColumns: { id: string; label: string }[];
  columnPrefs?: OrgTableColumnPrefs;
  density?: 'normal' | 'compact';
  activePreviewOrgId?: string | null;
  selectedIds: string[];
  expandedIds: string[];
  allPageSelected: boolean;
  isReadOnly: boolean;
  sortBy: OrgFiltersState['sortBy'];
  openMenuOrgId: string | null;
  totalFilteredCount?: number;
  isArchivedView?: boolean;
  onToggleSelectAllPage: () => void;
  onToggleSelectOne: (id: string, e?: React.SyntheticEvent) => void;
  onToggleExpandRow: (id: string, e: React.MouseEvent) => void;
  onSortColumn: (key: OrgFiltersState['sortBy']) => void;
  onPreviewOrg?: (orgId: string) => void;
  onOpenOrgDetail: (orgId: string, subTab?: OrgDetailSubTab) => void;
  onToggleMenu: (orgId: string | null) => void;
  onStartEdit: (org: Organization, e?: React.MouseEvent) => void;
  onStartDelete: (org: Organization, e?: React.MouseEvent) => void;
  onToggleArchive: (orgId: string, archive: boolean) => void;
  onComposeEmail: (orgId: string) => void;
  onBulkExport?: (format?: OrgExportFormat) => void;
  onOpenExportModal?: () => void;
  onBulkArchive?: (archive: boolean) => void;
  onBulkDelete?: () => void;
  onSelectAllFiltered?: () => void;
  onClearSelection?: () => void;
}

export const OrganizationsTable: React.FC<OrganizationsTableProps> = ({
  organizations,
  orgMetaMap,
  visibleColumns,
  columnPrefs = DEFAULT_COLUMN_PREFS,
  density = 'normal',
  activePreviewOrgId = null,
  selectedIds,
  expandedIds,
  allPageSelected,
  isReadOnly,
  sortBy,
  openMenuOrgId,
  totalFilteredCount,
  isArchivedView = false,
  onToggleSelectAllPage,
  onToggleSelectOne,
  onToggleExpandRow,
  onSortColumn,
  onPreviewOrg,
  onOpenOrgDetail,
  onToggleMenu,
  onStartEdit,
  onStartDelete,
  onToggleArchive,
  onComposeEmail,
  onBulkExport,
  onOpenExportModal,
  onBulkArchive,
  onBulkDelete,
  onSelectAllFiltered,
  onClearSelection,
}) => {
  const cellPadY = density === 'compact' ? 'py-1.5' : 'py-2';
  const effectiveColumns = useMemo(() => {
    const result: { id: string; label: string }[] = [];
    for (const col of visibleColumns) {
      if (col.id === 'contacts' && !columnPrefs.contacts) continue;
      if (col.id === 'opo' && !columnPrefs.opo) continue;
      if (col.id === 'expertises' && !columnPrefs.expertises) continue;
      if (col.id === 'docStatus' && !columnPrefs.docStatus) continue;

      if (col.id === 'org') {
        result.push({ id: 'org', label: 'Организация' });
        if (columnPrefs.inn) {
          result.push({ id: 'inn', label: 'ИНН / КПП' });
        }
      } else {
        result.push(col);
      }
    }
    return result;
  }, [visibleColumns, columnPrefs]);

  const COLUMN_PRIORITY_CLASS: Record<string, string> = {
    inn: 'hidden sm:table-cell',
    opo: 'hidden lg:table-cell',
    expertises: 'hidden xl:table-cell',
    contacts: 'hidden 2xl:table-cell',
  };

  const ACTIONS_STICKY_CLASS =
    'sticky right-0 z-20 bg-inherit border-l border-[#DFE6ED]/70 dark:border-slate-700/70 shadow-[-8px_0_12px_-10px_rgba(21,50,75,0.35)]';

  const colSpanCount = effectiveColumns.length + 2;
  const hasContactsColumn = effectiveColumns.some((c) => c.id === 'contacts');
  const somePageSelected =
    !allPageSelected && organizations.some((o) => selectedIds.includes(o.id));

  return (
    <div>

      <TableScrollArea
        className="overflow-auto max-h-[calc(100vh-295px)] min-h-[300px]"
        title="Таблица прокручивается по горизонтали и вертикали"
      >
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#F5F7FA] dark:bg-slate-800/95 backdrop-blur-xs shadow-[inset_0_-1px_0_#DFE6ED] dark:shadow-[inset_0_-1px_0_#1e293b] text-[11.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
            <tr>
              <th className="w-9 py-2.5 pl-3.5 pr-1">
                <input
                  type="checkbox"
                  ref={(el) => {
                    if (el) el.indeterminate = somePageSelected;
                  }}
                  checked={allPageSelected}
                  onChange={onToggleSelectAllPage}
                  aria-label="Выбрать все организации на странице"
                  className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1] cursor-pointer"
                />
              </th>
              <th className="w-7 py-2.5 px-1 border-r border-[#DFE6ED]/60 dark:border-slate-700/60" aria-label="Развернуть строку" />
            {effectiveColumns.map((col, idx) => {
              const sortableKey: OrgFiltersState['sortBy'] | null =
                col.id === 'org'
                  ? 'name'
                  : col.id === 'opo'
                  ? 'opos'
                  : col.id === 'docStatus'
                  ? 'status'
                  : null;
              const isSorted = sortableKey !== null && sortBy === sortableKey;
              const isLast = idx === effectiveColumns.length - 1;
              return (
                <th
                  key={col.id}
                  title={col.id === 'expertises' ? 'Свои экспертизы CRM без импортированных записей ЗЭПБ' : undefined}
                  className={`py-2.5 px-3.5 whitespace-nowrap ${
                    COLUMN_PRIORITY_CLASS[col.id] || ''
                  } ${
                    !isLast ? 'border-r border-[#DFE6ED]/50 dark:border-slate-700/50' : ''
                  } ${
                    col.id === 'actions'
                      ? `text-right sticky right-0 z-30 bg-[#F5F7FA] dark:bg-slate-800/95 border-l border-[#DFE6ED]/70 dark:border-slate-700/70 shadow-[-8px_0_12px_-10px_rgba(21,50,75,0.35)]`
                      : ''
                  }`}
                >
                  {sortableKey ? (
                    <button
                      type="button"
                      onClick={() => onSortColumn(sortableKey)}
                      className={`inline-flex items-center gap-1 hover:text-[#15324B] dark:hover:text-slate-200 transition-colors cursor-pointer ${
                        isSorted ? 'text-[#0358A1] dark:text-sky-400 font-semibold' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-70" />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              );
            })}
          </tr>
        </thead>

        <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
          {organizations.map((org) => {
            const meta = orgMetaMap.get(org.id);
            const orgOpos = meta?.opos || [];
            const orgExps = meta?.exps || [];
            const orgContactsList = meta?.contacts || [];
            const orgHistoryList = meta?.history || [];
            const docEval = meta?.docEval || {
              status: 'ok' as DocStatusKind,
              expiredCount: 0,
              expiringCount: 0,
              expiredItems: [],
              expiringItems: [],
            };
            const hazardClasses = meta?.hazardClasses || [];
            const isExpanded = expandedIds.includes(org.id);
            const isSelected = selectedIds.includes(org.id);

            const renderCell = (colId: string, isLast: boolean) => {
              const zoneBorder = !isLast
                ? 'border-r border-[#DFE6ED]/40 dark:border-slate-800/60'
                : '';

              switch (colId) {
                case 'org': {
                  const secondaryOrgLine =
                    (org.shortName && org.shortName !== org.name ? org.shortName : '') ||
                    org.legalAddress ||
                    org.address ||
                    org.contactPerson ||
                    '';
                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle min-w-[240px] max-w-[360px] ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          title={org.name}
                          className="text-[13.5px] font-semibold text-[#15324B] dark:text-slate-100 group-hover/row:text-[#0358A1] dark:group-hover/row:text-sky-400 transition-colors truncate max-w-[260px]"
                        >
                          {org.name}
                        </span>
                        <span className="text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300 shrink-0">
                          {ORG_TYPE_SHORT_LABELS[getOrgType(org)]}
                        </span>
                        {org.archived && (
                          <span className="text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-[#965510] dark:text-amber-300 shrink-0">
                            Архив
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] text-[#345064] dark:text-slate-400 mt-0.5 flex items-center gap-1.5 truncate">
                        {secondaryOrgLine ? (
                          <span title={secondaryOrgLine} className="truncate">
                            {secondaryOrgLine}
                          </span>
                        ) : (
                          <span className="text-[#345064]/55">Открыть карточку организации</span>
                        )}
                        {!hasContactsColumn && org.phone && (
                          <span className="shrink-0 tabular-nums text-[#15324B]/80 dark:text-slate-300">
                            · {org.phone}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                }

                case 'inn':
                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      <div className="text-[13px] font-medium tabular-nums text-[#15324B] dark:text-slate-200">
                        {org.inn || '—'}
                      </div>
                      <div className="text-[11.5px] tabular-nums text-[#345064] dark:text-slate-400 mt-0.5">
                        {org.kpp
                          ? `КПП ${org.kpp}`
                          : org.ogrnip
                          ? `ОГРНИП ${org.ogrnip}`
                          : org.ogrn
                          ? `ОГРН ${org.ogrn}`
                          : '—'}
                      </div>
                    </td>
                  );

                case 'contacts': {
                  const primaryContact = orgContactsList.find((c) => c.isPrimary) || orgContactsList[0];
                  const displayPhone = org.phone || primaryContact?.phone || '';
                  const displayEmail = org.email || primaryContact?.email || '';
                  const extraContactsCount = orgContactsList.length;

                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      {displayPhone || displayEmail ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-[12.5px] text-[#15324B] dark:text-slate-200 tabular-nums">
                            {displayPhone ? (
                              <a
                                href={`tel:${displayPhone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 hover:text-[#0358A1] dark:hover:text-sky-400"
                              >
                                <Phone className="w-3 h-3 text-[#345064]/70 shrink-0" />
                                <span>{displayPhone}</span>
                              </a>
                            ) : (
                              <span className="text-[12px] text-[#345064]/70">Телефон не указан</span>
                            )}
                            {extraContactsCount > 0 && (
                              <span
                                title={`Контактных лиц в карточке: ${extraContactsCount}`}
                                className="text-[10.5px] px-1 py-0.2 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300 font-semibold"
                              >
                                +{extraContactsCount}
                              </span>
                            )}
                          </div>
                          {displayEmail && (
                            <div className="flex items-center gap-1.5 text-[12px] text-[#345064] dark:text-slate-400">
                              <Mail className="w-3 h-3 text-[#345064]/70 shrink-0" />
                              <a
                                href={`mailto:${displayEmail}`}
                                onClick={(e) => e.stopPropagation()}
                                title={displayEmail}
                                className="hover:text-[#0358A1] dark:hover:text-sky-400 truncate max-w-[185px]"
                              >
                                {displayEmail}
                              </a>
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenOrgDetail(org.id, 'contacts');
                          }}
                          className="text-[12px] text-[#345064]/70 hover:text-[#0358A1] dark:text-slate-500 cursor-pointer"
                        >
                          Добавить контакты
                        </button>
                      )}
                    </td>
                  );
                }

                case 'opo':
                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenOrgDetail(org.id, 'opos');
                        }}
                        className="text-left group/opo cursor-pointer"
                      >
                        <div className="text-[13px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 group-hover/opo:text-[#0358A1]">
                          {orgOpos.length}{' '}
                          {pluralizeRu(orgOpos.length, 'объект', 'объекта', 'объектов')}
                        </div>
                        {hazardClasses.length > 0 ? (
                          <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                            {hazardClasses.map((cls) => (
                              <span
                                key={cls}
                                className="text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-300"
                              >
                                {cls} кл.
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11.5px] text-[#345064]/70 dark:text-slate-500 mt-0.5">
                            Нет ОПО
                          </div>
                        )}
                      </button>
                    </td>
                  );

                case 'expertises': {
                  const registeredCount = orgExps.filter((e) => e.status === 'registered').length;
                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenOrgDetail(org.id, 'expertises');
                        }}
                        className="text-left cursor-pointer group/exp"
                      >
                        <div className="text-[13px] font-semibold tabular-nums text-[#0358A1] dark:text-sky-400 group-hover/exp:underline">
                          {orgExps.length}{' '}
                          {pluralizeRu(orgExps.length, 'экспертиза', 'экспертизы', 'экспертиз')}
                        </div>
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5 tabular-nums">
                          {orgExps.length === 0
                            ? 'Нет записей'
                            : registeredCount > 0
                            ? `В реестре РТН: ${registeredCount}`
                            : 'В работе / оформлении'}
                        </div>
                      </button>
                    </td>
                  );
                }

                case 'docStatus':
                  return (
                    <td key={colId} className={`${cellPadY} px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
                      {docEval.status === 'expired' ? (
                        <div>
                          <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#BA2138] dark:text-rose-400">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span className="tabular-nums">
                              Просрочено ({docEval.expiredCount})
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                            Требуется обновление
                          </div>
                        </div>
                      ) : docEval.status === 'expiring' ? (
                        <div>
                          <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#965510] dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span className="tabular-nums">
                              Истекает ({docEval.expiringCount})
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                            Приближается срок
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0E7354] dark:text-emerald-400">
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            <span>В норме</span>
                          </div>
                          <div className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                            Документы актуальны
                          </div>
                        </div>
                      )}
                    </td>
                  );

                case 'actions':
                  return (
                    <td
                      key={colId}
                      className={`${cellPadY} px-3.5 align-middle text-right whitespace-nowrap ${ACTIONS_STICKY_CLASS}`}
                    >
                      <div
                        className="inline-flex items-center justify-end gap-1.5 relative"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenOrgDetail(org.id, 'overview')}
                          className="h-7 px-2.5 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[12px] font-medium text-[#15324B] dark:text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>Открыть</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleMenu(openMenuOrgId === org.id ? null : org.id)}
                          aria-label="Дополнительные действия"
                          aria-expanded={openMenuOrgId === org.id}
                          className="h-7 w-7 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#345064] dark:text-slate-300 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>

                        {openMenuOrgId === org.id && (
                          <>
                            <div
                              className="fixed inset-0 z-20"
                              onClick={() => onToggleMenu(null)}
                            />
                            <div
                              role="menu"
                              className="absolute right-0 top-8 w-56 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-xl py-1.5 z-30 text-left"
                            >
                              {/* Основные */}
                              <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064]/70 dark:text-slate-400">
                                Основные
                              </div>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onOpenOrgDetail(org.id, 'overview');
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>Открыть карточку</span>
                              </button>
                              {!isReadOnly && !org.archived && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={(e) => onStartEdit(org, e)}
                                  className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5 text-[#345064]" />
                                  <span>Редактировать</span>
                                </button>
                              )}

                              {/* Связанные данные */}
                              <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                              <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064]/70 dark:text-slate-400">
                                Связанные данные
                              </div>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onOpenOrgDetail(org.id, 'opos');
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <ShieldAlert className="w-3.5 h-3.5 text-[#345064]" />
                                  <span>Объекты ОПО</span>
                                </span>
                                <span className="text-[11px] text-[#345064]/75 tabular-nums">{orgOpos.length}</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onOpenOrgDetail(org.id, 'expertises');
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <FileCheck2 className="w-3.5 h-3.5 text-[#345064]" />
                                  <span>Экспертизы ПБ</span>
                                </span>
                                <span className="text-[11px] text-[#345064]/75 tabular-nums">{orgExps.length}</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onOpenOrgDetail(org.id, 'tasks');
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <CheckSquare className="w-3.5 h-3.5 text-[#345064]" />
                                <span>Задачи и документы</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onOpenOrgDetail(org.id, 'contracts');
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <FileSignature className="w-3.5 h-3.5 text-[#345064]" />
                                <span>Договоры и календарь</span>
                              </button>

                              {/* Коммуникации */}
                              <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                              <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064]/70 dark:text-slate-400">
                                Коммуникации
                              </div>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onToggleMenu(null);
                                  onComposeEmail(org.id);
                                }}
                                className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>Написать письмо</span>
                              </button>

                              {!isReadOnly && (
                                <>
                                  {/* Управление */}
                                  <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                                  <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#345064]/70 dark:text-slate-400">
                                    Управление
                                  </div>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      onToggleMenu(null);
                                      onToggleArchive(org.id, !org.archived);
                                    }}
                                    className="w-full px-3 py-1.5 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                                  >
                                    {org.archived ? (
                                      <>
                                        <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1]" />
                                        <span>Восстановить из архива</span>
                                      </>
                                    ) : (
                                      <>
                                        <Archive className="w-3.5 h-3.5 text-[#965510]" />
                                        <span>Архивировать</span>
                                      </>
                                    )}
                                  </button>

                                  {/* Опасные действия */}
                                  <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                                  <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#BA2138]/80">
                                    Опасные действия
                                  </div>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={(e) => onStartDelete(org, e)}
                                    className="w-full px-3 py-1.5 text-xs text-[#BA2138] hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Удалить организацию</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </td>
                  );

                default:
                  return null;
              }
            };

            // Merge structured OrgContact records with legacy director/contactPerson fields without duplicates
            const seenContactNames = new Set(
              orgContactsList.map((c) => normalizeSearchText(c.fullName))
            );
            const fallbackContacts: {
              id: string;
              fullName: string;
              roleLabel: string;
              phone?: string;
              email?: string;
              isPrimary?: boolean;
            }[] = [];

            if (
              org.director &&
              !seenContactNames.has(normalizeSearchText(org.director))
            ) {
              seenContactNames.add(normalizeSearchText(org.director));
              fallbackContacts.push({
                id: `${org.id}-director`,
                fullName: org.director,
                roleLabel: org.directorPosition || 'Руководитель',
                phone: org.phone || undefined,
                email: org.email || undefined,
              });
            }
            if (
              org.contactPerson &&
              !seenContactNames.has(normalizeSearchText(org.contactPerson))
            ) {
              seenContactNames.add(normalizeSearchText(org.contactPerson));
              fallbackContacts.push({
                id: `${org.id}-contact-person`,
                fullName: org.contactPerson,
                roleLabel: 'Контактное лицо',
                phone: org.phone || undefined,
                email: org.email || undefined,
              });
            }

            const combinedContacts = [
              ...orgContactsList.map((c) => ({
                id: c.id,
                fullName: c.fullName,
                roleLabel:
                  c.position?.trim() || ORG_CONTACT_TYPE_LABELS[c.contactType],
                phone: c.phone || undefined,
                email: c.email || undefined,
                isPrimary: c.isPrimary,
              })),
              ...fallbackContacts,
            ];

            const formatDisplayDate = (value?: string): string | null => {
              if (!value) return null;
              const parsed = new Date(value);
              if (Number.isNaN(parsed.getTime())) return value;
              return parsed.toLocaleDateString('ru-RU');
            };

            const addedDateLabel = formatDisplayDate(org.addedDate || org.createdAt);
            const updatedDateLabel = formatDisplayDate(org.updatedAt);
            const isPreviewActive = activePreviewOrgId === org.id;

            return (
              <React.Fragment key={org.id}>
                <tr
                  onClick={() =>
                    onPreviewOrg ? onPreviewOrg(org.id) : onOpenOrgDetail(org.id, 'overview')
                  }
                  className={`group/row ${
                    density === 'compact' ? 'h-[50px]' : 'h-[68px]'
                  } bg-white dark:bg-slate-900 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E8EFF3]/75 dark:bg-blue-950/30'
                      : isPreviewActive
                      ? 'bg-[#E8EFF3]/60 dark:bg-sky-950/25'
                      : isExpanded
                      ? 'bg-[#E8EFF3]/50 dark:bg-slate-800/45'
                      : 'hover:bg-[#E8EFF3]/55 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <td
                    className={`${cellPadY} pl-3.5 pr-1 align-middle`}
                    onClick={(e) => onToggleSelectOne(org.id, e)}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onToggleSelectOne(org.id, e)}
                      aria-label={`Выбрать ${org.name}`}
                      className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1] cursor-pointer"
                    />
                  </td>
                  <td className={`${cellPadY} px-1 align-middle border-r border-[#DFE6ED]/50 dark:border-slate-800/60`}>
                    <button
                      type="button"
                      onClick={(e) => onToggleExpandRow(org.id, e)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? 'Свернуть детали' : 'Развернуть детали'}
                      title={isExpanded ? 'Свернуть детали' : 'Показать детали в строке'}
                      className="w-6 h-6 rounded hover:bg-[#DFE6ED]/70 dark:hover:bg-slate-700 inline-flex items-center justify-center text-[#345064] dark:text-slate-400 cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </button>
                  </td>
                  {effectiveColumns.map((col, idx) =>
                    renderCell(col.id, idx === effectiveColumns.length - 1)
                  )}
                </tr>

                {isExpanded && (
                  <tr className="bg-[#F5F7FA] dark:bg-slate-800/35">
                    <td colSpan={colSpanCount} className="px-5 py-4 border-t border-[#DFE6ED] dark:border-slate-800">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-[13px]">
                        {/* 1. Адрес, реквизиты и юридическая история */}
                        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DFE6ED] dark:border-slate-800">
                            <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-300">
                              <MapPin className="w-3.5 h-3.5 text-[#0358A1]" />
                              <span>Адрес и юридическая история</span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenOrgDetail(org.id, 'overview');
                              }}
                              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <span>Карточка</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="space-y-1.5 text-[12.5px]">
                            {org.legalForm && (
                              <div className="font-medium text-[#15324B] dark:text-slate-200">
                                {org.legalForm}
                              </div>
                            )}
                            <div className="text-[#345064] dark:text-slate-400 tabular-nums">
                              ИНН {org.inn}
                              {org.kpp ? ` · КПП ${org.kpp}` : ''}
                              {org.ogrn ? ` · ОГРН ${org.ogrn}` : ''}
                              {org.ogrnip ? ` · ОГРНИП ${org.ogrnip}` : ''}
                            </div>
                            {org.legalAddress && (
                              <div className="text-[#345064] dark:text-slate-400">
                                <span className="font-medium text-[#15324B] dark:text-slate-300">
                                  Юр. адрес:{' '}
                                </span>
                                {org.legalAddress}
                              </div>
                            )}
                            {org.actualAddress && org.actualAddress !== org.legalAddress && (
                              <div className="text-[#345064] dark:text-slate-400">
                                <span className="font-medium text-[#15324B] dark:text-slate-300">
                                  Факт. адрес:{' '}
                                </span>
                                {org.actualAddress}
                              </div>
                            )}
                            {!org.legalAddress && !org.actualAddress && (org.address || org.homeAddress) && (
                              <div className="text-[#345064] dark:text-slate-400">
                                <span className="font-medium text-[#15324B] dark:text-slate-300">
                                  Адрес:{' '}
                                </span>
                                {org.address || org.homeAddress}
                              </div>
                            )}
                            {!org.legalAddress && !org.actualAddress && !org.address && !org.homeAddress && (
                              <div className="text-[#345064]/70 dark:text-slate-500">
                                Адрес не указан
                              </div>
                            )}
                            {org.bankDetails?.bank && (
                              <div className="pt-1 flex items-start gap-1.5 text-[12px] text-[#345064] dark:text-slate-400">
                                <Landmark className="w-3.5 h-3.5 text-[#345064]/70 shrink-0 mt-0.5" />
                                <span className="tabular-nums">
                                  {org.bankDetails.bank}
                                  {org.bankDetails.bik ? ` · БИК ${org.bankDetails.bik}` : ''}
                                  {org.bankDetails.settlementAccount
                                    ? ` · Р/с ${org.bankDetails.settlementAccount}`
                                    : ''}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-[#DFE6ED] dark:border-slate-800 space-y-1.5">
                            <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#345064] dark:text-slate-400">
                              <History className="w-3.5 h-3.5 text-[#345064]/80" />
                              <span>История и события</span>
                            </div>
                            <ul className="space-y-1 text-[12px]">
                              {orgHistoryList.slice(0, 3).map((entry) => (
                                <li
                                  key={entry.id}
                                  className="flex items-start justify-between gap-2 text-[#15324B] dark:text-slate-300"
                                >
                                  <span className="line-clamp-2">{entry.details}</span>
                                  <span className="shrink-0 text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
                                    {formatDisplayDate(entry.createdAt)}
                                  </span>
                                </li>
                              ))}
                              {addedDateLabel && (
                                <li className="flex items-center justify-between gap-2 text-[#345064] dark:text-slate-400">
                                  <span>Регистрация в реестре CRM</span>
                                  <span className="shrink-0 text-[11px] tabular-nums">
                                    {addedDateLabel}
                                  </span>
                                </li>
                              )}
                              {updatedDateLabel && updatedDateLabel !== addedDateLabel && (
                                <li className="flex items-center justify-between gap-2 text-[#345064] dark:text-slate-400">
                                  <span>Последнее обновление профиля</span>
                                  <span className="shrink-0 text-[11px] tabular-nums">
                                    {updatedDateLabel}
                                  </span>
                                </li>
                              )}
                            </ul>
                          </div>
                        </div>

                        {/* 2. Связанные контактные лица */}
                        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DFE6ED] dark:border-slate-800">
                            <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-300">
                              <Users className="w-3.5 h-3.5 text-[#0358A1]" />
                              <span>Контактные лица ({combinedContacts.length})</span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenOrgDetail(org.id, 'contacts');
                              }}
                              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              <span>Управлять</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>

                          {combinedContacts.length === 0 ? (
                            <div className="text-[12.5px] text-[#345064]/70 dark:text-slate-500 space-y-1">
                              <div>Связанные контактные лица не добавлены</div>
                              {(org.phone || org.email) && (
                                <div className="text-[12px] text-[#345064] dark:text-slate-400 tabular-nums pt-1">
                                  {org.phone && <div>Тел.: {org.phone}</div>}
                                  {org.email && <div>Email: {org.email}</div>}
                                </div>
                              )}
                            </div>
                          ) : (
                            <ul className="space-y-2">
                              {combinedContacts.slice(0, 4).map((contact) => (
                                <li
                                  key={contact.id}
                                  className="p-2 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED]/80 dark:border-slate-700/80 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      title={contact.fullName}
                                      className="font-medium text-[12.5px] text-[#15324B] dark:text-slate-100 truncate"
                                    >
                                      {contact.fullName}
                                    </span>
                                    {contact.isPrimary && (
                                      <span className="shrink-0 text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300">
                                        Основной
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    title={contact.roleLabel}
                                    className="text-[11.5px] text-[#345064] dark:text-slate-400 truncate"
                                  >
                                    {contact.roleLabel}
                                  </div>
                                  {(contact.phone || contact.email) && (
                                    <div className="flex items-center gap-3 flex-wrap text-[11.5px] text-[#345064] dark:text-slate-400 pt-0.5">
                                      {contact.phone && (
                                        <a
                                          href={`tel:${contact.phone}`}
                                          onClick={(e) => e.stopPropagation()}
                                          className="inline-flex items-center gap-1 hover:text-[#0358A1] dark:hover:text-sky-400 tabular-nums"
                                        >
                                          <Phone className="w-3 h-3 shrink-0" />
                                          <span>{contact.phone}</span>
                                        </a>
                                      )}
                                      {contact.email && (
                                        <a
                                          href={`mailto:${contact.email}`}
                                          onClick={(e) => e.stopPropagation()}
                                          title={contact.email}
                                          className="inline-flex items-center gap-1 hover:text-[#0358A1] dark:hover:text-sky-400 truncate max-w-[180px]"
                                        >
                                          <Mail className="w-3 h-3 shrink-0" />
                                          <span className="truncate">{contact.email}</span>
                                        </a>
                                      )}
                                    </div>
                                  )}
                                </li>
                              ))}
                              {combinedContacts.length > 4 && (
                                <li className="text-[11.5px] text-[#345064] dark:text-slate-400">
                                  И ещё {combinedContacts.length - 4} контакта(ов) в карточке организации
                                </li>
                              )}
                            </ul>
                          )}
                        </div>

                        {/* 3. Объекты ОПО и контроль сроков документов/ЭПБ */}
                        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-3.5 space-y-3">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DFE6ED] dark:border-slate-800">
                              <span className="text-[12px] font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-300">
                                Объекты ОПО ({orgOpos.length})
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOrgDetail(org.id, 'opos');
                                }}
                                className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>Все ОПО</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                            {orgOpos.length === 0 ? (
                              <div className="text-[12px] text-[#345064]/70 dark:text-slate-500 pt-0.5">
                                Объекты ОПО не добавлены
                              </div>
                            ) : (
                              <ul className="space-y-1.5 pt-0.5">
                                {orgOpos.slice(0, 3).map((opo) => (
                                  <li
                                    key={opo.id}
                                    className="text-[12.5px] text-[#15324B] dark:text-slate-200 flex items-center justify-between gap-2"
                                  >
                                    <span title={opo.name} className="truncate">
                                      {opo.name}
                                    </span>
                                    <span className="shrink-0 text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-300 tabular-nums">
                                      {opo.hazardClass} кл · {opo.regNumber}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="pt-2 border-t border-[#DFE6ED] dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-[#345064] dark:text-slate-300">
                                Сроки документов и ЭПБ
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOrgDetail(org.id, 'documents');
                                }}
                                className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>Документы</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                            {docEval.expiredItems.length === 0 &&
                            docEval.expiringItems.length === 0 ? (
                              <div className="text-[12.5px] text-[#0E7354] dark:text-emerald-400 inline-flex items-center gap-1.5">
                                <Check className="w-3.5 h-3.5" />
                                <span>Все документы и экспертизы действуют</span>
                              </div>
                            ) : (
                              <ul className="space-y-1">
                                {docEval.expiredItems.slice(0, 2).map((item, idx) => (
                                  <li
                                    key={`exp-${idx}`}
                                    className="text-[12px] text-[#BA2138] dark:text-rose-400 flex items-center justify-between gap-2"
                                  >
                                    <span title={item.label} className="truncate">
                                      {item.label}
                                    </span>
                                    <span className="shrink-0 tabular-nums">
                                      истёк {new Date(item.endDate).toLocaleDateString('ru-RU')}
                                    </span>
                                  </li>
                                ))}
                                {docEval.expiringItems.slice(0, 2).map((item, idx) => (
                                  <li
                                    key={`soon-${idx}`}
                                    className="text-[12px] text-[#965510] dark:text-amber-400 flex items-center justify-between gap-2"
                                  >
                                    <span title={item.label} className="truncate">
                                      {item.label}
                                    </span>
                                    <span className="shrink-0 tabular-nums">
                                      до {new Date(item.endDate).toLocaleDateString('ru-RU')}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>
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
  );
};

export const OrganizationsView: React.FC = () => {
  const {
    organizations,
    hazardObjects,
    documents,
    expertises,
    tasks,
    orgContacts,
    auditLogs,
    selectedOrgId,
    setSelectedOrgId,
    openOrganizationDetail,
    isNewOrgOpen,
    setIsNewOrgOpen,
    deleteOrg,
    setOrgArchived,
    orgQuickViewFilter: quickView,
    setOrgQuickViewFilter: setQuickView,
    currentUser,
    uiConfig,
    addToast,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState<OrgFiltersState>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>(() => {
    try {
      const saved = localStorage.getItem('pb_orgs_view_mode');
      return saved === 'cards' || saved === 'table' ? saved : 'table';
    } catch {
      return 'table';
    }
  });
  const handleSetViewMode = (mode: 'table' | 'cards') => {
    setViewMode(mode);
    try {
      localStorage.setItem('pb_orgs_view_mode', mode);
    } catch {
      // Ignore storage errors
    }
  };
  const [density, setDensity] = useState<'normal' | 'compact'>(() => {
    try {
      const saved = localStorage.getItem(ORG_DENSITY_STORAGE_KEY);
      return saved === 'compact' ? 'compact' : 'normal';
    } catch {
      return 'normal';
    }
  });
  const handleSetDensity = (nextDensity: 'normal' | 'compact') => {
    setDensity(nextDensity);
    try {
      localStorage.setItem(ORG_DENSITY_STORAGE_KEY, nextDensity);
    } catch {
      // Ignore storage errors
    }
  };
  const [previewOrgId, setPreviewOrgId] = useState<string | null>(null);
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isViewMenuOpen, setIsViewMenuOpen] = useState(false);
  const [isOverflowMenuOpen, setIsOverflowMenuOpen] = useState(false);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);
  const [emailModalOrgId, setEmailModalOrgId] = useState<string | null>(null);
  const [bulkEmailTargets, setBulkEmailTargets] = useState<ExpertiseBulkEmailTarget[] | null>(
    null
  );
  const [columnPrefs, setColumnPrefs] = useState<OrgTableColumnPrefs>(() => {
    try {
      const raw = localStorage.getItem(ORG_COLUMN_PREFS_STORAGE_KEY);
      if (!raw) return DEFAULT_COLUMN_PREFS;
      const parsed = JSON.parse(raw) as Partial<OrgTableColumnPrefs>;
      return {
        inn: typeof parsed.inn === 'boolean' ? parsed.inn : true,
        contacts: typeof parsed.contacts === 'boolean' ? parsed.contacts : true,
        opo: typeof parsed.opo === 'boolean' ? parsed.opo : true,
        expertises: typeof parsed.expertises === 'boolean' ? parsed.expertises : true,
        docStatus: typeof parsed.docStatus === 'boolean' ? parsed.docStatus : true,
      };
    } catch {
      return DEFAULT_COLUMN_PREFS;
    }
  });

  const updateColumnPrefs = (next: OrgTableColumnPrefs) => {
    setColumnPrefs(next);
    try {
      localStorage.setItem(ORG_COLUMN_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  };

  const toggleColumnPref = (key: keyof OrgTableColumnPrefs) => {
    updateColumnPrefs({ ...columnPrefs, [key]: !columnPrefs[key] });
  };

  const resetColumnPrefs = () => {
    updateColumnPrefs(DEFAULT_COLUMN_PREFS);
  };

  const activeColumnPrefCount = Object.values(columnPrefs).filter(Boolean).length;
  const totalColumnPrefCount = COLUMN_PREF_OPTIONS.length;

  // Saved views state
  const [customViews, setCustomViews] = useState<SavedOrgView[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_VIEWS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedOrgView[]) : [];
    } catch {
      return [];
    }
  });
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [isSavingView, setIsSavingView] = useState(false);
  const [newViewName, setNewViewName] = useState('');

  // Row selection & expansion & overflow menu
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<string[]>([]);
  const [openMenuOrgId, setOpenMenuOrgId] = useState<string | null>(null);

  // Modals & export state
  const [orgToEdit, setOrgToEdit] = useState<Organization | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [orgToDelete, setOrgToDelete] = useState<Organization | null>(null);
  const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
  const [exportModalConfig, setExportModalConfig] = useState<{
    open: boolean;
    scope: OrgExportScope;
    format: OrgExportFormat;
  }>({ open: false, scope: 'filtered', format: 'xlsx' });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const isReadOnly = currentUser.role === 'viewer';

  const visibleColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.organizations, currentUser.role),
    [uiConfig.tables.organizations, currentUser.role]
  );

  const now = useMemo(() => new Date(), [documents, expertises]);

  const orgMetaMap = useMemo(() => {
    const map = new Map<string, OrgMetaItem>();

    for (const org of organizations) {
      const opos = hazardObjects.filter((o) => o.organizationId === org.id);
      const docs = documents.filter((d) => d.organizationId === org.id);
      const exps = expertises.filter((e) => e.organizationId === org.id);
      const contacts = orgContacts
        .filter((c) => c.organizationId === org.id && !c.deletedAt)
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));
      const history = auditLogs
        .filter((log) => log.entityType === 'organization' && log.entityId === org.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const docEval = evaluateOrgDocStatus(docs, exps, now);
      const hazardClasses = Array.from(new Set<HazardClass>(opos.map((o) => o.hazardClass))).sort(
        (a, b) => HAZARD_ORDER[a] - HAZARD_ORDER[b]
      );
      map.set(org.id, { opos, docs, exps, docEval, hazardClasses, contacts, history });
    }
    return map;
  }, [organizations, hazardObjects, documents, expertises, orgContacts, auditLogs, now]);

  // Overall KPI metrics
  const activeOrgsCount = useMemo(
    () => organizations.filter((o) => !o.archived).length,
    [organizations]
  );
  const archivedOrgsCount = useMemo(
    () => organizations.filter((o) => Boolean(o.archived)).length,
    [organizations]
  );
  const attentionOrgsCount = useMemo(() => {
    return organizations.filter((org) => {
      if (org.archived) return false;
      const meta = orgMetaMap.get(org.id);
      return meta ? meta.docEval.status !== 'ok' : false;
    }).length;
  }, [organizations, orgMetaMap]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, quickView, filters]);

  const handleQuickViewChange = (nextView: QuickView) => {
    setActiveViewId(null);
    setQuickView(nextView);
    setFilters((prev) => ({ ...prev, quickView: nextView }));
  };

  const updateFilter = <K extends keyof OrgFiltersState>(key: K, value: OrgFiltersState[K]) => {
    setActiveViewId(null);
    if (key === 'quickView') {
      setQuickView(value as QuickView);
    }
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetAllFilters = () => {
    setActiveViewId(null);
    setQuickView('all');
    setFilters(DEFAULT_FILTERS);
    if (searchQuery) setSearchQuery('');
  };

  const applySavedView = (view: SavedOrgView) => {
    setActiveViewId(view.id);
    const nextFilters = { ...DEFAULT_FILTERS, ...view.filters };
    setQuickView(nextFilters.quickView);
    setFilters(nextFilters);
    if (typeof view.search === 'string') {
      setSearchQuery(view.search);
    } else if (searchQuery) {
      setSearchQuery('');
    }
  };

  const handleSaveCustomView = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newViewName.trim();
    if (!trimmed) return;
    const created: SavedOrgView = {
      id: `view-${Date.now()}`,
      name: trimmed,
      filters,
      search: searchQuery.trim() || undefined,
    };
    const next = [...customViews, created];
    setCustomViews(next);
    try {
      localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
    setActiveViewId(created.id);
    setNewViewName('');
    setIsSavingView(false);
    addToast({ type: 'success', title: 'Представление сохранено', message: created.name });
  };

  const handleDeleteCustomView = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = customViews.filter((v) => v.id !== id);
    setCustomViews(next);
    if (activeViewId === id) setActiveViewId(null);
    try {
      localStorage.setItem(SAVED_VIEWS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore
    }
  };

  const activeFilterChips = useMemo(() => {
    const chips: { key: string; label: string; onClear: () => void }[] = [];
    if (filters.orgType !== 'all') {
      chips.push({
        key: 'orgType',
        label: `Тип: ${ORG_TYPE_SHORT_LABELS[filters.orgType]}`,
        onClear: () => updateFilter('orgType', 'all'),
      });
    }
    if (filters.docStatus !== 'all') {
      const map: Record<DocStatusKind, string> = {
        ok: 'В норме',
        expiring: 'Истекает',
        expired: 'Просрочено',
      };
      chips.push({
        key: 'docStatus',
        label: `Документы: ${map[filters.docStatus]}`,
        onClear: () => updateFilter('docStatus', 'all'),
      });
    }
    if (filters.hasOpo !== 'all') {
      chips.push({
        key: 'hasOpo',
        label: `Наличие ОПО: ${filters.hasOpo === 'yes' ? 'Есть' : 'Нет'}`,
        onClear: () => updateFilter('hasOpo', 'all'),
      });
    }
    if (filters.hazardClass !== 'all') {
      chips.push({
        key: 'hazardClass',
        label: `Класс ОПО: ${filters.hazardClass}`,
        onClear: () => updateFilter('hazardClass', 'all'),
      });
    }
    if (filters.hasExp !== 'all') {
      chips.push({
        key: 'hasExp',
        label: `Экспертизы: ${filters.hasExp === 'yes' ? 'Есть' : 'Нет'}`,
        onClear: () => updateFilter('hasExp', 'all'),
      });
    }
    if (searchQuery.trim()) {
      chips.push({
        key: 'localSearch',
        label: `Поиск: «${searchQuery.trim()}»`,
        onClear: () => setSearchQuery(''),
      });
    }
    return chips;
  }, [filters, searchQuery]);

  const advancedFilterCount =
    (filters.orgType !== 'all' ? 1 : 0) +
    (filters.docStatus !== 'all' ? 1 : 0) +
    (filters.hasOpo !== 'all' ? 1 : 0) +
    (filters.hazardClass !== 'all' ? 1 : 0) +
    (filters.hasExp !== 'all' ? 1 : 0);

  // Filter and sort (exact-match name/INN always ranked #1 when searchQuery is non-empty)
  const filteredOrgs = useMemo(() => {
    const trimmedSearch = searchQuery.trim();
    const hasSearch = trimmedSearch.length > 0;

    const statusWeight: Record<DocStatusKind, number> = {
      expired: 3,
      expiring: 2,
      ok: 1,
    };

    return organizations
      .filter((org) => {
        if (quickView === 'archived') return Boolean(org.archived);
        if (org.archived) return false;
        if (quickView === 'attention') {
          const meta = orgMetaMap.get(org.id);
          if (!meta || meta.docEval.status === 'ok') return false;
        }
        return true;
      })
      .filter((org) => {
        const meta = orgMetaMap.get(org.id);
        const orgOpos = meta?.opos || [];
        const orgExps = meta?.exps || [];
        const docStatus = meta?.docEval.status || 'ok';

        if (hasSearch && !matchesOrgSearch(org, orgOpos, trimmedSearch)) return false;

        if (filters.orgType !== 'all' && getOrgType(org) !== filters.orgType) return false;
        if (filters.docStatus !== 'all' && docStatus !== filters.docStatus) return false;
        if (filters.hasOpo === 'yes' && orgOpos.length === 0) return false;
        if (filters.hasOpo === 'no' && orgOpos.length > 0) return false;
        if (
          filters.hazardClass !== 'all' &&
          !orgOpos.some((o) => o.hazardClass === filters.hazardClass)
        ) {
          return false;
        }
        if (filters.hasExp === 'yes' && orgExps.length === 0) return false;
        if (filters.hasExp === 'no' && orgExps.length > 0) return false;

        return true;
      })
      .sort((a, b) => {
        if (hasSearch) {
          const rankA = getOrgSearchRank(a, orgMetaMap.get(a.id)?.opos || [], trimmedSearch);
          const rankB = getOrgSearchRank(b, orgMetaMap.get(b.id)?.opos || [], trimmedSearch);
          if (rankA !== rankB) return rankB - rankA;
        }
        let diff = 0;
        if (filters.sortBy === 'name') {
          diff = a.name.localeCompare(b.name, 'ru');
        } else if (filters.sortBy === 'date') {
          diff = new Date(a.addedDate).getTime() - new Date(b.addedDate).getTime();
        } else if (filters.sortBy === 'opos') {
          const aCount = orgMetaMap.get(a.id)?.opos.length || 0;
          const bCount = orgMetaMap.get(b.id)?.opos.length || 0;
          diff = aCount - bCount;
        } else if (filters.sortBy === 'status') {
          const aSt = orgMetaMap.get(a.id)?.docEval.status || 'ok';
          const bSt = orgMetaMap.get(b.id)?.docEval.status || 'ok';
          diff = statusWeight[aSt] - statusWeight[bSt];
        }
        return filters.sortOrder === 'asc' ? diff : -diff;
      });
  }, [organizations, orgMetaMap, searchQuery, quickView, filters]);

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrgs = filteredOrgs.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  const allPageSelected =
    paginatedOrgs.length > 0 && paginatedOrgs.every((o) => selectedIds.includes(o.id));

  const toggleSelectAllPage = () => {
    if (allPageSelected) {
      const pageIds = new Set(paginatedOrgs.map((o) => o.id));
      setSelectedIds((prev) => prev.filter((id) => !pageIds.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...paginatedOrgs.map((o) => o.id)])));
    }
  };

  const toggleSelectOne = (id: string, e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllFiltered = () => {
    setSelectedIds(filteredOrgs.map((o) => o.id));
  };

  const toggleExpandRow = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedOrgsList = useMemo(
    () => organizations.filter((o) => selectedIds.includes(o.id)),
    [organizations, selectedIds]
  );

  const handleOpenBulkOrgEmail = () => {
    if (selectedOrgsList.length === 0) return;
    if (selectedOrgsList.length === 1) {
      setBulkEmailTargets(null);
      setEmailModalOrgId(selectedOrgsList[0].id);
      return;
    }
    const targets: ExpertiseBulkEmailTarget[] = selectedOrgsList.map((org) => {
      const orgExp = expertises.find((e) => e.organizationId === org.id) || null;
      return {
        key: `org:${org.id}`,
        label: org.shortName || org.name,
        organization: org,
        expertise: orgExp,
        applicantName: org.name,
      };
    });
    setEmailModalOrgId(null);
    setBulkEmailTargets(targets);
  };

  const exportFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (quickView === 'attention') parts.push('Представление: Требуют внимания');
    else if (quickView === 'archived') parts.push('Представление: Архив');
    else parts.push('Представление: Активные');

    if (searchQuery.trim()) {
      parts.push(`Поиск: «${searchQuery.trim()}»`);
    }
    if (activeFilterChips.length > 0) {
      parts.push(`Фильтры: ${activeFilterChips.length}`);
    }
    return parts.join(' · ');
  }, [quickView, searchQuery, activeFilterChips]);

  const handleRunExport = ({
    scope = 'filtered',
    format = 'xlsx',
    columnsMode = 'full',
  }: {
    scope?: OrgExportScope;
    format?: OrgExportFormat;
    columnsMode?: OrgExportColumnsMode;
  }) => {
    const targetOrgs =
      scope === 'selected'
        ? selectedOrgsList
        : scope === 'all'
        ? organizations
        : filteredOrgs;

    if (targetOrgs.length === 0) {
      addToast({
        type: 'warning',
        title: 'Нет данных для экспорта',
        message: 'В выбранном списке отсутствуют организации.',
      });
      return;
    }

    const scopeLabel =
      scope === 'selected'
        ? 'выбранные'
        : scope === 'all'
        ? 'весь_реестр'
        : 'фильтр';

    const result = exportOrganizations({
      organizations: targetOrgs,
      hazardObjects,
      expertises,
      documents,
      orgContacts,
      format,
      columnsMode,
      columnPrefs,
      scopeLabel,
    });

    addToast({
      type: 'success',
      title: `Экспорт в ${format === 'xlsx' ? 'Excel' : 'CSV'} выполнен`,
      message: `Выгружено организаций: ${result.count} (${result.fileName})`,
    });
  };

  const handleBulkArchive = (archive: boolean) => {
    const count = selectedIds.length;
    selectedIds.forEach((id) => setOrgArchived(id, archive));
    setSelectedIds([]);
    addToast({
      type: 'info',
      title: archive ? 'Перемещено в архив' : 'Восстановлено из архива',
      message: `Обновлено организаций: ${count}`,
    });
  };

  const handleBulkDeleteConfirm = () => {
    const count = selectedIds.length;
    selectedIds.forEach((id) => deleteOrg(id));
    setSelectedIds([]);
    setIsBulkDeleteOpen(false);
    addToast({
      type: 'info',
      title: 'Организации удалены',
      message: `Удалено организаций: ${count}`,
    });
  };

  const handleStartEdit = (org: Organization, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setOpenMenuOrgId(null);
    // Диалог редактирования и карточка обе z-50, и карточка позже в DOM — она
    // перекрывает форму. Закрываем карточку, а диалогу поднимаем z-уровень,
    // чтобы форма была видна в любом потоке
    setSelectedOrgId(null);
    setOrgToEdit(org);
    setIsEditDialogOpen(true);
  };

  const handleStartDelete = (org: Organization, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setOpenMenuOrgId(null);
    setOrgToDelete(org);
  };

  const allSavedViews = [...BUILTIN_SAVED_VIEWS, ...customViews];
  const activeSavedView = allSavedViews.find((v) => v.id === activeViewId) || null;
  const deleteImpact = useMemo(
    () =>
      orgToDelete
        ? computeOrgDeleteImpact({
            orgId: orgToDelete.id,
            hazardObjects,
            expertises,
            documents,
            tasks,
            orgContacts,
          })
        : null,
    [orgToDelete, hazardObjects, expertises, documents, tasks, orgContacts]
  );

  return (
    <div className={`w-full space-y-4 ${selectedIds.length > 0 ? 'pb-24' : ''}`}>
      {/* 1. Page Title & Description ABOVE KPI */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
            Организации
          </h1>
          <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
            Реестр заказчиков, опасных производственных объектов, экспертиз ПБ и контрольных сроков.
          </p>
        </div>

        {!isReadOnly && (
          <PearlButton
            variant="primary"
            size="sm"
            onClick={() => setIsNewOrgOpen(true)}
            icon={<Plus className="w-4 h-4 stroke-[2.5]" />}
            className="h-9 px-3.5 text-[13px]"
          >
            Добавить организацию
          </PearlButton>
        )}
      </div>

      {/* 2. KPI Strip */}
      <DashboardView />

      {/* 3. Carbon-Style Single-Row Registry Control Panel */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2.5 space-y-2.5">
        <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
          {/* Left: Compact Search + High-Contrast Quick Views */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative flex-1 min-w-[200px] sm:max-w-[280px]">
              <Search
                className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по названию или ИНН..."
                aria-label="Поиск организаций по названию или ИНН"
                className="w-full h-8 pl-8 pr-9 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[12.5px] text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/70 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/25 focus:border-[#0358A1]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Очистить поиск организаций"
                  className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#DFE6ED]/60 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Views Segmented Control (>= 4.5:1 contrast) */}
            <div
              role="group"
              aria-label="Фильтр представлений организаций"
              className="inline-flex items-center p-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 h-8 shrink-0 max-w-full overflow-x-auto"
            >
              <button
                type="button"
                aria-pressed={quickView === 'all'}
                onClick={() => handleQuickViewChange('all')}
                className={`h-7 px-2.5 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  quickView === 'all'
                    ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-2xs'
                    : 'text-[#345064] dark:text-slate-200 hover:text-[#15324B] dark:hover:text-white'
                }`}
              >
                Все{' '}
                <span
                  className={`tabular-nums font-semibold ${
                    quickView === 'all'
                      ? 'text-[#0358A1] dark:text-sky-300'
                      : 'text-[#345064] dark:text-slate-200'
                  }`}
                >
                  ({activeOrgsCount})
                </span>
              </button>
              <button
                type="button"
                aria-pressed={quickView === 'attention'}
                onClick={() => handleQuickViewChange('attention')}
                className={`h-7 px-2.5 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  quickView === 'attention'
                    ? 'bg-white dark:bg-slate-900 text-[#BA2138] dark:text-rose-300 shadow-2xs'
                    : 'text-[#345064] dark:text-slate-200 hover:text-[#15324B] dark:hover:text-white'
                }`}
              >
                Внимание{' '}
                <span
                  className={`tabular-nums font-semibold ${
                    quickView === 'attention' || attentionOrgsCount > 0
                      ? 'text-[#BA2138] dark:text-rose-300'
                      : 'text-[#345064] dark:text-slate-200'
                  }`}
                >
                  ({attentionOrgsCount})
                </span>
              </button>
              <button
                type="button"
                aria-pressed={quickView === 'archived'}
                onClick={() => handleQuickViewChange('archived')}
                className={`h-7 px-2.5 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  quickView === 'archived'
                    ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-2xs'
                    : 'text-[#345064] dark:text-slate-200 hover:text-[#15324B] dark:hover:text-white'
                }`}
              >
                Архив{' '}
                <span
                  className={`tabular-nums font-semibold ${
                    quickView === 'archived'
                      ? 'text-[#0358A1] dark:text-sky-300'
                      : 'text-[#345064] dark:text-slate-200'
                  }`}
                >
                  ({archivedOrgsCount})
                </span>
              </button>
            </div>
          </div>

          {/* Right: Filters + Вид + … */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-expanded={isFiltersOpen}
              onClick={() => {
                setIsFiltersOpen((prev) => !prev);
                setIsViewMenuOpen(false);
                setIsOverflowMenuOpen(false);
              }}
              className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isFiltersOpen || advancedFilterCount > 0
                  ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                  : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Фильтры</span>
              {advancedFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-[#0358A1] text-white text-[10.5px] font-semibold tabular-nums">
                  {advancedFilterCount}
                </span>
              )}
            </button>

            {/* "Вид" Popover: Mode, Density, Sort, Columns */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={isViewMenuOpen}
                onClick={() => {
                  setIsViewMenuOpen((prev) => !prev);
                  setIsOverflowMenuOpen(false);
                }}
                className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isViewMenuOpen || activeColumnPrefCount < totalColumnPrefCount || density === 'compact'
                    ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                    : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                }`}
                title="Режим отображения, плотность, сортировка и столбцы"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Вид</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${isViewMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isViewMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsViewMenuOpen(false)}
                  />
                  <div className="absolute right-0 top-9 w-72 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-xl p-3 z-30 space-y-3 text-left">
                    {/* View mode */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        Отображение
                      </div>
                      <div
                        role="group"
                        aria-label="Режим отображения реестра организаций"
                        className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700"
                      >
                        <button
                          type="button"
                          aria-pressed={viewMode === 'table'}
                          onClick={() => handleSetViewMode('table')}
                          className={`h-7 px-2 rounded text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            viewMode === 'table'
                              ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs'
                              : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                          }`}
                        >
                          <TableIcon className="w-3.5 h-3.5" />
                          <span>Таблица</span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={viewMode === 'cards'}
                          onClick={() => handleSetViewMode('cards')}
                          className={`h-7 px-2 rounded text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            viewMode === 'cards'
                              ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs'
                              : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5" />
                          <span>Карточки</span>
                        </button>
                      </div>
                    </div>

                    {/* Density */}
                    {viewMode === 'table' && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                          Плотность строк
                        </div>
                        <div
                          role="group"
                          aria-label="Плотность строк таблицы"
                          className="grid grid-cols-2 gap-1 p-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700"
                        >
                          <button
                            type="button"
                            aria-pressed={density === 'normal'}
                            onClick={() => handleSetDensity('normal')}
                            className={`h-7 px-2 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                              density === 'normal'
                                ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs'
                                : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                            }`}
                          >
                            Обычная
                          </button>
                          <button
                            type="button"
                            aria-pressed={density === 'compact'}
                            onClick={() => handleSetDensity('compact')}
                            className={`h-7 px-2 rounded text-[12px] font-medium transition-colors cursor-pointer ${
                              density === 'compact'
                                ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs'
                                : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                            }`}
                          >
                            Компактная
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Sort */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="org-view-sort-by"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400"
                      >
                        Сортировка
                      </label>
                      <div className="flex items-center gap-1.5">
                        <select
                          id="org-view-sort-by"
                          value={filters.sortBy}
                          onChange={(e) =>
                            updateFilter('sortBy', e.target.value as OrgFiltersState['sortBy'])
                          }
                          className="flex-1 h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-[12px] text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
                        >
                          <option value="date">По дате добавления</option>
                          <option value="name">По названию</option>
                          <option value="opos">По количеству ОПО</option>
                          <option value="status">По статусу документов</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            updateFilter('sortOrder', filters.sortOrder === 'asc' ? 'desc' : 'asc')
                          }
                          aria-label="Изменить направление сортировки"
                          title={filters.sortOrder === 'asc' ? 'По возрастанию' : 'По убыванию'}
                          className="h-8 w-8 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#F5F7FA] inline-flex items-center justify-center text-[#345064] dark:text-slate-200 cursor-pointer shrink-0"
                        >
                          <ArrowUpDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Columns */}
                    {viewMode === 'table' && (
                      <div className="pt-2 border-t border-[#DFE6ED] dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                            Столбцы ({activeColumnPrefCount}/{totalColumnPrefCount})
                          </span>
                          {activeColumnPrefCount < totalColumnPrefCount && (
                            <button
                              type="button"
                              onClick={resetColumnPrefs}
                              className="text-[11.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                            >
                              Все
                            </button>
                          )}
                        </div>
                        <div className="space-y-0.5">
                          {COLUMN_PREF_OPTIONS.map((opt) => (
                            <label
                              key={opt.key}
                              className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer text-[12.5px] text-[#15324B] dark:text-slate-200"
                            >
                              <span>{opt.label}</span>
                              <input
                                type="checkbox"
                                checked={columnPrefs[opt.key]}
                                onChange={() => toggleColumnPref(opt.key)}
                                className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1] cursor-pointer"
                              />
                            </label>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setIsViewMenuOpen(false);
                            setIsColumnsModalOpen(true);
                          }}
                          className="w-full px-2 py-1.5 rounded text-left text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                        >
                          <span>Порядок и доступ по ролям</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* "…" Overflow Menu: Saved Views + Export */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={isOverflowMenuOpen}
                aria-haspopup="menu"
                aria-label="Дополнительные действия, виды и экспорт"
                title="Сохранённые виды и экспорт"
                onClick={() => {
                  setIsOverflowMenuOpen((prev) => !prev);
                  setIsViewMenuOpen(false);
                }}
                className={`h-8 w-8 rounded-md border inline-flex items-center justify-center transition-colors cursor-pointer ${
                  isOverflowMenuOpen || activeSavedView
                    ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                    : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isOverflowMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsOverflowMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-9 w-72 max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-xl py-2 z-30 text-left space-y-2"
                  >
                    {/* Saved Views section */}
                    <div className="px-2 space-y-1">
                      <div className="px-1.5 py-0.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Bookmark className="w-3 h-3" />
                          <span>Сохранённые виды</span>
                        </span>
                      </div>
                      <div className="space-y-0.5">
                        {allSavedViews.map((view) => {
                          const isViewActive = activeViewId === view.id;
                          return (
                            <div key={view.id} className="flex items-center gap-1">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  applySavedView(view);
                                  setIsOverflowMenuOpen(false);
                                }}
                                className={`flex-1 px-2 py-1.5 rounded text-left text-[12.5px] font-medium transition-colors cursor-pointer truncate ${
                                  isViewActive
                                    ? 'bg-[#E8EFF3] dark:bg-blue-950/50 text-[#0358A1] dark:text-sky-300'
                                    : 'text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                                }`}
                              >
                                {view.name}
                              </button>
                              {!view.builtIn && (
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteCustomView(view.id, e)}
                                  aria-label={`Удалить вид «${view.name}»`}
                                  className="h-7 w-7 inline-flex items-center justify-center text-[#345064] hover:text-[#BA2138] rounded cursor-pointer"
                                  title="Удалить вид"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-1">
                        {!isSavingView ? (
                          <button
                            type="button"
                            onClick={() => setIsSavingView(true)}
                            className="w-full px-2 py-1.5 rounded text-left text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            + Сохранить текущий вид
                          </button>
                        ) : (
                          <form onSubmit={handleSaveCustomView} className="flex items-center gap-1 px-1">
                            <input
                              type="text"
                              value={newViewName}
                              onChange={(e) => setNewViewName(e.target.value)}
                              placeholder="Название вида..."
                              autoFocus
                              className="flex-1 h-7 px-2 text-xs rounded border border-[#0358A1] bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none min-w-0"
                            />
                            <button
                              type="submit"
                              className="h-7 px-2 rounded bg-[#0358A1] text-white text-xs font-medium cursor-pointer shrink-0"
                            >
                              Ок
                            </button>
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Export section */}
                    <div className="border-t border-[#DFE6ED] dark:border-slate-800 pt-1.5">
                      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                        Экспорт списка ({filteredOrgs.length})
                      </div>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={filteredOrgs.length === 0}
                        onClick={() => {
                          setIsOverflowMenuOpen(false);
                          handleRunExport({ scope: 'filtered', format: 'xlsx' });
                        }}
                        className="w-full px-3 py-1.5 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 disabled:opacity-45 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span className="inline-flex items-center gap-2">
                          <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" />
                          <span>Excel (.xlsx)</span>
                        </span>
                        <span className="text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
                          {filteredOrgs.length} зап.
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={filteredOrgs.length === 0}
                        onClick={() => {
                          setIsOverflowMenuOpen(false);
                          handleRunExport({ scope: 'filtered', format: 'csv' });
                        }}
                        className="w-full px-3 py-1.5 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 disabled:opacity-45 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span className="inline-flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                          <span>CSV (.csv)</span>
                        </span>
                        <span className="text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
                          {filteredOrgs.length} зап.
                        </span>
                      </button>

                      {selectedIds.length > 0 && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsOverflowMenuOpen(false);
                            handleRunExport({ scope: 'selected', format: 'xlsx' });
                          }}
                          className="w-full px-3 py-1.5 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" />
                            <span>Выбранные в Excel ({selectedIds.length})</span>
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsOverflowMenuOpen(false);
                          setExportModalConfig({
                            open: true,
                            scope: selectedIds.length > 0 ? 'selected' : 'filtered',
                            format: 'xlsx',
                          });
                        }}
                        className="w-full px-3 py-1.5 text-[12.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span>Настроить выборку и столбцы...</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible Advanced Filters Drawer (with accessible htmlFor labels) */}
        {isFiltersOpen && (
          <div className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label
                htmlFor="org-filter-type"
                className="block text-[12px] font-medium text-[#345064] dark:text-slate-300 mb-1"
              >
                Тип организации
              </label>
              <select
                id="org-filter-type"
                value={filters.orgType}
                onChange={(e) => updateFilter('orgType', e.target.value as OrgFiltersState['orgType'])}
                className="w-full h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
              >
                <option value="all">Все типы</option>
                <option value="legal_entity">Юридическое лицо (ЮЛ)</option>
                <option value="individual_entrepreneur">ИП</option>
                <option value="branch">Филиал</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="org-filter-doc-status"
                className="block text-[12px] font-medium text-[#345064] dark:text-slate-300 mb-1"
              >
                Статус документов
              </label>
              <select
                id="org-filter-doc-status"
                value={filters.docStatus}
                onChange={(e) =>
                  updateFilter('docStatus', e.target.value as OrgFiltersState['docStatus'])
                }
                className="w-full h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
              >
                <option value="all">Любой статус</option>
                <option value="ok">В норме</option>
                <option value="expiring">Истекает</option>
                <option value="expired">Просрочено</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="org-filter-has-opo"
                className="block text-[12px] font-medium text-[#345064] dark:text-slate-300 mb-1"
              >
                Наличие ОПО
              </label>
              <select
                id="org-filter-has-opo"
                value={filters.hasOpo}
                onChange={(e) => updateFilter('hasOpo', e.target.value as PresenceFilter)}
                className="w-full h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
              >
                <option value="all">Не важно</option>
                <option value="yes">Есть ОПО</option>
                <option value="no">Без ОПО</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="org-filter-hazard-class"
                className="block text-[12px] font-medium text-[#345064] dark:text-slate-300 mb-1"
              >
                Класс опасности ОПО
              </label>
              <select
                id="org-filter-hazard-class"
                value={filters.hazardClass}
                onChange={(e) =>
                  updateFilter('hazardClass', e.target.value as OrgFiltersState['hazardClass'])
                }
                className="w-full h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
              >
                <option value="all">Все классы (I–IV)</option>
                <option value="I">I класс</option>
                <option value="II">II класс</option>
                <option value="III">III класс</option>
                <option value="IV">IV класс</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="org-filter-has-exp"
                className="block text-[12px] font-medium text-[#345064] dark:text-slate-300 mb-1"
              >
                Наличие экспертиз ПБ
              </label>
              <select
                id="org-filter-has-exp"
                value={filters.hasExp}
                onChange={(e) => updateFilter('hasExp', e.target.value as PresenceFilter)}
                className="w-full h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
              >
                <option value="all">Не важно</option>
                <option value="yes">Есть экспертизы</option>
                <option value="no">Без экспертиз</option>
              </select>
            </div>
          </div>
        )}

        {/* Active Filter Tags */}
        {activeFilterChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#DFE6ED]/70 dark:border-slate-800">
            <span className="text-[12px] text-[#345064] dark:text-slate-400 mr-1">
              Выбрано:
            </span>
            {activeFilterChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-200 text-[12px] font-medium hover:bg-[#DFE6ED] transition-colors cursor-pointer"
              >
                <span>{chip.label}</span>
                <X className="w-3 h-3 text-[#345064]" />
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline ml-1 cursor-pointer"
            >
              Сбросить все
            </button>
          </div>
        )}
      </div>

      {/* Organizations Registry (Table or Cards) */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        {viewMode === 'table' && visibleColumns.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
            <div className="text-sm font-medium text-[#15324B] dark:text-slate-200">
              Все столбцы таблицы скрыты для текущей роли
            </div>
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => setIsColumnsModalOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            >
              Настроить столбцы
            </PearlButton>
          </div>
        ) : paginatedOrgs.length === 0 ? (
          <div className="p-12 text-center space-y-2.5">
            <Building2 className="w-8 h-8 mx-auto stroke-1 text-[#345064]/50" />
            <div className="font-semibold text-[#15324B] dark:text-slate-200 text-sm">
              Организации не найдены
            </div>
            <p className="text-[13px] text-[#345064] dark:text-slate-400 max-w-md mx-auto">
              Попробуйте изменить условия поиска или фильтров либо добавьте новую организацию в реестр.
            </p>
            <div className="pt-1 flex items-center justify-center gap-2">
              {activeFilterChips.length > 0 && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={resetAllFilters}
                  icon={<X className="w-3.5 h-3.5" />}
                >
                  Сбросить фильтры
                </PearlButton>
              )}
              {!isReadOnly && (
                <PearlButton
                  variant="primary"
                  size="sm"
                  onClick={() => setIsNewOrgOpen(true)}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Добавить организацию
                </PearlButton>
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-[#F5F7FA]/50 dark:bg-slate-950/20">
            {paginatedOrgs.map((org) => {
              const meta = orgMetaMap.get(org.id);
              const orgOpos = meta?.opos || [];
              const orgExps = meta?.exps || [];
              const docEval = meta?.docEval || {
                status: 'ok' as DocStatusKind,
                expiredCount: 0,
                expiringCount: 0,
                expiredItems: [],
                expiringItems: [],
              };
              const hazardClasses = meta?.hazardClasses || [];
              const isSelected = selectedIds.includes(org.id);

              return (
                <div
                  key={org.id}
                  onClick={() => setPreviewOrgId(org.id)}
                  className={`bg-white dark:bg-slate-900 border rounded-lg p-3.5 sm:p-4 flex flex-col justify-between gap-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#0358A1] ring-1 ring-[#0358A1]/30 bg-[#E8EFF3]/30 dark:bg-blue-950/20'
                      : previewOrgId === org.id
                      ? 'border-[#0358A1]/70 bg-[#E8EFF3]/20 dark:bg-sky-950/15'
                      : 'border-[#DFE6ED] dark:border-slate-800 hover:border-[#0358A1]/50'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}}
                          onClick={(e) => toggleSelectOne(org.id, e)}
                          aria-label={`Выбрать ${org.name}`}
                          className="mt-1 w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1] cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[14.5px] font-semibold text-[#0358A1] dark:text-sky-400 leading-snug">
                              {org.name}
                            </span>
                            <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300">
                              {ORG_TYPE_SHORT_LABELS[getOrgType(org)]}
                            </span>
                            {org.archived && (
                              <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-[#965510]">
                                Архив
                              </span>
                            )}
                          </div>
                          <div className="text-[12.5px] text-[#345064] dark:text-slate-400 tabular-nums mt-0.5">
                            ИНН: {org.inn}
                            {org.contactPerson ? ` · ${org.contactPerson}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* OPO & Expertises Summary */}
                    <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700/80">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openOrganizationDetail(org.id, 'opos');
                        }}
                        className="text-left cursor-pointer group/cardopo"
                      >
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400">ОПО</div>
                        <div className="text-[13.5px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 group-hover/cardopo:text-[#0358A1]">
                          {orgOpos.length} {pluralizeRu(orgOpos.length, 'объект', 'объекта', 'объектов')}
                        </div>
                        {hazardClasses.length > 0 && (
                          <div className="flex items-center gap-1 mt-1 flex-wrap">
                            {hazardClasses.map((cls) => (
                              <span
                                key={cls}
                                className="text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-300"
                              >
                                {cls} кл.
                              </span>
                            ))}
                          </div>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openOrganizationDetail(org.id, 'expertises');
                        }}
                        className="text-left cursor-pointer group/cardexp"
                      >
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400">Экспертизы ПБ</div>
                        <div className="text-[13.5px] font-semibold tabular-nums text-[#0358A1] dark:text-sky-400 group-hover/cardexp:underline">
                          {orgExps.length} {pluralizeRu(orgExps.length, 'экспертиза', 'экспертизы', 'экспертиз')}
                        </div>
                      </button>
                    </div>

                    {/* Contacts */}
                    {(org.phone || org.email) && (
                      <div className="space-y-1 text-[12.5px] text-[#345064] dark:text-slate-400">
                        {org.phone && (
                          <div className="flex items-center gap-1.5 tabular-nums text-[#15324B] dark:text-slate-200">
                            <Phone className="w-3.5 h-3.5 text-[#345064]/70 shrink-0" />
                            <span>{org.phone}</span>
                          </div>
                        )}
                        {org.email && (
                          <div className="flex items-center gap-1.5 truncate">
                            <Mail className="w-3.5 h-3.5 text-[#345064]/70 shrink-0" />
                            <span title={org.email} className="truncate">
                              {org.email}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Document Status + Action */}
                  <div
                    className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {docEval.status === 'expired' ? (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#BA2138] dark:text-rose-400 tabular-nums">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Просрочено ({docEval.expiredCount})</span>
                      </span>
                    ) : docEval.status === 'expiring' ? (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#965510] dark:text-amber-400 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>Истекает ({docEval.expiringCount})</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0E7354] dark:text-emerald-400">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>В норме</span>
                      </span>
                    )}

                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openOrganizationDetail(org.id, 'overview')}
                        className="h-7 px-2.5 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[12px] font-medium text-[#15324B] dark:text-slate-200 cursor-pointer"
                      >
                        Открыть
                      </button>
                      {!isReadOnly && !org.archived && (
                        <button
                          type="button"
                          onClick={(e) => handleStartEdit(org, e)}
                          title="Редактировать"
                          className="h-7 w-7 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 text-[#345064] dark:text-slate-300 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <OrganizationsTable
            organizations={paginatedOrgs}
            orgMetaMap={orgMetaMap}
            visibleColumns={visibleColumns}
            columnPrefs={columnPrefs}
            density={density}
            activePreviewOrgId={previewOrgId}
            selectedIds={selectedIds}
            expandedIds={expandedIds}
            allPageSelected={allPageSelected}
            isReadOnly={isReadOnly}
            sortBy={filters.sortBy}
            openMenuOrgId={openMenuOrgId}
            totalFilteredCount={filteredOrgs.length}
            isArchivedView={quickView === 'archived'}
            onToggleSelectAllPage={toggleSelectAllPage}
            onToggleSelectOne={toggleSelectOne}
            onToggleExpandRow={toggleExpandRow}
            onSortColumn={(sortableKey) => {
              if (filters.sortBy === sortableKey) {
                updateFilter('sortOrder', filters.sortOrder === 'asc' ? 'desc' : 'asc');
              } else {
                setActiveViewId(null);
                setFilters((prev) => ({
                  ...prev,
                  sortBy: sortableKey,
                  sortOrder: sortableKey === 'name' ? 'asc' : 'desc',
                }));
              }
            }}
            onPreviewOrg={(orgId) => setPreviewOrgId(orgId)}
            onOpenOrgDetail={openOrganizationDetail}
            onToggleMenu={setOpenMenuOrgId}
            onStartEdit={handleStartEdit}
            onStartDelete={handleStartDelete}
            onToggleArchive={setOrgArchived}
            onComposeEmail={(orgId) => setEmailModalOrgId(orgId)}
            onBulkExport={(format: OrgExportFormat = 'xlsx') =>
              handleRunExport({ scope: 'selected', format })
            }
            onOpenExportModal={() =>
              setExportModalConfig({
                open: true,
                scope: 'selected',
                format: 'xlsx',
              })
            }
            onBulkArchive={handleBulkArchive}
            onBulkDelete={() => setIsBulkDeleteOpen(true)}
            onSelectAllFiltered={selectAllFiltered}
            onClearSelection={() => setSelectedIds([])}
          />
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/60 flex items-center justify-between text-xs text-[#345064] dark:text-slate-400">
            <div className="tabular-nums">
              Показано {(safePage - 1) * itemsPerPage + 1} –{' '}
              {Math.min(safePage * itemsPerPage, filteredOrgs.length)} из {filteredOrgs.length}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
                className="w-7 h-7 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-45 cursor-pointer"
              >
                «
              </button>
              <span className="px-2 font-semibold text-xs tabular-nums text-[#15324B] dark:text-slate-200">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage === totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))
                }
                className="w-7 h-7 rounded border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 disabled:opacity-45 cursor-pointer"
              >
                »
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Dialog */}
      <OrganizationDialog isOpen={isNewOrgOpen} onClose={() => setIsNewOrgOpen(false)} />

      {/* Edit Dialog */}
      <OrganizationDialog
        isOpen={isEditDialogOpen}
        onClose={() => {
          setIsEditDialogOpen(false);
          setOrgToEdit(null);
        }}
        orgToEdit={orgToEdit}
      />

      {/* Detail Drawer Modal */}
      <OrganizationDetailModal
        isOpen={!!selectedOrgId}
        orgId={selectedOrgId}
        onClose={() => setSelectedOrgId(null)}
        onEditOrg={() => {
          const org = organizations.find((o) => o.id === selectedOrgId);
          if (org) handleStartEdit(org);
        }}
        onComposeEmail={(orgId) => setEmailModalOrgId(orgId)}
      />

      {/* Non-blocking Right Quick Preview Drawer */}
      {(() => {
        const previewIdx = previewOrgId
          ? filteredOrgs.findIndex((o) => o.id === previewOrgId)
          : -1;
        const previewOrg =
          previewIdx >= 0
            ? filteredOrgs[previewIdx]
            : previewOrgId
            ? organizations.find((o) => o.id === previewOrgId) || null
            : null;
        return (
          <OrgQuickPreviewDrawer
            org={selectedOrgId ? null : previewOrg}
            meta={previewOrg ? orgMetaMap.get(previewOrg.id) : undefined}
            isReadOnly={isReadOnly}
            canPrev={previewIdx > 0}
            canNext={previewIdx >= 0 && previewIdx < filteredOrgs.length - 1}
            positionLabel={
              previewIdx >= 0 ? `${previewIdx + 1}/${filteredOrgs.length}` : undefined
            }
            onPrev={() => {
              if (previewIdx > 0) {
                setPreviewOrgId(filteredOrgs[previewIdx - 1].id);
              }
            }}
            onNext={() => {
              if (previewIdx >= 0 && previewIdx < filteredOrgs.length - 1) {
                setPreviewOrgId(filteredOrgs[previewIdx + 1].id);
              }
            }}
            onClose={() => setPreviewOrgId(null)}
            onOpenFullCard={(orgId, subTab) => {
              setPreviewOrgId(null);
              openOrganizationDetail(orgId, subTab || 'overview');
            }}
            onEditOrg={(org) => {
              setPreviewOrgId(null);
              handleStartEdit(org);
            }}
            onComposeEmail={(orgId) => setEmailModalOrgId(orgId)}
          />
        );
      })()}

      {/* Floating Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <OrgBulkActionBar
          selectedCount={selectedIds.length}
          totalFilteredCount={filteredOrgs.length}
          isArchivedView={quickView === 'archived'}
          hasActiveSelected={selectedOrgsList.some((o) => !o.archived)}
          hasArchivedSelected={selectedOrgsList.some((o) => Boolean(o.archived))}
          isReadOnly={isReadOnly}
          onExportSelected={(format: OrgExportFormat = 'xlsx') =>
            handleRunExport({ scope: 'selected', format })
          }
          onOpenExportModal={() =>
            setExportModalConfig({
              open: true,
              scope: 'selected',
              format: 'xlsx',
            })
          }
          onComposeEmail={handleOpenBulkOrgEmail}
          onArchiveSelected={handleBulkArchive}
          onDeleteSelected={() => setIsBulkDeleteOpen(true)}
          onSelectAllFiltered={selectAllFiltered}
          onClearSelection={() => setSelectedIds([])}
        />
      )}

      {/* Email Compose Modal */}
      <ExpertiseEmailModal
        isOpen={Boolean(emailModalOrgId) || Boolean(bulkEmailTargets && bulkEmailTargets.length > 0)}
        onClose={() => {
          setEmailModalOrgId(null);
          setBulkEmailTargets(null);
        }}
        initialOrganizationId={emailModalOrgId}
        bulkTargets={bulkEmailTargets}
      />

      {/* Delete Confirmation with explicit consequences */}
      <ConfirmDialog
        isOpen={!!orgToDelete}
        title="Удаление организации"
        message={
          orgToDelete
            ? `Вы действительно хотите безвозвратно удалить организацию «${orgToDelete.name}»? ${deleteImpact?.summaryText || ''}`
            : ''
        }
        confirmText="Удалить организацию"
        isDestructive
        onConfirm={() => {
          if (orgToDelete) {
            deleteOrg(orgToDelete.id);
            setSelectedIds((prev) => prev.filter((id) => id !== orgToDelete.id));
            setOrgToDelete(null);
          }
        }}
        onCancel={() => setOrgToDelete(null)}
      />

      {/* Bulk Delete Confirmation */}
      <ConfirmDialog
        isOpen={isBulkDeleteOpen}
        title="Массовое удаление организаций"
        message={`Вы действительно хотите безвозвратно удалить выбранные организации (${selectedIds.length})? Все связанные ОПО, документы и экспертизы этих организаций будут удалены из CRM. Если нужно сохранить данные, используйте архивирование.`}
        confirmText={`Удалить (${selectedIds.length})`}
        isDestructive
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setIsBulkDeleteOpen(false)}
      />

      <TableColumnsConfigModal
        isOpen={isColumnsModalOpen}
        onClose={() => setIsColumnsModalOpen(false)}
        scope={{ type: 'table', tableId: 'organizations' }}
        title="Столбцы таблицы «Организации»"
      />

      <OrgExportModal
        isOpen={exportModalConfig.open}
        onClose={() => setExportModalConfig((prev) => ({ ...prev, open: false }))}
        initialScope={exportModalConfig.scope}
        initialFormat={exportModalConfig.format}
        filteredCount={filteredOrgs.length}
        selectedCount={selectedIds.length}
        totalCount={organizations.length}
        activeCount={activeOrgsCount}
        archivedCount={archivedOrgsCount}
        filterSummary={exportFilterSummary}
        onConfirmExport={({ scope, format, columnsMode }) =>
          handleRunExport({ scope, format, columnsMode })
        }
      />
    </div>
  );
};
