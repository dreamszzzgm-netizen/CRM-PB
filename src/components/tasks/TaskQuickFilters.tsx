import React from 'react';
import { QuickFilterCounts, QuickFilterId } from '../../lib/task-filters';
import { AlertTriangle, Calendar, CalendarClock, Clock, RotateCcw, UserCheck } from 'lucide-react';

interface TaskQuickFiltersProps {
  activeQuickFilters: QuickFilterId[];
  counts: QuickFilterCounts;
  shownCount: number;
  totalCount: number;
  hasAnyFilterOrSearch: boolean;
  showResetFallback: boolean;
  onToggleQuickFilter: (id: QuickFilterId) => void;
  onResetAll: () => void;
}

const QUICK_FILTER_ITEMS: {
  id: QuickFilterId;
  label: string;
  title?: string;
  icon: React.ComponentType<{ className?: string }>;
  toneClass: string;
}[] = [
  {
    id: 'my_deadlines',
    label: 'Мои сроки',
    title: 'Просрочено, до 48 часов или ждём документы',
    icon: CalendarClock,
    toneClass: 'text-[#0358A1] dark:text-sky-300',
  },
  {
    id: 'overdue',
    label: 'Просроченные',
    icon: AlertTriangle,
    toneClass: 'text-[#BA2138] dark:text-rose-300',
  },
  {
    id: 'soon48h',
    label: 'До 48 часов',
    icon: Clock,
    toneClass: 'text-[#965510] dark:text-amber-300',
  },
  {
    id: 'today',
    label: 'На сегодня',
    icon: Calendar,
    toneClass: 'text-[#0358A1] dark:text-sky-300',
  },
  {
    id: 'mine',
    label: 'Мои задачи',
    icon: UserCheck,
    toneClass: 'text-[#0E7354] dark:text-emerald-300',
  },
];

export const TaskQuickFilters: React.FC<TaskQuickFiltersProps> = ({
  activeQuickFilters,
  counts,
  shownCount,
  totalCount,
  hasAnyFilterOrSearch,
  showResetFallback,
  onToggleQuickFilter,
  onResetAll,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
      <div
        role="group"
        aria-label="Быстрые фильтры"
        className="flex flex-wrap items-center gap-1.5"
      >
        {QUICK_FILTER_ITEMS.map((item) => {
          const isActive = activeQuickFilters.includes(item.id);
          const count = counts[item.id];
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              type="button"
              title={item.title}
              aria-pressed={isActive}
              onClick={() => onToggleQuickFilter(item.id)}
              className={`h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#0358A1] border-[#0358A1] text-white'
                  : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-800 text-[#15324B] dark:text-slate-100 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : item.toneClass}`}
              />
              <span>{item.label}</span>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  isActive
                    ? 'text-white'
                    : count > 0
                    ? item.toneClass
                    : 'text-[#345064] dark:text-slate-300'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-3 text-xs text-[#345064] dark:text-slate-400 tabular-nums">
        <span>
          Показано:{' '}
          <strong className="font-semibold text-[#15324B] dark:text-slate-100">
            {shownCount}
          </strong>{' '}
          из {totalCount}
        </span>

        {hasAnyFilterOrSearch && showResetFallback && (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Сбросить</span>
          </button>
        )}
      </div>
    </div>
  );
};
