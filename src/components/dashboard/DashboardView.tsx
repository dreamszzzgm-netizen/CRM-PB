import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Building2,
  FileCheck2,
  FileText,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { buildOrgKpiStats } from '../../lib/org-kpi';

export const DashboardView: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    organizations,
    documents,
    expertises,
    zepbRegistry,
    orgQuickViewFilter,
    setOrgQuickViewFilter,
  } = useApp();

  const [isMobileExpanded, setIsMobileExpanded] = useState(false);

  const stats = useMemo(
    () =>
      buildOrgKpiStats({
        organizations,
        documents,
        expertises,
        zepbRegistry,
        now: new Date(),
      }),
    [organizations, documents, expertises, zepbRegistry]
  );

  const isOrgsAllActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'all';
  const isOrgsAttentionActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'attention';
  const isExpertisesActive = activeTab === 'expertises';

  return (
    <section aria-label="Сводная статистика CRM" className="w-full">
      {/* Compact mobile summary strip (< 640px) to avoid ~350px vertical stack */}
      <div className="sm:hidden bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-2 min-h-[48px]">
          <button
            type="button"
            onClick={() => {
              setActiveTab('organizations');
              setOrgQuickViewFilter(stats.attentionOrgsCount > 0 ? 'attention' : 'all');
            }}
            className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
          >
            {stats.expiredOrgsCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[#BA2138] dark:text-rose-400 shrink-0" />
            ) : stats.expiringOrgsCount > 0 ? (
              <Clock className="w-4 h-4 text-[#965510] dark:text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#0E7354] dark:text-emerald-400 shrink-0" />
            )}
            <span className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
              Требуют внимания
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[11.5px] font-semibold tabular-nums shrink-0 ${
                stats.expiredOrgsCount > 0
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-[#BA2138] dark:text-rose-300'
                  : stats.expiringOrgsCount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-[#965510] dark:text-amber-300'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0E7354] dark:text-emerald-300'
              }`}
            >
              {stats.attentionOrgsCount}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              · {stats.totalOrgs} орг.
            </span>
          </button>

          <button
            type="button"
            aria-expanded={isMobileExpanded}
            aria-label={isMobileExpanded ? 'Свернуть сводку показателей' : 'Развернуть сводку показателей'}
            onClick={() => setIsMobileExpanded((prev) => !prev)}
            className="h-8 px-2 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[11.5px] font-medium text-[#15324B] dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>Сводка</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                isMobileExpanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {isMobileExpanded && (
          <div className="grid grid-cols-2 gap-px bg-[#DFE6ED] dark:bg-slate-800 border-t border-[#DFE6ED] dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setActiveTab('organizations');
                setOrgQuickViewFilter('all');
              }}
              className="bg-white dark:bg-slate-900 p-2.5 text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Организации
              </div>
              <div className="text-[18px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                {stats.totalOrgs}
              </div>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expertises')}
              className="bg-white dark:bg-slate-900 p-2.5 text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Экспертизы
              </div>
              <div className="text-[18px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                {stats.ownExpertisesCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('organizations');
                setOrgQuickViewFilter('all');
              }}
              className="bg-white dark:bg-slate-900 p-2.5 text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Актуальные док.
              </div>
              <div className="text-[18px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                {stats.actualDocsCount}
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('organizations');
                setOrgQuickViewFilter('attention');
              }}
              className="bg-white dark:bg-slate-900 p-2.5 text-left cursor-pointer"
            >
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Внимание
              </div>
              <div className="text-[18px] font-semibold tabular-nums text-[#BA2138] dark:text-rose-400 mt-0.5">
                {stats.attentionOrgsCount}
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Desktop & tablet 4-column KPI strip */}
      <div className="hidden sm:grid bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DFE6ED] dark:divide-slate-800 overflow-hidden">
        {/* Card 1: Всего организаций */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('organizations');
            setOrgQuickViewFilter('all');
          }}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[88px] ${
            isOrgsAllActive
              ? 'bg-[#E8EFF3]/55 dark:bg-slate-800/65'
              : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#345064] dark:text-slate-400 truncate">
              Всего организаций
            </span>
            <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
              {stats.totalOrgs}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              {stats.archivedOrgsCount > 0
                ? `В архиве: ${stats.archivedOrgsCount}`
                : 'Активных в реестре'}
            </span>
          </div>
        </button>

        {/* Card 2: Всего экспертиз (собственных) */}
        <button
          type="button"
          onClick={() => setActiveTab('expertises')}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[88px] ${
            isExpertisesActive
              ? 'bg-[#E8EFF3]/55 dark:bg-slate-800/65'
              : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#345064] dark:text-slate-400 truncate">
              Всего экспертиз (собственных)
            </span>
            <FileCheck2 className="w-4 h-4 text-[#0E7354] dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
              {stats.ownExpertisesCount}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              {stats.importedZepbCount > 0
                ? `ЗЭПБ без карточки: ${stats.importedZepbCount}`
                : 'Создано в CRM'}
            </span>
          </div>
        </button>

        {/* Card 3: Актуальные документы */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('organizations');
            setOrgQuickViewFilter('all');
          }}
          className="px-4 py-3.5 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/45 transition-colors cursor-pointer flex flex-col justify-between min-h-[88px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#345064] dark:text-slate-400 truncate">
              Актуальные документы
            </span>
            <FileText
              className={`w-4 h-4 shrink-0 ${
                stats.expiredDocsCount > 0
                  ? 'text-[#BA2138] dark:text-rose-400'
                  : 'text-[#0E7354] dark:text-emerald-400'
              }`}
            />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
              {stats.actualDocsCount}
            </span>
            <span
              className={`text-[11.5px] tabular-nums truncate ${
                stats.expiredDocsCount > 0
                  ? 'text-[#BA2138] dark:text-rose-400 font-medium'
                  : 'text-[#345064] dark:text-slate-400'
              }`}
            >
              {stats.expiredDocsCount > 0
                ? `Просрочено: ${stats.expiredDocsCount}`
                : 'Сроки в норме'}
            </span>
          </div>
        </button>

        {/* Card 4: Требуют внимания */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('organizations');
            setOrgQuickViewFilter('attention');
          }}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[88px] ${
            isOrgsAttentionActive
              ? 'bg-[#E8EFF3]/55 dark:bg-slate-800/65'
              : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/45'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#345064] dark:text-slate-400 truncate">
              Требуют внимания
            </span>
            {stats.expiredOrgsCount > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[#BA2138] dark:text-rose-400 shrink-0" />
            ) : stats.expiringOrgsCount > 0 ? (
              <Clock className="w-4 h-4 text-[#965510] dark:text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#0E7354] dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={`text-[24px] leading-none font-semibold tabular-nums ${
                stats.expiredOrgsCount > 0
                  ? 'text-[#BA2138] dark:text-rose-400'
                  : stats.expiringOrgsCount > 0
                  ? 'text-[#965510] dark:text-amber-400'
                  : 'text-[#0E7354] dark:text-emerald-400'
              }`}
            >
              {stats.attentionOrgsCount}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              {stats.attentionOrgsCount > 0
                ? `Просроч.: ${stats.expiredOrgsCount} · Истекает: ${stats.expiringOrgsCount}`
                : 'Все сроки в норме'}
            </span>
          </div>
        </button>
      </div>
    </section>
  );
};
