import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Building2,
  ShieldAlert,
  FileCheck2,
  AlertTriangle,
  Clock,
  ShieldCheck,
} from 'lucide-react';

const EXPIRING_SOON_DAYS = 60;

export const DashboardView: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    organizations,
    hazardObjects,
    documents,
    expertises,
    zepbRegistry,
    orgQuickViewFilter,
    setOrgQuickViewFilter,
  } = useApp();

  const stats = useMemo(() => {
    const now = new Date();
    const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const soonLimitMs = todayMs + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;

    const activeOrgs = organizations.filter((o) => !o.archived);
    const archivedOrgsCount = organizations.length - activeOrgs.length;
    const activeOrgIds = new Set(activeOrgs.map((o) => o.id));

    const activeOpos = hazardObjects.filter((opo) => activeOrgIds.has(opo.organizationId));
    const highHazardOposCount = activeOpos.filter(
      (opo) => opo.hazardClass === 'I' || opo.hazardClass === 'II'
    ).length;

    let attentionOrgsCount = 0;
    let expiredOrgsCount = 0;
    let expiringOrgsCount = 0;

    for (const org of activeOrgs) {
      let hasExpired = false;
      let hasExpiring = false;

      for (const doc of documents) {
        if (doc.organizationId !== org.id || !doc.endDate) continue;
        const endMs = new Date(doc.endDate).getTime();
        if (Number.isNaN(endMs)) continue;
        if (endMs < todayMs) hasExpired = true;
        else if (endMs <= soonLimitMs) hasExpiring = true;
      }

      for (const exp of expertises) {
        if (exp.organizationId !== org.id || !exp.endDate) continue;
        const endMs = new Date(exp.endDate).getTime();
        if (Number.isNaN(endMs)) continue;
        if (endMs < todayMs) hasExpired = true;
        else if (endMs <= soonLimitMs) hasExpiring = true;
      }

      if (hasExpired || hasExpiring) {
        attentionOrgsCount += 1;
        if (hasExpired) expiredOrgsCount += 1;
        else expiringOrgsCount += 1;
      }
    }

    return {
      totalOrgs: activeOrgs.length,
      archivedOrgsCount,
      activeOposCount: activeOpos.length,
      highHazardOposCount,
      totalExps: expertises.length,
      zepbCount: zepbRegistry.length,
      attentionOrgsCount,
      expiredOrgsCount,
      expiringOrgsCount,
    };
  }, [organizations, hazardObjects, documents, expertises, zepbRegistry]);

  const isOrgsAllActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'all';
  const isOrgsAttentionActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'attention';
  const isExpertisesActive = activeTab === 'expertises';

  return (
    <section aria-label="Сводная статистика CRM" className="w-full">
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DFE6ED] dark:divide-slate-800 overflow-hidden">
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

        {/* Card 2: Активных ОПО */}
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
              Активных ОПО
            </span>
            <ShieldAlert className="w-4 h-4 text-[#345064] dark:text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
              {stats.activeOposCount}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              {stats.highHazardOposCount > 0
                ? `I–II класс: ${stats.highHazardOposCount}`
                : 'По активным организациям'}
            </span>
          </div>
        </button>

        {/* Card 3: Экспертизы */}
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
              Экспертизы ПБ
            </span>
            <FileCheck2 className="w-4 h-4 text-[#159B72] dark:text-emerald-400 shrink-0" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-[24px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
              {stats.totalExps}
            </span>
            <span className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums truncate">
              {stats.zepbCount > 0
                ? `ЗЭПБ в реестре: ${stats.zepbCount}`
                : 'Зарегистрировано в CRM'}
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
              <AlertTriangle className="w-4 h-4 text-[#D9364F] dark:text-rose-400 shrink-0" />
            ) : stats.expiringOrgsCount > 0 ? (
              <Clock className="w-4 h-4 text-[#D98B25] dark:text-amber-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#159B72] dark:text-emerald-400 shrink-0" />
            )}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              className={`text-[24px] leading-none font-semibold tabular-nums ${
                stats.expiredOrgsCount > 0
                  ? 'text-[#D9364F] dark:text-rose-400'
                  : stats.expiringOrgsCount > 0
                  ? 'text-[#D98B25] dark:text-amber-400'
                  : 'text-[#159B72] dark:text-emerald-400'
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
