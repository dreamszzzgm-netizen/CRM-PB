import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { OrganizationsView } from './components/organizations/OrganizationsView';
import { TasksView } from './components/tasks/TasksView';
import { ExpertisesView } from './components/expertises/ExpertisesView';
import { CalendarView } from './components/calendar/CalendarView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { ToastContainer } from './components/common/Toast';
import { ShieldAlert, FileCheck, CheckCircle2, Award } from 'lucide-react';

const MainContent: React.FC = () => {
  const { activeTab, toasts, removeToast } = useApp();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#f8fafc] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col md:flex-row font-sans transition-colors duration-150">
      {/* Left Sidebar Navigation & Profile */}
      <Header />

      {/* Right Content Column: Workspace + Footer */}
      <div className="flex-1 min-w-0 w-full flex flex-col min-h-screen">
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'organizations' && <OrganizationsView />}
          {activeTab === 'tasks' && <TasksView />}
          {activeTab === 'expertises' && <ExpertisesView />}
          {activeTab === 'calendar' && <CalendarView />}
          {activeTab === 'reports' && <ReportsView />}
          {activeTab === 'settings' && <SettingsView />}
        </main>

        {/* Footer */}
        <footer className="mt-auto w-full border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/60 py-3.5 text-xs text-slate-500">
          <div className="w-full px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded bg-blue-600 flex items-center justify-center text-white font-bold text-[10px]">
                ПБ
              </div>
              <span className="font-semibold text-slate-700 dark:text-slate-300">ПБ-Эксперт CRM</span>
              <span>• Система управления экспертизами промышленной безопасности (116-ФЗ)</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span>Реестр Ростехнадзора</span>
              <span>•</span>
              <span>Аттестация экспертов</span>
              <span>•</span>
              <span className="font-mono text-slate-500">v2.4</span>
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
