import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  Building2,
  ShieldAlert,
  FileCheck2,
  AlertTriangle,
  Clock,
  ShieldCheck,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';

const EXPIRING_SOON_DAYS = 60;

const SHORT_MONTHS_RU = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
];

const FULL_MONTHS_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

interface MonthlyExpertiseDatum {
  key: string;
  shortLabel: string;
  fullLabel: string;
  completed: number;
  registered: number;
  approved: number;
}

function parseYearMonth(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoPrefix = trimmed.match(/^(\d{4})-(\d{2})/);
  if (isoPrefix) {
    const year = Number(isoPrefix[1]);
    const month = Number(isoPrefix[2]) - 1;
    if (month >= 0 && month <= 11) return { year, month };
  }
  const ruMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (ruMatch) {
    const year = Number(ruMatch[3]);
    const month = Number(ruMatch[2]) - 1;
    if (month >= 0 && month <= 11) return { year, month };
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return { year: parsed.getFullYear(), month: parsed.getMonth() };
}

const CompletedExpertisesTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: MonthlyExpertiseDatum }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg px-3 py-2 shadow-md text-xs">
      <div className="font-semibold text-[#15324B] dark:text-slate-100">
        {item.fullLabel}
      </div>
      <div className="mt-1 flex items-center gap-2 text-[#345064] dark:text-slate-300 tabular-nums">
        <span className="w-2 h-2 rounded-full bg-[#0358A1] shrink-0" />
        <span>
          Завершено экспертиз:{' '}
          <strong className="text-[#15324B] dark:text-white font-semibold">
            {item.completed}
          </strong>
        </span>
      </div>
      {item.completed > 0 && (
        <div className="mt-1 pt-1 border-t border-[#DFE6ED] dark:border-slate-800 text-[11px] text-[#345064] dark:text-slate-400 space-y-0.5 tabular-nums">
          <div>Внесено в реестр РТН: {item.registered}</div>
          <div>Заключение оформлено: {item.approved}</div>
        </div>
      )}
    </div>
  );
};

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

  const [isChartExpanded, setIsChartExpanded] = useState(true);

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

  const { monthlySeries, completedLast6Months, totalCompletedOverall } = useMemo(() => {
    const now = new Date();
    const buckets: MonthlyExpertiseDatum[] = [];
    const bucketMap = new Map<string, MonthlyExpertiseDatum>();

    const firstYear = new Date(now.getFullYear(), now.getMonth() - 5, 1).getFullYear();
    const crossesYear = firstYear !== now.getFullYear();

    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const shortLabel = crossesYear
        ? `${SHORT_MONTHS_RU[m]} ${String(y).slice(-2)}`
        : SHORT_MONTHS_RU[m];
      const item: MonthlyExpertiseDatum = {
        key,
        shortLabel,
        fullLabel: `${FULL_MONTHS_RU[m]} ${y}`,
        completed: 0,
        registered: 0,
        approved: 0,
      };
      buckets.push(item);
      bucketMap.set(key, item);
    }

    let totalCompleted = 0;
    const countedExpIds = new Set<string>();

    for (const exp of expertises) {
      if (exp.status !== 'registered' && exp.status !== 'approved') continue;
      totalCompleted += 1;
      countedExpIds.add(exp.id);

      const ym = parseYearMonth(exp.regDate || exp.date || exp.updatedAt || exp.createdAt);
      if (!ym) continue;
      const key = `${ym.year}-${String(ym.month + 1).padStart(2, '0')}`;
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.completed += 1;
        if (exp.status === 'registered') bucket.registered += 1;
        else bucket.approved += 1;
      }
    }

    for (const rec of zepbRegistry) {
      if (rec.exclusionDate) continue;
      if (rec.linkedExpertiseId && countedExpIds.has(rec.linkedExpertiseId)) continue;
      totalCompleted += 1;

      const ym = parseYearMonth(rec.regDate || rec.signingDate || rec.importedAt);
      if (!ym) continue;
      const key = `${ym.year}-${String(ym.month + 1).padStart(2, '0')}`;
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.completed += 1;
        bucket.registered += 1;
      }
    }

    const last6Sum = buckets.reduce((sum, b) => sum + b.completed, 0);

    return {
      monthlySeries: buckets,
      completedLast6Months: last6Sum,
      totalCompletedOverall: totalCompleted,
    };
  }, [expertises, zepbRegistry]);

  const isOrgsAllActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'all';
  const isOrgsAttentionActive =
    activeTab === 'organizations' && orgQuickViewFilter === 'attention';
  const isExpertisesActive = activeTab === 'expertises';

  return (
    <section aria-label="Сводная статистика CRM" className="w-full space-y-3.5">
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

      {/* Completed Expertises (Last 6 Months) Line Chart */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE6ED]/70 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
            <h2 className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
              Завершённые экспертизы ПБ за последние 6 месяцев
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-3 text-[12px] text-[#345064] dark:text-slate-400 tabular-nums">
              <span>
                За 6 мес.:{' '}
                <strong className="font-semibold text-[#15324B] dark:text-slate-100">
                  {completedLast6Months}
                </strong>
              </span>
              <span className="hidden sm:inline text-[#DFE6ED] dark:text-slate-700">|</span>
              <span className="hidden sm:inline">
                Всего завершено:{' '}
                <strong className="font-semibold text-[#15324B] dark:text-slate-100">
                  {totalCompletedOverall}
                </strong>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('expertises')}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Реестр ЭПБ</span>
              <ArrowRight className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => setIsChartExpanded((prev) => !prev)}
              aria-expanded={isChartExpanded}
              aria-label={isChartExpanded ? 'Свернуть график экспертиз' : 'Развернуть график экспертиз'}
              className="p-1 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 text-[#345064] dark:text-slate-400 transition-colors cursor-pointer"
            >
              {isChartExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {isChartExpanded && (
          <div className="px-4 py-3">
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={monthlySeries}
                  margin={{ top: 8, right: 14, left: -12, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#DFE6ED"
                    strokeOpacity={0.75}
                  />
                  <XAxis
                    dataKey="shortLabel"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#345064' }}
                    dy={6}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, (dataMax: number) => Math.max(dataMax + 1, 4)]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11.5, fill: '#345064' }}
                    width={36}
                  />
                  <Tooltip
                    content={<CompletedExpertisesTooltip />}
                    cursor={{ stroke: '#0358A1', strokeWidth: 1, strokeDasharray: '3 3' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="Завершённые экспертизы"
                    stroke="#0358A1"
                    strokeWidth={2.5}
                    dot={{
                      r: 4,
                      fill: '#FFFFFF',
                      stroke: '#0358A1',
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 6,
                      fill: '#0358A1',
                      stroke: '#FFFFFF',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
