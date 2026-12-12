import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Search,
  Building2,
  ShieldAlert,
  FileCheck2,
  CheckSquare,
  Plus,
  FolderKanban,
} from 'lucide-react';
import {
  AppleSpotlight,
  type SpotlightSearchResult,
  type SpotlightShortcut,
} from '@/components/ui/apple-spotlight';
import {
  rankAndSelectSpotlightResults,
  SPOTLIGHT_MAX_ITEMS,
  type RankedSpotlightItem,
  type SpotlightCategory,
} from '@/lib/spotlight-search';

interface GlobalSearchResult extends RankedSpotlightItem {
  id: string;
  category: SpotlightCategory;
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

function detectMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaData = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const platform = uaData?.platform || navigator.platform || navigator.userAgent || '';
  return /mac|iphone|ipad/i.test(platform);
}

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
    currentUser,
    organizations,
    hazardObjects,
    expertises,
    zepbRegistry,
    tasks,
    users,
    setActiveTab,
    openOrganizationDetail,
    openNewTaskDialog,
    openNewExpertiseDialog,
    setIsNewOrgOpen,
    setIsProjectCreateOpen,
    setSelectedTaskId,
    setPendingExpertiseCardKey,
  } = useApp();

  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  // Локальное состояние командной палитры: глобальный поиск полностью изолирован
  // от фильтров реестров и сбрасывается при закрытии (Escape / клик по фону / выбор).
  const [spotlightQuery, setSpotlightQuery] = useState('');
  const isMac = useMemo(() => detectMacPlatform(), []);
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';
  const canEdit = currentUser.role !== 'viewer';

  const handleCloseSpotlight = () => {
    setIsSpotlightOpen(false);
    setSpotlightQuery('');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSpotlightOpen((prev) => {
          if (prev) setSpotlightQuery('');
          return !prev;
        });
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

  const normalizedQuery = useMemo(() => normalizeSearch(spotlightQuery), [spotlightQuery]);
  const compactQuery = useMemo(
    () => spotlightQuery.trim().toLowerCase().replace(/[\s-]+/g, ''),
    [spotlightQuery]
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
        if (compactQuery && f.toLowerCase().replace(/[\s-]+/g, '').includes(compactQuery)) return true;
        return false;
      });

    const orgResults: GlobalSearchResult[] = [];
    for (const org of organizations) {
      if (
        matchesText(
          org.name,
          org.shortName,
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
          primaryFields: [org.name, org.shortName, org.inn],
          secondaryFields: [org.kpp, org.ogrn, org.ogrnip, org.contactPerson, org.director, org.address],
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
          parentOrg?.shortName,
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
          primaryFields: [opo.name, opo.regNumber],
          secondaryFields: [opo.address, parentOrg?.name, parentOrg?.shortName, parentOrg?.inn],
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
          parentOrg?.shortName,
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
          primaryFields: [exp.name, exp.regNumber, exp.conclusionNumber],
          secondaryFields: [exp.expertName, exp.type, parentOrg?.name, parentOrg?.shortName, parentOrg?.inn],
          onSelect: () => {
            setActiveTab('expertises');
            setPendingExpertiseCardKey(`exp:${exp.id}`);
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
          primaryFields: [rec.zepbName, rec.expertiseObject, rec.regNumber, rec.conclusionNumber],
          secondaryFields: [rec.applicant, rec.applicantInnOrg, rec.expertOrgName],
          onSelect: () => {
            setActiveTab('expertises');
            setPendingExpertiseCardKey(`zepb:${rec.id}`);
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
          parentOrg?.shortName,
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
          primaryFields: [task.title, task.expertiseNumber, task.registryNumber, task.nomenclatureIndex],
          secondaryFields: [task.description, parentOrg?.name, parentOrg?.shortName, parentOrg?.inn, assignee?.fullName],
          onSelect: () => {
            setActiveTab('tasks');
            setSelectedTaskId(task.id);
          },
        });
      }
    }

    return rankAndSelectSpotlightResults(
      {
        expertise: expertiseResults,
        opo: opoResults,
        organization: orgResults,
        task: taskResults,
      },
      spotlightQuery,
      SPOTLIGHT_MAX_ITEMS
    );
  }, [
    normalizedQuery,
    compactQuery,
    spotlightQuery,
    organizations,
    hazardObjects,
    expertises,
    zepbRegistry,
    tasks,
    orgById,
    userById,
    setActiveTab,
    openOrganizationDetail,
    setSelectedTaskId,
    setPendingExpertiseCardKey,
  ]);

  const shortcuts = useMemo<SpotlightShortcut[]>(() => {
    const navShortcuts: SpotlightShortcut[] = [
      {
        label: 'Экспертизы ПБ',
        subtitle: `${expertises.length + zepbRegistry.length} записей`,
        icon: <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onClick: () => {
          setActiveTab('expertises');
          onNavigate?.();
        },
      },
      {
        label: 'Организации',
        subtitle: `${organizations.filter((o) => !o.archived).length} клиентов`,
        icon: <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />,
        onClick: () => {
          setActiveTab('organizations');
          onNavigate?.();
        },
      },
      {
        label: 'Задачи',
        subtitle: `${tasks.filter((t) => !t.archived).length} активных`,
        icon: <CheckSquare className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        onClick: () => {
          setActiveTab('tasks');
          onNavigate?.();
        },
      },
      {
        label: 'Объекты ОПО',
        subtitle: `${hazardObjects.length} объектов`,
        icon: <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        onClick: () => {
          setActiveTab('organizations');
          if (hazardObjects[0]?.organizationId) {
            openOrganizationDetail(hazardObjects[0].organizationId, 'opos');
          }
          onNavigate?.();
        },
      },
    ];

    if (!canEdit) return navShortcuts;

    const createShortcuts: SpotlightShortcut[] = [
      {
        label: 'Создать экспертизу',
        subtitle: 'Карточка ЭПБ',
        icon: <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        onClick: () => {
          openNewExpertiseDialog();
          onNavigate?.();
        },
      },
      {
        label: 'Создать задачу',
        subtitle: 'В планировщик',
        icon: <Plus className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />,
        onClick: () => {
          setActiveTab('tasks');
          openNewTaskDialog();
          onNavigate?.();
        },
      },
      {
        label: 'Создать организацию',
        subtitle: 'Новый клиент',
        icon: <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />,
        onClick: () => {
          setActiveTab('organizations');
          setIsNewOrgOpen(true);
          onNavigate?.();
        },
      },
      {
        label: 'Создать проект',
        subtitle: 'Комплекс работ',
        icon: <FolderKanban className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />,
        onClick: () => {
          setActiveTab('projects');
          setIsProjectCreateOpen(true);
          onNavigate?.();
        },
      },
    ];

    return [...navShortcuts, ...createShortcuts];
  }, [
    canEdit,
    expertises.length,
    zepbRegistry.length,
    organizations,
    tasks,
    hazardObjects,
    setActiveTab,
    openOrganizationDetail,
    openNewExpertiseDialog,
    openNewTaskDialog,
    setIsNewOrgOpen,
    setIsProjectCreateOpen,
    onNavigate,
  ]);

  const renderKindIcon = (category: GlobalSearchResult['category']) => {
    switch (category) {
      case 'organization':
        return <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />;
      case 'opo':
        return <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />;
      case 'expertise':
        return <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />;
      case 'task':
        return <CheckSquare className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div className="flex items-center h-9 rounded-lg border transition-colors bg-[#F5F7FB] dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border-[#E2E8F0] dark:border-slate-700">
        <button
          type="button"
          onClick={() => setIsSpotlightOpen(true)}
          aria-label={`Открыть командную палитру и поиск по CRM (${shortcutLabel})`}
          aria-keyshortcuts="Control+k Meta+k /"
          className="flex-1 min-w-0 h-full px-3 flex items-center justify-between gap-2 text-[13px] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-lg cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Search
              className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400"
              aria-hidden="true"
            />
            <span className="truncate text-slate-500 dark:text-slate-400">
              Поиск по CRM и команды...
            </span>
          </span>

          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded tabular-nums select-none shrink-0">
            {shortcutLabel}
          </kbd>
        </button>
      </div>

      <AppleSpotlight
        isOpen={isSpotlightOpen}
        handleClose={handleCloseSpotlight}
        value={spotlightQuery}
        onValueChange={setSpotlightQuery}
        shortcutsTitle="Навигация и команды"
        maxShortcuts={8}
        maxResults={SPOTLIGHT_MAX_ITEMS}
        placeholder="Поиск: экспертизы, ОПО, клиенты, задачи..."
        emptyMessage={
          spotlightQuery.trim()
            ? `По запросу «${spotlightQuery.trim()}» совпадений не найдено`
            : 'Начните ввод для поиска по экспертизам, ОПО, клиентам и задачам'
        }
        shortcuts={shortcuts}
        searchResults={allResults.map(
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
