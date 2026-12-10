import {
  Expertise,
  HazardObject,
  OpoBuildingStructure,
  OpoTechnicalDevice,
  TechnicalDeviceNumberType,
  ZepbRegistryRecord,
} from '../types';
import { EXPIRING_SOON_DAYS } from './org-kpi';
import { ZEPB_SENTINEL_UNLIMITED_DATE } from './zepb-import';

export const TECHNICAL_DEVICE_NUMBER_LABELS: Record<TechnicalDeviceNumberType, string> = {
  factory: 'Зав. №',
  inventory: 'Инвентарный номер',
};

export const TECHNICAL_DEVICE_NUMBER_SHORT_LABELS: Record<TechnicalDeviceNumberType, string> = {
  factory: 'Зав. №',
  inventory: 'Инв. №',
};

export function upsertTechnicalDevice(
  devices: OpoTechnicalDevice[],
  input: Omit<OpoTechnicalDevice, 'id'> & { id?: string }
): OpoTechnicalDevice[] {
  const normalized: OpoTechnicalDevice = {
    id: input.id || `tu-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    brandModel: input.brandModel?.trim() || undefined,
    numberType: input.numberType === 'inventory' ? 'inventory' : 'factory',
    numberValue: input.numberValue?.trim() || undefined,
    regNumber: input.regNumber?.trim() || undefined,
    characteristics: input.characteristics?.trim() || undefined,
    manufactureYear: input.manufactureYear?.trim() || undefined,
    commissioningYear: input.commissioningYear?.trim() || undefined,
  };

  if (input.id && devices.some((d) => d.id === input.id)) {
    return devices.map((d) => (d.id === input.id ? normalized : d));
  }
  return [normalized, ...devices];
}

export function setTechnicalDeviceNumberType(
  devices: OpoTechnicalDevice[],
  deviceId: string,
  numberType: TechnicalDeviceNumberType
): OpoTechnicalDevice[] {
  return devices.map((d) => (d.id === deviceId ? { ...d, numberType } : d));
}

export function removeTechnicalDevice(
  devices: OpoTechnicalDevice[],
  deviceId: string
): OpoTechnicalDevice[] {
  return devices.filter((d) => d.id !== deviceId);
}

export function upsertBuildingStructure(
  buildings: OpoBuildingStructure[],
  input: Omit<OpoBuildingStructure, 'id'> & { id?: string }
): OpoBuildingStructure[] {
  const normalized: OpoBuildingStructure = {
    id: input.id || `zs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    area: input.area?.trim() || undefined,
    width: input.width?.trim() || undefined,
    length: input.length?.trim() || undefined,
    height: input.height?.trim() || undefined,
    constructionYear: input.constructionYear?.trim() || undefined,
    commissioningYear: input.commissioningYear?.trim() || undefined,
    cadastralNumber: input.cadastralNumber?.trim() || undefined,
  };

  if (input.id && buildings.some((b) => b.id === input.id)) {
    return buildings.map((b) => (b.id === input.id ? normalized : b));
  }
  return [normalized, ...buildings];
}

export function removeBuildingStructure(
  buildings: OpoBuildingStructure[],
  buildingId: string
): OpoBuildingStructure[] {
  return buildings.filter((b) => b.id !== buildingId);
}

export type OpoRtnStatusTone = 'green' | 'yellow' | 'red' | 'none';

export interface OpoRtnStatusResult {
  tone: OpoRtnStatusTone;
  label: string;
  detail: string;
  linkedExpertisesCount: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseLocalMidnightMs(value: string): number {
  if (ISO_DATE_RE.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).getTime();
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return Number.NaN;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function formatDateRu(value: string): string {
  if (value === ZEPB_SENTINEL_UNLIMITED_DATE) return 'Бессрочно';
  if (ISO_DATE_RE.test(value)) {
    const [year, month, day] = value.split('-');
    return `${day}.${month}.${year}`;
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('ru-RU');
}

export function getOpoRtnStatus(params: {
  opo: HazardObject;
  expertises: Expertise[];
  zepbRegistry?: ZepbRegistryRecord[];
  now?: Date;
  expiringSoonDays?: number;
}): OpoRtnStatusResult {
  const { opo, expertises, zepbRegistry = [] } = params;
  const now = params.now ?? new Date();
  const expiringSoonDays = params.expiringSoonDays ?? EXPIRING_SOON_DAYS;
  const todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  const linkedExps = expertises.filter((exp) => exp.hazardObjectId === opo.id);
  const linkedExpIds = new Set(linkedExps.map((e) => e.id));

  const regNorm = (opo.regNumber || '').trim().toUpperCase();
  const linkedZepb = zepbRegistry.filter(
    (z) =>
      (z.linkedExpertiseId && linkedExpIds.has(z.linkedExpertiseId)) ||
      (regNorm.length >= 6 &&
        `${z.expertiseObject} ${z.zepbName}`.toUpperCase().includes(regNorm))
  );

  if (linkedExps.length === 0 && linkedZepb.length === 0) {
    return {
      tone: 'none',
      label: 'Проверка РТН: нет ЭПБ',
      detail: 'Экспертизы по объекту не привязаны',
      linkedExpertisesCount: 0,
    };
  }

  let hasExpired = false;
  let hasExpiringSoon = false;
  let nearestExpiringDays = Number.POSITIVE_INFINITY;
  let nearestValidDate = null as { raw: string; ms: number } | null;
  let latestExpiredDate = null as { raw: string; ms: number } | null;
  let hasUnlimited = false;
  let hasRegistered = false;

  const inspectDeadline = (endDate?: string, explicitExpired?: boolean, registered?: boolean) => {
    if (registered) hasRegistered = true;
    if (explicitExpired) {
      hasExpired = true;
    }
    if (!endDate) return;

    if (endDate === ZEPB_SENTINEL_UNLIMITED_DATE) {
      hasUnlimited = true;
      return;
    }

    const endMs = parseLocalMidnightMs(endDate);
    if (Number.isNaN(endMs)) return;

    const diffDays = Math.ceil((endMs - todayMs) / DAY_MS);
    if (diffDays < 0) {
      hasExpired = true;
      if (!latestExpiredDate || endMs > latestExpiredDate.ms) {
        latestExpiredDate = { raw: endDate, ms: endMs };
      }
    } else if (diffDays <= expiringSoonDays) {
      hasExpiringSoon = true;
      if (diffDays < nearestExpiringDays) {
        nearestExpiringDays = diffDays;
      }
      if (!nearestValidDate || endMs < nearestValidDate.ms) {
        nearestValidDate = { raw: endDate, ms: endMs };
      }
    } else {
      if (!nearestValidDate || endMs < nearestValidDate.ms) {
        nearestValidDate = { raw: endDate, ms: endMs };
      }
    }
  };

  for (const exp of linkedExps) {
    inspectDeadline(
      exp.endDate,
      exp.status === 'expired',
      exp.status === 'registered'
    );
  }

  for (const z of linkedZepb) {
    inspectDeadline(z.termUntil, false, Boolean(z.regNumber));
  }

  const totalCount = linkedExps.length > 0 ? linkedExps.length : linkedZepb.length;

  if (hasExpired) {
    return {
      tone: 'red',
      label: 'Проверка РТН: срок ЭПБ истёк',
      detail: latestExpiredDate
        ? `Истекла ${formatDateRu(latestExpiredDate.raw)}`
        : 'Требуется продление ЭПБ',
      linkedExpertisesCount: totalCount,
    };
  }

  if (hasExpiringSoon) {
    const daysText =
      nearestExpiringDays === 0 ? 'истекает сегодня' : `истекает через ${nearestExpiringDays} дн.`;
    return {
      tone: 'yellow',
      label: `Проверка РТН: ${daysText}`,
      detail: nearestValidDate ? `Срок до ${formatDateRu(nearestValidDate.raw)}` : 'Требует внимания',
      linkedExpertisesCount: totalCount,
    };
  }

  return {
    tone: 'green',
    label: hasRegistered ? 'Проверка РТН: действует' : 'Проверка РТН: ЭПБ в сроке',
    detail: hasUnlimited
      ? 'Срок действия: Бессрочно'
      : nearestValidDate
      ? `Действует до ${formatDateRu(nearestValidDate.raw)}`
      : `Привязано ЭПБ: ${totalCount}`,
    linkedExpertisesCount: totalCount,
  };
}
