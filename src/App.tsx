import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { TopHeader } from './components/layout/TopHeader';
import { DashboardView } from './components/dashboard/DashboardView';
import { OrganizationsView } from './components/organizations/OrganizationsView';
import { TasksView } from './components/tasks/TasksView';
import { ExpertisesView } from './components/expertises/ExpertisesView';
import { CalendarView } from './components/calendar/CalendarView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { NpaView } from './components/npa/NpaView';
import { ToastContainer } from './components/common/Toast';

const MainContent: React.FC = () => {
  const { activeTab, toasts, removeToast } = useApp();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F7FA] dark:bg-slate-950 text-[#15324B] dark:text-slate-100 flex flex-col md:flex-row font-sans transition-colors duration-150">
      {/* Left Sidebar Navigation & Profile */}
      <Header />

      {/* Right Content Column: Top Header + Workspace + Footer */}
      <div className="flex-1 min-w-0 w-full flex flex-col min-h-screen">
        <TopHeader />
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-[1440px] mx-auto mb-5">
            <DashboardView />
          </div>
          {activeTab === 'organizations' && <OrganizationsView />}
          {activeTab === 'tasks' && <TasksView />}
          {activeTab === 'expertises' && <ExpertisesView />}
          {activeTab === 'npa' && <NpaView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'reports' && <ReportsView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        {/* Footer */}
        <footer className="mt-auto w-full border-t border-[#DFE6ED] dark:border-slate-800/80 bg-white dark:bg-slate-900/60 py-3 text-xs text-[#345064] dark:text-slate-400">
          <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded bg-[#0358A1] flex items-center justify-center text-white font-bold text-[10px]">
                ПБ
              </div>
              <span className="font-semibold text-[#15324B] dark:text-slate-200">ПБ-Эксперт CRM</span>
              <span>· Система управления экспертизами промышленной безопасности (116-ФЗ)</span>
            </div>
            <div className="flex items-center gap-2.5 text-[12px] text-[#345064]/80 dark:text-slate-400">
              <span>Реестр Ростехнадзора</span>
              <span aria-hidden="true">·</span>
              <span>Аттестация экспертов</span>
            </div>
          </div>
        </footer>
      </div>

      {/* Global Notifications Toast Container */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainContent />
    </AppProvider>
  );
}
