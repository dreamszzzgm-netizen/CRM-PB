import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  BookOpen,
  Download,
  ExternalLink,
  RotateCcw,
  FileText,
  Calendar,
  Filter,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NpaDocument, NpaStatus } from '../../types';
import { PearlButton } from '../ui/pearl-button';
import { NpaDialog } from './NpaDialog';
import { NpaDictionariesModal } from './NpaDictionariesModal';
import { isNpaRelevantOnDate } from '../../lib/storage';

const STATUS_BADGE: Record<NpaStatus, { label: string; cls: string }> = {
  active: {
    label: 'Действует',
    cls: 'bg-emerald-50/90 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  repealed: {
    label: 'Утратил силу',
    cls: 'bg-rose-50/90 text-[#BA2138] border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
  replaced: {
    label: 'Заменён',
    cls: 'bg-amber-50/90 text-[#965510] border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
};

export const NpaView: React.FC = () => {
  const { npaDocuments, npaDictionaries, currentUser } = useApp();

  const canEditNpa =
    currentUser.role === 'admin' ||
    (currentUser.role === 'operator' && npaDictionaries.operatorCanEditNpa);
  const isAdmin = currentUser.role === 'admin';

  // Combined search & filter states (2.4)
  const [query, setQuery] = useState('');
  const [filterDocType, setFilterDocType] = useState<string>('all');
  const [filterTopic, setFilterTopic] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterIssuingBody, setFilterIssuingBody] = useState('');
  const [filterAdoptedDate, setFilterAdoptedDate] = useState('');
  const [filterActiveOnDate, setFilterActiveOnDate] = useState('');

  // Dialog states
  const [editingDoc, setEditingDoc] = useState<NpaDocument | undefined>(undefined);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDictionariesOpen, setIsDictionariesOpen] = useState(false);

  const stats = useMemo(() => {
    const total = npaDocuments.length;
    const active = npaDocuments.filter((d) => d.status === 'active').length;
    const replaced = npaDocuments.filter((d) => d.status === 'replaced').length;
    const repealed = npaDocuments.filter((d) => d.status === 'repealed').length;
    return { total, active, replaced, repealed };
  }, [npaDocuments]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const issuerQ = filterIssuingBody.trim().toLowerCase();

    return npaDocuments.filter((doc) => {
      if (q) {
        const hay = `${doc.fullTitle} ${doc.shortTitle} ${doc.number} ${doc.issuingBody}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filterDocType !== 'all' && doc.docType !== filterDocType) return false;
      if (filterTopic !== 'all' && doc.topic !== filterTopic) return false;
      if (filterStatus !== 'all' && doc.status !== filterStatus) return false;
      if (issuerQ && !doc.issuingBody.toLowerCase().includes(issuerQ)) return false;
      if (filterAdoptedDate && doc.adoptedDate !== filterAdoptedDate) return false;
      if (filterActiveOnDate && !isNpaRelevantOnDate(doc, filterActiveOnDate)) return false;
      return true;
    });
  }, [
    npaDocuments,
    query,
    filterDocType,
    filterTopic,
    filterStatus,
    filterIssuingBody,
    filterAdoptedDate,
    filterActiveOnDate,
  ]);

  const hasFilters = Boolean(
    query ||
      filterDocType !== 'all' ||
      filterTopic !== 'all' ||
      filterStatus !== 'all' ||
      filterIssuingBody ||
      filterAdoptedDate ||
      filterActiveOnDate
  );

  const resetFilters = () => {
    setQuery('');
    setFilterDocType('all');
    setFilterTopic('all');
    setFilterStatus('all');
    setFilterIssuingBody('');
    setFilterAdoptedDate('');
    setFilterActiveOnDate('');
  };

  const openCreateDialog = () => {
    setEditingDoc(undefined);
    setIsDialogOpen(true);
  };

  const openDocCard = (doc: NpaDocument) => {
    setEditingDoc(doc);
    setIsDialogOpen(true);
  };

  const handleQuickDownload = (doc: NpaDocument, e: React.MouseEvent) => {
    e.stopPropagation();
    const primary = doc.files.find((f) => !f.isArchived) || doc.files[0];
    if (!primary) return;
    if (primary.dataUrl) {
      const a = document.createElement('a');
      a.href = primary.dataUrl;
      a.download = primary.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    const text = [
      `${doc.docType} № ${doc.number} от ${doc.adoptedDate}`,
      doc.fullTitle,
      `Издавший орган: ${doc.issuingBody}`,
      `Статус: ${STATUS_BADGE[doc.status].label}`,
      `Источник: ${doc.officialSourceUrl || 'не указан'}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${primary.name}.info.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-5 max-w-[1680px] mx-auto">
      {/* Header & Unified KPI Strip */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
              Справочник нормативно-правовых актов (НПА)
            </h1>
            <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
              Централизованное хранилище НПА промышленной безопасности с контролем актуальности на дату и историей редакций.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <PearlButton
                variant="secondary"
                size="sm"
                icon={<BookOpen className="w-4 h-4 text-[#0358A1]" />}
                onClick={() => setIsDictionariesOpen(true)}
              >
                Справочники и права
              </PearlButton>
            )}
            {canEditNpa && (
              <PearlButton
                variant="primary"
                size="sm"
                icon={<Plus className="w-4 h-4" />}
                onClick={openCreateDialog}
              >
                Добавить НПА
              </PearlButton>
            )}
          </div>
        </div>

        {/* Connected Compact KPI Group */}
        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-[#DFE6ED] dark:divide-slate-800">
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Всего НПА в базе
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
                {stats.total}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                Реестр актов
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus((prev) => (prev === 'active' ? 'all' : 'active'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Действующие
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#0E7354] dark:text-emerald-400">
                {stats.active}
              </span>
              <span className="text-[12px] text-[#0E7354] dark:text-emerald-400">
                Актуальны
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus((prev) => (prev === 'replaced' ? 'all' : 'replaced'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Заменены
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#965510] dark:text-amber-400">
                {stats.replaced}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                Новые редакции
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilterStatus((prev) => (prev === 'repealed' ? 'all' : 'repealed'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Утратили силу
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span
                className={`text-[28px] leading-none font-semibold tabular-nums ${
                  stats.repealed > 0
                    ? 'text-[#BA2138] dark:text-rose-400'
                    : 'text-[#15324B] dark:text-slate-100'
                }`}
              >
                {stats.repealed}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                Архив
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Combined Multi-Condition Search & Filters (2.4) */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#15324B] dark:text-slate-200">
            <Filter className="w-3.5 h-3.5 text-[#0358A1]" />
            Комбинированный поиск и проверка актуальности
          </div>
          {hasFilters && (
            <PearlButton
              variant="ghost"
              size="xs"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={resetFilters}
            >
              Сбросить фильтры
            </PearlButton>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-[#345064]/70 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Наименование (полное/краткое), номер или орган..."
              className="w-full h-9 pl-9 pr-3 text-[13px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800/60 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
            />
          </div>

          <select
            value={filterDocType}
            onChange={(e) => setFilterDocType(e.target.value)}
            className="h-9 px-3 text-[13px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
          >
            <option value="all">Все типы документов</option>
            {npaDictionaries.docTypes.map((dt) => (
              <option key={dt} value={dt}>
                {dt}
              </option>
            ))}
          </select>

          <select
            value={filterTopic}
            onChange={(e) => setFilterTopic(e.target.value)}
            className="h-9 px-3 text-[13px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
          >
            <option value="all">Все тематики</option>
            {npaDictionaries.topics.map((tp) => (
              <option key={tp} value={tp}>
                {tp}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-9 px-3 text-[13px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
          >
            <option value="all">Любой статус</option>
            <option value="active">Действует</option>
            <option value="replaced">Заменён</option>
            <option value="repealed">Утратил силу</option>
          </select>

          <input
            type="text"
            value={filterIssuingBody}
            onChange={(e) => setFilterIssuingBody(e.target.value)}
            placeholder="Издавший орган (напр. Ростехнадзор)"
            className="h-9 px-3 text-[13px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
          />

          <div className="h-9 flex items-center gap-1.5 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800">
            <span className="text-[12px] text-[#345064] whitespace-nowrap">Принят:</span>
            <input
              type="date"
              value={filterAdoptedDate}
              onChange={(e) => setFilterAdoptedDate(e.target.value)}
              className="flex-1 text-[13px] tabular-nums bg-transparent text-[#15324B] dark:text-slate-100 focus:outline-none"
            />
          </div>

          <div className="h-9 flex items-center gap-1.5 px-2.5 rounded-md border border-[#0358A1]/30 dark:border-blue-800/70 bg-[#E8EFF3]/50 dark:bg-blue-950/20">
            <Calendar className="w-3.5 h-3.5 text-[#0358A1] shrink-0" />
            <span className="text-[12px] font-medium text-[#0358A1] dark:text-blue-300 whitespace-nowrap">
              На дату:
            </span>
            <input
              type="date"
              value={filterActiveOnDate}
              onChange={(e) => setFilterActiveOnDate(e.target.value)}
              className="flex-1 text-[13px] tabular-nums bg-transparent text-[#15324B] dark:text-slate-100 focus:outline-none"
              title="Показать НПА, действовавшие на указанную дату"
            />
          </div>
        </div>
      </div>

      {/* Results Table (2.4) */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F7FA] dark:bg-slate-800/60 border-b border-[#DFE6ED] dark:border-slate-800 text-[12px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                <th className="py-3 px-4">Наименование НПА</th>
                <th className="py-3 px-3 whitespace-nowrap">Номер и дата</th>
                <th className="py-3 px-3">Тип / Тематика</th>
                <th className="py-3 px-3">Издавший орган</th>
                <th className="py-3 px-3">Статус</th>
                <th className="py-3 px-3 whitespace-nowrap">Период действия</th>
                <th className="py-3 px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800/80 text-[13px]">
              {filteredDocs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    По заданным критериям нормативные документы не найдены.
                  </td>
                </tr>
              ) : (
                filteredDocs.map((doc) => {
                  const badge = STATUS_BADGE[doc.status];
                  const activeFilesCount = doc.files.filter((f) => !f.isArchived).length;
                  return (
                    <tr
                      key={doc.id}
                      onClick={() => openDocCard(doc)}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {doc.shortTitle}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {doc.fullTitle}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                          № {doc.number}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          от {doc.adoptedDate ? new Date(doc.adoptedDate).toLocaleDateString('ru-RU') : '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {doc.docType}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {doc.topic}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                        {doc.issuingBody || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        {doc.relations.length > 0 && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 mt-1 font-medium">
                            Связей: {doc.relations.length}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300">
                        <div>
                          с {doc.effectiveDate ? new Date(doc.effectiveDate).toLocaleDateString('ru-RU') : '—'}
                        </div>
                        <div className="text-slate-500">
                          {doc.expiryDate
                            ? `по ${new Date(doc.expiryDate).toLocaleDateString('ru-RU')}`
                            : 'бессрочно'}
                        </div>
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {activeFilesCount > 0 && (
                            <PearlButton
                              variant="secondary"
                              size="xs"
                              icon={<Download className="w-3.5 h-3.5" />}
                              onClick={(e) => handleQuickDownload(doc, e)}
                              title={`Скачать файл (${activeFilesCount})`}
                            >
                              Файл ({activeFilesCount})
                            </PearlButton>
                          )}
                          {doc.officialSourceUrl && (
                            <a
                              href={doc.officialSourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30"
                              title="Официальный источник"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <PearlButton
                            variant="primary"
                            size="xs"
                            icon={<FileText className="w-3.5 h-3.5" />}
                            onClick={() => openDocCard(doc)}
                          >
                            Карточка
                          </PearlButton>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableScrollArea>
      </div>

      {isDialogOpen && (
        <NpaDialog
          key={editingDoc?.id || 'new-npa'}
          initialDoc={editingDoc}
          canEdit={canEditNpa}
          onClose={() => {
            setIsDialogOpen(false);
            setEditingDoc(undefined);
          }}
          onOpenRelatedNpa={(related) => {
            setEditingDoc(related);
          }}
        />
      )}

      {isDictionariesOpen && isAdmin && (
        <NpaDictionariesModal onClose={() => setIsDictionariesOpen(false)} />
      )}
    </div>
  );
};
