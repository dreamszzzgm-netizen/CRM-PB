import type {
  ExpertiseType,
  ExpertOrgEmployee,
  ExpertOrgEmployeeCategory,
} from '../types';

export interface EpbWorkTypeOption {
  code: ExpertiseType;
  label: string;
  description: string;
}

export const EPB_LICENSE_WORK_TYPES: EpbWorkTypeOption[] = [
  {
    code: 'ТУ',
    label: 'Технические устройства (ТУ)',
    description: 'ЭПБ технических устройств, применяемых на ОПО',
  },
  {
    code: 'ЗС',
    label: 'Здания и сооружения (ЗС)',
    description: 'ЭПБ зданий и сооружений на ОПО',
  },
  {
    code: 'ТП',
    label: 'Техническое перевооружение (ТП)',
    description: 'ЭПБ документации на техническое перевооружение ОПО',
  },
  {
    code: 'ДК',
    label: 'Консервация (ДК)',
    description: 'ЭПБ документации на консервацию ОПО',
  },
  {
    code: 'ДЛ',
    label: 'Ликвидация (ДЛ)',
    description: 'ЭПБ документации на ликвидацию ОПО',
  },
];

export interface NdtMethodOption {
  code: string;
  label: string;
}

export const NDT_METHOD_OPTIONS: NdtMethodOption[] = [
  { code: 'ВИК', label: 'Визуальный и измерительный (ВИК)' },
  { code: 'УЗК', label: 'Ультразвуковой (УЗК / УК)' },
  { code: 'РК', label: 'Радиационный (РК)' },
  { code: 'ПВК', label: 'Проникающими веществами / капиллярный (ПВК)' },
  { code: 'МК', label: 'Магнитный (МК)' },
  { code: 'ПВТ', label: 'Течеискание (ПВТ)' },
  { code: 'ВК', label: 'Вихретоковый (ВК)' },
  { code: 'ТК', label: 'Тепловой (ТК)' },
  { code: 'ВД', label: 'Вибродиагностический (ВД)' },
  { code: 'АЭ', label: 'Акустико-эмиссионный (АЭ)' },
  { code: 'ЭК', label: 'Электрический (ЭК)' },
  { code: 'ОК', label: 'Оптический (ОК)' },
];

export type AccreditationExpiryState =
  | 'unlimited'
  | 'valid'
  | 'expiring'
  | 'expired'
  | 'unconfigured';

export interface AccreditationExpiryInfo {
  state: AccreditationExpiryState;
  label: string;
  daysLeft?: number;
}

export const EXPIRING_WARNING_DAYS = 60;

export function getAccreditationExpiryInfo(
  validUntil?: string,
  options?: { isUnlimited?: boolean; referenceDate?: Date }
): AccreditationExpiryInfo {
  if (options?.isUnlimited) {
    return {
      state: 'unlimited',
      label: 'Бессрочно',
    };
  }

  const trimmed = (validUntil || '').trim();
  if (!trimmed) {
    return {
      state: 'unconfigured',
      label: 'Срок не указан',
    };
  }

  const parsed = new Date(`${trimmed.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return {
      state: 'unconfigured',
      label: 'Некорректная дата',
    };
  }

  const ref = options?.referenceDate ? new Date(options.referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);

  const diffMs = parsed.getTime() - ref.getTime();
  const daysLeft = Math.round(diffMs / 86_400_000);

  if (daysLeft < 0) {
    return {
      state: 'expired',
      label: `Истекла (${Math.abs(daysLeft)} дн. назад)`,
      daysLeft,
    };
  }

  if (daysLeft <= EXPIRING_WARNING_DAYS) {
    return {
      state: 'expiring',
      label: daysLeft === 0 ? 'Истекает сегодня' : `Истекает через ${daysLeft} дн.`,
      daysLeft,
    };
  }

  return {
    state: 'valid',
    label: `Действует (осталось ${daysLeft} дн.)`,
    daysLeft,
  };
}

export function filterExpertOrgEmployees(
  employees: ExpertOrgEmployee[],
  query: string,
  categoryFilter: 'all' | ExpertOrgEmployeeCategory = 'all',
  onlyActive = false
): ExpertOrgEmployee[] {
  const q = query.trim().toLowerCase();
  return employees.filter((emp) => {
    if (onlyActive && !emp.isActive) return false;
    if (categoryFilter !== 'all' && emp.category !== categoryFilter) return false;
    if (!q) return true;
    const haystack = [
      emp.fullName,
      emp.position,
      emp.attestationNumber || '',
      emp.attestationArea || '',
      emp.expertCategory || '',
      emp.email || '',
      emp.phone || '',
      (emp.ndtMethods || []).join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatRuDate(iso?: string): string {
  const clean = (iso || '').trim();
  if (!clean) return '—';
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  return clean;
}
