export type AppTheme = 'light' | 'dark';

const THEME_KEY = 'pb_ui_theme';

export function getStoredTheme(): AppTheme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(theme: AppTheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Private browsing or disabled storage: the toggle still works for this session.
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
