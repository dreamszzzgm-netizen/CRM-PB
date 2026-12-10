import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { TopHeader } from './components/layout/TopHeader';
import { ToastContainer } from './components/common/Toast';
import { TableSkeleton } from './components/ui/table-skeleton';
import { TaskDialog } from './components/tasks/TaskDialog';

const CHUNK_RELOAD_KEY = 'pb_chunk_reload_ts';

function isDynamicImportError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('error loading dynamically imported module') ||
    message.includes('Loading chunk') ||
    message.includes('ChunkLoadError')
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    try {
      const mod = await importer();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // Ignore storage errors
      }
      return mod;
    } catch (firstError) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      try {
        return await importer();
      } catch (secondError) {
        if (typeof window !== 'undefined' && isDynamicImportError(secondError)) {
          try {
            const lastReload = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
            if (!lastReload || Date.now() - lastReload > 10_000) {
              sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          } catch {
            // Fall through to ErrorBoundary
          }
        }
        throw secondError || firstError;
      }
    }
  });
}

interface SectionErrorBoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class SectionErrorBoundary extends React.Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  declare props: SectionErrorBoundaryProps;
  declare state: SectionErrorBoundaryState;
  declare setState: (state: SectionErrorBoundaryState) => void;

  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): SectionErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'Неизвестная ошибка загрузки раздела',
    };
  }

  componentDidUpdate(prevProps: SectionErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <div className="text-[15px] font-semibold text-[#0F172A] dark:text-slate-100">
            Не удалось загрузить раздел
          </div>
          <p className="text-[13px] text-[#345064] dark:text-slate-400 max-w-md mx-auto">
            Модуль раздела не загрузился из-за обновления приложения или временного сбоя сети. Попробуйте повторить загрузку или обновить страницу.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="pearl-btn pearl-btn-secondary h-8 px-3 rounded-lg text-xs"
            >
              <span className="relative z-10">Повторить</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="pearl-btn pearl-btn-primary h-8 px-3 rounded-lg text-xs"
            >
              <span className="relative z-10">Обновить страницу</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const OrganizationsView = lazyWithRetry(() =>
  import('./components/organizations/OrganizationsView').then((m) => ({
    default: m.OrganizationsView,
  }))
);
const ProjectsView = lazyWithRetry(() =>
  import('./components/projects/ProjectsView').then((m) => ({ default: m.ProjectsView }))
);
const TasksView = lazyWithRetry(() =>
  import('./components/tasks/TasksView').then((m) => ({ default: m.TasksView }))
);
const ExpertisesView = lazyWithRetry(() =>
  import('./components/expertises/ExpertisesView').then((m) => ({
    default: m.ExpertisesView,
  }))
);
const DocumentIntakeView = lazyWithRetry(() =>
  import('./components/intake/DocumentIntakeView').then((m) => ({
    default: m.DocumentIntakeView,
  }))
);
const CalendarView = lazyWithRetry(() =>
  import('./components/calendar/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const ReportsView = lazyWithRetry(() =>
  import('./components/reports/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const SettingsView = lazyWithRetry(() =>
  import('./components/settings/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const NpaView = lazyWithRetry(() =>
  import('./components/npa/NpaView').then((m) => ({ default: m.NpaView }))
);

const MainContent: React.FC = () => {
  const {
    activeTab,
    isNewTaskOpen,
    setIsNewTaskOpen,
    selectedTaskId,
    setSelectedTaskId,
  } = useApp();

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[#F5F7FB] dark:bg-[#0B1120] text-[#0F172A] dark:text-slate-100 flex flex-col md:flex-row font-sans transition-colors duration-150">
      <a href="#main-content" className="skip-link">
        Перейти к содержимому
      </a>

      {/* Left Sidebar Navigation & Profile */}
      <Header />

      {/* Right Content Column: Top Header + Workspace + Footer */}
      <div className="flex-1 min-w-0 w-full flex flex-col min-h-screen">
        <TopHeader />
        <main
          id="main-content"
          tabIndex={-1}
          aria-label="Рабочая область"
          className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 focus:outline-none scroll-mt-16"
        >
          <SectionErrorBoundary resetKey={activeTab}>
            <React.Suspense
              fallback={
                <TableSkeleton
                  rows={8}
                  columns={5}
                  className="max-w-[1680px] mx-auto"
                  title="Загрузка раздела…"
                  description="Подготавливаем данные и строки таблицы."
                />
              }
            >
              {activeTab === 'organizations' && <OrganizationsView />}
              {activeTab === 'projects' && <ProjectsView />}
              {activeTab === 'tasks' && <TasksView />}
              {activeTab === 'expertises' && <ExpertisesView />}
              {activeTab === 'intake' && <DocumentIntakeView />}
              {activeTab === 'npa' && <NpaView />}
              {activeTab === 'calendar' && <CalendarView />}
              {activeTab === 'reports' && <ReportsView />}
              {activeTab === 'settings' && <SettingsView />}
            </React.Suspense>
          </SectionErrorBoundary>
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
      <ToastContainer />

      {/* Global task create/edit dialog: accessible from any section or card */}
      <TaskDialog
        isOpen={isNewTaskOpen || !!selectedTaskId}
        taskIdToEdit={selectedTaskId}
        onClose={() => {
          setIsNewTaskOpen(false);
          setSelectedTaskId(null);
        }}
      />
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
