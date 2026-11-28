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
import { TaskList } from './TaskList';
import { TaskKanban } from './TaskKanban';
import { TaskDialog } from './TaskDialog';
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
} from 'lucide-react';

type DeadlineFilter = 'all' | 'overdue' | 'soon48h' | 'today' | 'week' | 'none';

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
  const [deadlineFilter, setDeadlineFilter] = useState<DeadlineFilter>('all');

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);

  const isReadOnly = currentUser.role === 'viewer';

  const now = new Date();
  const todayStr = formatLocalDateISO(now);
  const weekEndDate = new Date(now);
  weekEndDate.setDate(weekEndDate.getDate() + 7);
  const weekEndStr = formatLocalDateISO(weekEndDate);

  // Metrics
  const totalTasks = tasks.length;
  const inProgressTasks = tasks.filter(
    (t) => t.status === 'in_progress' || t.status === 'waiting' || t.status === 'review'
  ).length;
  const registeredExps = tasks.filter((t) => t.expertiseStatus === 'registered' || t.status === 'done').length;
  const overdueTasks = tasks.filter(
    (t) => getTaskDeadlineUrgency(t.deadline, t.status, now).state === 'overdue'
  ).length;

  const deadlineCounts = useMemo(() => {
    let overdue = 0;
    let soon48h = 0;
    let today = 0;
    let week = 0;
    let none = 0;
    const refNow = new Date();

    for (const task of tasks) {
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
  }, [tasks, todayStr, weekEndStr]);

  // Filter tasks
  const filteredTasks = useMemo(() => {
    const query = (globalSearch || localSearch).toLowerCase().trim();
    const refNow = new Date();

    return tasks.filter((task) => {
      if (query) {
        const org = organizations.find((o) => o.id === task.organizationId);
        const matchTitle = task.title.toLowerCase().includes(query);
        const matchOrg = (org?.name || '').toLowerCase().includes(query);
        const matchNum = (task.expertiseNumber || '').toLowerCase().includes(query);
        const matchReg = (task.registryNumber || '').toLowerCase().includes(query);
        const matchTags = (task.tags || []).some((t) => t.toLowerCase().includes(query));
        if (!matchTitle && !matchOrg && !matchNum && !matchReg && !matchTags) return false;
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
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;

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
    deadlineFilter,
    todayStr,
    weekEndStr,
  ]);

  const hasActiveFilters =
    Boolean(localSearch.trim()) ||
    typeFilter !== 'all' ||
    orgFilter !== 'all' ||
    assigneeFilter !== 'all' ||
    priorityFilter !== 'all' ||
    statusFilter !== 'all' ||
    deadlineFilter !== 'all';

  const handleResetFilters = () => {
    setLocalSearch('');
    setTypeFilter('all');
    setOrgFilter('all');
    setAssigneeFilter('all');
    setPriorityFilter('all');
    setStatusFilter('all');
    setDeadlineFilter('all');
  };

  const handleExportXLS = () => {
    exportTasksXLS(tasks, organizations, users);
  };

  const handleExportCSV = () => {
    exportTasksCSV(tasks, organizations, users);
  };

  return (
    <div className="space-y-5">
      
      {/* Top Metric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Всего задач и ЭПБ</p>
            <span className="text-[10px] text-slate-400 font-mono">База</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-slate-800 dark:text-slate-100">{totalTasks}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 w-full rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">В работе</p>
            <span className="text-[10px] text-sky-600 font-mono">Выезды/ЭЦП</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-sky-600 dark:text-sky-400">{inProgressTasks}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500 w-3/5 rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Внесено в РТН</p>
            <span className="text-[10px] text-emerald-600 font-mono">Реестр</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">{registeredExps}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500 w-4/5 rounded-full" />
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Просрочено</p>
            <span className="text-[10px] text-rose-500 font-mono">Контроль</span>
          </div>
          <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-400">{overdueTasks}</p>
          <div className="mt-2.5 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-rose-500 w-1/4 rounded-full" />
          </div>
        </div>

      </div>

      {/* Recharts Analytics Dashboard */}
      <TasksAnalyticsDashboard
        tasks={tasks}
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
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-3">
        
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Поиск по названию задачи, номеру ЭПБ, клиенту или тегам..."
              className="w-full pl-8 pr-4 py-1.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/20 text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* View Mode Toggle & Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            
            {/* View Switcher */}
            <div
              role="group"
              aria-label="Режим отображения задач"
              className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'kanban'}
                onClick={() => handleSetViewMode('kanban')}
                className={`pearl-btn h-7 px-2.5 rounded-lg text-xs gap-1.5 ${
                  viewMode === 'kanban' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <Kanban className="w-3 h-3 relative z-10" />
                <span className="relative z-10">Канбан</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => handleSetViewMode('list')}
                className={`pearl-btn h-7 px-2.5 rounded-lg text-xs gap-1.5 ${
                  viewMode === 'list' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <LayoutList className="w-3 h-3 relative z-10" />
                <span className="relative z-10">Список</span>
              </button>
            </div>

            {/* Columns Settings */}
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsColumnsModalOpen(true)}
              icon={<SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />}
              title="Настроить столбцы списка задач и видимость по ролям"
            >
              <span className="hidden sm:inline">Столбцы</span>
            </PearlButton>

            {/* Export buttons */}
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportXLS}
              icon={<FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />}
              title="Экспорт в Excel"
            >
              <span className="hidden sm:inline">XLS</span>
            </PearlButton>

            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportCSV}
              icon={<FileText className="w-3.5 h-3.5 text-blue-600" />}
              title="Экспорт в CSV"
            >
              <span className="hidden sm:inline">CSV</span>
            </PearlButton>

            {/* Template action */}
            {!isReadOnly && (
              <PearlButton
                variant="amber"
                size="sm"
                onClick={() => setIsProjectTemplateOpen(true)}
                icon={<Sparkles className="w-3.5 h-3.5 text-amber-500" />}
              >
                <span className="hidden sm:inline">Из шаблона</span>
              </PearlButton>
            )}

            {/* Create task */}
            {!isReadOnly && (
              <PearlButton
                variant="dark"
                size="sm"
                onClick={() => {
                  setSelectedTaskId(null);
                  setIsNewTaskOpen(true);
                }}
                icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
              >
                Создать задачу
              </PearlButton>
            )}

          </div>
        </div>

        {/* Filter Dropdowns Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800/60 text-xs">
          
          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-0.5">Тип услуги</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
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
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-0.5">Клиент</label>
            <select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none truncate"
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
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-0.5">Эксперт</label>
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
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
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-0.5">Приоритет</label>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              <option value="all">Все приоритеты</option>
              <option value="high">Высокий</option>
              <option value="medium">Средний</option>
              <option value="low">Низкий</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-slate-400 mb-0.5">Статус</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 text-xs text-slate-700 dark:text-slate-300 focus:outline-none"
            >
              <option value="all">Все статусы</option>
              <option value="new">Новая</option>
              <option value="in_progress">В работе</option>
              <option value="waiting">Ожидание</option>
              <option value="review">На проверке</option>
              <option value="done">Завершена</option>
              <option value="cancelled">Отменена</option>
            </select>
          </div>

        </div>

      </div>

      {/* Quick Filters Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800/60">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Быстрые фильтры
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>До 48 ч ({deadlineCounts.soon48h})</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>Просрочено ({deadlineCounts.overdue})</span>
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Показано: <strong className="text-slate-700 dark:text-slate-200">{filteredTasks.length}</strong> из{' '}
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
          {/* Priority Quick Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
              <Flag className="w-3 h-3 text-slate-400" />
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
                { id: 'high', label: 'Высокий', dot: 'bg-rose-500' },
                { id: 'medium', label: 'Средний', dot: 'bg-amber-500' },
                { id: 'low', label: 'Низкий', dot: 'bg-emerald-500' },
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
                  <span
                    className={`w-1.5 h-1.5 rounded-full relative z-10 shrink-0 ${item.dot} ${
                      active ? 'ring-1 ring-white/70' : ''
                    }`}
                  />
                  <span className="relative z-10 whitespace-nowrap">{item.label}</span>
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

      {/* Main Content: Kanban or List */}
      {viewMode === 'kanban' ? (
        <TaskKanban
          tasks={filteredTasks}
          onOpenTask={(id) => {
            setSelectedTaskId(id);
            setIsNewTaskOpen(true);
          }}
        />
      ) : (
        <TaskList
          tasks={filteredTasks}
          onOpenTask={(id) => {
            setSelectedTaskId(id);
            setIsNewTaskOpen(true);
          }}
          onDeleteTask={(task) => setTaskToDelete(task)}
          onOpenColumnsConfig={() => setIsColumnsModalOpen(true)}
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
