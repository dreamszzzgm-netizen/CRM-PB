import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ZepbRegistryRecord } from '../../types';
import { ZEPB_ALL_COLUMNS, formatZepbDate, isZepbUnlimitedDate } from '../../lib/zepb-import';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { ZepbBindModal } from './ZepbBindModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import {
  Search,
  Link2,
  Unlink,
  Trash2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Upload,
  CheckCircle2,
  Clock,
  Ban,
  SlidersHorizontal,
} from 'lucide-react';

interface ZepbRegistrySectionProps {
  records?: ZepbRegistryRecord[];
  title?: string;
  subtitle?: string;
  onOpenSmartImport?: () => void;
  compact?: boolean;
}

export const ZepbRegistrySection: React.FC<ZepbRegistrySectionProps> = ({
  records,
  title = 'Импортированные записи реестра ЗЭПБ (выписка ЭПБ.xlsx)',
  subtitle = 'Отдельный список записей из выгрузки Ростехнадзора. Записи не являются экспертизами CRM и привязываются вручную.',
  onOpenSmartImport,
}) => {
  const {
    zepbRegistry,
    expertises,
    organizations,
    currentUser,
    uiConfig,
    linkZepbToExpertise,
    deleteZepbRecord,
    setSelectedOrgId,
    setActiveTab,
  } = useApp();

  const sourceRecords = records ?? zepbRegistry;
  const canEdit = currentUser.role !== 'viewer';

  const visibleColumns = useMemo(
    () => getVisibleConfigItems(uiConfig.tables.expertises_zepb, currentUser.role),
    [uiConfig.tables.expertises_zepb, currentUser.role]
  );

  const [query, setQuery] = useState('');
  const [linkFilter, setLinkFilter] = useState<'all' | 'unlinked' | 'linked' | 'excluded'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [recordToBind, setRecordToBind] = useState<ZepbRegistryRecord | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<ZepbRegistryRecord | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceRecords.filter((rec) => {
      if (linkFilter === 'unlinked' && rec.linkedExpertiseId) return false;
      if (linkFilter === 'linked' && !rec.linkedExpertiseId) return false;
      if (linkFilter === 'excluded' && !rec.exclusionDate) return false;
      if (!q) return true;
      return [
        rec.registryStatus || '',
        rec.regNumber,
        rec.tempNumber || '',
        rec.erulNumber,
        rec.applicant,
        rec.applicantInnIp,
        rec.applicantInnOrg,
        rec.zepbName,
        rec.expertiseObject,
        rec.expertOrgName,
        rec.expertOrgInn,
        rec.conclusionVerdict,
        rec.conclusionNumber,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sourceRecords, query, linkFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
      {/* Section Header */}
      <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              {sourceRecords.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setIsColumnsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
            title="Настроить порядок, включение и скрытие столбцов по ролям"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
            <span>Столбцы</span>
          </button>

          {onOpenSmartImport && canEdit && (
            <button
              type="button"
              onClick={onOpenSmartImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Smart Import (XLSX)</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter bar */}
      {sourceRecords.length > 0 && (
        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по Рег. №, ВР №, ЕРУЛ, ИНН, заявителю, наименованию ЗЭПБ..."
              className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="flex items-center gap-1 flex-wrap text-xs">
            {[
              { id: 'all', label: `Все (${sourceRecords.length})` },
              {
                id: 'unlinked',
                label: `Не привязаны (${sourceRecords.filter((r) => !r.linkedExpertiseId).length})`,
              },
              {
                id: 'linked',
                label: `Привязаны (${sourceRecords.filter((r) => Boolean(r.linkedExpertiseId)).length})`,
              },
              {
                id: 'excluded',
                label: `Исключены (${sourceRecords.filter((r) => Boolean(r.exclusionDate)).length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLinkFilter(f.id as any)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  linkFilter === f.id
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {visibleColumns.length === 0 ? (
        <div className="p-10 text-center space-y-2.5">
          <SlidersHorizontal className="w-7 h-7 mx-auto text-slate-300" />
          <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Все столбцы таблицы скрыты или отключены для текущей роли
          </div>
          <button
            type="button"
            onClick={() => setIsColumnsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Настроить столбцы</span>
          </button>
        </div>
      ) : sourceRecords.length === 0 ? (
        <div className="p-10 text-center space-y-2.5">
          <FileSpreadsheet className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 stroke-1.5" />
          <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Записи реестра ЗЭПБ ещё не импортированы
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Используйте Smart Import для загрузки выписки «выписка ЭПБ.xlsx» (лист «Реестр», 15 колонок A–O). После загрузки записи появятся здесь для ручной привязки к экспертизам.
          </p>
          {onOpenSmartImport && canEdit && (
            <button
              type="button"
              onClick={onOpenSmartImport}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Импортировать выписку ЭПБ.xlsx</span>
            </button>
          )}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          По заданному поиску и фильтру записей реестра ЗЭПБ не найдено
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <tr>
                {visibleColumns.map((col) => (
                  <th
                    key={col.id}
                    className={
                      col.id === 'expand'
                        ? 'py-2.5 px-2.5 w-8'
                        : col.id === 'actions'
                        ? 'py-2.5 px-3 text-right whitespace-nowrap'
                        : 'py-2.5 px-3 whitespace-nowrap'
                    }
                  >
                    {col.id === 'expand' ? '' : col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredRecords.map((rec) => {
                const isExpanded = Boolean(expandedIds[rec.id]);
                const linkedExp = rec.linkedExpertiseId
                  ? expertises.find((e) => e.id === rec.linkedExpertiseId)
                  : undefined;
                const linkedOrg = linkedExp
                  ? organizations.find((o) => o.id === linkedExp.organizationId)
                  : undefined;
                const unlimited = isZepbUnlimitedDate(rec.termUntil);
                const statusLabel =
                  rec.registryStatus ||
                  (rec.exclusionDate ? 'Исключено' : 'В реестре');
                const applicantInnDisplay = [
                  rec.applicantInnOrg ? `${rec.applicantInnOrg}` : '',
                  rec.applicantInnIp ? `${rec.applicantInnIp} (ИП)` : '',
                ]
                  .filter(Boolean)
                  .join(' / ');

                const renderCell = (colId: string) => {
                  switch (colId) {
                    case 'expand':
                      return (
                        <td key={colId} className="py-3 px-2.5">
                          <button
                            type="button"
                            onClick={() => toggleExpand(rec.id)}
                            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
                            title={isExpanded ? 'Свернуть карточку' : 'Развернуть все поля'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>
                      );
                    case 'status':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                              rec.exclusionDate
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      );
                    case 'regNumber':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono font-bold text-slate-900 dark:text-slate-100">
                          {rec.regNumber || '—'}
                        </td>
                      );
                    case 'regDate':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatZepbDate(rec.regDate)}
                        </td>
                      );
                    case 'tempNumber':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                          {rec.tempNumber || '—'}
                        </td>
                      );
                    case 'tempNumberDate':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {rec.tempNumberDate ? formatZepbDate(rec.tempNumberDate) : '—'}
                        </td>
                      );
                    case 'erulNumber':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                          {rec.erulNumber || '—'}
                        </td>
                      );
                    case 'conclusionNumber':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono text-blue-600 dark:text-blue-400">
                          {rec.conclusionNumber || '—'}
                        </td>
                      );
                    case 'signingDate':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatZepbDate(rec.signingDate)}
                        </td>
                      );
                    case 'termUntil':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap">
                          {unlimited ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                              Бессрочно (9999-01-01)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {formatZepbDate(rec.termUntil)}
                            </span>
                          )}
                        </td>
                      );
                    case 'expertOrgInn':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                          {rec.expertOrgInn || '—'}
                        </td>
                      );
                    case 'conclusionVerdict':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300">
                          <div className="line-clamp-2" title={rec.conclusionVerdict}>
                            {rec.conclusionVerdict || '—'}
                          </div>
                        </td>
                      );
                    case 'applicant':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[260px] font-medium text-slate-900 dark:text-slate-100">
                          <div className="line-clamp-2" title={rec.applicant}>
                            {rec.applicant || '—'}
                          </div>
                        </td>
                      );
                    case 'applicantInn':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300">
                          {applicantInnDisplay || '—'}
                        </td>
                      );
                    case 'expertiseObject':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[280px] text-slate-700 dark:text-slate-300">
                          <div className="line-clamp-2" title={rec.expertiseObject}>
                            {rec.expertiseObject || '—'}
                          </div>
                        </td>
                      );
                    case 'zepbName':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[220px] max-w-[300px] text-slate-800 dark:text-slate-200 font-medium">
                          <div className="line-clamp-2" title={rec.zepbName}>
                            {rec.zepbName || '—'}
                          </div>
                        </td>
                      );
                    case 'expertOrgName':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300">
                          <div className="line-clamp-2" title={rec.expertOrgName}>
                            {rec.expertOrgName || '—'}
                          </div>
                        </td>
                      );
                    case 'exclusionDate':
                      return (
                        <td key={colId} className="py-3 px-3 whitespace-nowrap">
                          {rec.exclusionDate ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-medium">
                              <Ban className="w-2.5 h-2.5" />
                              {formatZepbDate(rec.exclusionDate)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    case 'binding':
                      return (
                        <td key={colId} className="py-3 px-3 min-w-[190px]">
                          {linkedExp ? (
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{linkedExp.conclusionNumber || 'ЭПБ'}</span>
                              </div>
                              <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-1 font-medium">
                                {linkedExp.name}
                              </div>
                              {linkedOrg && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrgId(linkedOrg.id);
                                    setActiveTab('organizations');
                                  }}
                                  className="text-[10px] text-blue-600 hover:underline cursor-pointer"
                                >
                                  {linkedOrg.name}
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                              Не привязана
                            </span>
                          )}
                        </td>
                      );
                    case 'actions':
                      return (
                        <td key={colId} className="py-3 px-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => setRecordToBind(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
                                title={linkedExp ? 'Изменить ручную привязку' : 'Привязать вручную к экспертизе'}
                              >
                                <Link2 className="w-3 h-3" />
                                <span>{linkedExp ? 'Изменить' : 'Привязать'}</span>
                              </button>
                            )}
                            {canEdit && linkedExp && (
                              <button
                                type="button"
                                onClick={() => linkZepbToExpertise(rec.id, null)}
                                className="p-1.5 text-slate-400 hover:text-amber-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Снять привязку"
                              >
                                <Unlink className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => setRecordToDelete(rec)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Удалить запись из импортированного списка"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
                  <React.Fragment key={rec.id}>
                    <tr className="hover:bg-blue-50/25 dark:hover:bg-slate-800/40 transition-colors align-top">
                      {visibleColumns.map((col) => renderCell(col.id))}
                    </tr>

                    {/* Expanded full detail drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60">
                        <td colSpan={Math.max(visibleColumns.length, 1)} className="px-6 py-4">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                            Полные реквизиты записи реестра ЗЭПБ
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                            {ZEPB_ALL_COLUMNS.map((col) => {
                              const rawVal = rec[col.key] || '';
                              const displayVal = col.isDate
                                ? formatZepbDate(rawVal)
                                : rawVal || '—';
                              return (
                                <div
                                  key={col.key}
                                  className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                                >
                                  <div className="text-[10px] text-slate-400 font-semibold">
                                    {col.header}
                                  </div>
                                  <div
                                    className={`mt-1 text-slate-800 dark:text-slate-100 break-words ${
                                      col.isInn ||
                                      col.key === 'regNumber' ||
                                      col.key === 'erulNumber' ||
                                      col.key === 'conclusionNumber' ||
                                      col.key === 'tempNumber'
                                        ? 'font-mono font-semibold'
                                        : ''
                                    }`}
                                  >
                                    {displayVal}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Manual Bind Modal */}
      <ZepbBindModal record={recordToBind} onClose={() => setRecordToBind(null)} />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!recordToDelete}
        title="Удаление записи реестра ЗЭПБ"
        message={`Удалить запись рег. № «${recordToDelete?.regNumber}» из импортированного списка ЗЭПБ? Связанная экспертиза CRM затронута не будет.`}
        confirmText="Удалить запись"
        isDestructive
        onConfirm={() => {
          if (recordToDelete) {
            deleteZepbRecord(recordToDelete.id);
            setRecordToDelete(null);
          }
        }}
        onCancel={() => setRecordToDelete(null)}
      />

      <TableColumnsConfigModal
        isOpen={isColumnsModalOpen}
        onClose={() => setIsColumnsModalOpen(false)}
        scope={{ type: 'table', tableId: 'expertises_zepb' }}
        title="Столбцы таблицы «Реестр ЗЭПБ (импорт)»"
      />
    </div>
  );
};
