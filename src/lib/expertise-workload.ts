import type { ExpertiseType } from '../types';
import type { ExpertiseUnifiedRow, ExpertiseUnifiedSourceFilter } from './expertise-unified';

export const MONTH_SHORT_RU = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
] as const;

export const MONTH_FULL_RU = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const;

export type WorkloadSeriesKey = ExpertiseType | 'Прочие';

export const WORKLOAD_SERIES_META: ReadonlyArray<{
  key: WorkloadSeriesKey;
  label: string;
  shortLabel: string;
  color: string;
}> = [
  { key: 'ТУ', label: 'Технические устройства (ТУ)', shortLabel: 'ТУ', color: '#0358A1' },
  { key: 'ЗС', label: 'Здания и сооружения (ЗС)', shortLabel: 'ЗС', color: '#0EA5E9' },
  { key: 'ТП', label: 'Тех. перевооружение (ТП)', shortLabel: 'ТП', color: '#0E7354' },
  { key: 'ДК', label: 'Консервация (ДК)', shortLabel: 'ДК', color: '#D97706' },
  { key: 'ДЛ', label: 'Ликвидация (ДЛ)', shortLabel: 'ДЛ', color: '#6366F1' },
  { key: 'Прочие', label: 'Прочие / реестр ЗЭПБ', shortLabel: 'Прочие', color: '#64748B' },
];

export interface MonthlyWorkloadPoint {
  monthIndex: number; // 0..11
  monthShort: string;
  monthFull: string;
  label: string;
  fullLabel: string;
  total: number;
  ТУ: number;
  ЗС: number;
  ТП: number;
  ДК: number;
  ДЛ: number;
  Прочие: number;
  sharePercent: number;
}

export interface MonthlyWorkloadSummary {
  total: number;
  activeMonthsCount: number;
  averagePerMonth: number;
  peakMonth: MonthlyWorkloadPoint | null;
  undatedCount: number;
}

export interface MonthlyWorkloadResult {
  points: MonthlyWorkloadPoint[];
  summary: MonthlyWorkloadSummary;
  availableYears: number[];
  selectedYear: number | 'all';
}

export function parseExpertiseDateYearMonth(
  raw?: string | null
): { year: number; month: number } | null {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return null;

  // ISO: YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
  const isoMatch = value.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    if (year >= 1990 && year <= 2100 && month >= 0 && month <= 11) {
      return { year, month };
    }
  }

  // Russian DD.MM.YYYY
  const ruMatch = value.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (ruMatch) {
    const month = Number(ruMatch[2]) - 1;
    const year = Number(ruMatch[3]);
    if (year >= 1990 && year <= 2100 && month >= 0 && month <= 11) {
      return { year, month };
    }
  }

  return null;
}

export function resolveRowConductedDate(row: ExpertiseUnifiedRow): string {
  return (
    row.expertise?.date?.trim() ||
    row.fields.signingDate.trim() ||
    row.fields.regDate.trim() ||
    row.expertise?.createdAt?.trim() ||
    ''
  );
}

export function inferRowWorkloadType(row: ExpertiseUnifiedRow): WorkloadSeriesKey {
  if (row.expertise?.type) {
    return row.expertise.type;
  }
  const regNum = row.fields.regNumber.toUpperCase();
  if (regNum.includes('-ТУ-')) return 'ТУ';
  if (regNum.includes('-ЗС-')) return 'ЗС';
  if (regNum.includes('-ТП-')) return 'ТП';
  if (regNum.includes('-ДК-')) return 'ДК';
  if (regNum.includes('-ДЛ-')) return 'ДЛ';
  return 'Прочие';
}

function matchesWorkloadSource(
  row: ExpertiseUnifiedRow,
  source: ExpertiseUnifiedSourceFilter
): boolean {
  if (source === 'all') return true;
  if (source === 'own') return row.source === 'own' || row.source === 'merged';
  return row.source === 'imported';
}

export function extractAvailableWorkloadYears(
  rows: ExpertiseUnifiedRow[],
  source: ExpertiseUnifiedSourceFilter = 'all'
): number[] {
  const years = new Set<number>();
  for (const row of rows) {
    if (!matchesWorkloadSource(row, source)) continue;
    const ym = parseExpertiseDateYearMonth(resolveRowConductedDate(row));
    if (ym) years.add(ym.year);
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function buildMonthlyExpertiseWorkload(
  rows: ExpertiseUnifiedRow[],
  options?: {
    year?: number | 'all';
    source?: ExpertiseUnifiedSourceFilter;
    fallbackYear?: number;
  }
): MonthlyWorkloadResult {
  const source = options?.source ?? 'all';
  const availableYears = extractAvailableWorkloadYears(rows, source);

  const defaultYear =
    availableYears.length > 0
      ? availableYears[0]
      : options?.fallbackYear ?? new Date().getFullYear();

  const selectedYear: number | 'all' =
    options?.year === 'all'
      ? 'all'
      : typeof options?.year === 'number'
      ? options.year
      : defaultYear;

  const points: MonthlyWorkloadPoint[] = MONTH_SHORT_RU.map((monthShort, monthIndex) => ({
    monthIndex,
    monthShort,
    monthFull: MONTH_FULL_RU[monthIndex],
    label: monthShort,
    fullLabel:
      selectedYear === 'all'
        ? `${MONTH_FULL_RU[monthIndex]} (все годы)`
        : `${MONTH_FULL_RU[monthIndex]} ${selectedYear}`,
    total: 0,
    ТУ: 0,
    ЗС: 0,
    ТП: 0,
    ДК: 0,
    ДЛ: 0,
    Прочие: 0,
    sharePercent: 0,
  }));

  let undatedCount = 0;

  for (const row of rows) {
    if (!matchesWorkloadSource(row, source)) continue;

    const ym = parseExpertiseDateYearMonth(resolveRowConductedDate(row));
    if (!ym) {
      undatedCount += 1;
      continue;
    }

    if (selectedYear !== 'all' && ym.year !== selectedYear) {
      continue;
    }

    const bucket = points[ym.month];
    if (!bucket) continue;

    const typeKey = inferRowWorkloadType(row);
    bucket[typeKey] += 1;
    bucket.total += 1;
  }

  const total = points.reduce((acc, p) => acc + p.total, 0);
  const activeMonthsCount = points.filter((p) => p.total > 0).length;
  const averagePerMonth = Number((total / 12).toFixed(1));

  let peakMonth: MonthlyWorkloadPoint | null = null;
  for (const point of points) {
    point.sharePercent = total > 0 ? Math.round((point.total / total) * 100) : 0;
    if (point.total > 0 && (!peakMonth || point.total > peakMonth.total)) {
      peakMonth = point;
    }
  }

  return {
    points,
    summary: {
      total,
      activeMonthsCount,
      averagePerMonth,
      peakMonth,
      undatedCount,
    },
    availableYears,
    selectedYear,
  };
}
