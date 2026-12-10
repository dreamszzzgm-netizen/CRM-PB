import type React from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ExpertiseUnifiedStatusFilter,
  ExpertiseUnifiedStatusTone,
} from './expertise-unified';

export interface StatusTokenMeta {
  label: string;
  shortLabel: string;
  badgeClass: string;
  dotClass: string;
  tileActiveClass: string;
  hint: string;
  Icon: React.ComponentType<{ className?: string }>;
}

/**
 * Единые токены статусов для бейджей, KPI-плиток и фильтров.
 * Янтарный — на оформлении, синий — оформлено, зелёный — в реестре РТН,
 * красный — просрочено / исключено, серый — отклонено.
 */
export const EXPERTISE_STATUS_TOKENS: Record<ExpertiseUnifiedStatusTone, StatusTokenMeta> = {
  in_progress: {
    label: 'На оформлении',
    shortLabel: 'На оформлении',
    badgeClass:
      'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/25',
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    tileActiveClass:
      'border-amber-500 ring-1 ring-amber-500 bg-amber-50/40 dark:bg-amber-500/10 dark:border-amber-400 dark:ring-amber-400',
    hint: 'Экспертиза в работе или на оформлении',
    Icon: Clock,
  },
  approved: {
    label: 'Оформлено',
    shortLabel: 'Оформлено',
    badgeClass:
      'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/25',
    dotClass: 'bg-blue-600 dark:bg-blue-400',
    tileActiveClass:
      'border-blue-600 ring-1 ring-blue-600 bg-blue-50/40 dark:bg-blue-500/10 dark:border-blue-400 dark:ring-blue-400',
    hint: 'Заключение оформлено и подписано',
    Icon: CheckCircle2,
  },
  registered: {
    label: 'В реестре РТН',
    shortLabel: 'В реестре',
    badgeClass:
      'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    tileActiveClass:
      'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40 dark:bg-emerald-500/10 dark:border-emerald-400 dark:ring-emerald-400',
    hint: 'Зарегистрировано в реестре Ростехнадзора',
    Icon: ShieldCheck,
  },
  registry: {
    label: 'В реестре РТН',
    shortLabel: 'В реестре',
    badgeClass:
      'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/25',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    tileActiveClass:
      'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40 dark:bg-emerald-500/10 dark:border-emerald-400 dark:ring-emerald-400',
    hint: 'Действующая запись из выписки реестра ЗЭПБ',
    Icon: ShieldCheck,
  },
  expired: {
    label: 'Просрочено',
    shortLabel: 'Просрочено',
    badgeClass:
      'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/25',
    dotClass: 'bg-red-600 dark:bg-red-400',
    tileActiveClass:
      'border-red-600 ring-1 ring-red-600 bg-red-50/40 dark:bg-red-500/10 dark:border-red-400 dark:ring-red-400',
    hint: 'Истёк срок действия заключения или требуется продление',
    Icon: AlertTriangle,
  },
  excluded: {
    label: 'Исключено',
    shortLabel: 'Исключено',
    badgeClass:
      'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/25',
    dotClass: 'bg-red-600 dark:bg-red-400',
    tileActiveClass:
      'border-red-600 ring-1 ring-red-600 bg-red-50/40 dark:bg-red-500/10 dark:border-red-400 dark:ring-red-400',
    hint: 'Запись исключена из реестра ЗЭПБ',
    Icon: Ban,
  },
  rejected: {
    label: 'Отклонено',
    shortLabel: 'Отклонено',
    badgeClass:
      'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20 dark:bg-slate-500/15 dark:text-slate-300 dark:ring-slate-500/25',
    dotClass: 'bg-slate-500 dark:bg-slate-400',
    tileActiveClass:
      'border-slate-600 ring-1 ring-slate-600 bg-slate-100/70 dark:bg-slate-800 dark:border-slate-400 dark:ring-slate-400',
    hint: 'Отклонено или есть замечания',
    Icon: XCircle,
  },
};

export interface KpiStatusTileDef {
  id: ExpertiseUnifiedStatusFilter;
  label: string;
  dotClass: string;
  activeClass: string;
}

export const PRIMARY_STATUS_TILES: ReadonlyArray<KpiStatusTileDef> = [
  {
    id: 'all',
    label: 'Всего',
    dotClass: 'bg-blue-600 dark:bg-sky-400',
    activeClass:
      'border-blue-600 ring-1 ring-blue-600 dark:border-sky-400 dark:ring-sky-400',
  },
  {
    id: 'in_progress',
    label: 'На оформлении',
    dotClass: EXPERTISE_STATUS_TOKENS.in_progress.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.in_progress.tileActiveClass,
  },
  {
    id: 'approved',
    label: 'Оформлено',
    dotClass: EXPERTISE_STATUS_TOKENS.approved.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.approved.tileActiveClass,
  },
  {
    id: 'registered',
    label: 'В реестре',
    dotClass: EXPERTISE_STATUS_TOKENS.registered.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.registered.tileActiveClass,
  },
  {
    id: 'expired',
    label: 'Просрочено',
    dotClass: EXPERTISE_STATUS_TOKENS.expired.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.expired.tileActiveClass,
  },
];

export const SECONDARY_STATUS_FILTERS: ReadonlyArray<KpiStatusTileDef> = [
  {
    id: 'rejected',
    label: 'Отклонено',
    dotClass: EXPERTISE_STATUS_TOKENS.rejected.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.rejected.tileActiveClass,
  },
  {
    id: 'excluded',
    label: 'Исключено',
    dotClass: EXPERTISE_STATUS_TOKENS.excluded.dotClass,
    activeClass: EXPERTISE_STATUS_TOKENS.excluded.tileActiveClass,
  },
];
