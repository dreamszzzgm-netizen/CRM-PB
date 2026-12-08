import React, { useEffect, useMemo, useState } from 'react';
import { useApp, ActiveTab } from '../../context/AppContext';
import { SectionId, UserRole } from '../../types';
import { getVisibleConfigItems } from '../../lib/ui-config';
import { getTaskDeadlineUrgency } from '../../lib/task-deadline';
import { PearlButton } from '@/components/ui/pearl-button';
import { GlobalSearch } from './GlobalSearch';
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
} from 'lucide-react';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  viewer: 'Наблюдатель',
};

export const Header: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    setCurrentUser,
    users,
    organizations,
    tasks,
    uiConfig,
    selectedOrgId,
    openOrganizationDetail,
    openNewTaskDialog,
    setIsNewOrgOpen,
    setIsProjectTemplateOpen,
    resetData,
    addToast,
  } = useApp();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  // Мобильное меню ведёт себя как модальное окно: фокус внутрь, Escape — закрыть,
  // фокус возвращается на кнопку-гамбургер.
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

  // Escape закрывает выпадающие меню сайдбара (быстрое создание и профиль).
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
    { id: ActiveTab; label: string; icon: React.ReactNode; alertBadge?: number }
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
      alertBadge: overdueTasksCount > 0 ? overdueTasksCount : undefined,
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

  const navItems = useMemo(() => {
    const visible = getVisibleConfigItems(uiConfig.sections, currentUser.role, {
      protectAdminSettingsId: 'settings',
    });
    return visible.map((cfg) => navItemsById[cfg.id]).filter(Boolean);
  }, [uiConfig.sections, currentUser.role, overdueTasksCount]);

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
      const targetOrgId = selectedOrgId || organizations.find((o) => !o.archived)?.id;
      if (targetOrgId) {
        setActiveTab('organizations');
        openOrganizationDetail(targetOrgId, 'expertises');
      } else {
        setActiveTab('expertises');
        addToast({
          type: 'info',
          title: 'Сначала добавьте организацию',
          message: 'Экспертиза ПБ привязывается к организации-заказчику',
        });
      }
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
    { action: 'org', label: 'Организацию', icon: <Building2 className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'task', label: 'Задачу', icon: <CheckSquare className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'project', label: 'Проект', icon: <FolderKanban className="w-4 h-4 text-sky-400 shrink-0" /> },
    { action: 'exp', label: 'Экспертизу ПБ', icon: <FileCheck2 className="w-4 h-4 text-sky-400 shrink-0" /> },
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

  const renderSidebarBody = (isMobile = false) => (
    <>
      {/* Logo */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 bg-[#0358A1] rounded-lg flex items-center justify-center shrink-0">
            <span className="text-white font-bold text-xs tracking-tight">ПБ</span>
          </div>
          <div className="min-w-0">
            <div className="text-white font-semibold text-sm tracking-tight truncate">
              ПБ-Эксперт CRM
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Промышленная безопасность
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800"
            aria-label="Закрыть меню"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Quick Create */}
      {currentUser.role !== 'viewer' && (
        <div className="p-3 border-b border-slate-800/80 shrink-0">
          <div className="relative">
            <PearlButton
              variant="primary"
              size="sm"
              fullWidth
              onClick={() => setIsQuickAddOpen(!isQuickAddOpen)}
              id={isMobile ? undefined : 'btn-quick-add'}
              aria-haspopup="menu"
              aria-expanded={isQuickAddOpen}
              icon={<Plus className="w-3.5 h-3.5 stroke-[2.5]" aria-hidden="true" />}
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

            {isQuickAddOpen && renderQuickAddMenu('absolute left-0 right-0')}
          </div>
        </div>
      )}

      {/* Vertical Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5" aria-label="Основная навигация">
        {navItems.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              id={isMobile ? undefined : `tab-${tab.id}`}
              className={`relative w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-[13.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#0358A1]/25 text-white before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r before:bg-[#38BDF8]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/55'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className={isActive ? 'text-[#7DD3FC]' : 'text-slate-400'}>{tab.icon}</span>
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.alertBadge !== undefined && (
                <span
                  title={`Просрочено задач: ${tab.alertBadge}`}
                  className="text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded bg-[#BA2138] text-white leading-none shrink-0"
                >
                  {tab.alertBadge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom User Profile Switcher */}
      <div className="p-3 border-t border-slate-800/80 shrink-0 relative">
        <button
          type="button"
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="w-full flex items-center justify-between gap-2.5 text-slate-300 hover:text-white p-1.5 rounded-md hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
          id={isMobile ? undefined : 'btn-user-profile'}
        >
          <div className="flex items-center gap-2.5 min-w-0">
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
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white leading-tight truncate">
                {currentUser.fullName.split(' ')[0]} {currentUser.fullName.split(' ')[1]?.[0] || ''}.
              </p>
              <p className="text-[11px] text-slate-400 leading-tight truncate mt-0.5">
                {ROLE_LABELS[currentUser.role]}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
              isUserMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isUserMenuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setIsUserMenuOpen(false)} />
            <div className="absolute bottom-full left-3 right-3 mb-2 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-2 z-30">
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
              <div className="max-h-48 overflow-y-auto">
                {users.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setCurrentUser(u);
                      setIsUserMenuOpen(false);
                    }}
                    className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center justify-between hover:bg-slate-800 transition-colors cursor-pointer ${
                      u.id === currentUser.id ? 'bg-[#0358A1]/20 font-semibold text-sky-300' : 'text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate">{u.fullName}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {ROLE_LABELS[u.role]}
                      </div>
                    </div>
                    {u.id === currentUser.id && (
                      <span className="text-[11px] font-semibold text-sky-400 shrink-0">Активен</span>
                    )}
                  </button>
                ))}
              </div>

              <div className="my-1.5 border-t border-slate-800" />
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
    </>
  );

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen bg-[#0F1E2E] border-r border-slate-800/90 text-slate-100 z-40">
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
            <ThemeToggle surface="dark" />
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen((prev) => !prev)}
              aria-label="Глобальный поиск"
              aria-expanded={isMobileSearchOpen}
              className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 transition-colors"
            >
              {isMobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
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

        {isMobileSearchOpen && (
          <div className="px-4 pb-3 pt-1 border-t border-slate-800/80 bg-[#0F1E2E]">
            <GlobalSearch
              autoFocus
              enableShortcut={false}
              onNavigate={() => setIsMobileSearchOpen(false)}
            />
          </div>
        )}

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
