import type {
  Expertise,
  ExpertiseStatusVerdict,
  ExpertiseType,
} from '../types';

export interface ExpertiseDraft {
  organizationId: string;
  name: string;
  type: ExpertiseType;
  date: string;
  term: number;
  expertName: string;
  status: ExpertiseStatusVerdict;
  hazardObjectId?: string;
  conclusionNumber?: string;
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
  { value: 'ПМЛА', label: 'План ПМЛА' },
  { value: 'Декларация', label: 'Декларация ПБ' },
  { value: 'Здания', label: 'Здания' },
  { value: 'Технические устройства', label: 'Технические устройства' },
  { value: 'Прочее', label: 'Прочее' },
];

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

const parseIsoDate = (date: string): Date | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  if (parsed.toISOString().slice(0, 10) !== date) return null;
  return parsed;
};

/** Срок действия отсчитывается календарными годами от даты заключения. */
export const calculateExpertiseEndDate = (
  date: string,
  term: number
): string | null => {
  const parsed = parseIsoDate(date);
  if (!parsed) return null;
  if (!Number.isInteger(term) || term < 1 || term > 5) return null;

  const targetYear = parsed.getUTCFullYear() + term;
  const targetMonth = parsed.getUTCMonth();
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  parsed.setUTCFullYear(
    targetYear,
    targetMonth,
    Math.min(parsed.getUTCDate(), lastDay)
  );
  return parsed.toISOString().slice(0, 10);
};

export const validateExpertiseDraft = (
  draft: ExpertiseDraft,
  fallbackExpertName = ''
): ExpertiseDraftValidation => {
  const errors: string[] = [];

  if (!draft.organizationId) errors.push('Выберите организацию');
  if (!draft.name.trim()) errors.push('Укажите наименование экспертизы');
  if (!parseIsoDate(draft.date)) {
    errors.push('Укажите корректную дату заключения');
  }
  if (!Number.isInteger(draft.term) || draft.term < 1 || draft.term > 5) {
    errors.push('Срок должен быть от 1 до 5 лет');
  }
  if (!draft.expertName.trim() && !fallbackExpertName.trim()) {
    errors.push('Укажите эксперта');
  }

  return { ok: errors.length === 0, errors };
};

/**
 * Готовит данные для saveExpertise(). Регистрационные номера и даты не
 * генерируются: пользователь вводит их отдельно, если они известны.
 */
export const buildExpertisePayload = (
  draft: ExpertiseDraft,
  fallbackExpertName = ''
): ExpertisePayload | null => {
  const validation = validateExpertiseDraft(draft, fallbackExpertName);
  if (!validation.ok) return null;

  const endDate = calculateExpertiseEndDate(draft.date, draft.term);
  if (!endDate) return null;

  return {
    organizationId: draft.organizationId,
    hazardObjectId: draft.hazardObjectId || undefined,
    name: draft.name.trim(),
    type: draft.type,
    date: draft.date,
    term: draft.term,
    endDate,
    expertName: draft.expertName.trim() || fallbackExpertName.trim(),
    status: draft.status,
    conclusionNumber: draft.conclusionNumber?.trim() || undefined,
  };
};
