import React, { useEffect, useMemo, useState } from 'react';
import { useApp, ActiveTab } from '../../context/AppContext';
import { SectionId, UserRole } from '../../types';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import {
  buildExpertiseUnifiedRows,
  resolveExpertiseDeadlineIndicator,
} from '../../lib/expertise-unified';
import { PearlButton } from '@/components/ui/pearl-button';
import { OPEN_SPOTLIGHT_EVENT } from './GlobalSearch';
import { ThemeToggle } from '../common/ThemeToggle';
import { NotificationsBell } from './NotificationsBell';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import {
  Building2,
  CheckSquare,
  Calendar,
  BarChart3,
  Settings,
  Plus,
  Search,
  RotateCcw,
  ChevronDown,
  FileCheck2,
  Menu,
  X,
  Scale,
  ShieldAlert,
  FilePlus2,
  FolderKanban,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'pb_sidebar_collapsed_v1';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  viewer: 'Наблюдатель',
};

interface NavGroupConfig {
  id: string;
  label: string;
  sectionIds: SectionId[];
}

const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'crm',
    label: 'CRM',
    sectionIds: ['organizations', 'tasks', 'projects', 'calendar'],
  },
  {
    id: 'safety',
    label: 'Промбезопасность',
    sectionIds: ['expertises', 'npa', 'intake'],
  },
  {
    id: 'analytics',
    label: 'Аналитика',
    sectionIds: ['reports'],
  },
];

function readInitialCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export const Header: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    setCurrentUser,
    users,
    organizations,
    hazardObjects,
    expertises,
    zepbRegistry,
    tasks,
    uiConfig,
    selectedOrgId,
    openOrganizationDetail,
    openNewTaskDialog,
    openNewExpertiseDialog,
    setIsNewOrgOpen,
    setIsProjectTemplateOpen,
    resetData,
  } = useApp();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(readInitialCollapsed);

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const { containerRef: mobileMenuRef } = useDialogA11y<HTMLElement>({
    isOpen: isMobileMenuOpen,
    onClose: () => setIsMobileMenuOpen(false),
  });

  const overdueTasksCount = useMemo(() => {
    const now = new Date();
    return tasks.filter(
      (t) => getTaskDeadlineUrgency(t.deadline, t.status, now).state === 'overdue'
    ).length;
  }, [tasks]);

  const expiredExpertisesCount = useMemo(() => {
    const unified = buildExpertiseUnifiedRows({
      expertises,
      zepbRegistry,
      organizations,
      hazardObjects,
    });
    const now = new Date();
    return unified.filter((row) => {
      if (row.status.tone === 'rejected' || row.status.tone === 'excluded') {
        return false;
      }
      if (row.status.tone === 'expired') return true;
      return resolveExpertiseDeadlineIndicator(row.fields.termUntil, row.status.tone, now).state === 'expired';
    }).length;
  }, [expertises, zepbRegistry, organizations, hazardObjects]);

  useEffect(() => {
    if (!isQuickAddOpen && !isUserMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIsQuickAddOpen(false);
      setIsUserMenuOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isQuickAddOpen, isUserMenuOpen]);

  const navItemsById: Record<
    SectionId,
    {
      id: ActiveTab;
      label: string;
      icon: React.ReactNode;
      badge?: { text: string; title: string; tone: 'neutral' | 'danger' };
    }
  > = {
    organizations: {
      id: 'organizations',
      label: 'Организации',
      icon: <Building2 className="w-4 h-4 shrink-0" />,
    },
    tasks: {
      id: 'tasks',
      label: 'Задачи',
      icon: <CheckSquare className="w-4 h-4 shrink-0" />,
      badge:
        overdueTasksCount > 0
          ? {
              text: String(overdueTasksCount),
              title: `Задачи с истёкшим сроком: ${overdueTasksCount}`,
              tone: 'neutral',
            }
          : undefined,
    },
    projects: {
      id: 'projects',
      label: 'Проекты',
      icon: <FolderKanban className="w-4 h-4 shrink-0" />,
    },
    expertises: {
      id: 'expertises',
      label: 'Экспертизы ПБ',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
      badge:
        expiredExpertisesCount > 0
          ? {
              text: `Просрочено: ${expiredExpertisesCount}`,
              title: `Просроченные экспертизы ПБ: ${expiredExpertisesCount}`,
              tone: 'danger',
            }
          : undefined,
    },
    intake: {
      id: 'intake',
      label: 'Загрузка документов',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    npa: {
      id: 'npa',
      label: 'Справочник НПА',
      icon: <Scale className="w-4 h-4 shrink-0" />,
    },
    calendar: {
      id: 'calendar',
      label: 'Календарь',
      icon: <Calendar className="w-4 h-4 shrink-0" />,
    },
    reports: {
      id: 'reports',
      label: 'Отчёты',
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
    },
    settings: {
      id: 'settings',
      label: 'Настройки',
      icon: <Settings className="w-4 h-4 shrink-0" />,
    },
  };

  const { groupedNav, settingsItem } = useMemo(() => {
    const visible = getVisibleConfigItems(uiConfig.sections, currentUser.role, {
      protectAdminSettingsId: 'settings',
    });
    const visibleSet = new Set<SectionId>(visible.map((v) => v.id));

    const usedInGroups = new Set<SectionId>();
    const groups = NAV_GROUPS.map((group) => {
      const items = group.sectionIds
        .filter((id) => visibleSet.has(id))
        .map((id) => {
          usedInGroups.add(id);
          return navItemsById[id];
        });
      return { ...group, items };
    }).filter((g) => g.items.length > 0);

    const settings = visibleSet.has('settings') ? navItemsById.settings : null;

    // Fallback for any custom/extra visible sections not in groups or settings
    const leftovers = visible
      .filter((cfg) => cfg.id !== 'settings' && !usedInGroups.has(cfg.id))
      .map((cfg) => navItemsById[cfg.id])
      .filter(Boolean);

    if (leftovers.length > 0 && groups.length > 0) {
      groups[0].items.push(...leftovers);
    }

    return { groupedNav: groups, settingsItem: settings };
  }, [uiConfig.sections, currentUser.role, overdueTasksCount, expiredExpertisesCount]);

  const handleSelectTab = (tabId: ActiveTab) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  const handleQuickCreateAction = (action: 'org' | 'task' | 'project' | 'exp' | 'opo' | 'doc') => {
    setIsQuickAddOpen(false);
    setIsMobileMenuOpen(false);

    if (action === 'org') {
      setActiveTab('organizations');
      setIsNewOrgOpen(true);
      return;
    }

    if (action === 'task') {
      setActiveTab('tasks');
      openNewTaskDialog();
      return;
    }

    if (action === 'project') {
      setActiveTab('projects');
      setIsProjectTemplateOpen(true);
      return;
    }

    if (action === 'exp') {
      openNewExpertiseDialog();
      return;
    }

    if (action === 'opo') {
      const targetOrgId = selectedOrgId || organizations.find((o) => !o.archived)?.id;
      if (targetOrgId) {
        setActiveTab('organizations');
        openOrganizationDetail(targetOrgId, 'opos');
      } else {
        setActiveTab('organizations');
        setIsNewOrgOpen(true);
      }
      return;
    }

    if (action === 'doc') {
      const targetOrgId = selectedOrgId || organizations.find((o) => !o.archived)?.id;
      if (targetOrgId) {
        setActiveTab('organizations');
        openOrganizationDetail(targetOrgId, 'documents');
      } else {
        setActiveTab('npa');
      }
    }
  };

  const quickAddItems: Array<{
    action: 'org' | 'task' | 'project' | 'exp' | 'opo' | 'doc';
    label: string;
    icon: React.ReactNode;
  }> = [
    { action: 'task', label: 'Задачу', icon: <CheckSquare className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'exp', label: 'Экспертизу ПБ', icon: <FileCheck2 className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'org', label: 'Организацию', icon: <Building2 className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'project', label: 'Проект', icon: <FolderKanban className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'opo', label: 'Объект ОПО', icon: <ShieldAlert className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'doc', label: 'Документ', icon: <FilePlus2 className="w-4 h-4 text-sky-400 shrink-0" /> },
  ];

  const renderQuickAddMenu = (positionClass: string) => (
    <>
      <div className="fixed inset-0 z-20" onClick={() => setIsQuickAddOpen(false)} />
      <div
        role="menu"
        aria-label="Быстрое создание записи"
        className={`${positionClass} mt-1.5 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1.5 z-30`}
      >
        {quickAddItems.map((item) => (
          <button
            key={item.action}
            type="button"
            role="menuitem"
            onClick={() => handleQuickCreateAction(item.action)}
            className="w-full px-3 py-2 text-left text-xs hover:bg-slate-800 flex items-center gap-2.5 text-slate-200 hover:text-white transition-colors cursor-pointer"
          >
            {item.icon}
            <span className="font-medium truncate">{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );

  const renderNavItem = (
    tab: {
      id: ActiveTab;
      label: string;
      icon: React.ReactNode;
      badge?: { text: string; title: string; tone: 'neutral' | 'danger' };
    },
    isMobile: boolean,
    compact: boolean
  ) => {
    const isActive = activeTab === tab.id;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => handleSelectTab(tab.id)}
        id={isMobile ? undefined : `tab-${tab.id}`}
        title={
          compact
            ? tab.badge
              ? `${tab.label} (${tab.badge.title})`
              : tab.label
            : undefined
        }
        aria-current={isActive ? 'page' : undefined}
        className={`relative w-full flex items-center ${
          compact ? 'justify-center px-2' : 'justify-between px-3'
        } gap-2 py-2 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
          isActive
            ? 'bg-[#0358A1]/30 text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-[#38BDF8]'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
        }`}
      >
        <span className={`flex items-center ${compact ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
          <span className={isActive ? 'text-[#7DD3FC]' : 'text-slate-400'}>{tab.icon}</span>
          {!compact && <span className="truncate">{tab.label}</span>}
        </span>

        {!compact && tab.badge && (
          <span
            title={tab.badge.title}
            className={`text-[11px] font-medium tabular-nums px-1.5 py-0.5 rounded-md leading-none shrink-0 ${
              tab.badge.tone === 'danger'
                ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                : 'bg-slate-800 text-slate-200 border border-slate-700'
            }`}
          >
            {tab.badge.text}
          </span>
        )}

        {compact && tab.badge && (
          <span
            aria-hidden="true"
            className={`absolute top-1.5 right-2 w-2 h-2 rounded-full ${
              tab.badge.tone === 'danger' ? 'bg-red-400' : 'bg-slate-400'
            }`}
          />
        )}
      </button>
    );
  };

  const renderSidebarBody = (isMobile = false) => {
    const compact = !isMobile && isSidebarCollapsed;

    return (
      <>
        {/* Logo + Collapse Toggle */}
        <div
          className={`h-14 ${
            compact ? 'px-2 justify-center' : 'px-3.5 justify-between'
          } flex items-center border-b border-slate-800/80 shrink-0 gap-2`}
        >
          {!compact && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 bg-[#0358A1] rounded-lg flex items-center justify-center shrink-0">
                <span className="text-white font-bold text-xs tracking-tight">ПБ</span>
              </div>
              <div className="text-white font-semibold text-sm tracking-tight truncate">
                ПБ-Эксперт CRM
              </div>
            </div>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
              aria-label="Закрыть меню"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={compact ? 'Развернуть боковую панель' : 'Свернуть боковую панель'}
              aria-label={compact ? 'Развернуть боковую панель' : 'Свернуть боковую панель'}
              aria-expanded={!compact}
              className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
            >
              {compact ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          className="flex-1 overflow-y-auto px-2 py-3 space-y-3"
          aria-label="Основная навигация"
        >
          {groupedNav.map((group, groupIndex) => (
            <div key={group.id} className="space-y-0.5">
              {!compact ? (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400/85">
                  {group.label}
                </div>
              ) : (
                groupIndex > 0 && <div className="mx-2 my-1.5 border-t border-slate-800/80" />
              )}
              {group.items.map((tab) => renderNavItem(tab, isMobile, compact))}
            </div>
          ))}
        </nav>

        {/* Settings + Bottom User Profile Switcher */}
        <div className="border-t border-slate-800/80 shrink-0">
          {settingsItem && (
            <div className="px-2 pt-2 pb-1">
              {renderNavItem(settingsItem, isMobile, compact)}
            </div>
          )}

          <div className={`${compact ? 'p-2' : 'p-3'} relative`}>
            <button
              type="button"
              onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
              title={compact ? `${currentUser.fullName} (${ROLE_LABELS[currentUser.role]})` : undefined}
              className={`w-full flex items-center ${
                compact ? 'justify-center p-1.5' : 'justify-between gap-2.5 p-1.5'
              } text-slate-300 hover:text-white rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer text-left`}
              id={isMobile ? undefined : 'btn-user-profile'}
              aria-expanded={isUserMenuOpen}
            >
              <div className={`flex items-center ${compact ? '' : 'gap-2.5 min-w-0'}`}>
                <div className="w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center border border-slate-700 font-semibold text-slate-200 text-xs overflow-hidden shrink-0">
                  {currentUser.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{currentUser.fullName.charAt(0)}</span>
                  )}
                </div>
                {!compact && (
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white leading-tight truncate">
                      {currentUser.fullName.split(' ')[0]} {currentUser.fullName.split(' ')[1]?.[0] || ''}.
                    </p>
                    <p className="text-[11px] text-slate-400 leading-tight truncate mt-0.5">
                      {ROLE_LABELS[currentUser.role]}
                    </p>
                  </div>
                )}
              </div>
              {!compact && (
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                    isUserMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              )}
            </button>

            {isUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-20" onClick={() => setIsUserMenuOpen(false)} />
                <div
                  className={`absolute bottom-full mb-2 bg-slate-900 border border-slate-700 rounded-xl shadow-xl py-2 z-30 ${
                    compact ? 'left-2 w-60' : 'left-3 right-3'
                  }`}
                >
                  <div className="px-3.5 py-2 border-b border-slate-800">
                    <div className="text-[11px] text-slate-400 font-medium">
                      Аккаунт
                    </div>
                    <div className="font-semibold text-xs text-white mt-0.5 truncate">
                      {currentUser.fullName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {currentUser.specialization || currentUser.email}
                    </div>
                  </div>

                  <div className="px-3.5 py-1.5 text-[11px] font-medium text-slate-400">
                    Переключить профиль
                  </div>
                  <div className="max-h-44 overflow-y-auto">
                    {users.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setCurrentUser(u);
                          setIsUserMenuOpen(false);
                        }}
                        className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center justify-between hover:bg-slate-800 transition-colors cursor-pointer ${
                          u.id === currentUser.id
                            ? 'bg-[#0358A1]/20 font-semibold text-sky-300'
                            : 'text-slate-300'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="truncate">{u.fullName}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {ROLE_LABELS[u.role]}
                          </div>
                        </div>
                        {u.id === currentUser.id && (
                          <span className="text-[11px] font-semibold text-sky-400 shrink-0">
                            Активен
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="my-1.5 border-t border-slate-800" />
                  <ThemeToggle
                    variant="menu-item"
                    surface="dark"
                    onAfterToggle={() => setIsUserMenuOpen(false)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      resetData();
                      setIsUserMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-slate-800 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Восстановить демо-базу</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col ${
          isSidebarCollapsed ? 'md:w-[68px]' : 'md:w-64'
        } md:shrink-0 md:sticky md:top-0 md:h-screen bg-[#0F1E2E] border-r border-slate-800/90 text-slate-100 z-40 transition-[width] duration-200 motion-reduce:transition-none`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Compact Header + Slide-over Sidebar */}
      <header className="md:hidden sticky top-0 z-40 bg-[#0F1E2E] border-b border-slate-800 text-slate-100 relative">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-1.5 -ml-1.5 text-slate-300 hover:text-white rounded-md hover:bg-slate-800"
              aria-label="Открыть меню"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-navigation-drawer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="w-7 h-7 bg-[#0358A1] rounded-md flex items-center justify-center shrink-0">
              <span className="text-white font-bold text-[11px]">ПБ</span>
            </div>
            <span className="text-white font-semibold text-sm tracking-tight truncate">
              ПБ-Эксперт CRM
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationsBell surface="dark" />
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent(OPEN_SPOTLIGHT_EVENT))}
              aria-label="Открыть быстрый поиск"
              className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            {currentUser.role !== 'viewer' && (
              <PearlButton
                variant="primary"
                size="xs"
                onClick={() => setIsQuickAddOpen(!isQuickAddOpen)}
                aria-expanded={isQuickAddOpen}
                icon={<Plus className="w-3.5 h-3.5" />}
                trailingIcon={
                  <ChevronDown
                    className={`w-3.5 h-3.5 opacity-80 transition-transform ${
                      isQuickAddOpen ? 'rotate-180' : ''
                    }`}
                  />
                }
              >
                Создать
              </PearlButton>
            )}
          </div>
        </div>

        {isQuickAddOpen && !isMobileMenuOpen && currentUser.role !== 'viewer' && renderQuickAddMenu('absolute right-4 top-full w-56')}

        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <aside
              ref={mobileMenuRef}
              id="mobile-navigation-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Навигация по разделам"
              tabIndex={-1}
              className="relative w-72 max-w-[85vw] h-full bg-[#0F1E2E] border-r border-slate-800 text-slate-100 flex flex-col z-10 shadow-2xl focus:outline-none"
            >
              {renderSidebarBody(true)}
            </aside>
          </div>
        )}
      </header>
    </>
  );
};
