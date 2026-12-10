import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { Expertise, HazardObject, Organization, ZepbRegistryRecord } from '../../types';
import { formatZepbDate, isZepbUnlimitedDate } from '../../lib/zepb-import';
import {
  buildUnifiedRowForZepbRecord,
  isInteractiveTableTarget,
  resolveExpertiseDeadlineIndicator,
  resolveExpertiseExperts,
} from '../../lib/expertise-unified';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { ExpertiseCardModal } from './ExpertiseCardModal';
import { ExpertiseEmailModal } from './ExpertiseEmailModal';
import { ZepbBindModal } from './ZepbBindModal';
import { ZepbRecordFieldsGrid } from './ZepbRecordFieldsGrid';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import {
  EpbConclusionExportModal,
  type EpbConclusionDraftInput,
} from '../organizations/EpbConclusionExportModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CopyableMonospaceNumber } from '../common/CopyableMonospaceNumber';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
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
  AlertTriangle,
  ShieldCheck,
  X,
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
    hazardObjects,
    currentUser,
    uiConfig,
    linkZepbToExpertise,
    deleteZepbRecord,
    createOrUpdateExp,
    deleteExp,
    setSelectedOrgId,
    openOrganizationDetail,
    setActiveTab,
    addToast,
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
  const [activeCardRecordId, setActiveCardRecordId] = useState<string | null>(null);
  const [recordToBind, setRecordToBind] = useState<ZepbRegistryRecord | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<ZepbRegistryRecord | null>(null);
  const [expertiseToDelete, setExpertiseToDelete] = useState<Expertise | null>(null);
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
  const [emailModalExpertise, setEmailModalExpertise] = useState<Expertise | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);

  const activeCardRow = useMemo(() => {
    if (!activeCardRecordId) return null;
    const record =
      zepbRegistry.find((r) => r.id === activeCardRecordId) ||
      sourceRecords.find((r) => r.id === activeCardRecordId);
    if (!record) return null;
    return buildUnifiedRowForZepbRecord({
      record,
      expertises,
      zepbRegistry,
      organizations,
      hazardObjects,
    });
  }, [
    activeCardRecordId,
    zepbRegistry,
    sourceRecords,
    expertises,
    organizations,
    hazardObjects,
  ]);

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
          <PearlButton
            variant="secondary"
            size="sm"
            onClick={() => setIsColumnsModalOpen(true)}
            icon={<SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />}
            title="Настроить порядок, включение и скрытие столбцов по ролям"
          >
            Столбцы
          </PearlButton>

          {onOpenSmartImport && canEdit && (
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={onOpenSmartImport}
              icon={<Upload className="w-3.5 h-3.5 text-[#0358A1]" />}
            >
              Smart Import (XLSX)
            </PearlButton>
          )}
        </div>
      </div>

      {/* Filter bar */}
      {sourceRecords.length > 0 && (
        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Поиск записей ЗЭПБ по номеру ЗЭПБ или наименованию объекта экспертизы"
              placeholder="Поиск по номеру ЗЭПБ (Рег. №, ВР №, ЕРУЛ), объекту экспертизы, заявителю, ИНН..."
              className="w-full pl-8 pr-8 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Очистить поиск"
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-5 h-5 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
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
                className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                  linkFilter === f.id ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <span className="relative z-10">{f.label}</span>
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
          <PearlButton
            variant="primary"
            size="sm"
            onClick={() => setIsColumnsModalOpen(true)}
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          >
            Настроить столбцы
          </PearlButton>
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
            <PearlButton
              variant="primary"
              size="sm"
              onClick={onOpenSmartImport}
              icon={<Upload className="w-3.5 h-3.5" />}
              className="mt-1"
            >
              Импортировать выписку ЭПБ.xlsx
            </PearlButton>
          )}
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400">
          По заданному поиску и фильтру записей реестра ЗЭПБ не найдено
        </div>
      ) : (
        <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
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

                const deadline = resolveExpertiseDeadlineIndicator(
                  rec.termUntil,
                  rec.exclusionDate ? 'excluded' : 'registry'
                );
                const isOverdue = !rec.exclusionDate && deadline.state === 'expired';
                const isExpiringSoon = !rec.exclusionDate && deadline.state === 'expiring';

                const renderCell = (colId: string, colIndex: number) => {
                  const accentBorderClass =
                    colIndex === 0
                      ? `border-l-[3px] ${
                          rec.exclusionDate || isOverdue
                            ? 'border-l-rose-500'
                            : isExpiringSoon
                            ? 'border-l-amber-500'
                            : 'border-l-emerald-500'
                        }`
                      : '';
                  switch (colId) {
                    case 'expand':
                      return (
                        <td key={colId} className={`py-3 px-2.5 ${accentBorderClass}`}>
                          <button
                            type="button"
                            onClick={() => toggleExpand(rec.id)}
                            className="pearl-btn pearl-btn-secondary h-6 w-6 p-0 rounded-md"
                            title={isExpanded ? 'Свернуть карточку' : 'Развернуть все поля'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 relative z-10" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 relative z-10" />
                            )}
                          </button>
                        </td>
                      );
                    case 'status':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 text-[10.5px] px-2.5 py-0.5 rounded-full border font-semibold ${
                                rec.exclusionDate
                                  ? 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/70'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  rec.exclusionDate ? 'bg-rose-600' : 'bg-emerald-500'
                                }`}
                              />
                              {rec.exclusionDate ? (
                                <Ban className="w-3 h-3 shrink-0" />
                              ) : (
                                <ShieldCheck className="w-3 h-3 shrink-0" />
                              )}
                              <span>{statusLabel}</span>
                            </span>
                            {isOverdue && (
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
                    case 'regNumber':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
                          {rec.regNumber ? (
                            <CopyableMonospaceNumber
                              value={rec.regNumber}
                              textClassName="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100"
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
                            />
                          ) : (
                            <span className="font-mono text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                      );
                    case 'regDate':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
                          {formatZepbDate(rec.regDate)}
                        </td>
                      );
                    case 'tempNumber':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
                          {rec.tempNumber || '—'}
                        </td>
                      );
                    case 'tempNumberDate':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
                          {rec.tempNumberDate ? formatZepbDate(rec.tempNumberDate) : '—'}
                        </td>
                      );
                    case 'erulNumber':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
                          {rec.erulNumber || '—'}
                        </td>
                      );
                    case 'conclusionNumber':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
                          {rec.conclusionNumber ? (
                            <CopyableMonospaceNumber
                              value={rec.conclusionNumber}
                              textClassName="font-mono tabular-nums font-medium text-blue-600 dark:text-blue-400"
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
                            />
                          ) : (
                            <span className="font-mono text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                      );
                    case 'signingDate':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300 ${accentBorderClass}`}>
                          {formatZepbDate(rec.signingDate)}
                        </td>
                      );
                    case 'termUntil':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
                          {unlimited ? (
                            <span className="inline-flex items-center gap-1 text-[10.5px] px-2 py-0.5 rounded-full border border-[#0358A1]/25 dark:border-sky-800/70 bg-[#E8EFF3] dark:bg-sky-950/50 text-[#0358A1] dark:text-sky-300 font-semibold">
                              <CheckCircle2 className="w-3 h-3 shrink-0" />
                              <span>Бессрочно</span>
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15324B] dark:text-slate-200 tabular-nums">
                                {formatZepbDate(rec.termUntil)}
                              </span>
                              {deadline.state === 'expired' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded-md border bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70 font-semibold">
                                    <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                                    <span>{deadline.label}</span>
                                  </span>
                                </div>
                              )}
                              {deadline.state === 'expiring' && (
                                <div>
                                  <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.2 rounded-md border bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 font-semibold">
                                    <Clock className="w-2.5 h-2.5 shrink-0" />
                                    <span>{deadline.label}</span>
                                  </span>
                                </div>
                              )}
                              {deadline.state === 'ok' && (
                                <div className="text-[10px] text-[#0E7354] dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                                  <span>{deadline.label}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    case 'expertOrgInn':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300 ${accentBorderClass}`}>
                          {rec.expertOrgInn || '—'}
                        </td>
                      );
                    case 'conclusionVerdict':
                      return (
                        <td key={colId} className={`py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300 ${accentBorderClass}`}>
                          <div className="line-clamp-2" title={rec.conclusionVerdict}>
                            {rec.conclusionVerdict || '—'}
                          </div>
                        </td>
                      );
                    case 'applicant':
                      return (
                        <td key={colId} className={`py-3 px-3 min-w-[200px] max-w-[260px] font-medium text-slate-900 dark:text-slate-100 ${accentBorderClass}`}>
                          <div className="line-clamp-2" title={rec.applicant}>
                            {rec.applicant || '—'}
                          </div>
                        </td>
                      );
                    case 'applicantInn':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap font-mono text-slate-700 dark:text-slate-300 ${accentBorderClass}`}>
                          {applicantInnDisplay || '—'}
                        </td>
                      );
                    case 'expertiseObject':
                      return (
                        <td key={colId} className={`py-3 px-3 min-w-[200px] max-w-[280px] text-slate-700 dark:text-slate-300 ${accentBorderClass}`}>
                          <div className="line-clamp-2" title={rec.expertiseObject}>
                            {rec.expertiseObject || '—'}
                          </div>
                        </td>
                      );
                    case 'zepbName':
                      return (
                        <td key={colId} className={`py-3 px-3 min-w-[220px] max-w-[300px] text-slate-800 dark:text-slate-200 font-medium ${accentBorderClass}`}>
                          <div className="line-clamp-2" title={rec.zepbName}>
                            {rec.zepbName || '—'}
                          </div>
                        </td>
                      );
                    case 'expertOrgName':
                      return (
                        <td key={colId} className={`py-3 px-3 min-w-[200px] max-w-[260px] text-slate-700 dark:text-slate-300 ${accentBorderClass}`}>
                          <div className="line-clamp-2" title={rec.expertOrgName}>
                            {rec.expertOrgName || '—'}
                          </div>
                        </td>
                      );
                    case 'exclusionDate':
                      return (
                        <td key={colId} className={`py-3 px-3 whitespace-nowrap ${accentBorderClass}`}>
                          {rec.exclusionDate ? (
                            <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50/90 dark:bg-rose-950/50 dark:border-rose-800/70 text-[#BA2138] dark:text-rose-300 font-medium">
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
                        <td key={colId} className={`py-3 px-3 min-w-[190px] ${accentBorderClass}`}>
                          {linkedExp ? (
                            <div className="space-y-1">
                              <div className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/60 dark:border-emerald-800/70 text-[#0E7354] dark:text-emerald-300 font-semibold">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{linkedExp.conclusionNumber || 'ЭПБ'}</span>
                              </div>
                              <div className="text-[11px] text-[#15324B] dark:text-slate-300 line-clamp-1 font-medium">
                                {linkedExp.name}
                              </div>
                              {linkedOrg && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedOrgId(linkedOrg.id);
                                    setActiveTab('organizations');
                                  }}
                                  className="text-[10px] text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                                >
                                  {linkedOrg.name}
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center text-[11px] px-2 py-0.5 rounded-full border border-[#DFE6ED] bg-[#F5F7FA] dark:bg-slate-800 dark:border-slate-700 text-[#345064] dark:text-slate-400">
                              Не привязана
                            </span>
                          )}
                        </td>
                      );
                    case 'actions':
                      return (
                        <td key={colId} className={`py-3 px-3 text-right whitespace-nowrap ${accentBorderClass}`}>
                          <div className="flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => setRecordToBind(rec)}
                                className="pearl-btn pearl-btn-primary h-7 px-2.5 rounded-md text-[11px] gap-1"
                                title={linkedExp ? 'Изменить ручную привязку' : 'Привязать вручную к экспертизе'}
                              >
                                <Link2 className="w-3 h-3 relative z-10" />
                                <span className="relative z-10">{linkedExp ? 'Изменить' : 'Привязать'}</span>
                              </button>
                            )}
                            {canEdit && linkedExp && (
                              <button
                                type="button"
                                onClick={() => linkZepbToExpertise(rec.id, null)}
                                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-amber-600"
                                title="Снять привязку"
                              >
                                <Unlink className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            )}
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => setRecordToDelete(rec)}
                                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md hover:text-rose-600"
                                title="Удалить запись из импортированного списка"
                              >
                                <Trash2 className="w-3.5 h-3.5 relative z-10" />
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
                    <tr
                      tabIndex={0}
                      onDoubleClick={(e) => {
                        if (isInteractiveTableTarget(e.target)) return;
                        setActiveCardRecordId(rec.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveCardRecordId(rec.id);
                        }
                      }}
                      title={
                        linkedExp
                          ? 'Дважды нажмите на строку, чтобы открыть карточку экспертизы'
                          : 'Дважды нажмите на строку, чтобы открыть карточку записи ЗЭПБ'
                      }
                      className={`group/row transition-colors align-top cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0358A1] ${
                        isOverdue
                          ? 'bg-rose-50/35 dark:bg-rose-950/15 hover:bg-rose-50/60 dark:hover:bg-rose-950/25'
                          : 'hover:bg-blue-50/25 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {visibleColumns.map((col, colIndex) => renderCell(col.id, colIndex))}
                    </tr>

                    {/* Expanded full detail drawer */}
                    {isExpanded && (
                      <tr className="bg-slate-50/80 dark:bg-slate-900/60">
                        <td colSpan={Math.max(visibleColumns.length, 1)} className="px-6 py-4">
                          <ZepbRecordFieldsGrid record={rec} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </TableScrollArea>
      )}

      {/* Manual Bind Modal */}
      <ZepbBindModal record={recordToBind} onClose={() => setRecordToBind(null)} />

      <ExpertiseCardModal
        isOpen={Boolean(activeCardRow)}
        row={activeCardRow}
        zIndexClass="z-[65]"
        onClose={() => setActiveCardRecordId(null)}
        onOpenOrganization={(organizationId) => {
          setActiveCardRecordId(null);
          openOrganizationDetail(organizationId, 'expertises');
          setActiveTab('organizations');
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
        onOpenEmail={(exp) => setEmailModalExpertise(exp)}
        onBindRecord={(rec) => setRecordToBind(rec)}
        onRequestDeleteExpertise={(exp) => setExpertiseToDelete(exp)}
        onRequestDeleteRecord={(rec) => setRecordToDelete(rec)}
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

      <ExpertiseEmailModal
        isOpen={Boolean(emailModalExpertise)}
        initialExpertise={emailModalExpertise}
        onClose={() => setEmailModalExpertise(null)}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!recordToDelete}
        zIndexClass="z-[80]"
        title="Удаление записи реестра ЗЭПБ"
        message={`Удалить запись рег. № «${recordToDelete?.regNumber}» из импортированного списка ЗЭПБ? Связанная экспертиза CRM затронута не будет.`}
        confirmText="Удалить запись"
        isDestructive
        onConfirm={() => {
          if (recordToDelete) {
            deleteZepbRecord(recordToDelete.id);
            if (activeCardRecordId === recordToDelete.id) {
              setActiveCardRecordId(null);
            }
            setRecordToDelete(null);
          }
        }}
        onCancel={() => setRecordToDelete(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(expertiseToDelete)}
        zIndexClass="z-[80]"
        title="Удалить экспертизу?"
        message={`Заключение «${expertiseToDelete?.name || ''}» будет удалено. Привязанные записи реестра ЗЭПБ останутся в реестре без привязки.`}
        confirmText="Удалить"
        isDestructive
        onCancel={() => setExpertiseToDelete(null)}
        onConfirm={() => {
          if (expertiseToDelete) {
            deleteExp(expertiseToDelete.id);
          }
          setExpertiseToDelete(null);
        }}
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
