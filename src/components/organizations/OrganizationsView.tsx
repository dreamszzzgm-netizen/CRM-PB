import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Organization, getOrgType, ORG_TYPE_SHORT_LABELS } from '../../types';
import { exportOrganizationsXLS } from '../../lib/export-xls';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { OrganizationDialog } from './OrganizationDialog';
import { OrganizationDetailModal } from './OrganizationDetailModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Building2,
  ShieldCheck,
  AlertTriangle,
  Search,
  Plus,
  FileSpreadsheet,
  Phone,
  Mail,
  ChevronRight,
  Edit2,
  Trash2,
  ArrowUpDown,
  SlidersHorizontal,
  Archive,
  ArchiveRestore,
  X,
} from 'lucide-react';

const normalizeSearchText = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeCode = (value?: string): string =>
  (value || '').toLowerCase().replace(/\s+/g, '');

const matchesOrgSearch = (org: Organization, rawQuery: string): boolean => {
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
    (compactQuery.length > 0 &&
      (normalizeCode(org.ogrn).includes(compactQuery) ||
        normalizeCode(org.ogrnip).includes(compactQuery) ||
        normalizeCode(org.kpp).includes(compactQuery)));

  return matchLegalForm || matchContact || matchDirector || matchAddress || matchRegId;
};

export const OrganizationsView: React.FC = () => {
  const {
    organizations,
    hazardObjects,
    expertises,
    selectedOrgId,
    setSelectedOrgId,
    isNewOrgOpen,
    setIsNewOrgOpen,
    deleteOrg,
    setOrgArchived,
    globalSearch,
    setGlobalSearch,
    currentUser,
    uiConfig,
  } = useApp();

  const [localSearch, setLocalSearch] = useState('');
  const [onlyExpiredFilter, setOnlyExpiredFilter] = useState(false);
  const [sortBy, setSortBy] = useState<'name' | 'date' | 'opos'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Modals state
  const [orgToEdit, setOrgToEdit] = useState<Organization | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [orgToDelete, setOrgToDelete] = useState<Organization | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const isReadOnly = currentUser.role === 'viewer';

  const visibleColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.organizations, currentUser.role),
    [uiConfig.tables.organizations, currentUser.role]
  );

  // Overall Statistics
  const totalOrgs = organizations.length;
  const totalOpos = hazardObjects.length;
  const totalExps = expertises.length;
  const totalExpiredDocs = organizations.reduce((acc, o) => acc + (o.expiredDocs || 0), 0);
  const totalExpiredExps = organizations.reduce((acc, o) => acc + (o.expiredExpertise || 0), 0);

  useEffect(() => {
    setCurrentPage(1);
  }, [globalSearch, localSearch, onlyExpiredFilter, showArchived]);

  // Filter and sort
  const filteredOrgs = useMemo(() => {
    const hasLocal = localSearch.trim().length > 0;
    const hasGlobal = globalSearch.trim().length > 0;

    return organizations
      .filter((org) => showArchived || !org.archived)
      .filter((org) => {
        if (hasLocal && !matchesOrgSearch(org, localSearch)) return false;
        if (hasGlobal && !matchesOrgSearch(org, globalSearch)) return false;

        // Only expired filter
        if (onlyExpiredFilter) {
          if ((org.expiredDocs || 0) === 0 && (org.expiredExpertise || 0) === 0) return false;
        }

        return true;
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortBy === 'name') {
          diff = a.name.localeCompare(b.name, 'ru');
        } else if (sortBy === 'date') {
          diff = new Date(a.addedDate).getTime() - new Date(b.addedDate).getTime();
        } else if (sortBy === 'opos') {
          diff = (a.opoCount || 0) - (b.opoCount || 0);
        }
        return sortOrder === 'asc' ? diff : -diff;
      });
  }, [organizations, globalSearch, localSearch, onlyExpiredFilter, sortBy, sortOrder, showArchived]);

  const totalPages = Math.ceil(filteredOrgs.length / itemsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrgs = filteredOrgs.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage);
  const hasActiveSearch = localSearch.trim().length > 0 || globalSearch.trim().length > 0;

  const handleExportXLS = () => {
    exportOrganizationsXLS(organizations, hazardObjects, expertises);
  };

  const handleOpenDetail = (id: string) => {
    setSelectedOrgId(id);
  };

  const handleStartEdit = (org: Organization, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setOrgToEdit(org);
    setIsEditDialogOpen(true);
  };

  const handleStartDelete = (org: Organization, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setOrgToDelete(org);
  };

  return (
    <div className="space-y-5">
      
      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Всего организаций</p>
            <span className="text-[10px] text-slate-400 font-mono">116-ФЗ</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">{totalOrgs}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 w-full rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Активных ОПО</p>
            <span className="text-[10px] text-emerald-600 font-mono">I-IV кл</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">{totalOpos}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 w-4/5 rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Экспертиз (ЭПБ)</p>
            <span className="text-[10px] text-purple-600 font-mono">ТУ/ЗС</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">{totalExps}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-purple-500 w-3/4 rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Просрочено (Док. / ЭПБ)</p>
            <span className="text-[10px] text-rose-500 font-mono">
              {totalExpiredDocs} / {totalExpiredExps}
            </span>
          </div>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">
            {totalExpiredDocs + totalExpiredExps}
          </p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-rose-500 w-1/3 rounded-full" />
          </div>
        </div>

      </div>

      {/* Action and Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Поиск организаций по названию компании и ИНН"
              placeholder="Поиск по названию компании или ИНН..."
              className="w-full pl-8 pr-8 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 text-slate-900 dark:text-slate-100 transition-colors"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setCurrentPage(1);
                }}
                aria-label="Очистить поиск"
                title="Очистить поиск"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Action buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsColumnsModalOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />}
              title="Настроить порядок, включение и скрытие столбцов по ролям"
            >
              Столбцы
            </PearlButton>

            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportXLS}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
              title="Выгрузить реестр в Excel"
            >
              Экспорт XLS
            </PearlButton>

            {!isReadOnly && (
              <PearlButton
                variant="dark"
                size="sm"
                onClick={() => setIsNewOrgOpen(true)}
                icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              >
                Добавить организацию
              </PearlButton>
            )}
          </div>
        </div>

        {/* Filters and Sorting Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/60 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer select-none text-xs">
              <input
                type="checkbox"
                checked={onlyExpiredFilter}
                onChange={(e) => {
                  setOnlyExpiredFilter(e.target.checked);
                  setCurrentPage(1);
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
              />
              <span className="font-medium text-rose-600 dark:text-rose-400">Только с просроченными</span>
            </label>
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer select-none text-xs">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => {
                  setShowArchived(e.target.checked);
                  setCurrentPage(1);
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-3.5 h-3.5"
              />
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Показать архивные ({organizations.filter((o) => o.archived).length})
              </span>
            </label>
            {hasActiveSearch && (
              <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-700 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">
                  Найдено: <strong className="text-slate-800 dark:text-slate-200">{filteredOrgs.length}</strong>
                </span>
                {globalSearch.trim() && (
                  <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                    Боковой поиск: «{globalSearch.trim()}»
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLocalSearch('');
                    if (globalSearch) setGlobalSearch('');
                    setCurrentPage(1);
                  }}
                  className="pearl-btn pearl-btn-secondary h-6 px-2 rounded-md text-[11px]"
                >
                  <span className="relative z-10">Сбросить</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Сортировка:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              <option value="date">По дате добавления</option>
              <option value="name">По названию (А-Я)</option>
              <option value="opos">По числу ОПО</option>
            </select>
            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
              className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md"
              title="Направление сортировки"
            >
              <ArrowUpDown className="w-3.5 h-3.5 relative z-10" />
            </button>
          </div>
        </div>
      </div>

      {/* Organizations Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {visibleColumns.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Все столбцы таблицы скрыты или отключены для текущей роли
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
          <div className="p-12 text-center text-slate-400 space-y-2.5">
            <Building2 className="w-8 h-8 mx-auto stroke-1 text-slate-300" />
            <div className="font-medium text-slate-700 dark:text-slate-300 text-sm">Организации не найдены</div>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Попробуйте изменить параметры поиска по названию или ИНН или добавьте нового контрагента в реестр
            </p>
            {hasActiveSearch && (
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setLocalSearch('');
                  if (globalSearch) setGlobalSearch('');
                  setCurrentPage(1);
                }}
                icon={<X className="w-3.5 h-3.5" />}
              >
                Сбросить поиск
              </PearlButton>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 sticky top-0">
                <tr>
                  {visibleColumns.map((col) => (
                    <th
                      key={col.id}
                      className={`py-3 px-4 ${
                        col.id === 'opo' || col.id === 'expertises'
                          ? 'text-center'
                          : col.id === 'actions'
                          ? 'text-right'
                          : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {paginatedOrgs.map((org) => {
                  const orgOpos = hazardObjects.filter((o) => o.organizationId === org.id);
                  const orgExps = expertises.filter((e) => e.organizationId === org.id);
                  const hasExpired = (org.expiredDocs || 0) > 0 || (org.expiredExpertise || 0) > 0;

                  const renderCell = (colId: string) => {
                    switch (colId) {
                      case 'org':
                        return (
                          <td key={colId} className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors text-xs">
                              {org.name}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 uppercase">
                                {ORG_TYPE_SHORT_LABELS[getOrgType(org)]}
                              </span>
                              {org.archived && (
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 uppercase">
                                  Архив
                                </span>
                              )}
                            </div>
                            {org.legalForm && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {org.legalForm}
                              </div>
                            )}
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-1.5">
                              <span>ИНН: {org.inn}</span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono mt-0.5 flex items-center gap-1.5">
                              {getOrgType(org) === 'individual_entrepreneur' && (
                                <span>ОГРНИП: {org.ogrnip || '—'}</span>
                              )}
                              {getOrgType(org) === 'branch' && (
                                <span>КПП: {org.kpp || '—'}</span>
                              )}
                              {getOrgType(org) === 'legal_entity' && (
                                <span>ОГРН: {org.ogrn || '—'}</span>
                              )}
                              {org.contactPerson && (
                                <>
                                  <span>•</span>
                                  <span className="text-slate-500 font-sans">{org.contactPerson}</span>
                                </>
                              )}
                            </div>
                          </td>
                        );
                      case 'contacts':
                        return (
                          <td key={colId} className="py-3 px-4 text-xs">
                            <div className="space-y-0.5">
                              {org.phone && (
                                <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300 text-[11px]">
                                  <Phone className="w-3 h-3 text-slate-400" />
                                  <span>{org.phone}</span>
                                </div>
                              )}
                              {org.email && (
                                <div className="flex items-center gap-1 text-slate-500 text-[11px]">
                                  <Mail className="w-3 h-3 text-slate-400" />
                                  <a
                                    href={`mailto:${org.email}`}
                                    onClick={(e) => e.stopPropagation()}
                                    className="hover:text-blue-600 truncate max-w-[180px] inline-block"
                                  >
                                    {org.email}
                                  </a>
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      case 'opo':
                        return (
                          <td key={colId} className="py-3 px-4 text-center">
                            <div className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                              {orgOpos.length}
                              <span className="text-[10px] text-slate-400 font-normal">ед.</span>
                            </div>
                            <div className="flex items-center justify-center gap-1 mt-0.5 flex-wrap">
                              {orgOpos.slice(0, 3).map((o) => (
                                <span
                                  key={o.id}
                                  className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                >
                                  {o.hazardClass} кл
                                </span>
                              ))}
                            </div>
                          </td>
                        );
                      case 'expertises':
                        return (
                          <td key={colId} className="py-3 px-4 text-center">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {orgExps.length}
                            </span>
                            <div className="text-[10px] text-slate-400">ЭПБ</div>
                          </td>
                        );
                      case 'docStatus':
                        return (
                          <td key={colId} className="py-3 px-4">
                            {hasExpired ? (
                              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold uppercase">
                                <AlertTriangle className="w-2.5 h-2.5" />
                                <span>Истекает ({org.expiredDocs || 0})</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold uppercase">
                                <ShieldCheck className="w-2.5 h-2.5" />
                                <span>В норме</span>
                              </span>
                            )}
                          </td>
                        );
                      case 'actions':
                        return (
                          <td key={colId} className="py-3 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                              {org.email && (
                                <a
                                  href={`mailto:${org.email}?subject=Уведомление ПБ-Эксперт`}
                                  className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-blue-600"
                                  title="Написать email"
                                >
                                  <Mail className="w-3.5 h-3.5 relative z-10" />
                                </a>
                              )}
                              {!isReadOnly && (
                                <>
                                  {!org.archived && (
                                    <button
                                      type="button"
                                      onClick={(e) => handleStartEdit(org, e)}
                                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-blue-600"
                                      title="Редактировать"
                                    >
                                      <Edit2 className="w-3.5 h-3.5 relative z-10" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOrgArchived(org.id, !org.archived);
                                    }}
                                    className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-amber-600"
                                    title={org.archived ? 'Восстановить из архива' : 'В архив'}
                                  >
                                    {org.archived ? (
                                      <ArchiveRestore className="w-3.5 h-3.5 relative z-10" />
                                    ) : (
                                      <Archive className="w-3.5 h-3.5 relative z-10" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => handleStartDelete(org, e)}
                                    className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-rose-600"
                                    title="Удалить"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 relative z-10" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenDetail(org.id)}
                                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-blue-600"
                                title="Открыть карточку"
                              >
                                <ChevronRight className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            </div>
                          </td>
                        );
                      default:
                        return null;
                    }
                  };

                  return (
                    <tr
                      key={org.id}
                      onClick={() => handleOpenDetail(org.id)}
                      className="hover:bg-blue-50/30 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                    >
                      {visibleColumns.map((col) => renderCell(col.id))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {totalPages > 1 && (
          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between text-xs text-slate-500">
            <div>
              Показано {(safePage - 1) * itemsPerPage + 1} –{' '}
              {Math.min(safePage * itemsPerPage, filteredOrgs.length)} из {filteredOrgs.length}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
                className="pearl-btn pearl-btn-secondary w-7 h-7 p-0 rounded-md text-xs"
              >
                <span className="relative z-10">«</span>
              </button>
              <span className="px-2 font-semibold text-xs text-slate-700 dark:text-slate-300">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))}
                className="pearl-btn pearl-btn-secondary w-7 h-7 p-0 rounded-md text-xs"
              >
                <span className="relative z-10">»</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Dialog */}
      <OrganizationDialog
        isOpen={isNewOrgOpen}
        onClose={() => setIsNewOrgOpen(false)}
      />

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
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!orgToDelete}
        title="Удаление организации"
        message={`Вы действительно хотите удалить организацию «${orgToDelete?.name}»? Все связанные ОПО, документы и договоры будут перемещены в архив.`}
        confirmText="Удалить организацию"
        isDestructive
        onConfirm={() => {
          if (orgToDelete) {
            deleteOrg(orgToDelete.id);
            setOrgToDelete(null);
          }
        }}
        onCancel={() => setOrgToDelete(null)}
      />

      <TableColumnsConfigModal
        isOpen={isColumnsModalOpen}
        onClose={() => setIsColumnsModalOpen(false)}
        scope={{ type: 'table', tableId: 'organizations' }}
        title="Столбцы таблицы «Организации»"
      />
    </div>
  );
};
