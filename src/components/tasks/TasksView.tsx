import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { Task, TaskStatus } from '../../types';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { exportTasksXLS } from '../../lib/export-xls';
import { exportTasksCSV } from '../../lib/export-csv';
import {
  buildFilterTokens,
  countActiveAdvancedFilters,
  DEFAULT_TASK_FILTERS,
  filterTasks,
  getQuickFilterCounts,
  KanbanSwimlaneBy,
  normalizeKanbanSwimlaneBy,
  QuickFilterId,
  removeFilterToken,
  resetAllFilters,
  sortTasks,
  TaskFiltersState,
  TaskFilterToken,
  TaskSortField,
} from '../../lib/task-filters';
import { TasksAnalyticsDashboard } from './TasksAnalyticsDashboard';
import { TasksToolbar } from './TasksToolbar';
import { TaskQuickFilters } from './TaskQuickFilters';
import { FilterTokenBar } from './FilterTokenBar';
import { TaskList } from './TaskList';
import { TaskKanban } from './TaskKanban';
import { TaskDialog } from './TaskDialog';
import { TaskDetailPanel } from './TaskDetailPanel';
import { ProjectTemplateModal } from './ProjectTemplateModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
import { Plus, RotateCcw, SearchX } from 'lucide-react';

const SEARCH_DEBOUNCE_MS = 220;

export const TasksView: React.FC = () => {
  const {
    tasks,
    organizations,
    users,
    selectedTaskId,
    setSelectedTaskId,
    isNewTaskOpen,
    setIsNewTaskOpen,
    openNewTaskDialog,
    isProjectTemplateOpen,
    setIsProjectTemplateOpen,
    deleteTask,
    globalSearch,
    currentUser,
  } = useApp();

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>(() => {
    try {
      const saved = localStorage.getItem('pb_tasks_view_mode');
      return saved === 'list' || saved === 'kanban' ? saved : 'kanban';
    } catch {
      return 'kanban';
    }
  });

  const handleSetViewMode = (mode: 'list' | 'kanban') => {
    setViewMode(mode);
    try {
      localStorage.setItem('pb_tasks_view_mode', mode);
    } catch {
      // Ignore storage errors
    }
  };

  const [kanbanSwimlaneBy, setKanbanSwimlaneBy] = useState<Exclude<KanbanSwimlaneBy, 'none'>>(() => {
    try {
      return normalizeKanbanSwimlaneBy(localStorage.getItem('pb_tasks_kanban_swimlanes'));
    } catch {
      return 'status';
    }
  });

  const handleKanbanSwimlaneByChange = (mode: Exclude<KanbanSwimlaneBy, 'none'>) => {
    setKanbanSwimlaneBy(mode);
    try {
      localStorage.setItem('pb_tasks_kanban_swimlanes', mode);
    } catch {
      // Ignore storage errors
    }
  };

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filters, setFilters] = useState<TaskFiltersState>(DEFAULT_TASK_FILTERS);
  const [sortBy, setSortBy] = useState<TaskSortField>('priority');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  const isReadOnly = currentUser.role === 'viewer';

  useEffect(() => {
    if (!searchInput.trim()) {
      setDebouncedSearch('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const handleSearchClear = () => {
    setSearchInput('');
    setDebouncedSearch('');
  };

  const detailTask = useMemo(
    () => (detailTaskId ? tasks.find((t) => t.id === detailTaskId) || null : null),
    [detailTaskId, tasks]
  );

  const nonArchivedTasks = useMemo(
    () => tasks.filter((t) => !t.archived),
    [tasks]
  );
  const archivedCount = tasks.length - nonArchivedTasks.length;

  // Metrics (по неархивным задачам)
  const { totalTasks, inProgressTasks, registeredExps, overdueTasks } = useMemo(() => {
    const refNow = new Date();
    let inProgress = 0;
    let registered = 0;
    let overdue = 0;

    for (const t of nonArchivedTasks) {
      if (t.status === 'in_progress' || t.status === 'waiting' || t.status === 'review') {
        inProgress += 1;
      }
      if (t.expertiseStatus === 'registered' || t.status === 'done') {
        registered += 1;
      }
      if (getTaskDeadlineUrgency(t.deadline, t.status, refNow).state === 'overdue') {
        overdue += 1;
      }
    }

    return {
      totalTasks: nonArchivedTasks.length,
      inProgressTasks: inProgress,
      registeredExps: registered,
      overdueTasks: overdue,
    };
  }, [nonArchivedTasks]);

  const quickFilterCounts = useMemo(
    () => getQuickFilterCounts(tasks, currentUser.id, new Date()),
    [tasks, currentUser.id]
  );

  const filteredTasks = useMemo(
    () =>
      filterTasks(tasks, {
        filters,
        localSearch: debouncedSearch,
        globalSearch,
        organizations,
        currentUserId: currentUser.id,
        now: new Date(),
      }),
    [tasks, filters, debouncedSearch, globalSearch, organizations, currentUser.id]
  );

  const sortedTasks = useMemo(
    () => sortTasks(filteredTasks, sortBy, sortOrder),
    [filteredTasks, sortBy, sortOrder]
  );

  const filterTokens = useMemo(
    () => buildFilterTokens(filters, organizations, users),
    [filters, organizations, users]
  );

  const hasAnyFilterOrSearch =
    Boolean(searchInput.trim()) ||
    countActiveAdvancedFilters(filters) > 0 ||
    filters.quickFilters.length > 0;

  const handleSortColumn = (field: TaskSortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder(field === 'priority' || field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const handleToggleQuickFilter = (id: QuickFilterId) => {
    setFilters((prev) => {
      const exists = prev.quickFilters.includes(id);
      return {
        ...prev,
        quickFilters: exists
          ? prev.quickFilters.filter((q) => q !== id)
          : [...prev.quickFilters, id],
      };
    });
  };

  const handleRemoveToken = (token: TaskFilterToken) => {
    setFilters((prev) => removeFilterToken(prev, token));
  };

  const handleResetFilters = () => {
    setFilters(resetAllFilters());
  };

  const handleResetAll = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setFilters(resetAllFilters());
  };

  const handleToggleStatusFromAnalytics = (status: TaskStatus) => {
    setFilters((prev) => {
      const isSameSingle = prev.statuses.length === 1 && prev.statuses[0] === status;
      return {
        ...prev,
        statuses: isSameSingle ? [] : [status],
      };
    });
  };

  const handleExportXLS = () => {
    exportTasksXLS(tasks, organizations, users);
  };

  const handleExportCSV = () => {
    exportTasksCSV(tasks, organizations, users);
  };

  return (
    <div className="space-y-4 max-w-[1680px] mx-auto">
      {/* Page Title & Unified 4-Card KPI Strip */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
              Контроль сроков и ЭПБ
            </h1>
            <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
              Контроль сроков исполнения, выездов на ОПО и регистрации заключений в Ростехнадзоре.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#DFE6ED] dark:divide-slate-800">
          <button
            type="button"
            onClick={() =>
              setFilters((prev) => ({
                ...prev,
                statuses: [],
                deadline: 'all',
                archiveScope: 'active',
                quickFilters: [],
              }))
            }
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Всего задач и ЭПБ
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
                {totalTasks}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                В работе и архиве
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleToggleStatusFromAnalytics('in_progress')}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              В работе
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#0358A1] dark:text-sky-400">
                {inProgressTasks}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                Выезды и проверка
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleToggleStatusFromAnalytics('done')}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Внесено в РТН
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-[28px] leading-none font-semibold tabular-nums text-[#0E7354] dark:text-emerald-400">
                {registeredExps}
              </span>
              <span className="text-[12px] text-[#345064] dark:text-slate-400">
                Реестр заключений
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleToggleQuickFilter('overdue')}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[96px]"
          >
            <div className="text-[13px] font-medium text-[#345064] dark:text-slate-400">
              Просрочено
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span
                className={`text-[28px] leading-none font-semibold tabular-nums ${
                  overdueTasks > 0
                    ? 'text-[#BA2138] dark:text-rose-400'
                    : 'text-[#15324B] dark:text-slate-100'
                }`}
              >
                {overdueTasks}
              </span>
              <span
                className={`text-[12px] ${
                  overdueTasks > 0
                    ? 'text-[#BA2138] dark:text-rose-400 font-medium'
                    : 'text-[#345064] dark:text-slate-400'
                }`}
              >
                {overdueTasks > 0 ? 'Требует контроля' : 'Сроки соблюдены'}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Collapsible Recharts Analytics Dashboard */}
      <TasksAnalyticsDashboard
        tasks={nonArchivedTasks}
        activeStatusFilter={filters.statuses.length === 1 ? filters.statuses[0] : 'all'}
        activeDeadlineFilter={
          filters.quickFilters.includes('overdue')
            ? 'overdue'
            : filters.quickFilters.includes('soon48h')
            ? 'soon48h'
            : filters.deadline
        }
        onToggleStatusFilter={handleToggleStatusFromAnalytics}
        onToggleDeadlineFilter={(filter) => handleToggleQuickFilter(filter)}
      />

      {/* Compact Toolbar + Conditional Filter Token Bar + Quick Filters */}
      <div>
        <TasksToolbar
          searchQuery={searchInput}
          onSearchChange={setSearchInput}
          onSearchClear={handleSearchClear}
          filters={filters}
          onApplyFilters={setFilters}
          organizations={organizations}
          users={users}
          archivedCount={archivedCount}
          sortBy={sortBy}
          sortOrder={sortOrder}
          onSortChange={(field, order) => {
            setSortBy(field);
            setSortOrder(order);
          }}
          viewMode={viewMode}
          onViewModeChange={handleSetViewMode}
          kanbanSwimlaneBy={kanbanSwimlaneBy}
          onKanbanSwimlaneByChange={handleKanbanSwimlaneByChange}
          isReadOnly={isReadOnly}
          onCreateTask={() => openNewTaskDialog()}
          onOpenProjectTemplate={() => setIsProjectTemplateOpen(true)}
          onOpenColumnsConfig={() => setIsColumnsModalOpen(true)}
          onExportXLS={handleExportXLS}
          onExportCSV={handleExportCSV}
        />

        <AnimatePresence initial={false}>
          {filterTokens.length > 0 && (
            <FilterTokenBar
              key="filter-token-bar"
              tokens={filterTokens}
              onRemoveToken={handleRemoveToken}
              onResetAll={handleResetFilters}
            />
          )}
        </AnimatePresence>

        <div className="mt-2.5">
          <TaskQuickFilters
            activeQuickFilters={filters.quickFilters}
            counts={quickFilterCounts}
            shownCount={sortedTasks.length}
            totalCount={filters.archiveScope === 'archived' ? archivedCount : totalTasks}
            hasAnyFilterOrSearch={hasAnyFilterOrSearch}
            showResetFallback={filterTokens.length === 0}
            onToggleQuickFilter={handleToggleQuickFilter}
            onResetAll={handleResetAll}
          />
        </div>
      </div>

      {/* Main Content: Empty State or Kanban/List */}
      <div className="min-w-0">
        {sortedTasks.length === 0 ? (
          <div className="p-10 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl space-y-3">
            <SearchX className="w-9 h-9 mx-auto stroke-[1.5] text-[#345064]/50 dark:text-slate-500" />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                {tasks.length === 0
                  ? 'Список задач пока пуст'
                  : 'По выбранным параметрам задачи не найдены'}
              </div>
              <p className="text-xs text-[#345064] dark:text-slate-400 max-w-md mx-auto">
                {tasks.length === 0
                  ? 'Создайте первую задачу по экспертизе промышленной безопасности или загрузите проект из шаблона.'
                  : searchInput.trim()
                  ? `По запросу «${searchInput.trim()}» и текущим фильтрам совпадений нет.`
                  : 'Попробуйте ослабить условия фильтрации или сбросить активные фильтры.'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hasAnyFilterOrSearch && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={handleResetAll}
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                >
                  Сбросить фильтры и поиск
                </PearlButton>
              )}
              {tasks.length === 0 && !isReadOnly && (
                <PearlButton
                  variant="primary"
                  size="sm"
                  onClick={() => openNewTaskDialog()}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Создать задачу
                </PearlButton>
              )}
            </div>
          </div>
        ) : viewMode === 'kanban' ? (
          <TaskKanban
            tasks={sortedTasks}
            selectedTaskId={detailTask?.id || null}
            swimlaneBy={kanbanSwimlaneBy}
            onSwimlaneByChange={handleKanbanSwimlaneByChange}
            onOpenTask={(id) => setDetailTaskId(id)}
          />
        ) : (
          <TaskList
            tasks={sortedTasks}
            selectedTaskId={detailTask?.id || null}
            sortBy={sortBy}
            sortOrder={sortOrder}
            onSortColumn={handleSortColumn}
            onOpenTask={(id) => setDetailTaskId(id)}
            onDeleteTask={(task) => setTaskToDelete(task)}
            onOpenColumnsConfig={() => setIsColumnsModalOpen(true)}
          />
        )}
      </div>

      {detailTask && (
        <TaskDetailPanel
          task={detailTask}
          onClose={() => setDetailTaskId(null)}
          onOpenFullEdit={(id) => {
            setSelectedTaskId(id);
            setIsNewTaskOpen(true);
          }}
        />
      )}

      {/* Task Edit / Create Dialog */}
      <TaskDialog
        isOpen={isNewTaskOpen || !!selectedTaskId}
        taskIdToEdit={selectedTaskId}
        onClose={() => {
          setIsNewTaskOpen(false);
          setSelectedTaskId(null);
        }}
      />

      {/* Project Template Modal */}
      <ProjectTemplateModal
        isOpen={isProjectTemplateOpen}
        onClose={() => setIsProjectTemplateOpen(false)}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!taskToDelete}
        title="Удаление задачи"
        message={`Вы действительно хотите удалить задачу «${taskToDelete?.title}»? Все чек-листы и записи комментариев будут удалены.`}
        confirmText="Удалить задачу"
        isDestructive
        onConfirm={() => {
          if (taskToDelete) {
            deleteTask(taskToDelete.id);
            setTaskToDelete(null);
          }
        }}
        onCancel={() => setTaskToDelete(null)}
      />

      <TableColumnsConfigModal
        isOpen={isColumnsModalOpen}
        onClose={() => setIsColumnsModalOpen(false)}
        scope={{ type: 'table', tableId: 'tasks' }}
        title="Столбцы таблицы «Задачи»"
      />
    </div>
  );
};
