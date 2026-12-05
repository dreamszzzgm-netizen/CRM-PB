import { CalendarColorKey, TaskType, TaskTypeCalendarColors } from '../types';
import { TASK_TYPE_LABELS } from './checklist-templates';

export interface CalendarColorOption {
  key: CalendarColorKey;
  label: string;
  dotHex: string;
  dotClass: string;
  chipClass: string;
  badgeClass: string;
}

export const CALENDAR_COLOR_PALETTE: Record<CalendarColorKey, CalendarColorOption> = {
  blue: {
    key: 'blue',
    label: 'Синий',
    dotHex: '#0358A1',
    dotClass: 'bg-[#0358A1]',
    chipClass:
      'bg-blue-50 text-[#0358A1] border-blue-200 dark:bg-blue-950/60 dark:text-sky-300 dark:border-blue-800',
    badgeClass:
      'bg-blue-100 text-[#0358A1] dark:bg-blue-950/70 dark:text-sky-300',
  },
  purple: {
    key: 'purple',
    label: 'Фиолетовый',
    dotHex: '#7C3AED',
    dotClass: 'bg-violet-600',
    chipClass:
      'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    badgeClass:
      'bg-purple-100 text-purple-700 dark:bg-purple-950/70 dark:text-purple-300',
  },
  amber: {
    key: 'amber',
    label: 'Янтарный',
    dotHex: '#D97706',
    dotClass: 'bg-amber-600',
    chipClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    badgeClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
  emerald: {
    key: 'emerald',
    label: 'Изумрудный',
    dotHex: '#059669',
    dotClass: 'bg-emerald-600',
    chipClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    badgeClass:
      'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  },
  cyan: {
    key: 'cyan',
    label: 'Бирюзовый',
    dotHex: '#0891B2',
    dotClass: 'bg-cyan-600',
    chipClass:
      'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
    badgeClass:
      'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300',
  },
  indigo: {
    key: 'indigo',
    label: 'Индиго',
    dotHex: '#4F46E5',
    dotClass: 'bg-indigo-600',
    chipClass:
      'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
    badgeClass:
      'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300',
  },
  orange: {
    key: 'orange',
    label: 'Оранжевый',
    dotHex: '#EA580C',
    dotClass: 'bg-orange-600',
    chipClass:
      'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
    badgeClass:
      'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
  },
  rose: {
    key: 'rose',
    label: 'Коралловый',
    dotHex: '#E11D48',
    dotClass: 'bg-rose-600',
    chipClass:
      'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
    badgeClass:
      'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  },
  teal: {
    key: 'teal',
    label: 'Морской',
    dotHex: '#0D9488',
    dotClass: 'bg-teal-600',
    chipClass:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
    badgeClass:
      'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300',
  },
  slate: {
    key: 'slate',
    label: 'Серый',
    dotHex: '#475569',
    dotClass: 'bg-slate-600',
    chipClass:
      'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    badgeClass:
      'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const CALENDAR_COLOR_OPTIONS: CalendarColorOption[] = Object.values(CALENDAR_COLOR_PALETTE);

const isValidColorKey = (value: unknown): value is CalendarColorKey =>
  typeof value === 'string' && value in CALENDAR_COLOR_PALETTE;

export function getDefaultTaskTypeColors(): TaskTypeCalendarColors {
  const result = {} as TaskTypeCalendarColors;
  (Object.keys(TASK_TYPE_LABELS) as TaskType[]).forEach((taskType) => {
    const rawColor = TASK_TYPE_LABELS[taskType]?.color;
    result[taskType] = isValidColorKey(rawColor) ? rawColor : 'slate';
  });
  return result;
}

export function normalizeTaskTypeColors(
  raw: unknown
): TaskTypeCalendarColors {
  const defaults = getDefaultTaskTypeColors();
  if (!raw || typeof raw !== 'object') return defaults;
  const input = raw as Record<string, unknown>;
  const result = { ...defaults };
  (Object.keys(defaults) as TaskType[]).forEach((taskType) => {
    const candidate = input[taskType];
    if (isValidColorKey(candidate)) {
      result[taskType] = candidate;
    }
  });
  return result;
}

export function getCalendarColorOption(colorKey?: CalendarColorKey): CalendarColorOption {
  if (colorKey && colorKey in CALENDAR_COLOR_PALETTE) {
    return CALENDAR_COLOR_PALETTE[colorKey];
  }
  return CALENDAR_COLOR_PALETTE.blue;
}
