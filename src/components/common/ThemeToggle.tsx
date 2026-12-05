import React, { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, AppTheme, getStoredTheme } from '../../lib/theme';

interface ThemeToggleProps {
  surface?: 'light' | 'dark';
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ surface = 'light' }) => {
  const [theme, setTheme] = useState<AppTheme>(() => getStoredTheme());

  const toggle = () => {
    const next: AppTheme = theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    setTheme(next);
  };

  const isDark = theme === 'dark';
  const label = isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';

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
