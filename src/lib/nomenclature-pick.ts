import type { ExpertiseType, NomenclatureItem } from '../types';

const KNOWN_EXPERTISE_TYPES = new Set<string>(['ТУ', 'ЗС', 'ТП', 'ДК', 'ДЛ']);

/**
 * Подбирает позицию номенклатуры для выдачи номера заключения:
 * если тип экспертизы не выбран — возвращает undefined;
 * иначе сначала активная позиция ЭПБ с типом объекта в docType, затем любая
 * активная позиция ЭПБ, затем первая активная позиция.
 */
export const pickNomenclatureForExpertise = (
  items: NomenclatureItem[],
  type?: ExpertiseType | ''
): NomenclatureItem | undefined => {
  const normalizedType = (type || '').trim().toUpperCase();
  if (!normalizedType) return undefined;

  const active = items.filter((item) => item.status === 'active');
  const expertiseItems = active.filter(
    (item) => item.taskType === 'expertiza_pb'
  );
  const typeMark = `(${normalizedType})`;

  return (
    expertiseItems.find((item) =>
      item.docType.trim().toUpperCase().endsWith(typeMark)
    ) ||
    expertiseItems[0] ||
    active[0]
  );
};

/**
 * Извлекает код типа экспертизы (ЗС, ТУ, ТП, ДК, ДЛ) из docType позиции номенклатуры,
 * например из «Заключение ЭПБ (ЗС)».
 */
export const extractExpertiseTypeFromDocType = (
  docType?: string
): ExpertiseType | null => {
  const match = (docType || '').trim().toUpperCase().match(/\(([^)]+)\)\s*$/);
  if (!match) return null;
  const code = match[1].trim();
  return KNOWN_EXPERTISE_TYPES.has(code) ? (code as ExpertiseType) : null;
};

/**
 * Определяет месяц (2 цифры) и год (4 цифры) регистрации по дате регистрации/заключения.
 * Приоритет: regDate -> date -> текущая дата.
 */
export const extractMonthYearForConclusionNumber = (
  regDate?: string,
  date?: string,
  now: Date = new Date()
): { month: string; year: number } => {
  const candidates = [regDate, date];
  for (const raw of candidates) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;

    // ISO YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-\d{2}/);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const monthNum = Number(isoMatch[2]);
      if (year >= 1900 && year <= 9999 && monthNum >= 1 && monthNum <= 12) {
        return { month: String(monthNum).padStart(2, '0'), year };
      }
    }

    // DD.MM.YYYY
    const ruMatch = trimmed.match(/^\d{2}\.(\d{2})\.(\d{4})$/);
    if (ruMatch) {
      const monthNum = Number(ruMatch[1]);
      const year = Number(ruMatch[2]);
      if (year >= 1900 && year <= 9999 && monthNum >= 1 && monthNum <= 12) {
        return { month: String(monthNum).padStart(2, '0'), year };
      }
    }
  }

  return {
    month: String(now.getMonth() + 1).padStart(2, '0'),
    year: now.getFullYear(),
  };
};

/**
 * Форматирует номер заключения ЭПБ по правилу:
 * <Порядковый номер>/<ММ>-<Тип экспертизы>-<ГГГГ>, например 1/01-ЗС-2026.
 */
export const formatExpertiseConclusionNumber = (
  sequence: number,
  type: ExpertiseType | string,
  month: string,
  year: number
): string => {
  const safeSeq = Math.max(1, Math.floor(sequence));
  const safeMonth = month.trim().padStart(2, '0');
  const safeType = type.trim().toUpperCase();
  return `${safeSeq}/${safeMonth}-${safeType}-${year}`;
};

export interface ComputeConclusionNumberParams {
  expertiseType?: ExpertiseType | '';
  regDate?: string;
  date?: string;
  nomenclatureItems: NomenclatureItem[];
  selectedNomenclatureId?: string;
  existingNumbers?: Iterable<string>;
  now?: Date;
}

export interface ComputedConclusionNumber {
  number: string;
  sequence: number;
  month: string;
  year: number;
  nomenclatureItem?: NomenclatureItem;
}

const EPB_NUMBER_PATTERN = /^(\d+)\/\d{2}-[А-ЯA-Z0-9]+-(\d{4})$/i;

export const extractMaxEpbSequenceForYear = (
  numbers: Iterable<string>,
  year: number
): number => {
  let maxSeq = 0;
  for (const raw of numbers) {
    const match = (raw || '').trim().match(EPB_NUMBER_PATTERN);
    if (!match) continue;
    const seq = Number(match[1]);
    const numYear = Number(match[2]);
    if (numYear === year && Number.isFinite(seq) && seq > maxSeq) {
      maxSeq = seq;
    }
  }
  return maxSeq;
};

/**
 * Вычисляет следующий номер заключения ЭПБ без изменения состояния хранилища.
 * Правила:
 * 1) Пока не выбран тип экспертизы — номер НЕ присваивается (возвращается null).
 * 2) Нумерация сквозная для всех типов ЭПБ (1/12-ТУ-2026, 2/12-ЗС-2026, 3/12-ТП-2026...).
 */
export const computeNextExpertiseConclusionNumber = (
  params: ComputeConclusionNumberParams
): ComputedConclusionNumber | null => {
  const normalizedType = (params.expertiseType || '').trim().toUpperCase();
  if (!normalizedType) {
    return null;
  }

  const activeItems = params.nomenclatureItems.filter(
    (item) => item.status === 'active'
  );
  const selectedItem = params.selectedNomenclatureId
    ? activeItems.find((item) => item.id === params.selectedNomenclatureId)
    : undefined;
  const targetItem =
    selectedItem ||
    pickNomenclatureForExpertise(activeItems, normalizedType as ExpertiseType);

  const { month, year } = extractMonthYearForConclusionNumber(
    params.regDate,
    params.date,
    params.now
  );

  const usedNumbers = new Set<string>();
  if (params.existingNumbers) {
    for (const num of params.existingNumbers) {
      const normalized = (num || '').trim().toUpperCase();
      if (normalized) usedNumbers.add(normalized);
    }
  }

  const maxExistingSeqInYear = extractMaxEpbSequenceForYear(usedNumbers, year);
  const epbItems = activeItems.filter((item) => item.taskType === 'expertiza_pb');
  const sharedEpbSeq =
    epbItems.length > 0
      ? Math.max(...epbItems.map((item) => Math.max(1, item.nextSequence || 1)))
      : 1;

  const baseSeq =
    targetItem && targetItem.taskType !== 'expertiza_pb'
      ? Math.max(1, targetItem.nextSequence || 1, maxExistingSeqInYear + 1)
      : Math.max(1, sharedEpbSeq, maxExistingSeqInYear + 1);

  let seq = baseSeq;
  let candidate = '';
  for (let guard = 0; guard < 10000; guard++) {
    candidate = formatExpertiseConclusionNumber(
      seq,
      normalizedType,
      month,
      year
    );
    if (!usedNumbers.has(candidate.toUpperCase())) {
      break;
    }
    seq += 1;
  }

  return {
    number: candidate,
    sequence: seq,
    month,
    year,
    nomenclatureItem: targetItem,
  };
};
