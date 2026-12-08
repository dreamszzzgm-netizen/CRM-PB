import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Organization,
  TaskPriority,
  TaskStatus,
  TaskType,
  User,
} from '../../types';
import { TASK_STATUS_META, TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  countActiveAdvancedFilters,
  resetAdvancedFilters,
  TaskDeadlineFilter,
  TaskFiltersState,
} from '../../lib/task-filters';
import { MultiSelect, MultiSelectOption } from '@/components/ui/multi-select';
import { PearlButton } from '@/components/ui/pearl-button';
import { Archive, Check, Filter, RotateCcw, X } from 'lucide-react';

interface TaskFiltersPopoverProps {
  filters: TaskFiltersState;
  organizations: Organization[];
  users: User[];
  archivedCount: number;
  onApply: (nextFilters: TaskFiltersState) => void;
}

const PRIORITY_OPTIONS: { value: TaskPriority; label: string }[] = [
  { value: 'high', label: 'Высокий' },
  { value: 'medium', label: 'Средний' },
  { value: 'low', label: 'Низкий' },
];

const STATUS_OPTIONS: TaskStatus[] = [
  'new',
  'in_progress',
  'waiting',
  'paused',
  'review',
  'done',
  'cancelled',
];

const DEADLINE_OPTIONS: { value: TaskDeadlineFilter; label: string }[] = [
  { value: 'all', label: 'Любой срок' },
  { value: 'overdue', label: 'Просрочено' },
  { value: 'soon48h', label: 'До 48 часов' },
  { value: 'today', label: 'Сегодня' },
  { value: 'week', label: 'На неделе' },
  { value: 'none', label: 'Без срока' },
];

export const TaskFiltersPopover: React.FC<TaskFiltersPopoverProps> = ({
  filters,
  organizations,
  users,
  archivedCount,
  onApply,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<TaskFiltersState>(filters);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeCount = countActiveAdvancedFilters(filters);
  const draftCount = countActiveAdvancedFilters(draft);

  useEffect(() => {
    if (isOpen) {
      setDraft(filters);
    }
  }, [isOpen, filters]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const hasOpenListbox = containerRef.current?.querySelector('[role="listbox"]');
        if (hasOpenListbox) return;
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const taskTypeOptions: MultiSelectOption[] = useMemo(
    () =>
      Object.entries(TASK_TYPE_LABELS).map(([key, meta]) => ({
        value: key,
        label: meta.label,
      })),
    []
  );

  const organizationOptions: MultiSelectOption[] = useMemo(
    () =>
      organizations.map((org) => ({
        value: org.id,
        label: org.shortName || org.name,
        description: org.inn ? `ИНН ${org.inn}` : undefined,
      })),
    [organizations]
  );

  const assigneeOptions: MultiSelectOption[] = useMemo(
    () =>
      users.map((u) => ({
        value: u.id,
        label: u.fullName,
        description: u.specialization || u.email,
      })),
    [users]
  );

  const toggleArrayValue = <T extends string>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const handleApply = () => {
    onApply(draft);
    setIsOpen(false);
  };

  const handleResetDraft = () => {
    setDraft((prev) => resetAdvancedFilters(prev));
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`h-9 px-3 rounded-lg border text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
          isOpen || activeCount > 0
            ? 'bg-[#E8EFF3] dark:bg-slate-800 border-[#0358A1]/50 text-[#0358A1] dark:text-sky-300'
            : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
        }`}
      >
        <Filter className="w-3.5 h-3.5 shrink-0" />
        <span>Фильтры</span>
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded bg-[#0358A1] text-white text-[11px] font-semibold tabular-nums">
            {activeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Дополнительные фильтры задач"
          className="absolute right-0 sm:left-0 sm:right-auto top-full mt-2 z-40 w-[calc(100vw-2rem)] sm:w-[480px] max-w-[480px] rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl flex flex-col max-h-[82vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                Параметры фильтрации
              </span>
              {draftCount > 0 && (
                <span className="text-xs font-medium text-[#345064] dark:text-slate-400 tabular-nums">
                  ({draftCount})
                </span>
              )}
            </div>
            <button
              type="button"
              aria-label="Закрыть панель фильтров"
              onClick={() => setIsOpen(false)}
              className="p-1 rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-4 space-y-4 overflow-y-auto">
            {/* Task Type */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#345064] dark:text-slate-300">
                  Тип задачи
                </label>
                {draft.taskTypes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, taskTypes: [] }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <MultiSelect
                options={taskTypeOptions}
                value={draft.taskTypes}
                onChange={(vals) =>
                  setDraft((prev) => ({ ...prev, taskTypes: vals as TaskType[] }))
                }
                placeholder="Все типы задач"
                searchPlaceholder="Поиск по типу..."
                ariaLabel="Выбор типа задачи"
                maxVisibleBadges={2}
              />
            </div>

            {/* Organization */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#345064] dark:text-slate-300">
                  Организация
                </label>
                {draft.organizationIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, organizationIds: [] }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <MultiSelect
                options={organizationOptions}
                value={draft.organizationIds}
                onChange={(vals) =>
                  setDraft((prev) => ({ ...prev, organizationIds: vals }))
                }
                placeholder="Все организации"
                searchPlaceholder="Поиск по названию или ИНН..."
                ariaLabel="Выбор организации"
                maxVisibleBadges={1}
              />
            </div>

            {/* Assignee */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#345064] dark:text-slate-300">
                  Эксперт / исполнитель
                </label>
                {draft.assigneeIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, assigneeIds: [] }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <MultiSelect
                options={assigneeOptions}
                value={draft.assigneeIds}
                onChange={(vals) =>
                  setDraft((prev) => ({ ...prev, assigneeIds: vals }))
                }
                placeholder="Все исполнители"
                searchPlaceholder="Поиск эксперта..."
                ariaLabel="Выбор эксперта или исполнителя"
                maxVisibleBadges={2}
              />
            </div>

            {/* Priority */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#345064] dark:text-slate-300">
                  Приоритет
                </span>
                {draft.priorities.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, priorities: [] }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRIORITY_OPTIONS.map((opt) => {
                  const selected = draft.priorities.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          priorities: toggleArrayValue(prev.priorities, opt.value),
                        }))
                      }
                      className={`h-8 px-3 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0358A1] border-[#0358A1] text-white'
                          : 'bg-[#F5F7FA] dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:border-[#0358A1]/60'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#345064] dark:text-slate-300">
                  Статус
                </span>
                {draft.statuses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, statuses: [] }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_OPTIONS.map((st) => {
                  const selected = draft.statuses.includes(st);
                  const meta = TASK_STATUS_META[st];
                  return (
                    <button
                      key={st}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          statuses: toggleArrayValue(prev.statuses, st),
                        }))
                      }
                      className={`h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0358A1] border-[#0358A1] text-white'
                          : 'bg-[#F5F7FA] dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-200 hover:border-[#0358A1]/60'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3 shrink-0" />}
                      <span>{meta?.label || st}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Deadline */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="task-filter-deadline"
                  className="text-xs font-medium text-[#345064] dark:text-slate-300"
                >
                  Срок выполнения
                </label>
                {draft.deadline !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, deadline: 'all' }))}
                    className="text-xs text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Очистить
                  </button>
                )}
              </div>
              <select
                id="task-filter-deadline"
                value={draft.deadline}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    deadline: e.target.value as TaskDeadlineFilter,
                  }))
                }
                className="w-full h-9 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
              >
                {DEADLINE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Archive toggle */}
            <div className="pt-1 border-t border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#15324B] dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.archiveScope === 'archived'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      archiveScope: e.target.checked ? 'archived' : 'active',
                    }))
                  }
                  className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1]"
                />
                <Archive className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400" />
                <span>Показать архивные задачи</span>
              </label>
              <span className="text-xs text-[#345064] dark:text-slate-400 tabular-nums">
                {archivedCount}
              </span>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-900/80 rounded-b-xl shrink-0">
            <button
              type="button"
              onClick={handleResetDraft}
              disabled={draftCount === 0}
              className="h-8 px-2.5 rounded-md text-xs font-medium text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Сбросить</span>
            </button>

            <PearlButton
              variant="primary"
              size="sm"
              onClick={handleApply}
            >
              Применить{draftCount > 0 ? ` (${draftCount})` : ''}
            </PearlButton>
          </div>
        </div>
      )}
    </div>
  );
};
