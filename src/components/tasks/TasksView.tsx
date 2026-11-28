import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Task, TaskType, TaskPriority, TaskStatus } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import { exportTasksXLS } from '../../lib/export-xls';
import { exportTasksCSV } from '../../lib/export-csv';
import { TaskList } from './TaskList';
import { TaskKanban } from './TaskKanban';
import { TaskDialog } from './TaskDialog';
import { TasksAnalyticsDashboard } from './TasksAnalyticsDashboard';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { ProjectTemplateModal } from './ProjectTemplateModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { TableColumnsConfigModal } from '../settings/TableColumnsConfigModal';
import {
  Sparkles,
  Plus,
  FileSpreadsheet,
  FileText,
  Search,
  LayoutList,
  Kanban,
  SlidersHorizontal,
} from 'lucide-react';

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

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('kanban');
  const [localSearch, setLocalSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [deadlineFilter, setDeadlineFilter] = useState<'all' | 'overdue' | 'soon48h'>('all');

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isColumnsModalOpen, setIsColumnsModalOpen] = useState(false);

  const isReadOnly = currentUser.role === 'viewer';

  // Metrics
  const totalTasks = tasks.length;
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress' || t.status === 'review').length;
  const registeredExps = tasks.filter((t) => t.expertiseStatus === 'registered' || t.status === 'done').length;
  const overdueTasks = tasks.filter((t) => t.deadline && new Date(t.deadline) < new Date() && t.status !== 'done').length;

  // Filter tasks
  const filteredTasks = useMemo(() => {
    const query = (globalSearch || localSearch).toLowerCase().trim();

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
      if (assigneeFilter !== 'all' && task.assigneeId !== assigneeFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (statusFilter !== 'all' && task.status !== statusFilter) return false;

      if (deadlineFilter !== 'all') {
        const urgency = getTaskDeadlineUrgency(task.deadline, task.status);
        if (deadlineFilter === 'overdue' && urgency.state !== 'overdue') return false;
        if (deadlineFilter === 'soon48h' && urgency.state !== 'approaching') return false;
      }

      return true;
    });
  }, [tasks, organizations, globalSearch, localSearch, typeFilter, orgFilter, assigneeFilter, priorityFilter, statusFilter, deadlineFilter]);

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
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <button
                onClick={() => setViewMode('kanban')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                  viewMode === 'kanban'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Kanban className="w-3 h-3" />
                <span>Канбан</span>
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <LayoutList className="w-3 h-3" />
                <span>Список</span>
              </button>
            </div>

            {/* Columns Settings */}
            <button
              type="button"
              onClick={() => setIsColumnsModalOpen(true)}
              className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
              title="Настроить столбцы списка задач и видимость по ролям"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">Столбцы</span>
            </button>

            {/* Export buttons */}
            <button
              onClick={handleExportXLS}
              className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
              title="Экспорт в Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">XLS</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="p-1.5 sm:px-2.5 sm:py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-md text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
              title="Экспорт в CSV"
            >
              <FileText className="w-3.5 h-3.5 text-blue-600" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            {/* Template action */}
            {!isReadOnly && (
              <button
                onClick={() => setIsProjectTemplateOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800/60 rounded-md text-xs font-medium transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span className="hidden sm:inline">Из шаблона</span>
              </button>
            )}

            {/* Create task */}
            {!isReadOnly && (
              <button
                onClick={() => {
                  setSelectedTaskId(null);
                  setIsNewTaskOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white rounded-md text-xs font-medium shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Создать задачу</span>
              </button>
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

      {/* Analytics Dashboard (charts filter the task list) */}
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
