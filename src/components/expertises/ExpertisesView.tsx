import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { exportExpertisesXLS } from '../../lib/export-xls';
import { formatZepbDate } from '../../lib/zepb-import';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { SmartImportModal } from './SmartImportModal';
import { ZepbRegistrySection } from './ZepbRegistrySection';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import {
  Award,
  FileSpreadsheet,
  Upload,
  Search,
  Building2,
  Link2,
  ShieldCheck,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';

export const ExpertisesView: React.FC = () => {
  const {
    expertises,
    zepbRegistry,
    organizations,
    hazardObjects,
    currentUser,
    uiConfig,
    globalSearch,
    setSelectedOrgId,
    setActiveTab,
  } = useApp();

  const [isSmartImportOpen, setIsSmartImportOpen] = useState(false);
  const [isCrmColumnsOpen, setIsCrmColumnsOpen] = useState(false);
  const [sectionMode, setSectionMode] = useState<'all' | 'zepb' | 'crm'>('all');
  const [expSearch, setExpSearch] = useState('');
  const [expStatusFilter, setExpStatusFilter] = useState<string>('all');

  const canImport = currentUser.role !== 'viewer';

  const visibleCrmColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.expertises_crm, currentUser.role),
    [uiConfig.tables.expertises_crm, currentUser.role]
  );

  const linkedCount = useMemo(
    () => zepbRegistry.filter((r) => Boolean(r.linkedExpertiseId)).length,
    [zepbRegistry]
  );
  const unlinkedCount = zepbRegistry.length - linkedCount;

  const filteredExpertises = useMemo(() => {
    const q = (globalSearch || expSearch).trim().toLowerCase();
    return expertises.filter((exp) => {
      if (expStatusFilter !== 'all' && exp.status !== expStatusFilter) return false;
      if (!q) return true;
      const org = organizations.find((o) => o.id === exp.organizationId);
      return `${exp.name} ${exp.conclusionNumber || ''} ${exp.regNumber || ''} ${exp.expertName} ${org?.name || ''} ${org?.inn || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [expertises, organizations, globalSearch, expSearch, expStatusFilter]);

  const statusLabels: Record<string, { label: string; cls: string }> = {
    in_progress: {
      label: 'На оформлении',
      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    },
    approved: {
      label: 'Оформлено',
      cls: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
    },
    registered: {
      label: 'В реестре РТН',
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
    expired: {
      label: 'Истёк срок',
      cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
    },
    rejected: {
      label: 'Отклонено',
      cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
  };

  return (
    <div className="space-y-5">
      {/* Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Экспертизы ПБ (CRM)
            </p>
            <span className="text-[10px] text-blue-600 font-mono">ЭПБ</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">
            {expertises.length}
          </p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 w-full rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Записи реестра ЗЭПБ
            </p>
            <span className="text-[10px] text-slate-400 font-mono">XLSX A–O</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">
            {zepbRegistry.length}
          </p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-slate-700 dark:bg-slate-300 w-3/4 rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Привязано к ЭПБ
            </p>
            <span className="text-[10px] text-emerald-600 font-mono">Вручную</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {linkedCount}
          </p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full"
              style={{
                width: `${zepbRegistry.length > 0 ? Math.round((linkedCount / zepbRegistry.length) * 100) : 0}%`,
              }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Ожидают привязки
            </p>
            <span className="text-[10px] text-amber-600 font-mono">ЗЭПБ</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {unlinkedCount}
          </p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-500 rounded-full"
              style={{
                width: `${zepbRegistry.length > 0 ? Math.round((unlinkedCount / zepbRegistry.length) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Header / Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Экспертизы промышленной безопасности
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Учёт заключений ЭПБ организаций и отдельный реестр импортированных записей ЗЭПБ
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
            {[
              { id: 'all', label: 'Оба списка' },
              { id: 'zepb', label: `Реестр ЗЭПБ (${zepbRegistry.length})` },
              { id: 'crm', label: `Экспертизы CRM (${expertises.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionMode(tab.id as any)}
                className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  sectionMode === tab.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => exportExpertisesXLS(expertises, organizations, hazardObjects)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Экспорт ЭПБ XLS</span>
          </button>

          {canImport && (
            <button
              type="button"
              onClick={() => setIsSmartImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-md text-xs font-medium shadow-xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Smart Import (ЗЭПБ XLSX)</span>
            </button>
          )}
        </div>
      </div>

      {/* Separate List: Imported ZEPB Registry */}
      {(sectionMode === 'all' || sectionMode === 'zepb') && (
        <ZepbRegistrySection onOpenSmartImport={() => setIsSmartImportOpen(true)} />
      )}

      {/* Existing CRM Expertises List */}
      {(sectionMode === 'all' || sectionMode === 'crm') && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                  Экспертизы промышленной безопасности (CRM)
                </h3>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                  {filteredExpertises.length}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Действующие экспертизы организаций; создание и редактирование выполняются в карточке организации
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={expSearch}
                  onChange={(e) => setExpSearch(e.target.value)}
                  placeholder="Поиск по №, названию, эксперту..."
                  className="pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>

              <select
                value={expStatusFilter}
                onChange={(e) => setExpStatusFilter(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
              >
                <option value="all">Все статусы</option>
                <option value="in_progress">На оформлении</option>
                <option value="approved">Оформлено</option>
                <option value="registered">В реестре РТН</option>
                <option value="expired">Истёк срок</option>
              </select>

              <button
                type="button"
                onClick={() => setIsCrmColumnsOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium transition-colors cursor-pointer"
                title="Настроить порядок, включение и скрытие столбцов по ролям"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                <span>Столбцы</span>
              </button>
            </div>
          </div>

          {visibleCrmColumns.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
              <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Все столбцы таблицы скрыты или отключены для текущей роли
              </div>
              <button
                type="button"
                onClick={() => setIsCrmColumnsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Настроить столбцы</span>
              </button>
            </div>
          ) : filteredExpertises.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Экспертизы промышленной безопасности не найдены
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <tr>
                    {visibleCrmColumns.map((col) => (
                      <th
                        key={col.id}
                        className={`py-2.5 px-3 whitespace-nowrap ${
                          col.id === 'linkedZepb' ? 'text-center' : ''
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredExpertises.map((exp) => {
                    const org = organizations.find((o) => o.id === exp.organizationId);
                    const opo = hazardObjects.find((h) => h.id === exp.hazardObjectId);
                    const linkedZepb = zepbRegistry.filter((z) => z.linkedExpertiseId === exp.id);
                    const primaryZepb = linkedZepb[0];
                    const st = statusLabels[exp.status] || statusLabels.in_progress;

                    const regNumber = exp.regNumber || primaryZepb?.regNumber || '—';
                    const regDate = exp.regDate || primaryZepb?.regDate;
                    const tempNumber = primaryZepb?.tempNumber || '—';
                    const tempNumberDate = primaryZepb?.tempNumberDate;
                    const conclusionNumber = exp.conclusionNumber || primaryZepb?.conclusionNumber || 'б/н';
                    const signingDate = exp.date || primaryZepb?.signingDate;
                    const termUntil = exp.endDate || primaryZepb?.termUntil;
                    const expertOrgInn = primaryZepb?.expertOrgInn || '—';
                    const verdict = exp.verdict || primaryZepb?.conclusionVerdict || '—';
                    const applicantName = org?.name || exp.applicantName || primaryZepb?.applicant || '—';
                    const applicantInn =
                      org?.inn ||
                      exp.applicantInn ||
                      primaryZepb?.applicantInnOrg ||
                      primaryZepb?.applicantInnIp ||
                      '—';
                    const expertiseObject =
                      opo?.name || exp.objectCategory || primaryZepb?.expertiseObject || exp.type;
                    const expertOrgName =
                      primaryZepb?.expertOrgName || exp.expertName || '—';

                    const renderCell = (colId: string) => {
                      switch (colId) {
                        case 'status':
                          return (
                            <td key={colId} className="py-3 px-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ${st.cls}`}>
                                <ShieldCheck className="w-3 h-3" />
                                {st.label}
                              </span>
                            </td>
                          );
                        case 'regNumber':
                          return (
                            <td key={colId} className="py-3 px-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {regNumber}
                            </td>
                          );
                        case 'regDate':
                          return (
                            <td key={colId} className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatZepbDate(regDate)}
                            </td>
                          );
                        case 'tempNumber':
                          return (
                            <td key={colId} className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {tempNumber}
                            </td>
                          );
                        case 'tempNumberDate':
                          return (
                            <td key={colId} className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {tempNumberDate ? formatZepbDate(tempNumberDate) : '—'}
                            </td>
                          );
                        case 'conclusionNumber':
                          return (
                            <td key={colId} className="py-3 px-3 whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                {conclusionNumber}
                              </div>
                              <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                                {exp.type}
                              </span>
                            </td>
                          );
                        case 'signingDate':
                          return (
                            <td key={colId} className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatZepbDate(signingDate)}
                            </td>
                          );
                        case 'termUntil':
                          return (
                            <td key={colId} className="py-3 px-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              <div>{formatZepbDate(termUntil)}</div>
                              {exp.term ? (
                                <div className="text-[10px] text-slate-400">({exp.term} л.)</div>
                              ) : null}
                            </td>
                          );
                        case 'expertOrgInn':
                          return (
                            <td key={colId} className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {expertOrgInn}
                            </td>
                          );
                        case 'conclusionVerdict':
                          return (
                            <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[260px] text-slate-600 dark:text-slate-300">
                              <div className="line-clamp-2" title={verdict}>
                                {verdict}
                              </div>
                            </td>
                          );
                        case 'applicantName':
                          return (
                            <td key={colId} className="py-3 px-3 min-w-[190px] max-w-[250px]">
                              {org ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrgId(org.id);
                                    setActiveTab('organizations');
                                  }}
                                  className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium text-left cursor-pointer"
                                >
                                  <Building2 className="w-3 h-3 shrink-0" />
                                  <span className="line-clamp-2">{applicantName}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
                                </button>
                              ) : (
                                <span>{applicantName}</span>
                              )}
                            </td>
                          );
                        case 'applicantInn':
                          return (
                            <td key={colId} className="py-3 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                              {applicantInn}
                            </td>
                          );
                        case 'expertiseObject':
                          return (
                            <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300">
                              <div className="line-clamp-2" title={expertiseObject}>
                                {expertiseObject}
                              </div>
                            </td>
                          );
                        case 'zepbName':
                          return (
                            <td key={colId} className="py-3 px-3 min-w-[220px] max-w-[300px] font-medium text-slate-900 dark:text-slate-100">
                              <div className="line-clamp-2" title={exp.name}>
                                {exp.name}
                              </div>
                            </td>
                          );
                        case 'expertOrgName':
                          return (
                            <td key={colId} className="py-3 px-3 min-w-[190px] max-w-[250px] text-slate-600 dark:text-slate-300">
                              <div className="line-clamp-2" title={expertOrgName}>
                                {expertOrgName}
                              </div>
                            </td>
                          );
                        case 'linkedZepb':
                          return (
                            <td key={colId} className="py-3 px-3 text-center whitespace-nowrap">
                              {linkedZepb.length > 0 ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold"
                                  title={linkedZepb.map((z) => z.regNumber).join(', ')}
                                >
                                  <Link2 className="w-3 h-3" />
                                  {linkedZepb.length}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          );
                        default:
                          return null;
                      }
                    };

                    return (
                      <tr
                        key={exp.id}
                        className="hover:bg-blue-50/25 dark:hover:bg-slate-800/40 transition-colors align-top"
                      >
                        {visibleCrmColumns.map((col) => renderCell(col.id))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Smart Import Modal */}
      <SmartImportModal
        isOpen={isSmartImportOpen}
        onClose={() => setIsSmartImportOpen(false)}
      />

      <TableColumnsConfigModal
        isOpen={isCrmColumnsOpen}
        onClose={() => setIsCrmColumnsOpen(false)}
        scope={{ type: 'table', tableId: 'expertises_crm' }}
        title="Столбцы таблицы «Экспертизы ПБ (CRM)»"
      />
    </div>
  );
};
