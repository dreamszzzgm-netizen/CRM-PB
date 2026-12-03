import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { countUnifiedRows } from '../../lib/expertise-unified';
import { PROJECT_STATUS_META } from '../../lib/project-management';
import {
  Search,
  X,
  Building2,
  ShieldAlert,
  FileCheck2,
  CheckSquare,
  FolderKanban,
  ArrowUpRight,
} from 'lucide-react';

type SearchCategory = 'all' | 'organization' | 'opo' | 'expertise' | 'task' | 'project';

interface GlobalSearchResult {
  id: string;
  category: Exclude<SearchCategory, 'all'>;
  kindLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  onSelect: () => void;
}

const CATEGORY_TABS: { id: SearchCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'organization', label: 'Организации' },
  { id: 'opo', label: 'ОПО' },
  { id: 'expertise', label: 'Экспертизы' },
  { id: 'task', label: 'Задачи' },
  { id: 'project', label: 'Проекты' },
];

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

export interface GlobalSearchProps {
  className?: string;
  autoFocus?: boolean;
  enableShortcut?: boolean;
  onNavigate?: () => void;
}

export const GlobalSearch: React.FC<GlobalSearchProps> = ({
  className = '',
  autoFocus = false,
  enableShortcut = true,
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

  const [isOpen, setIsOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<SearchCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global keyboard shortcut (Ctrl+K / Cmd+K)
  useEffect(() => {
    if (!enableShortcut) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableShortcut]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedQuery = useMemo(() => normalizeSearch(globalSearch), [globalSearch]);
  const compactQuery = useMemo(
    () => globalSearch.trim().toLowerCase().replace(/\s+/g, ''),
    [globalSearch]
  );

  const orgById = useMemo(() => {
    const map = new Map(organizations.map((o) => [o.id, o]));
    return map;
  }, [organizations]);

  const userById = useMemo(() => {
    const map = new Map(users.map((u) => [u.id, u]));
    return map;
  }, [users]);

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

  const countsByCategory = useMemo(() => {
    const counts: Record<SearchCategory, number> = {
      all: allResults.length,
      organization: 0,
      opo: 0,
      expertise: 0,
      task: 0,
      project: 0,
    };
    for (const item of allResults) {
      counts[item.category] += 1;
    }
    return counts;
  }, [allResults]);

  const visibleResults = useMemo(() => {
    const filtered =
      activeCategory === 'all'
        ? allResults
        : allResults.filter((r) => r.category === activeCategory);
    return filtered.slice(0, 12);
  }, [allResults, activeCategory]);

  useEffect(() => {
    setActiveIndex(0);
  }, [globalSearch, activeCategory]);

  const handleSelectResult = (item: GlobalSearchResult) => {
    item.onSelect();
    setIsOpen(false);
    inputRef.current?.blur();
    onNavigate?.();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        setIsOpen(true);
      }
      return;
    }
    if (visibleResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % visibleResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + visibleResults.length) % visibleResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visibleResults[activeIndex] || visibleResults[0];
      if (target) {
        handleSelectResult(target);
      }
    }
  };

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

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-4 h-4 absolute left-3 text-[#345064]/75 dark:text-slate-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          autoFocus={autoFocus}
          value={globalSearch}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setGlobalSearch(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Поиск по организациям, ИНН, ОПО, ЭПБ, задачам и проектам..."
          aria-label="Глобальный поиск по CRM"
          aria-expanded={isOpen}
          role="combobox"
          aria-autocomplete="list"
          className="w-full h-9 pl-9 pr-20 bg-[#F5F7FA] dark:bg-slate-800/80 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 focus:border-[#0358A1] dark:focus:border-sky-400 rounded-md text-[13px] text-[#15324B] dark:text-slate-100 placeholder-[#345064]/70 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/15 transition-colors"
        />

        <div className="absolute right-2.5 flex items-center gap-1.5">
          {globalSearch ? (
            <button
              type="button"
              onClick={() => {
                setGlobalSearch('');
                inputRef.current?.focus();
              }}
              aria-label="Очистить глобальный поиск"
              className="p-1 rounded text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200 hover:bg-[#DFE6ED]/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-[#345064] dark:text-slate-400 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded tabular-nums select-none">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Результаты глобального поиска"
          className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-lg shadow-xl z-50 overflow-hidden"
        >
          {/* Category Filter Strip */}
          {normalizedQuery.length > 0 && (
            <div className="px-3 py-2 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center gap-1 overflow-x-auto">
              {CATEGORY_TABS.map((tab) => {
                const count = countsByCategory[tab.id];
                const isActive = activeCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setActiveCategory(tab.id);
                    }}
                    className={`px-2.5 py-1 rounded text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-400 border border-[#DFE6ED] dark:border-slate-700 shadow-2xs'
                        : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{count}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Body */}
          {normalizedQuery.length === 0 ? (
            <div className="p-4 space-y-3">
              <div className="text-[12.5px] text-[#345064] dark:text-slate-400">
                Введите название организации, ИНН, регистрационный номер ОПО, номер ЭПБ или заголовок задачи.
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveTab('organizations');
                    setIsOpen(false);
                    onNavigate?.();
                  }}
                  className="p-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700/80 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[#345064] dark:text-slate-400">Организации</div>
                  <div className="text-[15px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                    {organizations.filter((o) => !o.archived).length}
                  </div>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveTab('organizations');
                    setIsOpen(false);
                    onNavigate?.();
                  }}
                  className="p-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700/80 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[#345064] dark:text-slate-400">Объекты ОПО</div>
                  <div className="text-[15px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                    {hazardObjects.length}
                  </div>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveTab('expertises');
                    setIsOpen(false);
                    onNavigate?.();
                  }}
                  className="p-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700/80 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[#345064] dark:text-slate-400">Экспертизы ПБ</div>
                  <div className="text-[15px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                    {countUnifiedRows(expertises, zepbRegistry)}
                  </div>
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveTab('tasks');
                    setIsOpen(false);
                    onNavigate?.();
                  }}
                  className="p-2.5 rounded-md bg-[#F5F7FA] dark:bg-slate-800/60 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700/80 text-left transition-colors cursor-pointer"
                >
                  <div className="text-[#345064] dark:text-slate-400">Задачи</div>
                  <div className="text-[15px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                    {tasks.length}
                  </div>
                </button>
              </div>
            </div>
          ) : visibleResults.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <div className="text-[13px] font-medium text-[#15324B] dark:text-slate-200">
                По запросу «{globalSearch.trim()}» совпадений не найдено
              </div>
              <div className="text-[12px] text-[#345064] dark:text-slate-400">
                Попробуйте изменить запрос или выбрать вкладку «Все».
              </div>
              {activeCategory !== 'all' && countsByCategory.all > 0 && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setActiveCategory('all');
                  }}
                  className="mt-1 px-3 py-1 rounded text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 cursor-pointer"
                >
                  Показать все результаты ({countsByCategory.all})
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-[#DFE6ED]/70 dark:divide-slate-800">
              {visibleResults.map((res, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={res.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectResult(res);
                    }}
                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#E8EFF3] dark:bg-slate-800'
                        : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5">{renderKindIcon(res.category)}</div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                          {res.title}
                        </div>
                        <div className="text-[12px] text-[#345064] dark:text-slate-400 truncate tabular-nums mt-0.5">
                          <span className="font-medium text-[#0358A1] dark:text-sky-400">
                            {res.kindLabel}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span>{res.subtitle}</span>
                          {res.meta && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{res.meta}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#345064]/70 dark:text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Footer shortcut hint */}
          <div className="px-3.5 py-1.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/60 flex items-center justify-between text-[11px] text-[#345064] dark:text-slate-400">
            <span>Навигация: ↑ ↓ · Открыть: Enter · Закрыть: Esc</span>
            {normalizedQuery.length > 0 && (
              <span className="tabular-nums">
                Найдено: {countsByCategory[activeCategory]}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
