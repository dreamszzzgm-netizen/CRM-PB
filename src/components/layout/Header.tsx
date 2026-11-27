import React, { useMemo, useState } from 'react';
import { useApp, ActiveTab } from '../../context/AppContext';
import { SectionId } from '../../types';
import { getVisibleConfigItems } from '../../lib/ui-config';
import {
  Building2,
  CheckSquare,
  Calendar,
  BarChart3,
  Settings,
  Plus,
  Search,
  RotateCcw,
  Sparkles,
  ChevronDown,
  FileCheck2,
  Menu,
  X,
} from 'lucide-react';

export const Header: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    currentUser,
    setCurrentUser,
    users,
    organizations,
    tasks,
    expertises,
    zepbRegistry,
    uiConfig,
    globalSearch,
    setGlobalSearch,
    setIsNewTaskOpen,
    setIsNewOrgOpen,
    setIsProjectTemplateOpen,
    resetData,
  } = useApp();

  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const activeTasksCount = tasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length;
  const expiredDocsCount = organizations.reduce((acc, o) => acc + (o.expiredDocs || 0), 0);

  const navItemsById: Record<
    SectionId,
    { id: ActiveTab; label: string; icon: React.ReactNode; badge?: number | string; badgeColor?: string }
  > = {
    organizations: {
      id: 'organizations',
      label: 'Организации',
      icon: <Building2 className="w-4 h-4 shrink-0" />,
      badge: organizations.length,
    },
    tasks: {
      id: 'tasks',
      label: 'Задачи',
      icon: <CheckSquare className="w-4 h-4 shrink-0" />,
      badge: activeTasksCount,
      badgeColor: 'bg-blue-500 text-white',
    },
    expertises: {
      id: 'expertises',
      label: 'Экспертизы ПБ',
      icon: <FileCheck2 className="w-4 h-4 shrink-0" />,
      badge: expertises.length + zepbRegistry.length,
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
      badge: expiredDocsCount > 0 ? `! ${expiredDocsCount}` : undefined,
      badgeColor: 'bg-rose-500 text-white',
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
  }, [uiConfig.sections, currentUser.role, organizations.length, activeTasksCount, expertises.length, zepbRegistry.length, expiredDocsCount]);

  const handleSelectTab = (tabId: ActiveTab) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
  };

  const renderSidebarBody = (isMobile = false) => (
    <>
      {/* Logo */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shadow-xs shrink-0">
            <span className="text-white font-bold text-xs tracking-tight">ПБ</span>
          </div>
          <div className="min-w-0">
            <div className="text-white font-semibold text-sm tracking-tight truncate">
              ПБ-Эксперт CRM
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              Промбезопасность 116-ФЗ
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

      {/* Search & Quick Create */}
      <div className="p-3 space-y-2.5 border-b border-slate-800/80 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Поиск по ИНН, ОПО, ЭПБ..."
            className="w-full pl-8 pr-7 py-1.5 bg-slate-800/90 hover:bg-slate-800 focus:bg-slate-800 border border-slate-700 focus:border-blue-500 rounded-md text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-colors"
          />
          {globalSearch && (
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Quick Add Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsQuickAddOpen(!isQuickAddOpen)}
            className="w-full flex items-center justify-between px-3 py-2 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-lg text-xs font-medium shadow-xs transition-colors cursor-pointer"
            id={isMobile ? undefined : 'btn-quick-add'}
          >
            <span className="flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Создать</span>
            </span>
            <ChevronDown className={`w-3.5 h-3.5 opacity-80 transition-transform ${isQuickAddOpen ? 'rotate-180' : ''}`} />
          </button>

          {isQuickAddOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setIsQuickAddOpen(false)} />
              <div className="absolute left-0 right-0 mt-1.5 bg-slate-800 border border-slate-700 rounded-lg shadow-xl py-1.5 z-30 animate-in fade-in zoom-in-95">
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddOpen(false);
                    setIsMobileMenuOpen(false);
                    setIsNewTaskOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-slate-700/80 flex items-center gap-2.5 text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-4 h-4 text-sky-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">Новая задача / ЭПБ</div>
                    <div className="text-[10px] text-slate-400 truncate">С чек-листом и ОПО</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddOpen(false);
                    setIsMobileMenuOpen(false);
                    setIsProjectTemplateOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-slate-700/80 flex items-center gap-2.5 text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">Из шаблона проекта</div>
                    <div className="text-[10px] text-slate-400 truncate">Пакет задач РТН</div>
                  </div>
                </button>
                <div className="my-1 border-t border-slate-700" />
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddOpen(false);
                    setIsMobileMenuOpen(false);
                    setIsNewOrgOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-xs hover:bg-slate-700/80 flex items-center gap-2.5 text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">Добавить организацию</div>
                    <div className="text-[10px] text-slate-400 truncate">Клиент, ИНН, ОПО</div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Vertical Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Разделы
        </div>
        {navItems.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              id={isMobile ? undefined : `tab-${tab.id}`}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-600/15 text-blue-400 border border-blue-500/25 shadow-xs'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </span>
              {tab.badge !== undefined && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-bold leading-tight shrink-0 ${
                    isActive
                      ? 'bg-blue-500/25 text-blue-300'
                      : tab.badgeColor || 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom User Profile Switcher */}
      <div className="p-3 border-t border-slate-800 shrink-0 relative">
        <button
          type="button"
          onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
          className="w-full flex items-center justify-between gap-2.5 text-slate-300 hover:text-white p-1.5 rounded-lg hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
          id={isMobile ? undefined : 'btn-user-profile'}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 bg-slate-700 rounded-full flex items-center justify-center border border-slate-600 font-bold text-slate-300 text-xs overflow-hidden shrink-0">
              {currentUser.avatar ? (
                <img src={currentUser.avatar} alt={currentUser.fullName} className="w-full h-full object-cover" />
              ) : (
                <span>{currentUser.fullName.charAt(0)}</span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white leading-tight truncate">
                {currentUser.fullName.split(' ')[0]} {currentUser.fullName.split(' ')[1]?.[0] || ''}.
              </p>
              <p className="text-[10px] text-slate-400 opacity-80 leading-tight truncate">
                Роль: {currentUser.role}
              </p>
            </div>
          </div>
          <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${isUserMenuOpen ? 'rotate-180' : ''}`} />
        </button>

        {isUserMenuOpen && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setIsUserMenuOpen(false)} />
            <div className="absolute bottom-full left-3 right-3 mb-2 bg-slate-800 border border-slate-700 rounded-lg shadow-xl py-2 z-30 animate-in fade-in zoom-in-95">
              <div className="px-3.5 py-2 border-b border-slate-700">
                <div className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                  Текущий пользователь
                </div>
                <div className="font-semibold text-xs text-white mt-0.5 truncate">
                  {currentUser.fullName}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {currentUser.specialization || currentUser.email}
                </div>
              </div>

              <div className="px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Сменить роль:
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
                    className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center justify-between hover:bg-slate-700 transition-colors cursor-pointer ${
                      u.id === currentUser.id ? 'bg-slate-700/60 font-semibold text-blue-400' : 'text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate">{u.fullName}</div>
                      <div className="text-[10px] text-slate-400 capitalize truncate">
                        {u.role} • {u.specialization?.split('/')[0]}
                      </div>
                    </div>
                    {u.id === currentUser.id && <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />}
                  </button>
                ))}
              </div>

              <div className="my-1.5 border-t border-slate-700" />
              <button
                type="button"
                onClick={() => {
                  resetData();
                  setIsUserMenuOpen(false);
                }}
                className="w-full px-3.5 py-2 text-left text-xs text-amber-300 hover:bg-slate-700/80 flex items-center gap-2 transition-colors cursor-pointer"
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
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen bg-[#0f172a] border-r border-slate-800 text-slate-100 shadow-md z-40">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Compact Header + Slide-over Sidebar */}
      <header className="md:hidden sticky top-0 z-40 bg-[#0f172a] border-b border-slate-800 text-slate-100 shadow-md">
        <div className="h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="p-1.5 -ml-1.5 text-slate-300 hover:text-white rounded-md hover:bg-slate-800"
              aria-label="Открыть боковую панель"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="w-7 h-7 bg-blue-600 rounded-lg flex items-center justify-center shrink-0">
              <span className="text-white font-bold text-[11px]">ПБ</span>
            </div>
            <span className="text-white font-semibold text-sm tracking-tight truncate">
              ПБ-Эксперт CRM
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsNewTaskOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-md text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Создать</span>
          </button>
        </div>

        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setIsMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] h-full bg-[#0f172a] border-r border-slate-800 text-slate-100 flex flex-col z-10 shadow-2xl">
              {renderSidebarBody(true)}
            </aside>
          </div>
        )}
      </header>
    </>
  );
};
