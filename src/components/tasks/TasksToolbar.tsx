import React, { useEffect, useRef, useState } from 'react';
import { Organization, User } from '../../types';
import { KanbanSwimlaneBy, TaskFiltersState, TaskSortField } from '../../lib/task-filters';
import { TaskFiltersPopover } from './TaskFiltersPopover';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  ArrowUpDown,
  Check,
  FileSpreadsheet,
  FileText,
  Kanban,
  LayoutList,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';

interface TasksToolbarProps {
  localSearch: string;
  onLocalSearchChange: (value: string) => void;
  filters: TaskFiltersState;
  onApplyFilters: (nextFilters: TaskFiltersState) => void;
  organizations: Organization[];
  users: User[];
  archivedCount: number;
  sortBy: TaskSortField;
  sortOrder: 'asc' | 'desc';
  onSortChange: (field: TaskSortField, order: 'asc' | 'desc') => void;
  viewMode: 'kanban' | 'list';
  onViewModeChange: (mode: 'kanban' | 'list') => void;
  kanbanSwimlaneBy?: Exclude<KanbanSwimlaneBy, 'none'>;
  onKanbanSwimlaneByChange?: (mode: Exclude<KanbanSwimlaneBy, 'none'>) => void;
  isReadOnly: boolean;
  onCreateTask: () => void;
  onOpenProjectTemplate: () => void;
  onOpenColumnsConfig: () => void;
  onExportXLS: () => void;
  onExportCSV: () => void;
}

export const TasksToolbar: React.FC<TasksToolbarProps> = ({
  localSearch,
  onLocalSearchChange,
  filters,
  onApplyFilters,
  organizations,
  users,
  archivedCount,
  sortBy,
  sortOrder,
  onSortChange,
  viewMode,
  onViewModeChange,
  kanbanSwimlaneBy,
  onKanbanSwimlaneByChange,
  isReadOnly,
  onCreateTask,
  onOpenProjectTemplate,
  onOpenColumnsConfig,
  onExportXLS,
  onExportCSV,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMenuOpen]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-2.5 sm:p-3">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        {/* Left: Local Search + Filters Trigger */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search
              className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => onLocalSearchChange(e.target.value)}
              placeholder="Поиск задач, ИНН, №..."
              aria-label="Поиск в задачах"
              className="w-full h-9 pl-8 pr-9 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800/80 text-xs text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/70 dark:placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/25 focus:border-[#0358A1]"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => onLocalSearchChange('')}
                aria-label="Очистить поиск в задачах"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#DFE6ED]/60 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <TaskFiltersPopover
            filters={filters}
            organizations={organizations}
            users={users}
            archivedCount={archivedCount}
            onApply={onApplyFilters}
          />
        </div>

        {/* Right: Sort + View Toggle + Overflow Actions + Primary CTA */}
        <div className="flex items-center justify-between sm:justify-end gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Compact Sort Selector */}
            <div className="relative flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 absolute left-2.5 text-[#345064]/80 dark:text-slate-400 pointer-events-none" />
              <select
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [field, order] = e.target.value.split(':') as [
                    TaskSortField,
                    'asc' | 'desc',
                  ];
                  onSortChange(field, order);
                }}
                aria-label="Сортировка задач"
                className="h-9 pl-8 pr-7 bg-[#F5F7FA] dark:bg-slate-800/80 border border-[#DFE6ED] dark:border-slate-700 rounded-lg text-xs font-medium text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1] cursor-pointer"
              >
                <option value="priority:desc">Приоритет (Высокий → Низкий)</option>
                <option value="priority:asc">Приоритет (Низкий → Высокий)</option>
                <option value="deadline:asc">Срок (сначала ближайшие)</option>
                <option value="deadline:desc">Срок (сначала дальние)</option>
                <option value="createdAt:desc">Дата создания (новые)</option>
                <option value="createdAt:asc">Дата создания (старые)</option>
                <option value="status:asc">По статусу</option>
                <option value="title:asc">По названию (А–Я)</option>
              </select>
            </div>

            {/* View Mode Toggle */}
            <div
              role="group"
              aria-label="Режим отображения задач"
              className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 h-9"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'kanban'}
                onClick={() => onViewModeChange('kanban')}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Канбан</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => onViewModeChange('list')}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Список</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Overflow Secondary Actions */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-expanded={isMenuOpen}
                aria-haspopup="menu"
                aria-label="Дополнительные действия и экспорт"
                title="Экспорт, шаблоны и настройка столбцов"
                onClick={() => setIsMenuOpen((prev) => !prev)}
                className="h-9 w-9 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 text-[#345064] dark:text-slate-300 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1.5 text-xs"
                >
                  {!isReadOnly && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenProjectTemplate();
                      }}
                      className="w-full px-3 py-2 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#965510]" />
                      <span>Создать из шаблона</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportXLS();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />
                    <span>Экспорт в Excel (XLS)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onExportCSV();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0358A1]" />
                    <span>Экспорт в CSV</span>
                  </button>
                  {viewMode === 'kanban' && kanbanSwimlaneBy && onKanbanSwimlaneByChange && (
                    <>
                      <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                      <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400">
                        Полосы Kanban-доски
                      </div>
                      {(
                        [
                          { value: 'status', label: 'По статусу (текущий вид)' },
                          { value: 'priority', label: 'По приоритету' },
                          { value: 'project', label: 'По проектам' },
                        ] as const
                      ).map((opt) => {
                        const selected = kanbanSwimlaneBy === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => {
                              onKanbanSwimlaneByChange(opt.value);
                              setIsMenuOpen(false);
                            }}
                            className="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <span className={selected ? 'font-semibold text-[#0358A1] dark:text-sky-300' : ''}>
                              {opt.label}
                            </span>
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-300 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </>
                  )}
                  <div className="my-1 border-t border-[#DFE6ED] dark:border-slate-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMenuOpen(false);
                      onOpenColumnsConfig();
                    }}
                    className="w-full px-3 py-2 text-left flex items-center gap-2 text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400" />
                    <span>Столбцы таблицы</span>
                  </button>
                </div>
              )}
            </div>

            {!isReadOnly && (
              <PearlButton
                variant="primary"
                size="sm"
                onClick={onCreateTask}
                icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              >
                Создать задачу
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
