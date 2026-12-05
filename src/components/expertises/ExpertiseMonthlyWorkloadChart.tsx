import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { BarChart3, TrendingUp, ChevronDown, ChevronUp, Calendar } from 'lucide-react';
import type {
  ExpertiseUnifiedRow,
  ExpertiseUnifiedSourceFilter,
} from '../../lib/expertise-unified';
import {
  WORKLOAD_SERIES_META,
  buildMonthlyExpertiseWorkload,
  extractAvailableWorkloadYears,
  type MonthlyWorkloadPoint,
} from '../../lib/expertise-workload';
import { PearlButton } from '../ui/pearl-button';

interface ExpertiseMonthlyWorkloadChartProps {
  rows: ExpertiseUnifiedRow[];
  defaultCollapsed?: boolean;
  initialSource?: ExpertiseUnifiedSourceFilter;
  title?: string;
  subtitle?: string;
}

type ChartMode = 'bars' | 'area';

const WorkloadTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: MonthlyWorkloadPoint }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const breakdown = WORKLOAD_SERIES_META.filter((s) => point[s.key] > 0);

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg px-3 py-2 shadow-md text-xs min-w-[180px]">
      <div className="font-semibold text-[#15324B] dark:text-slate-100 flex items-center justify-between gap-3">
        <span>{point.fullLabel}</span>
        <span className="font-mono tabular-nums text-[#0358A1] dark:text-sky-300 font-bold">
          {point.total} эпб
        </span>
      </div>
      {point.total > 0 && (
        <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
          Доля за период: <strong className="font-mono tabular-nums">{point.sharePercent}%</strong>
        </div>
      )}
      {breakdown.length > 0 && (
        <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1">
          {breakdown.map((series) => (
            <div
              key={series.key}
              className="flex items-center justify-between gap-3 text-[11px]"
            >
              <span className="inline-flex items-center gap-1.5 text-[#345064] dark:text-slate-300">
                <span
                  className="w-2 h-2 rounded-xs shrink-0"
                  style={{ backgroundColor: series.color }}
                />
                <span>{series.shortLabel}</span>
              </span>
              <span className="font-mono tabular-nums font-semibold text-[#15324B] dark:text-slate-100">
                {point[series.key]}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const ExpertiseMonthlyWorkloadChart: React.FC<
  ExpertiseMonthlyWorkloadChartProps
> = ({
  rows,
  defaultCollapsed = false,
  initialSource = 'all',
  title = 'Сезонная нагрузка по месяцам',
  subtitle = 'Количество проводимых экспертиз ПБ по месяцам (Recharts)',
}) => {
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const [sourceFilter, setSourceFilter] =
    useState<ExpertiseUnifiedSourceFilter>(initialSource);

  const availableYears = useMemo(
    () => extractAvailableWorkloadYears(rows, sourceFilter),
    [rows, sourceFilter]
  );

  const [selectedYear, setSelectedYear] = useState<number | 'all'>(() =>
    availableYears.length > 0 ? availableYears[0] : new Date().getFullYear()
  );

  useEffect(() => {
    if (selectedYear === 'all') return;
    if (availableYears.length > 0 && !availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears, selectedYear]);

  const workload = useMemo(
    () =>
      buildMonthlyExpertiseWorkload(rows, {
        year: selectedYear,
        source: sourceFilter,
      }),
    [rows, selectedYear, sourceFilter]
  );

  const activeSeries = useMemo(() => {
    const used = WORKLOAD_SERIES_META.filter((series) =>
      workload.points.some((p) => p[series.key] > 0)
    );
    return used.length > 0 ? used : [WORKLOAD_SERIES_META[0]];
  }, [workload.points]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-4 space-y-3">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
              <span>{title}</span>
            </h3>
            <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300">
              {workload.summary.total} эпб
            </span>
            {workload.summary.peakMonth && (
              <span className="text-[11px] text-[#345064] dark:text-slate-400">
                Пик:{' '}
                <strong className="text-[#15324B] dark:text-slate-200 font-semibold">
                  {workload.summary.peakMonth.monthFull}
                </strong>{' '}
                (
                <span className="font-mono tabular-nums font-semibold">
                  {workload.summary.peakMonth.total}
                </span>
                ) · Среднее:{' '}
                <strong className="font-mono tabular-nums text-[#15324B] dark:text-slate-200">
                  {workload.summary.averagePerMonth}
                </strong>{' '}
                / мес.
              </span>
            )}
          </div>
          <p className="text-xs text-[#345064] dark:text-slate-400">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCollapsed && (
            <>
              {/* Source switcher */}
              <div className="flex items-center gap-0.5 bg-[#F5F7FA] dark:bg-slate-800/80 p-0.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'Все' },
                    { id: 'own', label: 'Свои CRM' },
                    { id: 'imported', label: 'Импорт ЗЭПБ' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSourceFilter(item.id)}
                    className={`h-7 px-2.5 rounded font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      sourceFilter === item.id
                        ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED] dark:border-slate-700'
                        : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Year selector */}
              <div className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700">
                <Calendar className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400 shrink-0" />
                <select
                  aria-label="Год для графика нагрузки"
                  value={String(selectedYear)}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelectedYear(v === 'all' ? 'all' : Number(v));
                  }}
                  className="bg-transparent text-xs font-semibold text-[#15324B] dark:text-slate-100 focus:outline-none cursor-pointer"
                >
                  {availableYears.map((y) => (
                    <option
                      key={y}
                      value={String(y)}
                      className="bg-white dark:bg-slate-900"
                    >
                      {y} год
                    </option>
                  ))}
                  {availableYears.length === 0 && (
                    <option
                      value={String(new Date().getFullYear())}
                      className="bg-white dark:bg-slate-900"
                    >
                      {new Date().getFullYear()} год
                    </option>
                  )}
                  <option value="all" className="bg-white dark:bg-slate-900">
                    Все годы (суммарно)
                  </option>
                </select>
              </div>

              {/* Chart mode toggle */}
              <div className="flex items-center gap-0.5 bg-[#F5F7FA] dark:bg-slate-800/80 p-0.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-[11px]">
                <button
                  type="button"
                  onClick={() => setChartMode('bars')}
                  title="Столбчатая диаграмма с разбивкой по типам ЭПБ"
                  className={`h-7 px-2.5 rounded font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    chartMode === 'bars'
                      ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED] dark:border-slate-700'
                      : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>По типам</span>
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('area')}
                  title="Кривая сезонной нагрузки"
                  className={`h-7 px-2.5 rounded font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    chartMode === 'area'
                      ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED] dark:border-slate-700'
                      : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>Кривая</span>
                </button>
              </div>
            </>
          )}

          <PearlButton
            variant="secondary"
            size="xs"
            onClick={() => setIsCollapsed((prev) => !prev)}
            icon={
              isCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )
            }
          >
            {isCollapsed ? 'Показать график' : 'Свернуть'}
          </PearlButton>
        </div>
      </div>

      {!isCollapsed && (
        <div className="pt-3 border-t border-[#DFE6ED] dark:border-slate-800 space-y-2.5">
          {workload.summary.total === 0 ? (
            <div className="h-[220px] flex flex-col items-center justify-center text-center bg-[#F5F7FA]/60 dark:bg-slate-800/30 border border-dashed border-[#DFE6ED] dark:border-slate-700 rounded-lg px-4">
              <BarChart3 className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-1.5" />
              <div className="text-xs font-semibold text-[#15324B] dark:text-slate-200">
                Нет экспертиз с датой проведения за выбранный период
              </div>
              <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                Выберите другой год, переключите источник или добавьте дату подписания экспертизы.
              </div>
            </div>
          ) : (
            <>
              <div className="h-[235px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  {chartMode === 'bars' ? (
                    <BarChart
                      data={workload.points}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#cbd5e1"
                        strokeOpacity={0.45}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<WorkloadTooltip />}
                        cursor={{ fill: 'rgba(3, 88, 161, 0.06)' }}
                      />
                      {workload.summary.averagePerMonth > 0 && (
                        <ReferenceLine
                          y={workload.summary.averagePerMonth}
                          stroke="#94a3b8"
                          strokeDasharray="4 4"
                        />
                      )}
                      {activeSeries.map((series, idx) => (
                        <Bar
                          key={series.key}
                          dataKey={series.key}
                          name={series.label}
                          stackId="workload"
                          fill={series.color}
                          maxBarSize={42}
                          radius={
                            idx === activeSeries.length - 1
                              ? [4, 4, 0, 0]
                              : [0, 0, 0, 0]
                          }
                        />
                      ))}
                    </BarChart>
                  ) : (
                    <AreaChart
                      data={workload.points}
                      margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient
                          id="epbWorkloadGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#0358A1"
                            stopOpacity={0.32}
                          />
                          <stop
                            offset="95%"
                            stopColor="#0358A1"
                            stopOpacity={0.03}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#cbd5e1"
                        strokeOpacity={0.45}
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<WorkloadTooltip />} />
                      {workload.summary.averagePerMonth > 0 && (
                        <ReferenceLine
                          y={workload.summary.averagePerMonth}
                          stroke="#94a3b8"
                          strokeDasharray="4 4"
                        />
                      )}
                      <Area
                        type="monotone"
                        dataKey="total"
                        name="Всего экспертиз"
                        stroke="#0358A1"
                        strokeWidth={2.5}
                        fill="url(#epbWorkloadGradient)"
                        activeDot={{ r: 5, fill: '#0358A1', strokeWidth: 2, stroke: '#ffffff' }}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>

              {/* Legend & meta footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#345064] dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  {chartMode === 'bars' ? (
                    activeSeries.map((series) => (
                      <span
                        key={series.key}
                        className="inline-flex items-center gap-1.5"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{ backgroundColor: series.color }}
                        />
                        <span>{series.label}</span>
                      </span>
                    ))
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-[#0358A1] inline-block" />
                      <span>Количество экспертиз по месяцам</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                    <span className="w-3 border-t border-dashed border-slate-400 inline-block" />
                    <span>
                      Среднее за год ({workload.summary.averagePerMonth} / мес.)
                    </span>
                  </span>
                </div>

                {workload.summary.undatedCount > 0 && (
                  <span className="text-[11px] text-slate-400">
                    Без даты проведения: {workload.summary.undatedCount}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
