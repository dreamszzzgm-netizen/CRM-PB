import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, AppTheme, getStoredTheme } from '../../lib/theme';

interface ThemeToggleProps {
  surface?: 'light' | 'dark';
  variant?: 'icon' | 'menu-item';
  onAfterToggle?: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  surface = 'light',
  variant = 'icon',
  onAfterToggle,
}) => {
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme());

  const toggle = () => {
    const next: AppTheme = theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    setTheme(next);
    onAfterToggle?.();
  };

  const isDark = theme === 'dark';
  const label = isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';

  if (variant === 'menu-item') {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        className="w-full px-3.5 py-2 text-left text-xs text-slate-200 hover:bg-slate-800 flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {isDark ? (
            <Sun className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">{isDark ? 'Светлая тема' : 'Тёмная тема'}</span>
        </span>
        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300 shrink-0">
          {isDark ? 'Тёмная' : 'Светлая'}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={
        surface === 'dark'
          ? 'p-2 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer'
          : 'p-2 rounded-md text-[#345064] dark:text-slate-300 hover:bg-[#E8EFF3] dark:hover:bg-slate-800 transition-colors cursor-pointer'
      }
    >
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
