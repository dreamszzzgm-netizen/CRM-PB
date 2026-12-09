import type {
  OpoCharacterizingCompositionRow,
  OpoCharacterizingInfo,
  OpoTechnicalDevice,
  TechnicalDeviceNumberType,
} from '../types';
import type { RecognizedTechnicalDevicePayload } from './document-intake';

function nonEmpty(value: string | undefined | null): string {
  return (value || '').trim();
}

function mergeText(incoming: string, existing: string | undefined): string {
  const next = nonEmpty(incoming);
  return next || existing || '';
}

function normalizeNumber(value: string | undefined): string {
  return nonEmpty(value).replace(/[^0-9A-Za-zА-Яа-я]/g, '').toLowerCase();
}

export function isSameTechnicalDevice(a: OpoTechnicalDevice, b: OpoTechnicalDevice): boolean {
  const aNumber = normalizeNumber(a.numberValue);
  const bNumber = normalizeNumber(b.numberValue);
  if (aNumber && bNumber) return aNumber === bNumber;
  return nonEmpty(a.name).toLowerCase() === nonEmpty(b.name).toLowerCase();
}

export function mergeTechnicalDevice(
  existing: OpoTechnicalDevice | null | undefined,
  incoming: OpoTechnicalDevice
): OpoTechnicalDevice {
  if (!existing) return incoming;

  return {
    id: existing.id,
    name: mergeText(incoming.name, existing.name),
    brandModel: mergeText(incoming.brandModel || '', existing.brandModel) || undefined,
    numberType: (incoming.numberValue || incoming.numberType
      ? incoming.numberType
      : existing.numberType) as TechnicalDeviceNumberType,
    numberValue: mergeText(incoming.numberValue || '', existing.numberValue) || undefined,
    regNumber: mergeText(incoming.regNumber || '', existing.regNumber) || undefined,
    characteristics: mergeText(incoming.characteristics || '', existing.characteristics) || undefined,
    manufactureYear: mergeText(incoming.manufactureYear || '', existing.manufactureYear) || undefined,
    commissioningYear:
      mergeText(incoming.commissioningYear || '', existing.commissioningYear) || undefined,
  };
}

export function mergeTechnicalDevices(
  existing: OpoTechnicalDevice[],
  incoming: OpoTechnicalDevice[]
): OpoTechnicalDevice[] {
  const result = [...existing];
  for (const device of incoming) {
    const index = result.findIndex((entry) => isSameTechnicalDevice(entry, device));
    if (index >= 0) {
      result[index] = mergeTechnicalDevice(result[index], device);
    } else {
      result.push(device);
    }
  }
  return result;
}

export function technicalDeviceFromPayload(
  payload: RecognizedTechnicalDevicePayload,
  existing?: OpoTechnicalDevice | null
): OpoTechnicalDevice {
  const numberTypeRaw = nonEmpty(payload.numberType.value);
  const numberType: TechnicalDeviceNumberType =
    numberTypeRaw === 'factory' || numberTypeRaw === 'inventory'
      ? numberTypeRaw
      : existing?.numberType || 'factory';

  return {
    id: existing?.id || `opo-dev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: nonEmpty(payload.name.value) || existing?.name || '',
    brandModel: nonEmpty(payload.brandModel.value) || existing?.brandModel,
    numberType,
    numberValue: nonEmpty(payload.numberValue.value) || existing?.numberValue,
    regNumber: nonEmpty(payload.regNumber.value) || existing?.regNumber,
    characteristics: nonEmpty(payload.characteristics.value) || existing?.characteristics,
    manufactureYear: nonEmpty(payload.manufactureYear.value) || existing?.manufactureYear,
    commissioningYear:
      nonEmpty(payload.commissioningYear.value) || existing?.commissioningYear,
  };
}

function mergeCompositionRow(
  existing: OpoCharacterizingCompositionRow,
  incoming: OpoCharacterizingCompositionRow
): OpoCharacterizingCompositionRow {
  return {
    id: existing.id,
    siteName: mergeText(incoming.siteName, existing.siteName),
    hazardBrief: mergeText(incoming.hazardBrief, existing.hazardBrief),
    substanceAndDevices: mergeText(incoming.substanceAndDevices, existing.substanceAndDevices),
    characteristicsAndYears: mergeText(
      incoming.characteristicsAndYears,
      existing.characteristicsAndYears
    ),
    processCodes: mergeText(incoming.processCodes, existing.processCodes),
  };
}

function mergeCompositionRows(
  existing: OpoCharacterizingCompositionRow[],
  incoming: OpoCharacterizingCompositionRow[]
): OpoCharacterizingCompositionRow[] {
  const result = [...existing];
  for (const row of incoming) {
    const index = result.findIndex(
      (entry) =>
        nonEmpty(entry.siteName).toLowerCase() === nonEmpty(row.siteName).toLowerCase() &&
        nonEmpty(row.siteName).length > 0
    );
    if (index >= 0) {
      result[index] = mergeCompositionRow(result[index], row);
    } else {
      const hasId = result.some((entry) => entry.id === row.id);
      result.push(
        hasId
          ? { ...row, id: `${row.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }
          : row
      );
    }
  }
  return result;
}

function mergeBoolean(existing: boolean, incoming: boolean): boolean {
  return existing || incoming;
}

export function mergeOpoCharacterizingInfo(
  existing: OpoCharacterizingInfo | undefined,
  incoming: OpoCharacterizingInfo
): OpoCharacterizingInfo {
  if (!existing) return incoming;

  return {
    fullName: mergeText(incoming.fullName, existing.fullName),
    typicalName: mergeText(incoming.typicalName, existing.typicalName),
    industryCode: mergeText(incoming.industryCode, existing.industryCode),
    address: mergeText(incoming.address, existing.address),
    oktmo: mergeText(incoming.oktmo, existing.oktmo),
    commissioningDate: mergeText(incoming.commissioningDate, existing.commissioningDate),
    ownerName: mergeText(incoming.ownerName, existing.ownerName),
    ownerInn: mergeText(incoming.ownerInn, existing.ownerInn),
    processes: {
      p21: mergeBoolean(existing.processes.p21, incoming.processes.p21),
      p22a: mergeBoolean(existing.processes.p22a, incoming.processes.p22a),
      p22b: mergeBoolean(existing.processes.p22b, incoming.processes.p22b),
      p22v: mergeBoolean(existing.processes.p22v, incoming.processes.p22v),
      p23: mergeBoolean(existing.processes.p23, incoming.processes.p23),
      p24: mergeBoolean(existing.processes.p24, incoming.processes.p24),
      p25: mergeBoolean(existing.processes.p25, incoming.processes.p25),
      p26: mergeBoolean(existing.processes.p26, incoming.processes.p26),
    },
    hazardClass: incoming.hazardClass || existing.hazardClass,
    classification: {
      c41: mergeBoolean(existing.classification.c41, incoming.classification.c41),
      c42: mergeBoolean(existing.classification.c42, incoming.classification.c42),
      c43: mergeBoolean(existing.classification.c43, incoming.classification.c43),
      c44: mergeBoolean(existing.classification.c44, incoming.classification.c44),
      c45: mergeBoolean(existing.classification.c45, incoming.classification.c45),
      c46: mergeBoolean(existing.classification.c46, incoming.classification.c46),
      c47: mergeBoolean(existing.classification.c47, incoming.classification.c47),
      c48: mergeBoolean(existing.classification.c48, incoming.classification.c48),
      c49: mergeBoolean(existing.classification.c49, incoming.classification.c49),
      c410: mergeBoolean(existing.classification.c410, incoming.classification.c410),
      c411Oopt: mergeBoolean(existing.classification.c411Oopt, incoming.classification.c411Oopt),
      c411Shelf: mergeBoolean(
        existing.classification.c411Shelf,
        incoming.classification.c411Shelf
      ),
      c411Waters: mergeBoolean(
        existing.classification.c411Waters,
        incoming.classification.c411Waters
      ),
      c411ArtificialIsland: mergeBoolean(
        existing.classification.c411ArtificialIsland,
        incoming.classification.c411ArtificialIsland
      ),
      c412: mergeBoolean(existing.classification.c412, incoming.classification.c412),
    },
    licenses: {
      l51: mergeBoolean(existing.licenses.l51, incoming.licenses.l51),
      l52: mergeBoolean(existing.licenses.l52, incoming.licenses.l52),
      l53: mergeBoolean(existing.licenses.l53, incoming.licenses.l53),
    },
    compositionRows: mergeCompositionRows(existing.compositionRows, incoming.compositionRows),
    totalHazardousSubstances: mergeText(
      incoming.totalHazardousSubstances,
      existing.totalHazardousSubstances
    ),
    nearbyHazardousSubstances: mergeText(
      incoming.nearbyHazardousSubstances,
      existing.nearbyHazardousSubstances
    ),
    applicant: {
      orgFullName: mergeText(incoming.applicant.orgFullName, existing.applicant.orgFullName),
      orgShortName: mergeText(incoming.applicant.orgShortName, existing.applicant.orgShortName),
      orgInn: mergeText(incoming.applicant.orgInn, existing.applicant.orgInn),
      orgOgrn: mergeText(incoming.applicant.orgOgrn, existing.applicant.orgOgrn),
      directorPosition: mergeText(
        incoming.applicant.directorPosition,
        existing.applicant.directorPosition
      ),
      directorFullName: mergeText(
        incoming.applicant.directorFullName,
        existing.applicant.directorFullName
      ),
      orgAddress: mergeText(incoming.applicant.orgAddress, existing.applicant.orgAddress),
      directorSignature: mergeText(
        incoming.applicant.directorSignature,
        existing.applicant.directorSignature
      ),
      signDate: mergeText(incoming.applicant.signDate, existing.applicant.signDate),
      ipFullName: mergeText(incoming.applicant.ipFullName, existing.applicant.ipFullName),
      ipInn: mergeText(incoming.applicant.ipInn, existing.applicant.ipInn),
      ipOgrnip: mergeText(incoming.applicant.ipOgrnip, existing.applicant.ipOgrnip),
      ipPassportAddress: mergeText(
        incoming.applicant.ipPassportAddress,
        existing.applicant.ipPassportAddress
      ),
      ipSignature: mergeText(incoming.applicant.ipSignature, existing.applicant.ipSignature),
      ipSignDate: mergeText(incoming.applicant.ipSignDate, existing.applicant.ipSignDate),
    },
    rtnDetails: {
      regNumber: mergeText(incoming.rtnDetails.regNumber, existing.rtnDetails.regNumber),
      tempNumber: mergeText(incoming.rtnDetails.tempNumber, existing.rtnDetails.tempNumber),
      regDate: mergeText(incoming.rtnDetails.regDate, existing.rtnDetails.regDate),
      changeDate: mergeText(incoming.rtnDetails.changeDate, existing.rtnDetails.changeDate),
      registeringBody: mergeText(
        incoming.rtnDetails.registeringBody,
        existing.rtnDetails.registeringBody
      ),
      authorizedPosition: mergeText(
        incoming.rtnDetails.authorizedPosition,
        existing.rtnDetails.authorizedPosition
      ),
      authorizedFullName: mergeText(
        incoming.rtnDetails.authorizedFullName,
        existing.rtnDetails.authorizedFullName
      ),
      authorizedSignature: mergeText(
        incoming.rtnDetails.authorizedSignature,
        existing.rtnDetails.authorizedSignature
      ),
      authorizedSignDate: mergeText(
        incoming.rtnDetails.authorizedSignDate,
        existing.rtnDetails.authorizedSignDate
      ),
    },
    reliabilitySigner: mergeText(incoming.reliabilitySigner, existing.reliabilitySigner),
    reliabilityDate: mergeText(incoming.reliabilityDate, existing.reliabilityDate),
    updatedAt: incoming.updatedAt || existing.updatedAt,
  };
}
