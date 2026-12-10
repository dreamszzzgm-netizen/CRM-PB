import React from 'react';
import { useApp } from '../../context/AppContext';
import { SectionId, UserRole } from '../../types';
import { GlobalSearch } from './GlobalSearch';
import { Building2, CheckSquare, FileCheck2, FolderKanban, Sparkles } from 'lucide-react';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { NotificationsBell } from './NotificationsBell';

const SECTION_TITLES: Record<SectionId, string> = {
  organizations: 'Организации',
  tasks: 'Задачи',
  projects: 'Проекты',
  expertises: 'Экспертизы ПБ',
  intake: 'Загрузка и распознавание документов',
  npa: 'Справочник НПА',
  calendar: 'Календарь',
  reports: 'Отчёты',
  settings: 'Настройки',
};

const ROLE_SHORT_LABELS: Record<UserRole, string> = {
  admin: 'Администратор',
  operator: 'Оператор',
  viewer: 'Наблюдатель',
};

export const TopHeader: React.FC = () => {
  const {
    activeTab,
    currentUser,
    setActiveTab,
    openNewTaskDialog,
    openNewExpertiseDialog,
    setIsNewOrgOpen,
    setIsProjectCreateOpen,
    setIsProjectTemplateOpen,
  } = useApp();

  return (
    <header className="hidden md:flex sticky top-0 z-30 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-[#E2E8F0] dark:border-slate-800 px-6 lg:px-8 items-center justify-between gap-6 shrink-0">
      {/* Zone 1: Contextual Section Breadcrumb */}
      <div className="flex items-center gap-2 text-[13px] whitespace-nowrap shrink-0">
        <span className="font-semibold text-[#0F172A] dark:text-slate-100">
          ПБ-Эксперт CRM
        </span>
        <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">
          /
        </span>
        <span className="text-slate-600 dark:text-slate-300 font-medium">
          {SECTION_TITLES[activeTab] || 'Рабочая область'}
        </span>
      </div>

      {/* Zone 2: Unified Command Palette Launcher */}
      <div className="flex-1 max-w-sm min-w-0">
        <GlobalSearch />
      </div>

      {/* Zone 3: Notifications, user context & single global create action */}
      <div className="flex items-center gap-4 shrink-0 whitespace-nowrap">
        <NotificationsBell />

        <div className="hidden xl:flex items-center gap-1.5 text-[12px] text-slate-600 dark:text-slate-400">
          <span className="font-medium text-[#0F172A] dark:text-slate-200">
            {currentUser.fullName.split(' ')[0]} {currentUser.fullName.split(' ')[1]?.[0] || ''}.
          </span>
          <span aria-hidden="true">·</span>
          <span>{ROLE_SHORT_LABELS[currentUser.role]}</span>
        </div>

        {currentUser.role !== 'viewer' && (
          <DropdownMenu
            align="right"
            size="sm"
            variant="corporate"
            ariaLabel="Быстрое создание записи"
            options={[
              {
                label: 'Новая задача',
                Icon: <CheckSquare className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />,
                onClick: () => {
                  setActiveTab('tasks');
                  openNewTaskDialog();
                },
              },
              {
                label: 'Новая экспертиза ПБ',
                Icon: <FileCheck2 className="w-3.5 h-3.5 text-[#0E7354] dark:text-emerald-400" />,
                onClick: () => openNewExpertiseDialog(),
              },
              {
                label: 'Новая организация',
                Icon: <Building2 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />,
                onClick: () => {
                  setActiveTab('organizations');
                  setIsNewOrgOpen(true);
                },
              },
              {
                label: 'Новый проект',
                Icon: <FolderKanban className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />,
                onClick: () => {
                  setActiveTab('projects');
                  setIsProjectCreateOpen(true);
                },
              },
              {
                label: 'Проект из шаблона',
                Icon: <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
                onClick: () => {
                  setActiveTab('tasks');
                  setIsProjectTemplateOpen(true);
                },
              },
            ]}
          >
            + Создать
          </DropdownMenu>
        )}
      </div>
    </header>
  );
};
