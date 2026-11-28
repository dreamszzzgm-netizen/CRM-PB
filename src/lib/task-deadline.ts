import { TaskStatus } from '../types';

export type DeadlineUrgencyState = 'none' | 'overdue' | 'approaching' | 'normal';

export interface TaskDeadlineUrgency {
  state: DeadlineUrgencyState;
  badgeText: string | null;
  tooltip: string | null;
  dateStr: string | null;
}

const MS_PER_HOUR = 60 * 60 * 1000;
const APPROACHING_HOURS = 48;

export const formatLocalDateISO = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const extractDeadlineDatePart = (value?: string): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatLocalDateISO(parsed);
};

export const getTaskDeadlineUrgency = (
  deadline?: string,
  status?: TaskStatus,
  now: Date = new Date()
): TaskDeadlineUrgency => {
  const dateStr = extractDeadlineDatePart(deadline);
  if (!deadline || !dateStr) {
    return { state: 'none', badgeText: null, tooltip: null, dateStr: null };
  }

  const isClosed = status === 'done' || status === 'cancelled';
  if (isClosed) {
    return { state: 'normal', badgeText: null, tooltip: null, dateStr };
  }

  const todayStr = formatLocalDateISO(now);
  const hasExplicitTime = /T\d{2}:\d{2}/.test(deadline);

  if (hasExplicitTime) {
    const target = new Date(deadline);
    if (!Number.isNaN(target.getTime())) {
      const diffMs = target.getTime() - now.getTime();
      if (diffMs < 0) {
        // If explicit timestamp is earlier today but calendar day is today, still check exact diff
        const overdueHours = Math.max(1, Math.floor(Math.abs(diffMs) / MS_PER_HOUR));
        const overdueLabel =
          overdueHours >= 24
            ? `Просрочено на ${Math.floor(overdueHours / 24)} дн.`
            : `Просрочено на ${overdueHours} ч`;
        return {
          state: 'overdue',
          badgeText: 'Просрочено',
          tooltip: overdueLabel,
          dateStr,
        };
      }

      const hoursLeft = Math.ceil(diffMs / MS_PER_HOUR);
      if (hoursLeft <= APPROACHING_HOURS) {
        return {
          state: 'approaching',
          badgeText: hoursLeft <= 24 ? `${hoursLeft} ч` : '≤ 48 ч',
          tooltip: `Срок истекает через ${hoursLeft} ч`,
          dateStr,
        };
      }

      return { state: 'normal', badgeText: null, tooltip: null, dateStr };
    }
  }

  // Date-only deadline (YYYY-MM-DD)
  if (dateStr < todayStr) {
    return {
      state: 'overdue',
      badgeText: 'Просрочено',
      tooltip: 'Срок выполнения задачи истёк',
      dateStr,
    };
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const startOfDeadlineDay = new Date(y, m - 1, d, 0, 0, 0, 0);
  const hoursUntilDayStart = (startOfDeadlineDay.getTime() - now.getTime()) / MS_PER_HOUR;

  if (hoursUntilDayStart <= APPROACHING_HOURS) {
    const badgeText = dateStr === todayStr ? 'Сегодня' : '≤ 48 ч';
    const tooltip =
      dateStr === todayStr
        ? 'Срок выполнения истекает сегодня'
        : 'До наступления срока осталось не более 48 часов';
    return {
      state: 'approaching',
      badgeText,
      tooltip,
      dateStr,
    };
  }

  return { state: 'normal', badgeText: null, tooltip: null, dateStr };
};
