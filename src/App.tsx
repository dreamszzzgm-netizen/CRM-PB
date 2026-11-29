import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { TopHeader } from './components/layout/TopHeader';
import { DashboardView } from './components/dashboard/DashboardView';
import { ToastContainer } from './components/common/Toast';

const OrganizationsView = React.lazy(() =>
  import('./components/organizations/OrganizationsView').then((m) => ({ default: m.OrganizationsView })),
);
const TasksView = React.lazy(() =>
  import('./components/tasks/TasksView').then((m) => ({ default: m.TasksView })),
);
const ExpertisesView = React.lazy(() =>
  import('./components/expertises/ExpertisesView').then((m) => ({ default: m.ExpertisesView })),
);
const CalendarView = React.lazy(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView })),
);
const ReportsView = React.lazy(() =>
  import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView })),
);
const SettingsView = React.lazy(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView })),
);
const NpaView = React.lazy(() =>
  import('./components/npa/NpaView').then((m) => ({ default: m.NpaView })),
);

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
          <React.Suspense
            fallback={
              <div className="py-10 text-center text-[13px] text-[#345064] dark:text-slate-400">
                Загрузка раздела…
              </div>
            }
          >
            {activeTab === 'organizations' && <OrganizationsView />}
            {activeTab === 'tasks' && <TasksView />}
            {activeTab === 'expertises' && <ExpertisesView />}
            {activeTab === 'npa' && <NpaView />}
            {activeTab === 'calendar' && <CalendarView />}
            {activeTab === 'reports' && <ReportsView />}
            {activeTab === 'settings' && <SettingsView />}
          </React.Suspense>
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
