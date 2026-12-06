import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import { Task, TaskStatus } from '../../types';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { BarChart3, PieChart as PieChartIcon, ChevronUp, ChevronDown } from 'lucide-react';

interface TasksAnalyticsDashboardProps {
  tasks: Task[];
  activeStatusFilter: string;
  activeDeadlineFilter: string;
  onToggleStatusFilter: (status: TaskStatus) => void;
  onToggleDeadlineFilter: (filter: 'overdue' | 'soon48h') => void;
}

interface StatusChartDatum {
  status: TaskStatus;
  name: string;
  count: number;
  color: string;
}

interface OverdueChartDatum {
  key: 'overdue' | 'approaching' | 'on_track' | 'closed';
  name: string;
  value: number;
  color: string;
  sharePercent: number;
}

const STATUS_CHART_CONFIG: { status: TaskStatus; label: string; color: string }[] = [
  { status: 'new', label: 'Новая', color: '#3b82f6' },
  { status: 'in_progress', label: 'В работе', color: '#0ea5e9' },
  { status: 'waiting', label: 'Ожидание', color: '#8b5cf6' },
  { status: 'paused', label: 'Отложена', color: '#64748b' },
  { status: 'review', label: 'На проверке', color: '#f59e0b' },
  { status: 'done', label: 'Завершена', color: '#10b981' },
  { status: 'cancelled', label: 'Отменена', color: '#94a3b8' },
];

const StatusBarTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: StatusChartDatum }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 shadow-md text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
        <span>{item.name}</span>
      </div>
      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
        Задач: <strong className="text-slate-800 dark:text-slate-100">{item.count}</strong>
      </div>
    </div>
  );
};

const OverduePieTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload: OverdueChartDatum }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 shadow-md text-xs">
      <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-100">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
        <span>{item.name}</span>
      </div>
      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
        Задач: <strong className="text-slate-800 dark:text-slate-100">{item.value}</strong> ({item.sharePercent}%)
      </div>
    </div>
  );
};

export const TasksAnalyticsDashboard: React.FC<TasksAnalyticsDashboardProps> = ({
  tasks,
  activeStatusFilter,
  activeDeadlineFilter,
  onToggleStatusFilter,
  onToggleDeadlineFilter,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(true);

  const { statusData, deadlineData, overdueCount, overdueShare, activeOverdueShare, activeTasksCount } = useMemo(() => {
    const countsByStatus: Record<TaskStatus, number> = {
      new: 0,
      in_progress: 0,
      waiting: 0,
      paused: 0,
      review: 0,
      done: 0,
      cancelled: 0,
    };

    let overdue = 0;
    let approaching = 0;
    let onTrack = 0;
    let closed = 0;
    const refNow = new Date();

    for (const task of tasks) {
      countsByStatus[task.status] = (countsByStatus[task.status] || 0) + 1;

      if (task.status === 'done' || task.status === 'cancelled') {
        closed += 1;
        continue;
      }

      const urgency = getTaskDeadlineUrgency(task.deadline, task.status, refNow);
      if (urgency.state === 'overdue') {
        overdue += 1;
      } else if (urgency.state === 'approaching') {
        approaching += 1;
      } else {
        onTrack += 1;
      }
    }

    const builtStatusData: StatusChartDatum[] = STATUS_CHART_CONFIG.filter(
      (cfg) => cfg.status !== 'cancelled' || countsByStatus.cancelled > 0
    ).map((cfg) => ({
      status: cfg.status,
      name: cfg.label,
      count: countsByStatus[cfg.status] || 0,
      color: cfg.color,
    }));

    const total = tasks.length;
    const activeCount = overdue + approaching + onTrack;

    const rawSlices: Omit<OverdueChartDatum, 'sharePercent'>[] = [
      { key: 'overdue', name: 'Просрочено', value: overdue, color: '#f43f5e' },
      { key: 'approaching', name: 'Срок ≤ 48 ч', value: approaching, color: '#f59e0b' },
      { key: 'on_track', name: 'В срок', value: onTrack, color: '#3b82f6' },
      { key: 'closed', name: 'Завершено / закрыто', value: closed, color: '#10b981' },
    ];

    const builtDeadlineData: OverdueChartDatum[] = rawSlices
      .filter((s) => s.value > 0)
      .map((s) => ({
        ...s,
        sharePercent: total > 0 ? Math.round((s.value / total) * 100) : 0,
      }));

    return {
      statusData: builtStatusData,
      deadlineData: builtDeadlineData,
      overdueCount: overdue,
      overdueShare: total > 0 ? Math.round((overdue / total) * 100) : 0,
      activeOverdueShare: activeCount > 0 ? Math.round((overdue / activeCount) * 100) : 0,
      activeTasksCount: activeCount,
    };
  }, [tasks]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-3">
      {/* Analytics Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Аналитика по задачам
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Всего: <strong className="text-slate-700 dark:text-slate-200">{tasks.length}</strong> · Активных:{' '}
            <strong className="text-slate-700 dark:text-slate-200">{activeTasksCount}</strong> · Доля просроченных:{' '}
            <strong className={overdueCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {overdueShare}%
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-lg text-[11px] gap-1"
        >
          {isCollapsed ? (
            <>
              <ChevronDown className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Показать графики</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">Свернуть</span>
            </>
          )}
        </button>
      </div>

      {!isCollapsed && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800/70">
          {/* Left Chart: Tasks by Status */}
          <div className="lg:col-span-7 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Количество задач по статусам
                </span>
              </div>
              <span className="text-[10px] text-slate-400">Нажмите на столбец для фильтрации</span>
            </div>

            {tasks.length === 0 ? (
              <div className="h-[190px] flex items-center justify-center text-xs text-slate-400">
                Нет данных для отображения
              </div>
            ) : (
              <div className="h-[190px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" strokeOpacity={0.4} />
                    <XAxis
                      dataKey="name"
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
                    <Tooltip content={<StatusBarTooltip />} cursor={{ fill: 'rgba(59, 130, 246, 0.08)' }} />
                    <Bar
                      dataKey="count"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      className="cursor-pointer"
                      onClick={(data) => {
                        const status = (data as unknown as StatusChartDatum)?.status;
                        if (status) onToggleStatusFilter(status);
                      }}
                    >
                      {statusData.map((entry) => {
                        const isDimmed = activeStatusFilter !== 'all' && activeStatusFilter !== entry.status;
                        return (
                          <Cell
                            key={entry.status}
                            fill={entry.color}
                            fillOpacity={isDimmed ? 0.35 : 0.92}
                            stroke={activeStatusFilter === entry.status ? '#1e293b' : 'none'}
                            strokeWidth={activeStatusFilter === entry.status ? 1.5 : 0}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Right Chart: Overdue Share Donut */}
          <div className="lg:col-span-5 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <PieChartIcon className="w-3.5 h-3.5 text-rose-500" />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Доля просроченных задач
                </span>
              </div>
              <span className="text-[10px] text-slate-400">
                Среди активных: {activeOverdueShare}%
              </span>
            </div>

            {tasks.length === 0 ? (
              <div className="h-[190px] flex items-center justify-center text-xs text-slate-400">
                Нет данных для отображения
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-3 flex-1 min-h-[190px]">
                <div className="relative h-[180px] w-[180px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={deadlineData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={76}
                        paddingAngle={2}
                        stroke="none"
                        className="cursor-pointer"
                        onClick={(data) => {
                          const key = (data as unknown as OverdueChartDatum)?.key;
                          if (key === 'overdue') onToggleDeadlineFilter('overdue');
                          else if (key === 'approaching') onToggleDeadlineFilter('soon48h');
                        }}
                      >
                        {deadlineData.map((entry) => {
                          const isFilteredOut =
                            (activeDeadlineFilter === 'overdue' && entry.key !== 'overdue') ||
                            (activeDeadlineFilter === 'soon48h' && entry.key !== 'approaching');
                          return (
                            <Cell
                              key={entry.key}
                              fill={entry.color}
                              fillOpacity={isFilteredOut ? 0.35 : 0.95}
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip content={<OverduePieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Center KPI inside Donut */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span
                      className={`text-xl font-bold leading-none ${
                        overdueCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {overdueShare}%
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">просрочено</span>
                  </div>
                </div>

                {/* Interactive Legend */}
                <div className="flex-1 w-full space-y-1.5">
                  {deadlineData.map((item) => {
                    const isClickable = item.key === 'overdue' || item.key === 'approaching';
                    const isActive =
                      (item.key === 'overdue' && activeDeadlineFilter === 'overdue') ||
                      (item.key === 'approaching' && activeDeadlineFilter === 'soon48h');

                    return (
                      <button
                        key={item.key}
                        type="button"
                        disabled={!isClickable}
                        onClick={() => {
                          if (item.key === 'overdue') onToggleDeadlineFilter('overdue');
                          else if (item.key === 'approaching') onToggleDeadlineFilter('soon48h');
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-lg text-xs transition-colors ${
                          isClickable
                            ? 'hover:bg-white dark:hover:bg-slate-800 cursor-pointer'
                            : 'cursor-default'
                        } ${
                          isActive
                            ? 'bg-white dark:bg-slate-800 ring-1 ring-blue-500/40 shadow-2xs'
                            : ''
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          {item.value}{' '}
                          <span className="text-[10px] font-normal text-slate-400">({item.sharePercent}%)</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
