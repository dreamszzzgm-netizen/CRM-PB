import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PROJECT_STATUS_META } from '../../lib/project-management';
import {
  Search,
  X,
  Building2,
  ShieldAlert,
  FileCheck2,
  CheckSquare,
  FolderKanban,
  Sparkles,
} from 'lucide-react';
import {
  AppleSpotlight,
  type SpotlightSearchResult,
  type SpotlightShortcut,
} from '@/components/ui/apple-spotlight';

type SearchCategory = 'organization' | 'opo' | 'expertise' | 'task' | 'project';

interface GlobalSearchResult {
  id: string;
  category: SearchCategory;
  kindLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  onSelect: () => void;
}

const TASK_STATUS_LABELS: Record<string, string> = {
  new: 'Новая',
  in_progress: 'В работе',
  waiting: 'Ожидание',
  review: 'На проверке',
  done: 'Выполнена',
  cancelled: 'Отменена',
};

const normalizeSearch = (val?: string): string =>
  (val || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const OPEN_SPOTLIGHT_EVENT = 'pb:open-spotlight';

export interface GlobalSearchProps {
  className?: string;
  onNavigate?: () => void;
}

export const GlobalSearch: React.FC<GlobalSearchProps> = ({
  className = '',
  onNavigate,
}) => {
  const {
    organizations,
    hazardObjects,
    expertises,
    zepbRegistry,
    tasks,
    projects,
    users,
    globalSearch,
    setGlobalSearch,
    setActiveTab,
    openOrganizationDetail,
    setSelectedTaskId,
    openProjectDetail,
  } = useApp();

  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);

  // Global keyboard shortcuts (Ctrl+K / Cmd+K and '/' outside form fields) + mobile trigger event
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSpotlightOpen((prev) => !prev);
        return;
      }

      if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isSpotlightOpen &&
        document.activeElement &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) &&
        !(document.activeElement as HTMLElement).isContentEditable
      ) {
        e.preventDefault();
        setIsSpotlightOpen(true);
      }
    };

    const handleOpenEvent = () => {
      setIsSpotlightOpen(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener(OPEN_SPOTLIGHT_EVENT, handleOpenEvent);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(OPEN_SPOTLIGHT_EVENT, handleOpenEvent);
    };
  }, [isSpotlightOpen]);

  const normalizedQuery = useMemo(() => normalizeSearch(globalSearch), [globalSearch]);
  const compactQuery = useMemo(
    () => globalSearch.trim().toLowerCase().replace(/\s+/g, ''),
    [globalSearch]
  );

  const orgById = useMemo(
    () => new Map(organizations.map((o) => [o.id, o])),
    [organizations]
  );

  const userById = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );

  const allResults = useMemo<GlobalSearchResult[]>(() => {
    if (!normalizedQuery && !compactQuery) return [];

    const matchesText = (...fields: (string | undefined)[]) =>
      fields.some((f) => {
        if (!f) return false;
        const norm = normalizeSearch(f);
        if (normalizedQuery && norm.includes(normalizedQuery)) return true;
        if (compactQuery && f.toLowerCase().replace(/\s+/g, '').includes(compactQuery)) return true;
        return false;
      });

    const orgResults: GlobalSearchResult[] = [];
    for (const org of organizations) {
      if (
        matchesText(
          org.name,
          org.inn,
          org.kpp,
          org.ogrn,
          org.ogrnip,
          org.contactPerson,
          org.director,
          org.address,
          org.legalAddress,
          org.actualAddress
        )
      ) {
        const parts: string[] = [`ИНН ${org.inn}`];
        if (org.contactPerson) parts.push(org.contactPerson);
        else if (org.address) parts.push(org.address);

        orgResults.push({
          id: `org-${org.id}`,
          category: 'organization',
          kindLabel: 'Организация',
          title: org.name,
          subtitle: parts.join(' · '),
          meta: org.archived ? 'Архив' : undefined,
          onSelect: () => {
            setActiveTab('organizations');
            openOrganizationDetail(org.id, 'overview');
          },
        });
      }
    }

    const opoResults: GlobalSearchResult[] = [];
    for (const opo of hazardObjects) {
      const parentOrg = orgById.get(opo.organizationId);
      if (
        matchesText(
          opo.name,
          opo.regNumber,
          opo.address,
          `${opo.hazardClass} класс`,
          parentOrg?.name,
          parentOrg?.inn
        )
      ) {
        const parts = [`${opo.regNumber}`, `${opo.hazardClass} класс`];
        if (parentOrg) parts.push(parentOrg.name);
        opoResults.push({
          id: `opo-${opo.id}`,
          category: 'opo',
          kindLabel: 'ОПО',
          title: opo.name,
          subtitle: parts.join(' · '),
          onSelect: () => {
            setActiveTab('organizations');
            openOrganizationDetail(opo.organizationId, 'opos');
          },
        });
      }
    }

    const expertiseResults: GlobalSearchResult[] = [];
    for (const exp of expertises) {
      const parentOrg = orgById.get(exp.organizationId);
      if (
        matchesText(
          exp.name,
          exp.regNumber,
          exp.conclusionNumber,
          exp.expertName,
          exp.type,
          parentOrg?.name,
          parentOrg?.inn
        )
      ) {
        const parts: string[] = [];
        if (exp.regNumber) parts.push(exp.regNumber);
        else if (exp.conclusionNumber) parts.push(exp.conclusionNumber);
        else parts.push(exp.type);
        if (parentOrg) parts.push(parentOrg.name);

        expertiseResults.push({
          id: `exp-${exp.id}`,
          category: 'expertise',
          kindLabel: 'ЭПБ',
          title: exp.name,
          subtitle: parts.join(' · '),
          meta: exp.endDate
            ? `до ${new Date(exp.endDate).toLocaleDateString('ru-RU')}`
            : undefined,
          onSelect: () => {
            setActiveTab('expertises');
            if (exp.organizationId) {
              setGlobalSearch(exp.regNumber || exp.conclusionNumber || exp.name);
            }
          },
        });
      }
    }

    for (const rec of zepbRegistry) {
      if (
        matchesText(
          rec.zepbName,
          rec.expertiseObject,
          rec.regNumber,
          rec.conclusionNumber,
          rec.applicant,
          rec.applicantInnOrg,
          rec.expertOrgName
        )
      ) {
        const parts = [rec.regNumber || rec.conclusionNumber || 'ЗЭПБ'];
        if (rec.applicant) parts.push(rec.applicant);
        expertiseResults.push({
          id: `zepb-${rec.id}`,
          category: 'expertise',
          kindLabel: 'Реестр ЗЭПБ',
          title: rec.zepbName || rec.expertiseObject || rec.conclusionNumber || rec.regNumber,
          subtitle: parts.join(' · '),
          meta: rec.signingDate || undefined,
          onSelect: () => {
            setActiveTab('expertises');
            setGlobalSearch(rec.regNumber || rec.conclusionNumber || rec.zepbName || '');
          },
        });
      }
    }

    const taskResults: GlobalSearchResult[] = [];
    for (const task of tasks) {
      const parentOrg = orgById.get(task.organizationId);
      const assignee = userById.get(task.assigneeId);
      if (
        matchesText(
          task.title,
          task.description,
          task.nomenclatureIndex,
          task.expertiseNumber,
          task.registryNumber,
          ...(task.tags || []),
          parentOrg?.name,
          parentOrg?.inn,
          assignee?.fullName
        )
      ) {
        const parts: string[] = [];
        if (task.nomenclatureIndex) parts.push(task.nomenclatureIndex);
        parts.push(TASK_STATUS_LABELS[task.status] || task.status);
        if (parentOrg) parts.push(parentOrg.name);

        taskResults.push({
          id: `task-${task.id}`,
          category: 'task',
          kindLabel: 'Задача',
          title: task.title,
          subtitle: parts.join(' · '),
          meta: task.deadline
            ? `срок ${new Date(task.deadline).toLocaleDateString('ru-RU')}`
            : undefined,
          onSelect: () => {
            setActiveTab('tasks');
            setSelectedTaskId(task.id);
          },
        });
      }
    }

    const projectResults: GlobalSearchResult[] = [];
    for (const project of projects) {
      const parentOrg = orgById.get(project.organizationId);
      const manager = userById.get(project.managerId);
      if (
        matchesText(
          project.name,
          project.number,
          project.description,
          parentOrg?.name,
          parentOrg?.inn,
          manager?.fullName
        )
      ) {
        const parts = [project.number];
        parts.push(PROJECT_STATUS_META[project.status]?.label || project.status);
        if (parentOrg) parts.push(parentOrg.name);
        projectResults.push({
          id: `project-${project.id}`,
          category: 'project',
          kindLabel: 'Проект',
          title: project.name,
          subtitle: parts.join(' · '),
          meta: project.plannedEndDate
            ? `до ${new Date(project.plannedEndDate).toLocaleDateString('ru-RU')}`
            : undefined,
          onSelect: () => {
            setActiveTab('projects');
            openProjectDetail(project.id);
          },
        });
      }
    }

    return [...orgResults, ...opoResults, ...expertiseResults, ...taskResults, ...projectResults];
  }, [
    normalizedQuery,
    compactQuery,
    organizations,
    hazardObjects,
    expertises,
    zepbRegistry,
    tasks,
    projects,
    orgById,
    userById,
    setActiveTab,
    openOrganizationDetail,
    setSelectedTaskId,
    openProjectDetail,
    setGlobalSearch,
  ]);

  const renderKindIcon = (category: GlobalSearchResult['category']) => {
    switch (category) {
      case 'organization':
        return <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />;
      case 'opo':
        return <ShieldAlert className="w-4 h-4 text-[#965510] dark:text-amber-400 shrink-0" />;
      case 'expertise':
        return <FileCheck2 className="w-4 h-4 text-[#0E7354] dark:text-emerald-400 shrink-0" />;
      case 'task':
        return <CheckSquare className="w-4 h-4 text-[#345064] dark:text-slate-300 shrink-0" />;
      case 'project':
        return <FolderKanban className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />;
    }
  };

  const hasActiveQuery = globalSearch.trim().length > 0;

  return (
    <div className={`relative ${className}`}>
      <div
        className={`flex items-center h-9 rounded-lg border transition-colors ${
          hasActiveQuery
            ? 'bg-[#E8EFF3]/80 dark:bg-sky-950/30 border-[#0358A1]/45 dark:border-sky-500/50'
            : 'bg-[#F5F7FA] dark:bg-slate-800/80 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 border-[#DFE6ED] dark:border-slate-700'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsSpotlightOpen(true)}
          aria-label="Открыть быстрый поиск по CRM (Ctrl+K)"
          aria-keyshortcuts="Control+k Meta+k /"
          className="flex-1 min-w-0 h-full px-3 flex items-center justify-between gap-2 text-[13px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-lg cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search
              className={`w-4 h-4 shrink-0 ${
                hasActiveQuery
                  ? 'text-[#0358A1] dark:text-sky-400'
                  : 'text-[#345064]/75 dark:text-slate-400'
              }`}
              aria-hidden="true"
            />
            {hasActiveQuery ? (
              <span className="truncate font-medium text-[#15324B] dark:text-slate-100">
                Поиск: «{globalSearch.trim()}»
              </span>
            ) : (
              <span className="truncate text-[#345064]/75 dark:text-slate-400">
                Поиск по CRM...
              </span>
            )}
          </span>

          {!hasActiveQuery && (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-[#345064] dark:text-slate-400 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded tabular-nums select-none shrink-0">
              Ctrl K
            </kbd>
          )}
        </button>

        {hasActiveQuery && (
          <div className="flex items-center gap-1 pr-2 shrink-0">
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              aria-label="Сбросить поиск"
              title="Сбросить активный поиск"
              className="p-1 rounded text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <AppleSpotlight
        isOpen={isSpotlightOpen}
        handleClose={() => setIsSpotlightOpen(false)}
        value={globalSearch}
        onValueChange={setGlobalSearch}
        placeholder="Поиск: организации, ИНН, ОПО, ЭПБ, задачи, проекты..."
        emptyMessage={
          hasActiveQuery
            ? `По запросу «${globalSearch.trim()}» совпадений не найдено`
            : 'Начните ввод для поиска по всей CRM'
        }
        shortcuts={
          [
            {
              label: 'Организации',
              icon: <Building2 className="w-6 h-6 text-[#0358A1] dark:text-sky-400" />,
              onClick: () => {
                setActiveTab('organizations');
                onNavigate?.();
              },
            },
            {
              label: 'Экспертизы ПБ',
              icon: <FileCheck2 className="w-6 h-6 text-[#0E7354] dark:text-emerald-400" />,
              onClick: () => {
                setActiveTab('expertises');
                onNavigate?.();
              },
            },
            {
              label: 'Задачи',
              icon: <CheckSquare className="w-6 h-6 text-[#345064] dark:text-slate-300" />,
              onClick: () => {
                setActiveTab('tasks');
                onNavigate?.();
              },
            },
            {
              label: 'Загрузка',
              icon: <Sparkles className="w-6 h-6 text-[#965510] dark:text-amber-400" />,
              onClick: () => {
                setActiveTab('intake');
                onNavigate?.();
              },
            },
          ] satisfies SpotlightShortcut[]
        }
        searchResults={allResults.slice(0, 12).map(
          (res): SpotlightSearchResult => ({
            id: res.id,
            icon: renderKindIcon(res.category),
            label: res.title,
            description: [res.kindLabel, res.subtitle, res.meta]
              .filter(Boolean)
              .join(' · '),
            onSelect: () => {
              res.onSelect();
              onNavigate?.();
            },
          })
        )}
      />
    </div>
  );
};
