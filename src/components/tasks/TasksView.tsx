import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskType, TaskPriority, TaskStatus } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  formatLocalDateISO,
  getTaskDeadlineUrgency,
} from '../../lib/task-deadline';
import { exportTasksXLS } from '../../lib/export-xls';
import { exportTasksCSV } from '../../lib/export-csv';
import { TasksAnalyticsDashboard } from './TasksAnalyticsDashboard';
import { TaskList, TaskSortField } from './TaskList';
import { TaskKanban } from './TaskKanban';
import { TaskDialog } from './TaskDialog';
import { TaskDetailPanel } from './TaskDetailPanel';
import { ProjectTemplateModal } from './ProjectTemplateModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Sparkles,
  Plus,
  FileSpreadsheet,
  FileText,
  Search,
  LayoutList,
  Kanban,
  SlidersHorizontal,
  Flag,
  Users,
  Clock,
  RotateCcw,
  Filter,
  ArrowUpDown,
  Hourglass,
  Archive,
} from 'lucide-react';

type DeadlineFilter = 'all' | 'overdue' | 'soon48h' | 'today' | 'week' | 'none';

const PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const STATUS_SORT_ORDER: Record<TaskStatus, number> = {
  new: 1,
  in_progress: 2,
  waiting: 3,
  paused: 4,
  review: 5,
  done: 6,
  cancelled: 7,
};

const formatShortUserName = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  return `${parts[0]} ${parts[1][0]}.`;
};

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
  const [localSearch, setLocalSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [waitingOnly, setWaitingOnly] = useState<boolean>(false);
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('all');
  const [sortBy, setSortBy] = useState<TaskSortField>('priority');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  const isReadOnly = currentUser.role === 'viewer';
  const detailTask = useMemo(
    () => (detailTaskId ? tasks.find((t) => t.id === detailTaskId) || null : null),
    [detailTaskId, tasks]
  );

  const now = new Date();
  const todayStr = formatLocalDateISO(now);
  const weekEndDate = new Date(now);
  weekEndDate.setDate(weekEndDate.getDate() + 7);
  const weekEndStr = formatLocalDateISO(weekEndDate);

  const nonArchivedTasks = useMemo(
    () => tasks.filter((t) => !t.archived),
    [tasks]
  );
  const archivedCount = tasks.length - nonArchivedTasks.length;
  const waitingFlagCount = useMemo(
    () => nonArchivedTasks.filter((t) => Boolean(t.isWaiting)).length,
    [nonArchivedTasks]
  );

  // Metrics (по неархивным задачам)
  const totalTasks = nonArchivedTasks.length;
  const inProgressTasks = nonArchivedTasks.filter(
    (t) => t.status === 'in_progress' || t.status === 'waiting' || t.status === 'review'
  ).length;
  const registeredExps = nonArchivedTasks.filter((t) => t.expertiseStatus === 'registered' || t.status === 'done').length;
  const overdueTasks = nonArchivedTasks.filter(
    (t) => getTaskDeadlineUrgency(t.deadline, t.status, now).state === 'overdue'
  ).length;

  const deadlineCounts = useMemo(() => {
    let overdue = 0;
    let soon48h = 0;
    let today = 0;
    let week = 0;
    let none = 0;
    const refNow = new Date();

    for (const task of nonArchivedTasks) {
      const urgency = getTaskDeadlineUrgency(task.deadline, task.status, refNow);
      const dateStr = urgency.dateStr;
      const isClosed = task.status === 'done' || task.status === 'cancelled';

      if (!dateStr) {
        none += 1;
        continue;
      }
      if (urgency.state === 'overdue') {
        overdue += 1;
      }
      if (urgency.state === 'approaching') {
        soon48h += 1;
      }
      if (dateStr === todayStr) {
        today += 1;
      }
      if (dateStr >= todayStr && dateStr <= weekEndStr && !isClosed) {
        week += 1;
      }
    }

    return { overdue, soon48h, today, week, none };
  }, [nonArchivedTasks, todayStr, weekEndStr]);

  // Filter tasks
  const filteredTasks = useMemo(() => {
    const query = (globalSearch || localSearch).toLowerCase().trim();
    const refNow = new Date();

    return tasks.filter((task) => {
      if (statusFilter === 'archived') {
        if (!task.archived) return false;
      } else {
        if (task.archived) return false;
      }

      if (waitingOnly && !task.isWaiting) return false;

      if (query) {
        const org = organizations.find((o) => o.id === task.organizationId);
        const matchTitle = task.title.toLowerCase().includes(query);
        const matchOrg = (org?.name || '').toLowerCase().includes(query);
        const matchNum = (task.expertiseNumber || '').toLowerCase().includes(query);
        const matchReg = (task.registryNumber || '').toLowerCase().includes(query);
        const matchTags = (task.tags || []).some((t) => t.toLowerCase().includes(query));
        const matchWaiting = (task.waitingReason || '').toLowerCase().includes(query);
        if (!matchTitle && !matchOrg && !matchNum && !matchReg && !matchTags && !matchWaiting) return false;
      }

      if (typeFilter !== 'all' && task.taskType !== typeFilter) return false;
      if (orgFilter !== 'all' && task.organizationId !== orgFilter) return false;
      if (
        assigneeFilter !== 'all' &&
        task.assigneeId !== assigneeFilter &&
        !(task.assigneeIds || []).includes(assigneeFilter)
      ) {
        return false;
      }
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (statusFilter === 'active') {
        if (task.status === 'done' || task.status === 'cancelled') return false;
      } else if (statusFilter !== 'all' && statusFilter !== 'archived' && task.status !== statusFilter) {
        return false;
      }

      if (deadlineFilter !== 'all') {
        const urgency = getTaskDeadlineUrgency(task.deadline, task.status, refNow);
        const dateStr = urgency.dateStr;
        const isClosed = task.status === 'done' || task.status === 'cancelled';

        if (deadlineFilter === 'overdue') {
          if (urgency.state !== 'overdue') return false;
        } else if (deadlineFilter === 'soon48h') {
          if (urgency.state !== 'approaching') return false;
        } else if (deadlineFilter === 'today') {
          if (dateStr !== todayStr) return false;
        } else if (deadlineFilter === 'week') {
          if (!dateStr || dateStr < todayStr || dateStr > weekEndStr || isClosed) return false;
        } else if (deadlineFilter === 'none') {
          if (dateStr !== null) return false;
        }
      }

      return true;
    });
  }, [
    tasks,
    organizations,
    globalSearch,
    localSearch,
    typeFilter,
    orgFilter,
    assigneeFilter,
    priorityFilter,
    statusFilter,
    waitingOnly,
    deadlineFilter,
    todayStr,
    weekEndStr,
  ]);

  const sortedTasks = useMemo(() => {
    if (sortBy === 'default') return filteredTasks;
    const dir = sortOrder === 'asc' ? 1 : -1;

    return [...filteredTasks].sort((a, b) => {
      if (sortBy === 'priority') {
        const weightA = PRIORITY_WEIGHT[a.priority] || 0;
        const weightB = PRIORITY_WEIGHT[b.priority] || 0;
        if (weightA !== weightB) {
          return (weightA - weightB) * dir;
        }
        // Tie-breaker: earliest deadline first
        const timeA = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        const timeB = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        if (timeA !== timeB) return timeA - timeB;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }

      if (sortBy === 'deadline') {
        const timeA = a.deadline ? new Date(a.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        const timeB = b.deadline ? new Date(b.deadline).getTime() : Number.MAX_SAFE_INTEGER;
        if (timeA === Number.MAX_SAFE_INTEGER && timeB === Number.MAX_SAFE_INTEGER) return 0;
        if (timeA === Number.MAX_SAFE_INTEGER) return 1;
        if (timeB === Number.MAX_SAFE_INTEGER) return -1;
        return (timeA - timeB) * dir;
      }

      if (sortBy === 'status') {
        const stA = STATUS_SORT_ORDER[a.status] ?? 99;
        const stB = STATUS_SORT_ORDER[b.status] ?? 99;
        if (stA !== stB) return (stA - stB) * dir;
        return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      }

      if (sortBy === 'title') {
        return a.title.localeCompare(b.title, 'ru') * dir;
      }

      if (sortBy === 'createdAt') {
        return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      }

      return 0;
    });
  }, [filteredTasks, sortBy, sortOrder]);

  const priorityCounts = useMemo(() => {
    const counts: Record<TaskPriority, number> = { high: 0, medium: 0, low: 0 };
    for (const task of nonArchivedTasks) {
      if (statusFilter === 'active' && (task.status === 'done' || task.status === 'cancelled')) {
        continue;
      }
      if (task.priority in counts) {
        counts[task.priority] += 1;
      }
    }
    return counts;
  }, [nonArchivedTasks, statusFilter]);

  const handleSortColumn = (field: TaskSortField) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder(field === 'priority' || field === 'createdAt' ? 'desc' : 'asc');
    }
  };

  const hasActiveFilters =
    Boolean(localSearch.trim()) ||
    typeFilter !== 'all' ||
    orgFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    priorityFilter !== 'all' ||
    statusFilter !== 'all' ||
    waitingOnly ||
    deadlineFilter !== 'all';

  const handleResetFilters = () => {
    setLocalSearch('');
    setTypeFilter('all');
    setOrgFilter('all');
    setAssigneeFilter('all');
    setPriorityFilter('all');
    setStatusFilter('all');
    setWaitingOnly(false);
    setDeadlineFilter('all');
    setSortBy('priority');
    setSortOrder('desc');
  };

  const handleExportXLS = () => {
    exportTasksXLS(tasks, organizations, users);
  };

  const handleExportCSV = () => {
    exportTasksCSV(tasks, organizations, users);
  };

  return (
    <div className="space-y-5 max-w-[1680px] mx-auto">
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
            onClick={() => {
              setStatusFilter('all');
              setDeadlineFilter('all');
            }}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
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
            onClick={() => setStatusFilter((prev) => (prev === 'in_progress' ? 'all' : 'in_progress'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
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
            onClick={() => setStatusFilter((prev) => (prev === 'done' ? 'all' : 'done'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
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
            onClick={() => setDeadlineFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'))}
            className="p-4 text-left hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex flex-col justify-between min-h-[104px]"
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

      {/* Recharts Analytics Dashboard */}
      <TasksAnalyticsDashboard
        tasks={nonArchivedTasks}
        activeStatusFilter={statusFilter}
        activeDeadlineFilter={deadlineFilter}
        onToggleStatusFilter={(status) =>
          setStatusFilter((prev) => (prev === status ? 'all' : status))
        }
        onToggleDeadlineFilter={(filter) =>
          setDeadlineFilter((prev) => (prev === filter ? 'all' : filter))
        }
      />

      {/* Main Filter & Action Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-3.5 space-y-3">
        
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#345064]/70 dark:text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Поиск по названию задачи, номеру ЭПБ, клиенту или тегам..."
              className="w-full h-9 pl-9 pr-4 bg-[#F5F7FA] dark:bg-slate-800/80 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-[13px] focus:outline-none focus:border-[#0358A1] focus:ring-2 focus:ring-[#0358A1]/15 text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/60"
            />
          </div>

          {/* View Mode Toggle & Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            
            {/* View Switcher */}
            <div
              role="group"
              aria-label="Режим отображения задач"
              className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'kanban'}
                onClick={() => handleSetViewMode('kanban')}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" />
                <span>Канбан</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => handleSetViewMode('list')}
                className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Список</span>
              </button>
            </div>

            {/* Columns Settings */}
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsColumnsModalOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5 text-[#0358A1]" />}
              title="Настроить столбцы списка задач и видимость по ролям"
            >
              <span className="hidden sm:inline">Столбцы</span>
            </PearlButton>

            {/* Export buttons */}
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportXLS}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-[#0E7354]" />}
              title="Экспорт в Excel"
            >
              <span className="hidden sm:inline">XLS</span>
            </PearlButton>

            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportCSV}
              icon={<FileText className="w-3.5 h-3.5 text-[#0358A1]" />}
              title="Экспорт в CSV"
            >
              <span className="hidden sm:inline">CSV</span>
            </PearlButton>

            {/* Template action */}
            {!isReadOnly && (
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => setIsProjectTemplateOpen(true)}
                icon={<Sparkles className="w-3.5 h-3.5 text-[#965510]" />}
              >
                <span className="hidden sm:inline">Из шаблона</span>
              </PearlButton>
            )}

            {/* Create task */}
            {!isReadOnly && (
              <PearlButton
                variant="primary"
                size="sm"
                onClick={() => openNewTaskDialog()}
                icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              >
                Создать задачу
              </PearlButton>
            )}

          </div>
        </div>

        {/* Filter & Sort Dropdowns Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-[#DFE6ED] dark:border-slate-800/60 text-xs">
          
          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">Тип услуги</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
            >
              <option value="all">Все типы</option>
              {Object.entries(TASK_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">Клиент</label>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1] truncate"
            >
              <option value="all">Все организации</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">Эксперт</label>
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
            >
              <option value="all">Все эксперты</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">Приоритет</label>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
            >
              <option value="all">Все приоритеты</option>
              <option value="high">Высокий</option>
              <option value="medium">Средний</option>
              <option value="low">Низкий</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">Статус</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
            >
              <option value="all">Все активные и закрытые</option>
              <option value="active">Только в работе</option>
              <option value="new">Новая</option>
              <option value="in_progress">В работе</option>
              <option value="waiting">Ожидание (проект)</option>
              <option value="paused">Отложена</option>
              <option value="review">На проверке</option>
              <option value="done">Завершена</option>
              <option value="cancelled">Отменена</option>
              <option value="archived">Архив ({archivedCount})</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1 inline-flex items-center gap-1">
              <ArrowUpDown className="w-3 h-3" />
              <span>Сортировка</span>
            </label>
            <select
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [field, order] = e.target.value.split(':') as [TaskSortField, 'asc' | 'desc'];
                setSortBy(field);
                setSortOrder(order);
              }}
              aria-label="Сортировка списка задач"
              className="w-full h-8 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2 text-xs text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
            >
              <option value="priority:desc">Приоритет (Высокий → Низкий)</option>
              <option value="priority:asc">Приоритет (Низкий → Высокий)</option>
              <option value="deadline:asc">Срок (сначала ближайшие)</option>
              <option value="deadline:desc">Срок (сначала дальние)</option>
              <option value="status:asc">По статусу</option>
              <option value="createdAt:desc">Сначала новые</option>
              <option value="title:asc">По названию (А–Я)</option>
            </select>
          </div>

        </div>

      </div>

      {/* Quick Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-3.5 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#DFE6ED] dark:border-slate-800/60">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#0358A1] dark:text-blue-400" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-300">
                Быстрые фильтры
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#965510]" />
                <span>До 48 ч ({deadlineCounts.soon48h})</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#BA2138]" />
                <span>Просрочено ({deadlineCounts.overdue})</span>
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
              Показано: <strong className="text-[#15324B] dark:text-slate-200">{filteredTasks.length}</strong> из{' '}
              {tasks.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="pearl-btn pearl-btn-secondary h-6 px-2 rounded-md text-[11px] gap-1"
              >
                <RotateCcw className="w-3 h-3 relative z-10" />
                <span className="relative z-10 whitespace-nowrap">Сбросить</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {/* Active Scope + Priority Quick Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'active' ? 'all' : 'active'))}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                statusFilter === 'active' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <span className="relative z-10 whitespace-nowrap">Только активные</span>
            </button>

            <button
              type="button"
              onClick={() => setWaitingOnly((prev) => !prev)}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] gap-1 ${
                waitingOnly ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <Hourglass className="w-3 h-3 relative z-10 shrink-0" />
              <span className="relative z-10 whitespace-nowrap">На ожидании</span>
              {waitingFlagCount > 0 && (
                <span
                  className={`relative z-10 text-[10px] tabular-nums font-semibold ${
                    waitingOnly ? 'text-white/85' : 'text-violet-600 dark:text-violet-400'
                  }`}
                >
                  {waitingFlagCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'archived' ? 'all' : 'archived'))}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] gap-1 ${
                statusFilter === 'archived' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <Archive className="w-3 h-3 relative z-10 shrink-0" />
              <span className="relative z-10 whitespace-nowrap">Архив</span>
              {archivedCount > 0 && (
                <span
                  className={`relative z-10 text-[10px] tabular-nums font-semibold ${
                    statusFilter === 'archived' ? 'text-white/85' : 'text-[#345064] dark:text-slate-400'
                  }`}
                >
                  {archivedCount}
                </span>
              )}
            </button>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#345064] dark:text-slate-400 mr-0.5">
              <Flag className="w-3 h-3 text-[#345064]/70" />
              Приоритет:
            </span>
            <button
              type="button"
              onClick={() => setPriorityFilter('all')}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                priorityFilter === 'all' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <span className="relative z-10 whitespace-nowrap">Все</span>
            </button>
            {(
              [
                { id: 'high', label: 'Высокий', count: priorityCounts.high, tone: 'text-[#BA2138] dark:text-rose-400' },
                { id: 'medium', label: 'Средний', count: priorityCounts.medium, tone: 'text-[#965510] dark:text-amber-400' },
                { id: 'low', label: 'Низкий', count: priorityCounts.low, tone: 'text-[#0E7354] dark:text-emerald-400' },
              ] as const
            ).map((item) => {
              const active = priorityFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPriorityFilter((prev) => (prev === item.id ? 'all' : item.id))}
                  className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] gap-1.5 ${
                    active ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                  }`}
                >
                  <Flag className={`w-3 h-3 relative z-10 shrink-0 ${active ? 'text-white' : item.tone}`} />
                  <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  <span
                    className={`relative z-10 text-[10px] tabular-nums font-semibold ${
                      active ? 'text-white/85' : 'text-[#345064] dark:text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden xl:block h-4 w-px bg-slate-200 dark:bg-slate-700" />

          {/* Assignee Quick Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
              <Users className="w-3 h-3 text-slate-400" />
              Исполнитель:
            </span>
            <button
              type="button"
              onClick={() => setAssigneeFilter('all')}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                assigneeFilter === 'all' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <span className="relative z-10 whitespace-nowrap">Все</span>
            </button>
            <button
              type="button"
              onClick={() => setAssigneeFilter((prev) => (prev === currentUser.id ? 'all' : currentUser.id))}
              title={currentUser.fullName}
              className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                assigneeFilter === currentUser.id ? 'pearl-btn-primary' : 'pearl-btn-secondary'
              }`}
            >
              <span className="relative z-10 whitespace-nowrap">Мои</span>
            </button>
            {users
              .filter((u) => u.id !== currentUser.id)
              .map((u) => {
                const active = assigneeFilter === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setAssigneeFilter((prev) => (prev === u.id ? 'all' : u.id))}
                    title={u.fullName}
                    className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] ${
                      active ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                    }`}
                  >
                    <span className="relative z-10 whitespace-nowrap">{formatShortUserName(u.fullName)}</span>
                  </button>
                );
              })}
          </div>

          <div className="hidden xl:block h-4 w-px bg-slate-200 dark:bg-slate-700" />

          {/* Deadline Quick Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
              <Clock className="w-3 h-3 text-slate-400" />
              Срок:
            </span>
            {(
              [
                { id: 'all', label: 'Все', count: null, tone: '', dot: '' },
                {
                  id: 'overdue',
                  label: 'Просрочено',
                  count: deadlineCounts.overdue,
                  tone: 'text-rose-600 dark:text-rose-400',
                  dot: 'bg-rose-500',
                },
                {
                  id: 'soon48h',
                  label: '≤ 48 часов',
                  count: deadlineCounts.soon48h,
                  tone: 'text-amber-600 dark:text-amber-400',
                  dot: 'bg-amber-500',
                },
                {
                  id: 'today',
                  label: 'Сегодня',
                  count: deadlineCounts.today,
                  tone: 'text-amber-600 dark:text-amber-400',
                  dot: '',
                },
                {
                  id: 'week',
                  label: 'На неделе',
                  count: deadlineCounts.week,
                  tone: 'text-sky-600 dark:text-sky-400',
                  dot: '',
                },
                { id: 'none', label: 'Без срока', count: deadlineCounts.none, tone: '', dot: '' },
              ] as const
            ).map((item) => {
              const active = deadlineFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    setDeadlineFilter((prev) =>
                      item.id === 'all' ? 'all' : prev === item.id ? 'all' : item.id
                    )
                  }
                  className={`pearl-btn h-7 px-2.5 rounded-lg text-[11px] gap-1.5 ${
                    active ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                  }`}
                >
                  {item.dot && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full relative z-10 shrink-0 ${item.dot} ${
                        active ? 'ring-1 ring-white/70' : ''
                      }`}
                    />
                  )}
                  <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  {item.count !== null && item.count > 0 && (
                    <span
                      className={`relative z-10 text-[10px] font-semibold px-1 rounded ${
                        active
                          ? 'bg-white/20 text-white'
                          : `bg-slate-100 dark:bg-slate-700/80 ${item.tone || 'text-slate-600 dark:text-slate-300'}`
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Content: Kanban/List (task card opens as a separate modal) */}
      <div className="min-w-0">
        {viewMode === 'kanban' ? (
          <TaskKanban
            tasks={sortedTasks}
            selectedTaskId={detailTask?.id || null}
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
