import type {
  Expertise,
  ExpertiseStatusVerdict,
  ExpertiseType,
} from '../types';

export interface ExpertiseDraft {
  organizationId: string;
  name: string;
  type: ExpertiseType | '';
  date: string;
  /** Дата окончания срока действия, выбирается календарём. */
  endDate: string;
  expertName: string;
  status: ExpertiseStatusVerdict;
  hazardObjectId?: string;
  conclusionNumber?: string;
  objectPurpose?: string;
}

export interface ExpertiseDraftValidation {
  ok: boolean;
  errors: string[];
}

export type ExpertisePayload = Partial<Expertise> & {
  organizationId: string;
  name: string;
};

export const EXPERTISE_TYPE_OPTIONS: Array<{
  value: ExpertiseType;
  label: string;
}> = [
  { value: 'ТУ', label: 'ТУ (Технические устройства)' },
  { value: 'ЗС', label: 'ЗС (Здания и сооружения)' },
  { value: 'ТП', label: 'ТП (Документация на техническое перевооружение)' },
  { value: 'ДК', label: 'ДК (Документация на консервацию)' },
  { value: 'ДЛ', label: 'ДЛ (Документация на ликвидацию)' },
];

/**
 * Типы, которые встречались в сохранённых данных до сужения справочника.
 * Оставляем их читаемыми: значения не переписываются автоматически.
 */
const LEGACY_EXPERTISE_TYPE_LABELS: Record<string, string> = {
  ПМЛА: 'ПМЛА (устаревший тип)',
  Декларация: 'Декларация ПБ (устаревший тип)',
  Здания: 'Здания (устаревший тип)',
  'Технические устройства': 'Технические устройства (устаревший тип)',
  Прочее: 'Прочее (устаревший тип)',
};

const EXPERTISE_TYPE_LABEL_BY_VALUE = new Map<string, string>(
  EXPERTISE_TYPE_OPTIONS.map((option) => [option.value, option.label])
);

export function isKnownExpertiseType(value?: string): boolean {
  return Boolean(value) && EXPERTISE_TYPE_LABEL_BY_VALUE.has(value as string);
}

/** Подпись типа объекта для интерфейса и экспорта. Неизвестное значение не подменяется. */
export function getExpertiseTypeLabel(value?: string): string {
  const normalized = (value || '').trim();
  if (!normalized) return '—';
  return (
    EXPERTISE_TYPE_LABEL_BY_VALUE.get(normalized) ||
    LEGACY_EXPERTISE_TYPE_LABELS[normalized] ||
    normalized
  );
}

export const EXPERTISE_STATUS_OPTIONS: Array<{
  value: ExpertiseStatusVerdict;
  label: string;
}> = [
  { value: 'in_progress', label: 'На оформлении' },
  { value: 'approved', label: 'Оформлено' },
  { value: 'registered', label: 'В реестре РТН' },
  { value: 'expired', label: 'Истёк срок' },
  { value: 'rejected', label: 'Отклонено' },
];

export const EXPERTISE_VERDICT_OPTIONS: string[] = [
  'Соответствует требованиям промышленной безопасности',
  'Не в полной мере соответствует требованиям промышленной безопасности',
  'Не соответствует требованиям промышленной безопасности',
];

const parseIsoDate = (date: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== date) return null;
  return parsed;
};

const addYearsUtc = (date: Date, years: number): Date => {
  const targetYear = date.getUTCFullYear() + years;
  const targetMonth = date.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const result = new Date(date.getTime());
  result.setUTCFullYear(
    targetYear,
    targetMonth,
    Math.min(date.getUTCDate(), lastDay)
  );
  return result;
};

/** Предельный срок действия заключения ЭПБ — 5 лет. */
export const MAX_EXPERTISE_TERM_YEARS = 5;

/** Срок действия отсчитывается календарными годами от даты заключения. */
export const calculateExpertiseEndDate = (
  date: string,
  term: number
): string | null => {
  const parsed = parseIsoDate(date);
  if (!parsed) return null;
  if (!Number.isInteger(term) || term < 1 || term > MAX_EXPERTISE_TERM_YEARS) {
    return null;
  }

  return addYearsUtc(parsed, term).toISOString().slice(0, 10);
};

/** Подсказка для календаря: дата окончания через максимальный срок. */
export const defaultExpertiseEndDate = (date: string): string =>
  calculateExpertiseEndDate(date, MAX_EXPERTISE_TERM_YEARS) || '';

/**
 * Срок в годах, вычисленный по двум датам: полные годы с округлением вверх.
 * Нужен только для совместимости модели — источник истины это `endDate`.
 */
export const deriveTermYears = (
  date: string,
  endDate: string
): number | null => {
  const from = parseIsoDate(date);
  const to = parseIsoDate(endDate);
  if (!from || !to) return null;
  if (to.getTime() <= from.getTime()) return null;

  let fullYears = to.getUTCFullYear() - from.getUTCFullYear();
  if (addYearsUtc(from, fullYears).getTime() > to.getTime()) {
    fullYears -= 1;
  }
  const anniversary = addYearsUtc(from, fullYears);
  const hasRemainder = anniversary.getTime() !== to.getTime();

  return Math.max(1, hasRemainder ? fullYears + 1 : fullYears);
};

export const validateExpertiseDraft = (
  draft: ExpertiseDraft,
  fallbackExpertName = ''
): ExpertiseDraftValidation => {
  const errors: string[] = [];

  if (!draft.organizationId) errors.push('Выберите организацию');
  if (!draft.name.trim()) errors.push('Укажите наименование экспертизы');
  if (!draft.type) errors.push('Выберите тип экспертизы');

  const startDate = parseIsoDate(draft.date);
  const endDate = parseIsoDate(draft.endDate);
  if (!startDate) {
    errors.push('Укажите корректную дату заключения');
  }
  if (!endDate) {
    errors.push('Укажите дату окончания срока действия');
  }
  if (startDate && endDate) {
    if (endDate.getTime() <= startDate.getTime()) {
      errors.push('Дата окончания должна быть позже даты заключения');
    } else {
      const maxEndDate = addYearsUtc(startDate, MAX_EXPERTISE_TERM_YEARS)
        .toISOString()
        .slice(0, 10);
      if (draft.endDate > maxEndDate) {
        errors.push(
          `Срок действия не может превышать ${MAX_EXPERTISE_TERM_YEARS} лет`
        );
      }
    }
  }

  if (!draft.expertName.trim() && !fallbackExpertName.trim()) {
    errors.push('Укажите эксперта');
  }

  return { ok: errors.length === 0, errors };
};

/**
 * Готовит данные для saveExpertise(). Регистрационные номера и даты не
 * генерируются: пользователь вводит их отдельно, если они известны.
 * `term` вычисляется из дат — в модели он обязателен, но источник истины это
 * выбранная календарём дата окончания.
 */
export const buildExpertisePayload = (
  draft: ExpertiseDraft,
  fallbackExpertName = ''
): ExpertisePayload | null => {
  const validation = validateExpertiseDraft(draft, fallbackExpertName);
  if (!validation.ok) return null;

  const term = deriveTermYears(draft.date, draft.endDate);
  if (!term) return null;

  return {
    organizationId: draft.organizationId,
    hazardObjectId: draft.hazardObjectId || undefined,
    name: draft.name.trim(),
    type: draft.type as ExpertiseType,
    date: draft.date,
    term,
    endDate: draft.endDate,
    expertName: draft.expertName.trim() || fallbackExpertName.trim(),
    status: draft.status,
    conclusionNumber: draft.conclusionNumber?.trim() || undefined,
    objectPurpose: draft.objectPurpose?.trim() || undefined,
  };
};
