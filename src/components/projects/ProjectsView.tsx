import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Project, ProjectStatus } from '../../types';
import {
  PROJECT_STATUS_META,
  PROJECT_STATUS_ORDER,
  calculateProjectProgress,
  formatProjectDate,
  getProjectDurationDays,
  getProjectProblemStages,
  getProjectProgressTone,
  getProjectTasks,
} from '../../lib/project-management';
import { TableScrollArea } from '@/components/ui/table-scroll-area';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  LayoutList,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ProjectFormDialog } from './ProjectFormDialog';
import { ProjectTemplateWizard } from './ProjectTemplateWizard';
import { ProjectDetailModal } from './ProjectDetailModal';
import { ProjectStatusDialog } from './ProjectStatusDialog';

type SortMode = 'deadline' | 'start' | 'progress' | 'name';

const selectClass =
  'h-8 px-2.5 text-[12px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/15';

const statusPill = (status: ProjectStatus): string =>
  `inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold whitespace-nowrap ${
    PROJECT_STATUS_META[status].pillClass
  }`;

export const ProjectsView: React.FC = () => {
  const {
    projects,
    tasks,
    organizations,
    users,
    hazardObjects,
    currentUser,
    isProjectCreateOpen,
    setIsProjectCreateOpen,
    isProjectTemplateOpen,
    setIsProjectTemplateOpen,
    selectedProjectId,
    selectedProjectTab,
    setSelectedProjectTab,
    setSelectedProjectId,
    setProjectStatus,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [orgFilter, setOrgFilter] = useState('all');
  const [managerFilter, setManagerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [sortBy, setSortBy] = useState<SortMode>('deadline');
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);

  const isReadOnly = currentUser.role === 'viewer';
  const query = searchQuery.trim().toLowerCase();

  const projectMetrics = useMemo(() => {
    const map = new Map<
      string,
      ReturnType<typeof calculateProjectProgress> & { problems: number }
    >();
    for (const project of projects) {
      const progress = calculateProjectProgress(project, tasks);
      map.set(project.id, {
        ...progress,
        problems: getProjectProblemStages(project, tasks).length,
      });
    }
    return map;
  }, [projects, tasks]);

  const filteredProjects = useMemo(() => {
    return projects
      .filter((project) => {
        const organization = organizations.find((org) => org.id === project.organizationId);
        const manager = users.find((user) => user.id === project.managerId);
        if (orgFilter !== 'all' && project.organizationId !== orgFilter) return false;
        if (managerFilter !== 'all' && project.managerId !== managerFilter) return false;
        if (statusFilter !== 'all' && project.status !== statusFilter) return false;
        if (!query) return true;
        const haystack = [
          project.number,
          project.name,
          project.description,
          organization?.name,
          organization?.inn,
          manager?.fullName,
          project.templateName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'start') return a.startDate.localeCompare(b.startDate);
        if (sortBy === 'progress') {
          return (
            (projectMetrics.get(a.id)?.percent || 0) -
            (projectMetrics.get(b.id)?.percent || 0)
          );
        }
        return a.plannedEndDate.localeCompare(b.plannedEndDate);
      });
  }, [
    projects,
    organizations,
    users,
    orgFilter,
    managerFilter,
    statusFilter,
    query,
    sortBy,
    projectMetrics,
  ]);

  const summary = useMemo(() => {
    const active = projects.filter(
      (project) => project.status === 'new' || project.status === 'in_progress'
    ).length;
    const completed = projects.filter((project) => project.status === 'completed').length;
    const cancelled = projects.filter((project) => project.status === 'cancelled').length;
    const problematic = projects.filter(
      (project) =>
        project.status !== 'completed' &&
        project.status !== 'cancelled' &&
        (projectMetrics.get(project.id)?.overdue || 0) > 0
    ).length;
    return { total: projects.length, active, completed, problematic, cancelled };
  }, [projects, projectMetrics]);

  const openProject = (project: Project) => {
    setSelectedProjectId(project.id);
    setSelectedProjectTab('overview');
  };

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
            Проекты
          </h1>
          <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
            Комплекс работ по организации и ОПО: задачи, сроки, зависимости, документы и история.
          </p>
        </div>
        {!isReadOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={() => setIsProjectCreateOpen(true)}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Создать вручную
            </PearlButton>
            <PearlButton
              variant="primary"
              size="sm"
              onClick={() => setIsProjectTemplateOpen(true)}
              icon={<Sparkles className="w-3.5 h-3.5" />}
            >
              Из шаблона
            </PearlButton>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Всего проектов',
            value: summary.total,
            hint:
              summary.cancelled > 0
                ? `в реестре · отменено: ${summary.cancelled}`
                : 'в реестре',
            icon: <FolderKanban className="w-4 h-4" />,
            tone: 'text-[#0358A1] bg-[#E8EFF3] dark:bg-sky-950/50 dark:text-sky-300',
          },
          {
            label: 'Активные',
            value: summary.active,
            hint: 'новые и в работе',
            icon: <Clock className="w-4 h-4" />,
            tone: 'text-sky-700 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-300',
          },
          {
            label: 'Завершены',
            value: summary.completed,
            hint: 'обязательные этапы закрыты',
            icon: <CheckCircle2 className="w-4 h-4" />,
            tone: 'text-[#0E7354] bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300',
          },
          {
            label: 'Требуют внимания',
            value: summary.problematic,
            hint: 'есть просрочки',
            icon: <AlertTriangle className="w-4 h-4" />,
            tone: 'text-[#BA2138] bg-rose-50 dark:bg-rose-950/50 dark:text-rose-300',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[#345064] dark:text-slate-400">
                {card.label}
              </span>
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${card.tone}`}>
                {card.icon}
              </span>
            </div>
            <div className="text-[26px] font-semibold text-[#15324B] dark:text-slate-100 mt-1 tabular-nums">
              {card.value}
            </div>
            <div className="text-[11px] text-[#345064] dark:text-slate-500">{card.hint}</div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search
            className="w-3.5 h-3.5 text-[#345064] dark:text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Поиск по проекту, №, ИНН..."
            aria-label="Поиск в реестре проектов"
            className="w-full h-8 pl-8 pr-9 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[12.5px] text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/70 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/25 focus:border-[#0358A1]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Очистить поиск в проектах"
              className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <select
          aria-label="Фильтр по организации"
          value={orgFilter}
          onChange={(event) => setOrgFilter(event.target.value)}
          className={selectClass}
        >
          <option value="all">Все организации</option>
          {organizations
            .filter((organization) => !organization.archived)
            .map((organization) => (
              <option key={organization.id} value={organization.id}>
                {organization.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Фильтр по руководителю"
          value={managerFilter}
          onChange={(event) => setManagerFilter(event.target.value)}
          className={selectClass}
        >
          <option value="all">Все руководители</option>
          {users
            .filter((user) => user.role !== 'viewer')
            .map((user) => (
              <option key={user.id} value={user.id}>
                {user.fullName}
              </option>
            ))}
        </select>
        <select
          aria-label="Фильтр по статусу"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as 'all' | ProjectStatus)}
          className={selectClass}
        >
          <option value="all">Все статусы</option>
          {PROJECT_STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {PROJECT_STATUS_META[status].label}
            </option>
          ))}
        </select>
        <select
          aria-label="Сортировка проектов"
          value={sortBy}
          onChange={(event) => setSortBy(event.target.value as SortMode)}
          className={selectClass}
        >
          <option value="deadline">По сроку завершения</option>
          <option value="start">По дате начала</option>
          <option value="progress">По прогрессу</option>
          <option value="name">По названию</option>
        </select>
        <div className="ml-auto text-[11px] text-[#345064] dark:text-slate-400 flex items-center gap-1.5">
          <LayoutList className="w-3.5 h-3.5" />
          Показано: {filteredProjects.length} из {projects.length}
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {filteredProjects.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <FolderKanban className="w-9 h-9 mx-auto stroke-1 text-slate-300" />
            <div className="text-sm font-semibold text-[#15324B] dark:text-slate-200">
              Проекты не найдены
            </div>
            <p className="text-[12px] text-[#345064] dark:text-slate-400 max-w-sm mx-auto">
              Измените фильтры или создайте первый проект из шаблона — CRM сформирует задачи,
              чек-листы и зависимости.
            </p>
          </div>
        ) : (
          <TableScrollArea className="overflow-x-auto" title="Реестр проектов прокручивается по горизонтали">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F7FA] dark:bg-slate-800/80 border-b border-[#DFE6ED] dark:border-slate-800 text-[11.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4">Проект</th>
                  <th className="py-3 px-4">Организация / ОПО</th>
                  <th className="py-3 px-4">Руководитель</th>
                  <th className="py-3 px-4">Сроки</th>
                  <th className="py-3 px-4 min-w-[170px]">Задачи</th>
                  <th className="py-3 px-4">Статус</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
                {filteredProjects.map((project) => {
                  const organization = organizations.find(
                    (org) => org.id === project.organizationId
                  );
                  const hazardObject = hazardObjects.find(
                    (opo) => opo.id === project.hazardObjectId
                  );
                  const manager = users.find((user) => user.id === project.managerId);
                  const progress = projectMetrics.get(project.id);
                  const projectTaskCount = getProjectTasks(project, tasks).length;
                  return (
                    <tr
                      key={project.id}
                      onClick={() => openProject(project)}
                      className={`bg-white dark:bg-slate-900 hover:bg-blue-50/30 dark:hover:bg-slate-800/40 transition-colors cursor-pointer align-top ${
                        project.status === 'cancelled' ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 w-7 h-7 rounded-lg bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center shrink-0">
                            <FolderKanban className="w-3.5 h-3.5" />
                          </span>
                          <div className="min-w-0">
                            <div className="font-mono text-[10px] font-bold text-[#0358A1] dark:text-sky-400">
                              {project.number}
                            </div>
                            <div className="font-semibold text-[12.5px] text-[#15324B] dark:text-slate-100 leading-snug">
                              {project.name}
                            </div>
                            {project.templateName && (
                              <div className="text-[10.5px] text-[#345064] dark:text-slate-500 truncate mt-0.5">
                                Шаблон: {project.templateName}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-[220px]">
                        <div className="font-medium text-[#15324B] dark:text-slate-200 truncate">
                          {organization?.name || '—'}
                        </div>
                        <div className="text-[11px] text-[#345064] dark:text-slate-500 truncate mt-0.5">
                          {hazardObject?.name || 'Без привязки к ОПО'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 text-[11.5px] text-[#15324B] dark:text-slate-200">
                          <Users className="w-3 h-3 text-[#345064] dark:text-slate-500" />
                          {manager?.fullName || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-[11.5px] text-[#15324B] dark:text-slate-200">
                          {formatProjectDate(project.startDate)} →{' '}
                          {formatProjectDate(project.plannedEndDate)}
                        </div>
                        <div className="text-[10.5px] text-[#345064] dark:text-slate-500 mt-0.5">
                          {getProjectDurationDays(project)} дн.
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-between text-[10.5px] text-[#345064] dark:text-slate-400 mb-1">
                          <span>
                            {progress?.done || 0}/{projectTaskCount}
                          </span>
                          <span>{progress?.percent || 0}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${getProjectProgressTone(
                              progress?.percent || 0
                            )}`}
                            style={{ width: `${progress?.percent || 0}%` }}
                          />
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-[10px] text-[#345064] dark:text-slate-500">
                          <span>Активных: {progress?.active || 0}</span>
                          <span>Ожидают: {progress?.waiting || 0}</span>
                          {(progress?.overdue || 0) > 0 && (
                            <span className="text-[#BA2138] dark:text-rose-400 font-semibold">
                              Просрочено: {progress?.overdue}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={statusPill(project.status)}>
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              PROJECT_STATUS_META[project.status].dotClass
                            }`}
                          />
                          {PROJECT_STATUS_META[project.status].label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isReadOnly &&
                            project.status !== 'completed' &&
                            project.status !== 'cancelled' && (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setCancelTargetId(project.id);
                                }}
                                title="Отменить проект"
                                aria-label={`Отменить проект ${project.number}`}
                                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-md text-[#BA2138]"
                              >
                                <XCircle className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openProject(project);
                            }}
                            className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-md text-[11px]"
                          >
                            <span className="relative z-10 inline-flex items-center gap-1">
                              Открыть <ArrowRight className="w-3 h-3" />
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScrollArea>
        )}
      </div>

      <ProjectFormDialog
        isOpen={isProjectCreateOpen}
        onClose={() => setIsProjectCreateOpen(false)}
      />
      <ProjectTemplateWizard
        isOpen={isProjectTemplateOpen}
        onClose={() => setIsProjectTemplateOpen(false)}
      />
      {selectedProjectId && (
        <ProjectDetailModal
          projectId={selectedProjectId}
          activeTab={selectedProjectTab}
          onTabChange={setSelectedProjectTab}
          onClose={() => setSelectedProjectId(null)}
        />
      )}
      <ProjectStatusDialog
        isOpen={cancelTargetId !== null}
        status="cancelled"
        projectName={(() => {
          const target = projects.find((item) => item.id === cancelTargetId);
          return target ? `${target.number} · ${target.name}` : '';
        })()}
        onClose={() => setCancelTargetId(null)}
        onConfirm={(reason) => {
          if (cancelTargetId) {
            setProjectStatus(cancelTargetId, 'cancelled', reason);
          }
          setCancelTargetId(null);
        }}
      />
    </div>
  );
};
