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
import { getVisibleConfigItems } from '../../lib/ui-config';
import { DashboardView } from '../dashboard/DashboardView';
import { ExpertiseEmailModal } from '../expertises/ExpertiseEmailModal';
import { OrganizationDialog } from './OrganizationDialog';
import { OrganizationDetailModal } from './OrganizationDetailModal';
import { OrgExportModal } from './OrgExportModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Building2,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Search,
  Plus,
  FileSpreadsheet,
  FileText,
  Download,
  Phone,
  Mail,
  ChevronRight,
  ChevronDown,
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

const normalizeSearchText = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeCode = (value?: string): string =>
  (value || '').toLowerCase().replace(/\s+/g, '');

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

const matchesOrgSearch = (
  org: Organization,
  orgOpos: HazardObject[],
  rawQuery: string
): boolean => {
  const normalizedQuery = normalizeSearchText(rawQuery);
  const compactQuery = normalizeCode(rawQuery);
  if (!normalizedQuery && !compactQuery) return true;

  const matchName =
    normalizeSearchText(org.name).includes(normalizedQuery) ||
    (org.name || '').toLowerCase().includes(rawQuery.toLowerCase().trim());
  const matchInn =
    (org.inn || '').toLowerCase().includes(rawQuery.toLowerCase().trim()) ||
    (compactQuery.length > 0 && normalizeCode(org.inn).includes(compactQuery));

  if (matchName || matchInn) return true;

  const matchLegalForm = normalizeSearchText(org.legalForm).includes(normalizedQuery);
  const matchContact = normalizeSearchText(org.contactPerson).includes(normalizedQuery);
  const matchDirector = normalizeSearchText(org.director).includes(normalizedQuery);
  const matchAddress = normalizeSearchText(org.address).includes(normalizedQuery);
  const matchRegId =
    compactQuery.length > 0 &&
    (normalizeCode(org.ogrn).includes(compactQuery) ||
      normalizeCode(org.ogrnip).includes(compactQuery) ||
      normalizeCode(org.kpp).includes(compactQuery));
  const matchOpo = orgOpos.some(
    (opo) =>
      normalizeSearchText(opo.name).includes(normalizedQuery) ||
      (compactQuery.length > 0 && normalizeCode(opo.regNumber).includes(compactQuery))
  );

  return matchLegalForm || matchContact || matchDirector || matchAddress || matchRegId || matchOpo;
};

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
  onArchiveSelected,
  onDeleteSelected,
  onSelectAllFiltered,
  onClearSelection,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  if (selectedCount === 0) return null;

  const canSelectAllFiltered =
    typeof totalFilteredCount === 'number' &&
    totalFilteredCount > selectedCount &&
    Boolean(onSelectAllFiltered);

  const showArchiveAction = !isReadOnly && Boolean(onArchiveSelected) && (hasActiveSelected || !isArchivedView);
  const showRestoreAction = !isReadOnly && Boolean(onArchiveSelected) && (hasArchivedSelected || isArchivedView);

  return (
    <div
      role="region"
      aria-label="Массовые действия с выбранными организациями"
      className="bg-[#E8EFF3] dark:bg-slate-800/90 border-b border-[#0358A1]/25 dark:border-slate-700 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 tabular-nums">
          Выбрано: {selectedCount}
        </span>

        {canSelectAllFiltered && (
          <button
            type="button"
            onClick={onSelectAllFiltered}
            className="text-[12.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer tabular-nums"
          >
            Выбрать все ({totalFilteredCount})
          </button>
        )}

        {onClearSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-[12.5px] font-medium text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white cursor-pointer"
          >
            Снять выделение
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {onExportSelected && (
          <>
            <button
              type="button"
              onClick={() => onExportSelected('xlsx')}
              className="h-8 px-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Экспортировать выбранные в Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => onExportSelected('csv')}
              className="h-8 px-2.5 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Экспортировать выбранные в CSV (.csv)"
            >
              <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
              <span>CSV</span>
            </button>
          </>
        )}

        {showArchiveAction && !isArchivedView && (
          <button
            type="button"
            onClick={() => onArchiveSelected?.(true)}
            className="h-8 px-3 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5 text-[#965510]" />
            <span>В архив</span>
          </button>
        )}

        {showRestoreAction && (isArchivedView || hasArchivedSelected) && (
          <button
            type="button"
            onClick={() => onArchiveSelected?.(false)}
            className="h-8 px-3 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[12.5px] font-medium text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1]" />
            <span>Восстановить</span>
          </button>
        )}

        {!isReadOnly && onDeleteSelected && (
          <button
            type="button"
            onClick={onDeleteSelected}
            className="h-8 px-3 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 text-[12.5px] font-medium text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Удалить</span>
          </button>
        )}

        {/* Unified Bulk Action Menu Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            className="h-8 px-2.5 rounded-md bg-[#0358A1] hover:bg-[#024785] text-white text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span>Действия</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setIsMenuOpen(false)} />
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-60 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-lg py-1 z-30 text-left"
              >
                {onExportSelected && (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onExportSelected('xlsx');
                      }}
                      className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />
                      <span>Экспорт в Excel (.xlsx) — {selectedCount}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onExportSelected('csv');
                      }}
                      className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
                      <span>Экспорт в CSV (.csv) — {selectedCount}</span>
                    </button>
                  </>
                )}

                {onOpenExportModal && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenExportModal();
                    }}
                    className="w-full px-3 py-2 text-xs text-[#0358A1] dark:text-sky-400 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Настроить параметры экспорта...</span>
                  </button>
                )}

                {showArchiveAction && !isArchivedView && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onArchiveSelected?.(true);
                    }}
                    className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5 text-[#965510]" />
                    <span>Архивировать выбранные</span>
                  </button>
                )}

                {showRestoreAction && (isArchivedView || hasArchivedSelected) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onArchiveSelected?.(false);
                    }}
                    className="w-full px-3 py-2 text-xs text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
                  >
                    <ArchiveRestore className="w-3.5 h-3.5 text-[#0358A1]" />
                    <span>Восстановить из архива</span>
                  </button>
                )}

                {!isReadOnly && onDeleteSelected && (
                  <>
                    <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onDeleteSelected();
                      }}
                      className="w-full px-3 py-2 text-xs text-[#BA2138] dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Удалить выбранные ({selectedCount})</span>
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export interface OrganizationsTableProps {
  organizations: Organization[];
  orgMetaMap: Map<string, OrgMetaItem>;
  visibleColumns: { id: string; label: string }[];
  columnPrefs?: OrgTableColumnPrefs;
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
  const selectedOrgsOnTable = organizations.filter((o) => selectedIds.includes(o.id));
  const hasActiveSelected = selectedOrgsOnTable.some((o) => !o.archived);
  const hasArchivedSelected = selectedOrgsOnTable.some((o) => Boolean(o.archived));

  return (
    <div>
      {selectedIds.length > 0 && (
        <OrgBulkActionBar
          selectedCount={selectedIds.length}
          totalFilteredCount={totalFilteredCount}
          isArchivedView={isArchivedView}
          hasActiveSelected={hasActiveSelected}
          hasArchivedSelected={hasArchivedSelected}
          isReadOnly={isReadOnly}
          onExportSelected={onBulkExport}
          onOpenExportModal={onOpenExportModal}
          onArchiveSelected={onBulkArchive}
          onDeleteSelected={onBulkDelete}
          onSelectAllFiltered={onSelectAllFiltered}
          onClearSelection={onClearSelection}
        />
      )}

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
                    <td key={colId} className={`py-2 px-3.5 align-middle min-w-[240px] max-w-[360px] ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                    <td key={colId} className={`py-2 px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                    <td key={colId} className={`py-2 px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                    <td key={colId} className={`py-2 px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                    <td key={colId} className={`py-2 px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                    <td key={colId} className={`py-2 px-3.5 align-middle whitespace-nowrap ${COLUMN_PRIORITY_CLASS[colId] || ''} ${zoneBorder}`}>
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
                      className={`py-2 px-3.5 align-middle text-right whitespace-nowrap ${ACTIONS_STICKY_CLASS}`}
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

            return (
              <React.Fragment key={org.id}>
                <tr
                  onClick={() => onOpenOrgDetail(org.id, 'overview')}
                  className={`group/row h-[68px] bg-white dark:bg-slate-900 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#E8EFF3]/75 dark:bg-blue-950/30'
                      : isExpanded
                      ? 'bg-[#E8EFF3]/50 dark:bg-slate-800/45'
                      : 'hover:bg-[#E8EFF3]/55 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <td
                    className="py-2 pl-3.5 pr-1 align-middle"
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
                  <td className="py-2 px-1 align-middle border-r border-[#DFE6ED]/50 dark:border-slate-800/60">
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
    globalSearch,
    setGlobalSearch,
    orgQuickViewFilter: quickView,
    setOrgQuickViewFilter: setQuickView,
    currentUser,
    uiConfig,
    addToast,
  } = useApp();

  const [localSearch, setLocalSearch] = useState('');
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
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isSavedViewsOpen, setIsSavedViewsOpen] = useState(false);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);
  const [isColumnsPopoverOpen, setIsColumnsPopoverOpen] = useState(false);
  const [emailModalOrgId, setEmailModalOrgId] = useState<string | null>(null);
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
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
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
  }, [globalSearch, localSearch, quickView, filters]);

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
    setLocalSearch('');
    if (globalSearch) setGlobalSearch('');
  };

  const applySavedView = (view: SavedOrgView) => {
    setActiveViewId(view.id);
    const nextFilters = { ...DEFAULT_FILTERS, ...view.filters };
    setQuickView(nextFilters.quickView);
    setFilters(nextFilters);
    if (typeof view.search === 'string') {
      setLocalSearch(view.search);
    } else {
      setLocalSearch('');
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
      search: localSearch.trim() || undefined,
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
    if (localSearch.trim()) {
      chips.push({
        key: 'localSearch',
        label: `Поиск: «${localSearch.trim()}»`,
        onClear: () => setLocalSearch(''),
      });
    }
    if (globalSearch.trim()) {
      chips.push({
        key: 'globalSearch',
        label: `Глобальный поиск: «${globalSearch.trim()}»`,
        onClear: () => setGlobalSearch(''),
      });
    }
    return chips;
  }, [filters, localSearch, globalSearch]);

  const advancedFilterCount =
    (filters.orgType !== 'all' ? 1 : 0) +
    (filters.docStatus !== 'all' ? 1 : 0) +
    (filters.hasOpo !== 'all' ? 1 : 0) +
    (filters.hazardClass !== 'all' ? 1 : 0) +
    (filters.hasExp !== 'all' ? 1 : 0);

  // Filter and sort
  const filteredOrgs = useMemo(() => {
    const hasLocal = localSearch.trim().length > 0;
    const hasGlobal = globalSearch.trim().length > 0;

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

        if (hasLocal && !matchesOrgSearch(org, orgOpos, localSearch)) return false;
        if (hasGlobal && !matchesOrgSearch(org, orgOpos, globalSearch)) return false;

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
  }, [organizations, orgMetaMap, globalSearch, localSearch, quickView, filters]);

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

  const exportFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (quickView === 'attention') parts.push('Представление: Требуют внимания');
    else if (quickView === 'archived') parts.push('Представление: Архив');
    else parts.push('Представление: Активные');

    if (localSearch.trim() || globalSearch.trim()) {
      parts.push(`Поиск: «${(localSearch || globalSearch).trim()}»`);
    }
    if (activeFilterChips.length > 0) {
      parts.push(`Фильтры: ${activeFilterChips.length}`);
    }
    return parts.join(' · ');
  }, [quickView, localSearch, globalSearch, activeFilterChips]);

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
    <div className="space-y-4 max-w-[1680px] mx-auto">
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

      {/* 3. Compact Registry Control Panel */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2.5 space-y-2.5">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2">
          {/* Search */}
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#345064]/70 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Поиск по названию организации, ИНН, ОПО или контактному лицу"
              placeholder="Поиск по названию, ИНН, ОПО или контакту..."
              className="w-full h-8 pl-8 pr-7 bg-[#F5F7FA] dark:bg-slate-800/80 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[12.5px] text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/65 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 focus:border-[#0358A1] transition-colors"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setCurrentPage(1);
                }}
                aria-label="Очистить поиск"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#345064] hover:text-[#15324B] dark:hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quick Views Segmented Control */}
          <div
            role="group"
            aria-label="Фильтр представлений организаций"
            className="inline-flex items-center p-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 h-8 shrink-0"
          >
            <button
              type="button"
              aria-pressed={quickView === 'all'}
              onClick={() => handleQuickViewChange('all')}
              className={`h-7 px-2 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                quickView === 'all'
                  ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-2xs'
                  : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
              }`}
            >
              Все <span className="tabular-nums opacity-75">({activeOrgsCount})</span>
            </button>
            <button
              type="button"
              aria-pressed={quickView === 'attention'}
              onClick={() => handleQuickViewChange('attention')}
              className={`h-7 px-2 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                quickView === 'attention'
                  ? 'bg-white dark:bg-slate-900 text-[#BA2138] dark:text-rose-400 shadow-2xs'
                  : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
              }`}
            >
              Внимание <span className="tabular-nums opacity-75">({attentionOrgsCount})</span>
            </button>
            <button
              type="button"
              aria-pressed={quickView === 'archived'}
              onClick={() => handleQuickViewChange('archived')}
              className={`h-7 px-2 rounded text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                quickView === 'archived'
                  ? 'bg-white dark:bg-slate-900 text-[#15324B] dark:text-white shadow-2xs'
                  : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
              }`}
            >
              Архив <span className="tabular-nums opacity-75">({archivedOrgsCount})</span>
            </button>
          </div>

          {/* Compact Controls Group */}
          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setIsFiltersOpen((prev) => !prev)}
              className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isFiltersOpen || advancedFilterCount > 0
                  ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                  : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA]'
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

            {/* Saved Views Popover */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={isSavedViewsOpen}
                onClick={() => setIsSavedViewsOpen((prev) => !prev)}
                className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSavedViewsOpen || activeSavedView
                    ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                    : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                }`}
                title="Сохранённые виды и выборки"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{activeSavedView ? activeSavedView.name : 'Виды'}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {isSavedViewsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsSavedViewsOpen(false)}
                  />
                  <div className="absolute right-0 top-9 w-64 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-lg p-2 z-30 space-y-1.5">
                    <div className="px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#345064]/80 dark:text-slate-400">
                      Сохранённые виды
                    </div>
                    <div className="space-y-1">
                      {allSavedViews.map((view) => {
                        const isViewActive = activeViewId === view.id;
                        return (
                          <div key={view.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                applySavedView(view);
                                setIsSavedViewsOpen(false);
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
                                className="p-1 text-[#345064]/70 hover:text-[#BA2138] rounded cursor-pointer"
                                title="Удалить вид"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-1.5 border-t border-[#DFE6ED] dark:border-slate-800">
                      {!isSavingView ? (
                        <button
                          type="button"
                          onClick={() => setIsSavingView(true)}
                          className="w-full px-2 py-1.5 rounded text-left text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          + Сохранить текущий вид
                        </button>
                      ) : (
                        <form onSubmit={handleSaveCustomView} className="flex items-center gap-1">
                          <input
                            type="text"
                            value={newViewName}
                            onChange={(e) => setNewViewName(e.target.value)}
                            placeholder="Название..."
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
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-expanded={isColumnsPopoverOpen}
                onClick={() => setIsColumnsPopoverOpen((prev) => !prev)}
                className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isColumnsPopoverOpen || activeColumnPrefCount < totalColumnPrefCount
                    ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                    : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                }`}
                title="Выбрать отображаемые столбцы таблицы"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Столбцы</span>
                {activeColumnPrefCount < totalColumnPrefCount && (
                  <span className="px-1.5 py-0.2 rounded bg-[#0358A1] text-white text-[10.5px] font-semibold tabular-nums">
                    {activeColumnPrefCount}/{totalColumnPrefCount}
                  </span>
                )}
              </button>

              {isColumnsPopoverOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsColumnsPopoverOpen(false)}
                  />
                  <div className="absolute right-0 top-9 w-64 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-lg p-2.5 z-30 space-y-2">
                    <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[#DFE6ED] dark:border-slate-800">
                      <span className="text-[12px] font-semibold text-[#15324B] dark:text-slate-100">
                        Отображаемые столбцы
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

                    <div className="space-y-1">
                      <div className="flex items-center justify-between px-2 py-1 rounded text-[12.5px] text-[#345064] dark:text-slate-400 opacity-80">
                        <span>Организация</span>
                        <span className="text-[11px]">всегда</span>
                      </div>
                      {COLUMN_PREF_OPTIONS.map((opt) => {
                        const checked = columnPrefs[opt.key];
                        return (
                          <label
                            key={opt.key}
                            className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer text-[13px] text-[#15324B] dark:text-slate-200"
                          >
                            <span>{opt.label}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleColumnPref(opt.key)}
                              className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1] cursor-pointer"
                            />
                          </label>
                        );
                      })}
                    </div>

                    <div className="pt-1.5 border-t border-[#DFE6ED] dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setIsColumnsPopoverOpen(false);
                          setIsColumnsModalOpen(true);
                        }}
                        className="w-full px-2 py-1.5 rounded text-left text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 flex items-center justify-between cursor-pointer"
                      >
                        <span>Порядок и доступ по ролям</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                aria-expanded={isExportMenuOpen}
                aria-haspopup="menu"
                onClick={() => setIsExportMenuOpen((prev) => !prev)}
                className={`h-8 px-2.5 rounded-md border text-[12.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isExportMenuOpen
                    ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/40 text-[#0358A1] dark:text-sky-300'
                    : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                }`}
                title="Экспорт реестра организаций в Excel или CSV"
              >
                <Download className="w-3.5 h-3.5 text-[#0E7354]" />
                <span>Экспорт</span>
                <ChevronDown
                  className={`w-3 h-3 text-[#345064] transition-transform ${
                    isExportMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isExportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setIsExportMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-9 w-72 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-lg py-1.5 z-30 text-left"
                  >
                    <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#345064]/80 dark:text-slate-400">
                      Текущий список ({filteredOrgs.length})
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={filteredOrgs.length === 0}
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        handleRunExport({ scope: 'filtered', format: 'xlsx' });
                      }}
                      className="w-full px-3 py-2 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 disabled:opacity-45 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed"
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
                        setIsExportMenuOpen(false);
                        handleRunExport({ scope: 'filtered', format: 'csv' });
                      }}
                      className="w-full px-3 py-2 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 disabled:opacity-45 flex items-center justify-between gap-2 cursor-pointer disabled:cursor-not-allowed"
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
                      <>
                        <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                        <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#345064]/80 dark:text-slate-400">
                          Выбранные ({selectedIds.length})
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsExportMenuOpen(false);
                            handleRunExport({ scope: 'selected', format: 'xlsx' });
                          }}
                          className="w-full px-3 py-2 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354] shrink-0" />
                            <span>Выбранные в Excel (.xlsx)</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsExportMenuOpen(false);
                            handleRunExport({ scope: 'selected', format: 'csv' });
                          }}
                          className="w-full px-3 py-2 text-[12.5px] text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <FileText className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                            <span>Выбранные в CSV (.csv)</span>
                          </span>
                        </button>
                      </>
                    )}

                    <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsExportMenuOpen(false);
                        setExportModalConfig({
                          open: true,
                          scope: selectedIds.length > 0 ? 'selected' : 'filtered',
                          format: 'xlsx',
                        });
                      }}
                      className="w-full px-3 py-2 text-[12.5px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span>Настроить выборку и столбцы...</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Sort compact */}
            <div className="inline-flex items-center gap-1">
              <select
                aria-label="Сортировка организаций"
                value={filters.sortBy}
                onChange={(e) => updateFilter('sortBy', e.target.value as OrgFiltersState['sortBy'])}
                className="h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-[12px] text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
              >
                <option value="date">По дате</option>
                <option value="name">По названию</option>
                <option value="opos">По ОПО</option>
                <option value="status">По документам</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  updateFilter('sortOrder', filters.sortOrder === 'asc' ? 'desc' : 'asc')
                }
                className="h-8 w-8 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F5F7FA] inline-flex items-center justify-center text-[#345064] dark:text-slate-300 cursor-pointer"
                title="Изменить направление сортировки"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* View Switcher: Table / Cards */}
            <div
              role="group"
              aria-label="Режим отображения реестра организаций"
              className="inline-flex items-center p-0.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 h-8"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'table'}
                onClick={() => handleSetViewMode('table')}
                className={`h-7 px-2 rounded text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED]/70 dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                }`}
                title="Табличный вид"
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Таблица</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'cards'}
                onClick={() => handleSetViewMode('cards')}
                className={`h-7 px-2 rounded text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED]/70 dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
                }`}
                title="Карточный вид"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Карточки</span>
              </button>
            </div>
          </div>
        </div>

        {/* Collapsible Advanced Filters Drawer */}
        {isFiltersOpen && (
          <div className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Тип организации
              </label>
              <select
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
              <label className="block text-[12px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Статус документов
              </label>
              <select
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
              <label className="block text-[12px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Наличие ОПО
              </label>
              <select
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
              <label className="block text-[12px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Класс опасности ОПО
              </label>
              <select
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
              <label className="block text-[12px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                Наличие экспертиз ПБ
              </label>
              <select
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
        {viewMode === 'cards' && selectedIds.length > 0 && (
          <OrgBulkActionBar
            selectedCount={selectedIds.length}
            totalFilteredCount={filteredOrgs.length}
            isArchivedView={quickView === 'archived'}
            hasActiveSelected={organizations.some((o) => selectedIds.includes(o.id) && !o.archived)}
            hasArchivedSelected={organizations.some((o) => selectedIds.includes(o.id) && Boolean(o.archived))}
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
            onArchiveSelected={handleBulkArchive}
            onDeleteSelected={() => setIsBulkDeleteOpen(true)}
            onSelectAllFiltered={selectAllFiltered}
            onClearSelection={() => setSelectedIds([])}
          />
        )}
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
                  onClick={() => openOrganizationDetail(org.id, 'overview')}
                  className={`bg-white dark:bg-slate-900 border rounded-lg p-4 flex flex-col justify-between gap-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#0358A1] ring-1 ring-[#0358A1]/30 bg-[#E8EFF3]/30 dark:bg-blue-950/20'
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

      {/* Email Compose Modal */}
      <ExpertiseEmailModal
        isOpen={Boolean(emailModalOrgId)}
        onClose={() => setEmailModalOrgId(null)}
        initialOrganizationId={emailModalOrgId}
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
