import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import {
  HazardClass,
  HazardObject,
  OpoCharacterizingCompositionRow,
  OpoCharacterizingInfo,
  OrgType,
  Organization,
  getOrgType,
} from '../types';
import { TECHNICAL_DEVICE_NUMBER_SHORT_LABELS } from './opo-assets';
import { parseOpoRegNumberMeta } from './opo-registry-lookup';

export interface ProcessOptionMeta {
  key: keyof OpoCharacterizingInfo['processes'];
  code: string;
  label: string;
}

export const OPO_PROCESS_OPTIONS: ProcessOptionMeta[] = [
  {
    key: 'p21',
    code: '2.1',
    label:
      '2.1. Получение, использование, переработка, образование, хранение, транспортирование, уничтожение опасных веществ, предусмотренных пунктом 1 приложения 1 к Федеральному закону от 21 июля 1997 г. № 116-ФЗ «О промышленной безопасности опасных производственных объектов» (далее – Федеральный закон № 116-ФЗ) в количествах, указанных в приложении 2 к Федеральному закону № 116-ФЗ',
  },
  {
    key: 'p22a',
    code: '2.2 а',
    label: '2.2. а) Использование оборудования, работающего под избыточным давлением более 0,07 МПа: пара, газа (в газообразном, сжиженном состоянии)',
  },
  {
    key: 'p22b',
    code: '2.2 б',
    label: '2.2. б) Использование оборудования, работающего под избыточным давлением более 0,07 МПа: воды при температуре нагрева более 115 градусов Цельсия',
  },
  {
    key: 'p22v',
    code: '2.2 в',
    label: '2.2. в) Использование оборудования, работающего под избыточным давлением более 0,07 МПа: иных жидкостей при температуре, превышающей температуру их кипения при избыточном давлении 0,07 МПа',
  },
  {
    key: 'p23',
    code: '2.3',
    label:
      '2.3. Использование стационарно установленных грузоподъемных механизмов (за исключением лифтов, подъемных платформ для инвалидов), эскалаторов в метрополитенах, канатных дорог, фуникулеров',
  },
  {
    key: 'p24',
    code: '2.4',
    label:
      '2.4. Получение, транспортирование, использование расплавов черных и цветных металлов, сплавов на основе этих расплавов с применением оборудования, рассчитанного на максимальное количество расплава 500 килограммов и более',
  },
  {
    key: 'p25',
    code: '2.5',
    label:
      '2.5. Ведение горных работ (за исключением добычи общераспространенных полезных ископаемых и разработки россыпных месторождений полезных ископаемых, осуществляемых открытым способом без применения взрывных работ), работ по обогащению полезных ископаемых',
  },
  {
    key: 'p26',
    code: '2.6',
    label:
      '2.6. Осуществление хранения или переработки растительного сырья, в процессе которых образуются взрывоопасные пылевоздушные смеси, способные самовозгораться, возгораться от источника зажигания и самостоятельно гореть после его удаления, а также осуществление хранения зерна, продуктов его переработки и комбикормового сырья, склонных к самосогреванию и самовозгоранию',
  },
];

export interface HazardClassOptionMeta {
  value: HazardClass;
  code: string;
  label: string;
}

export const OPO_HAZARD_CLASS_OPTIONS: HazardClassOptionMeta[] = [
  { value: 'I', code: '3.1', label: '3.1. ОПО чрезвычайно высокой опасности (I класс)' },
  { value: 'II', code: '3.2', label: '3.2. ОПО высокой опасности (II класс)' },
  { value: 'III', code: '3.3', label: '3.3. ОПО средней опасности (III класс)' },
  { value: 'IV', code: '3.4', label: '3.4. ОПО низкой опасности (IV класс)' },
];

export interface ClassificationOptionMeta {
  key: keyof OpoCharacterizingInfo['classification'];
  code: string;
  label: string;
  indent?: boolean;
}

export const OPO_CLASSIFICATION_OPTIONS: ClassificationOptionMeta[] = [
  { key: 'c41', code: '4.1', label: '4.1. ОПО, указанные в пункте 1 приложения 2 к Федеральному закону № 116-ФЗ' },
  {
    key: 'c42',
    code: '4.2',
    label: '4.2. ОПО по хранению химического оружия, объектов по уничтожению химического оружия и ОПО спецхимии, указанные в пункте 2 приложения 2 к Федеральному закону № 116-ФЗ',
  },
  {
    key: 'c43',
    code: '4.3',
    label: '4.3. ОПО бурения и добычи нефти, газа и газового конденсата, указанные в пункте 3 приложения 2 к Федеральному закону № 116-ФЗ',
  },
  {
    key: 'c44',
    code: '4.4',
    label: '4.4. ОПО газораспределительных станций, сетей газораспределения и сетей газопотребления, предусмотренные пунктом 4 приложения 2 к Федеральному закону № 116-ФЗ',
  },
  { key: 'c45', code: '4.5', label: '4.5. ОПО, предусмотренные пунктом 5 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c46', code: '4.6', label: '4.6. ОПО, предусмотренные пунктом 6 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c47', code: '4.7', label: '4.7. ОПО, предусмотренные пунктом 7 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c48', code: '4.8', label: '4.8. ОПО, предусмотренные пунктом 8 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c49', code: '4.9', label: '4.9. ОПО, предусмотренные пунктом 9 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c410', code: '4.10', label: '4.10. Наличие факторов, предусмотренных пунктом 10 приложения 2 к Федеральному закону № 116-ФЗ' },
  { key: 'c411Oopt', code: '4.11.1', label: 'на землях особо охраняемых природных территорий', indent: true },
  { key: 'c411Shelf', code: '4.11.2', label: 'на континентальном шельфе Российской Федерации', indent: true },
  {
    key: 'c411Waters',
    code: '4.11.3',
    label: 'во внутренних морских водах, территориальном море или прилежащей зоне Российской Федерации',
    indent: true,
  },
  {
    key: 'c411ArtificialIsland',
    code: '4.11.4',
    label: 'на искусственном земельном участке, созданном на водном объекте, находящемся в федеральной собственности',
    indent: true,
  },
  { key: 'c412', code: '4.12', label: '4.12. ОПО, аварии на котором могут иметь трансграничное воздействие' },
];

export interface LicenseOptionMeta {
  key: keyof OpoCharacterizingInfo['licenses'];
  label: string;
}

export const OPO_LICENSE_OPTIONS: LicenseOptionMeta[] = [
  {
    key: 'l51',
    label: '5.1. Эксплуатация взрывопожароопасных и химически опасных производственных объектов I, II и III классов опасности',
  },
  {
    key: 'l52',
    label: '5.2. Деятельность, связанная с обращением взрывчатых материалов промышленного назначения',
  },
  {
    key: 'l53',
    label: '5.3. Деятельность, связанная с производством маркшейдерских работ',
  },
];

export const IP_APPLICANT_LABELS = {
  heading: 'Индивидуальный предприниматель',
  fullName: 'Фамилия, имя и отчество (при наличии) индивидуального предпринимателя',
  inn: 'Идентификационный номер налогоплательщика (ИНН)',
  ogrnip: 'Основной государственный регистрационный номер индивидуального предпринимателя (ОГРНИП)',
  passportAddress:
    'Адрес места жительства индивидуального предпринимателя с указанием административно-территориальной единицы, населенного пункта, улицы, номера дома (корпуса, строения), соответствующего ему почтового индекса в соответствии с записью в паспорте',
  signature: 'Подпись индивидуального предпринимателя',
  signDate: 'Дата подписания',
} as const;

export function formatRuDateDisplay(value?: string): string {
  const clean = (value || '').trim();
  if (!clean) return '';
  const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return `${iso[3]}.${iso[2]}.${iso[1]}`;
  }
  return clean;
}

export function importAssetsIntoCompositionRows(opo: HazardObject): OpoCharacterizingCompositionRow[] {
  const rows: OpoCharacterizingCompositionRow[] = [];
  const devices = opo.technicalDevices || [];
  const buildings = opo.buildingsStructures || [];

  for (const device of devices) {
    const numPrefix = device.numberValue
      ? `${TECHNICAL_DEVICE_NUMBER_SHORT_LABELS[device.numberType]} ${device.numberValue}`
      : '';
    const regPart = device.regNumber ? `Рег. № ${device.regNumber}` : '';
    const deviceSummary = [device.name, device.brandModel, regPart, numPrefix]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join(', ');

    const yearsPart = [
      device.manufactureYear ? `год изг. ${device.manufactureYear}` : '',
      device.commissioningYear ? `ввод в экспл. ${device.commissioningYear}` : '',
    ]
      .filter(Boolean)
      .join(', ');

    const charSummary = [device.characteristics, yearsPart]
      .map((s) => (s || '').trim())
      .filter(Boolean)
      .join('; ');

    rows.push({
      id: `row-tu-${device.id}`,
      siteName: opo.name || 'Производственная площадка ОПО',
      hazardBrief: 'Эксплуатация технического устройства на ОПО',
      substanceAndDevices: deviceSummary,
      characteristicsAndYears: charSummary,
      processCodes: '',
    });
  }

  for (const bld of buildings) {
    const dims = [bld.length, bld.width, bld.height].filter((v) => Boolean((v || '').trim()));
    const charParts = [
      bld.area ? `площадь ${bld.area} м²` : '',
      dims.length > 0 ? `габариты (Д×Ш×В): ${dims.join('×')} м` : '',
      bld.constructionYear ? `год постр. ${bld.constructionYear}` : '',
      bld.commissioningYear ? `ввод в экспл. ${bld.commissioningYear}` : '',
    ].filter(Boolean);

    rows.push({
      id: `row-zs-${bld.id}`,
      siteName: bld.name || 'Здание / сооружение ОПО',
      hazardBrief: 'Здание (сооружение) в составе ОПО',
      substanceAndDevices: bld.cadastralNumber
        ? `${bld.name}; Кадастровый № ${bld.cadastralNumber}`
        : bld.name,
      characteristicsAndYears: charParts.join('; '),
      processCodes: '',
    });
  }

  return rows;
}

export function createInitialOpoCharacterizingInfo(
  opo: HazardObject,
  org?: Organization
): OpoCharacterizingInfo {
  const existing = opo.characterizingInfo;
  const orgType: OrgType = org ? getOrgType(org) : 'legal_entity';
  const regMeta = parseOpoRegNumberMeta(opo.regNumber || '');
  const todayIso = new Date().toISOString().split('T')[0];

  const defaultLegalAddress = (org?.legalAddress || org?.address || '').trim();
  const defaultIpAddress = (org?.homeAddress || org?.legalAddress || org?.address || '').trim();
  const defaultCompositionRows =
    existing?.compositionRows && existing.compositionRows.length > 0
      ? existing.compositionRows
      : importAssetsIntoCompositionRows(opo);

  const defaultReliabilitySigner =
    orgType === 'individual_entrepreneur'
      ? `Индивидуальный предприниматель ${org?.director || org?.name || ''}`.trim()
      : [org?.directorPosition || 'Руководитель', org?.director || '']
          .filter(Boolean)
          .join(' ')
          .trim();

  if (existing) {
    return {
      ...existing,
      fullName: existing.fullName || opo.name || '',
      address: existing.address || opo.address || '',
      hazardClass: existing.hazardClass || opo.hazardClass || 'III',
      processes: {
        p21: Boolean(existing.processes?.p21),
        p22a: Boolean(existing.processes?.p22a),
        p22b: Boolean(existing.processes?.p22b),
        p22v: Boolean(existing.processes?.p22v),
        p23: Boolean(existing.processes?.p23),
        p24: Boolean(existing.processes?.p24),
        p25: Boolean(existing.processes?.p25),
        p26: Boolean(existing.processes?.p26),
      },
      classification: {
        c41: Boolean(existing.classification?.c41),
        c42: Boolean(existing.classification?.c42),
        c43: Boolean(existing.classification?.c43),
        c44: Boolean(existing.classification?.c44),
        c45: Boolean(existing.classification?.c45),
        c46: Boolean(existing.classification?.c46),
        c47: Boolean(existing.classification?.c47),
        c48: Boolean(existing.classification?.c48),
        c49: Boolean(existing.classification?.c49),
        c410: Boolean(existing.classification?.c410),
        c411Oopt: Boolean(existing.classification?.c411Oopt),
        c411Shelf: Boolean(existing.classification?.c411Shelf),
        c411Waters: Boolean(existing.classification?.c411Waters),
        c411ArtificialIsland: Boolean(existing.classification?.c411ArtificialIsland),
        c412: Boolean(existing.classification?.c412),
      },
      licenses: {
        l51: Boolean(existing.licenses?.l51),
        l52: Boolean(existing.licenses?.l52),
        l53: Boolean(existing.licenses?.l53),
      },
      compositionRows: defaultCompositionRows,
      applicant: {
        orgFullName: existing.applicant?.orgFullName || org?.name || '',
        orgShortName: existing.applicant?.orgShortName || org?.shortName || '',
        orgInn: existing.applicant?.orgInn || org?.inn || '',
        orgOgrn: existing.applicant?.orgOgrn || org?.ogrn || '',
        directorPosition: existing.applicant?.directorPosition || org?.directorPosition || '',
        directorFullName: existing.applicant?.directorFullName || org?.director || '',
        orgAddress: existing.applicant?.orgAddress || defaultLegalAddress,
        directorSignature: existing.applicant?.directorSignature || '',
        signDate: existing.applicant?.signDate || '',
        ipFullName: existing.applicant?.ipFullName || org?.director || org?.name || '',
        ipInn: existing.applicant?.ipInn || org?.inn || '',
        ipOgrnip: existing.applicant?.ipOgrnip || org?.ogrnip || '',
        ipPassportAddress: existing.applicant?.ipPassportAddress || defaultIpAddress,
        ipSignature: existing.applicant?.ipSignature || '',
        ipSignDate: existing.applicant?.ipSignDate || '',
      },
      rtnDetails: {
        regNumber: existing.rtnDetails?.regNumber || opo.regNumber || '',
        tempNumber: existing.rtnDetails?.tempNumber || '',
        regDate: existing.rtnDetails?.regDate || '',
        changeDate: existing.rtnDetails?.changeDate || '',
        registeringBody: existing.rtnDetails?.registeringBody || regMeta.departmentName || '',
        authorizedPosition: existing.rtnDetails?.authorizedPosition || '',
        authorizedFullName: existing.rtnDetails?.authorizedFullName || '',
        authorizedSignature: existing.rtnDetails?.authorizedSignature || '',
        authorizedSignDate: existing.rtnDetails?.authorizedSignDate || '',
      },
      reliabilitySigner: existing.reliabilitySigner ?? defaultReliabilitySigner,
      reliabilityDate: existing.reliabilityDate ?? todayIso,
    };
  }

  return {
    fullName: opo.name || '',
    typicalName: '',
    industryCode: '',
    address: opo.address || '',
    oktmo: '',
    commissioningDate: '',
    ownerName: '',
    ownerInn: '',
    processes: {
      p21: false,
      p22a: false,
      p22b: false,
      p22v: false,
      p23: false,
      p24: false,
      p25: false,
      p26: false,
    },
    hazardClass: opo.hazardClass || 'III',
    classification: {
      c41: false,
      c42: false,
      c43: false,
      c44: false,
      c45: false,
      c46: false,
      c47: false,
      c48: false,
      c49: false,
      c410: false,
      c411Oopt: false,
      c411Shelf: false,
      c411Waters: false,
      c411ArtificialIsland: false,
      c412: false,
    },
    licenses: {
      l51: opo.hazardClass === 'I' || opo.hazardClass === 'II' || opo.hazardClass === 'III',
      l52: false,
      l53: false,
    },
    compositionRows: defaultCompositionRows,
    totalHazardousSubstances: '',
    nearbyHazardousSubstances: '',
    applicant: {
      orgFullName: org?.name || '',
      orgShortName: org?.shortName || '',
      orgInn: org?.inn || '',
      orgOgrn: org?.ogrn || '',
      directorPosition: org?.directorPosition || 'Генеральный директор',
      directorFullName: org?.director || '',
      orgAddress: defaultLegalAddress,
      directorSignature: '',
      signDate: todayIso,
      ipFullName: org?.director || org?.name || '',
      ipInn: org?.inn || '',
      ipOgrnip: org?.ogrnip || '',
      ipPassportAddress: defaultIpAddress,
      ipSignature: '',
      ipSignDate: todayIso,
    },
    rtnDetails: {
      regNumber: opo.regNumber || '',
      tempNumber: '',
      regDate: '',
      changeDate: '',
      registeringBody: regMeta.departmentName || '',
      authorizedPosition: '',
      authorizedFullName: '',
      authorizedSignature: '',
      authorizedSignDate: '',
    },
    reliabilitySigner: defaultReliabilitySigner,
    reliabilityDate: todayIso,
  };
}

export interface MissingFieldItem {
  section: string;
  fieldKey: string;
  label: string;
}

export function getMissingCharacterizingFields(
  info: OpoCharacterizingInfo,
  orgType: OrgType
): MissingFieldItem[] {
  const missing: MissingFieldItem[] = [];

  if (!info.fullName.trim()) {
    missing.push({ section: '1. ОПО', fieldKey: 'fullName', label: '1.1. Полное наименование ОПО' });
  }
  if (!info.typicalName.trim()) {
    missing.push({
      section: '1. ОПО',
      fieldKey: 'typicalName',
      label: '1.2. Типовое наименование (именной код объекта)',
    });
  }
  if (!info.industryCode.trim()) {
    missing.push({
      section: '1. ОПО',
      fieldKey: 'industryCode',
      label: '1.3. Цифровое обозначение отраслевой принадлежности',
    });
  }
  if (!info.address.trim()) {
    missing.push({ section: '1. ОПО', fieldKey: 'address', label: '1.4. Место нахождения (адрес) ОПО' });
  }
  if (!info.oktmo.trim()) {
    missing.push({ section: '1. ОПО', fieldKey: 'oktmo', label: '1.5. Код ОКТМО' });
  }

  const hasProcess = Object.values(info.processes).some(Boolean);
  if (!hasProcess) {
    missing.push({
      section: '2. Процессы (работы)',
      fieldKey: 'processes',
      label: 'Не отмечен ни один процесс (работа) по прил. 1 к 116-ФЗ',
    });
  }

  if (info.compositionRows.length === 0) {
    missing.push({
      section: '6. Состав ОПО',
      fieldKey: 'compositionRows',
      label: 'Не заполнена таблица состава ОПО (ТУ / ЗС / участки)',
    });
  }

  if (orgType === 'individual_entrepreneur') {
    if (!info.applicant.ipFullName.trim()) {
      missing.push({ section: '8. Заявитель (ИП)', fieldKey: 'ipFullName', label: 'ФИО индивидуального предпринимателя' });
    }
    if (!info.applicant.ipInn.trim()) {
      missing.push({ section: '8. Заявитель (ИП)', fieldKey: 'ipInn', label: 'ИНН индивидуального предпринимателя' });
    }
    if (!info.applicant.ipOgrnip.trim()) {
      missing.push({ section: '8. Заявитель (ИП)', fieldKey: 'ipOgrnip', label: 'ОГРНИП' });
    }
    if (!info.applicant.ipPassportAddress.trim()) {
      missing.push({
        section: '8. Заявитель (ИП)',
        fieldKey: 'ipPassportAddress',
        label: 'Адрес места жительства по паспорту с индексом',
      });
    }
  } else {
    if (!info.applicant.orgFullName.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'orgFullName', label: '8.1.1 Полное наименование ЮЛ' });
    }
    if (!info.applicant.orgInn.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'orgInn', label: '8.1.3 ИНН' });
    }
    if (!info.applicant.orgOgrn.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'orgOgrn', label: '8.1.4 ОГРН' });
    }
    if (!info.applicant.directorPosition.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'directorPosition', label: '8.1.5 Должность руководителя' });
    }
    if (!info.applicant.directorFullName.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'directorFullName', label: '8.1.6 ФИО руководителя' });
    }
    if (!info.applicant.orgAddress.trim()) {
      missing.push({ section: '8. Заявитель (ЮЛ)', fieldKey: 'orgAddress', label: '8.1.7 Адрес места нахождения ЮЛ' });
    }
  }

  return missing;
}

export function opoCharacterizingFileName(
  opo: HazardObject,
  ext: 'docx' | 'pdf'
): string {
  const base = (opo.regNumber || opo.name || 'ОПО').trim().slice(0, 45);
  const safe = base.replace(/[^\w\u0400-\u04FF.-]+/g, '_').replace(/^_+|_+$/g, '') || 'OPO';
  return `Сведения_характеризующие_ОПО_${safe}.${ext}`;
}

// ============================================================================
// DOCX GENERATION (OOXML via JSZip)
// ============================================================================

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rFonts(): string {
  return '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
}

function runXml(
  text: string,
  opts: { bold?: boolean; italic?: boolean; underline?: boolean; sz?: number } = {}
): string {
  const sz = opts.sz ?? 20; // 10pt default for dense forms
  const props = [
    rFonts(),
    opts.bold ? '<w:b/><w:bCs/>' : '',
    opts.italic ? '<w:i/><w:iCs/>' : '',
    opts.underline ? '<w:u w:val="single"/>' : '',
    `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`,
  ]
    .filter(Boolean)
    .join('');

  const lines = String(text ?? '').split(/\r?\n/);
  if (lines.length <= 1) {
    return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${escapeXml(
      text
    )}</w:t></w:r>`;
  }
  return lines
    .map(
      (line, idx) =>
        `<w:r><w:rPr>${props}</w:rPr>${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(
          line
        )}</w:t></w:r>`
    )
    .join('');
}

function paraXml(
  runs: string,
  opts: {
    align?: 'left' | 'center' | 'right' | 'both';
    before?: number;
    after?: number;
    line?: number;
    indentLeft?: number;
    keepNext?: boolean;
  } = {}
): string {
  const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const spacing = [
    opts.before !== undefined ? `w:before="${opts.before}"` : '',
    opts.after !== undefined ? `w:after="${opts.after}"` : 'w:after="40"',
    opts.line !== undefined ? `w:line="${opts.line}" w:lineRule="auto"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const ind = opts.indentLeft ? `<w:ind w:left="${opts.indentLeft}"/>` : '';
  const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
  return `<w:p><w:pPr>${keepNext}<w:spacing ${spacing}/>${ind}${jc}</w:pPr>${runs}</w:p>`;
}

const BORDER_SINGLE_4 = 'w:val="single" w:sz="4" w:space="0" w:color="000000"';
const ALL_BORDERS_SINGLE = `<w:tblBorders>
  <w:top ${BORDER_SINGLE_4}/>
  <w:left ${BORDER_SINGLE_4}/>
  <w:bottom ${BORDER_SINGLE_4}/>
  <w:right ${BORDER_SINGLE_4}/>
  <w:insideH ${BORDER_SINGLE_4}/>
  <w:insideV ${BORDER_SINGLE_4}/>
</w:tblBorders>`;

const NO_BORDERS = `<w:tblBorders>
  <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
  <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
  <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
  <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
  <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
  <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
</w:tblBorders>`;

const CELL_MARGINS = `<w:tblCellMar>
  <w:top w:w="60" w:type="dxa"/>
  <w:left w:w="90" w:type="dxa"/>
  <w:bottom w:w="60" w:type="dxa"/>
  <w:right w:w="90" w:type="dxa"/>
</w:tblCellMar>`;

function cellXml(
  contentXml: string,
  opts: {
    widthDxa: number;
    colSpan?: number;
    vAlign?: 'top' | 'center' | 'bottom';
    shading?: string;
  }
): string {
  const gridSpan = opts.colSpan && opts.colSpan > 1 ? `<w:gridSpan w:val="${opts.colSpan}"/>` : '';
  const vAlign = opts.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : '';
  const shd = opts.shading
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>`
    : '';
  return `<w:tc>
    <w:tcPr>
      <w:tcW w:w="${opts.widthDxa}" w:type="dxa"/>
      ${gridSpan}
      ${shd}
      ${vAlign}
    </w:tcPr>
    ${contentXml}
  </w:tc>`;
}

function twoColTableXml(
  rows: Array<{
    label: string;
    value?: string;
    colSpan?: boolean;
    bold?: boolean;
    shading?: string;
    indentLeft?: number;
  }>,
  col1Width = 7100,
  col2Width = 2538
): string {
  const totalWidth = col1Width + col2Width;
  const rowsXml = rows
    .map((r) => {
      if (r.colSpan) {
        return `<w:tr>
          ${cellXml(
            paraXml(runXml(r.label, { bold: r.bold, sz: 20 }), {
              after: 20,
              indentLeft: r.indentLeft,
            }),
            { widthDxa: totalWidth, colSpan: 2, shading: r.shading, vAlign: 'center' }
          )}
        </w:tr>`;
      }
      return `<w:tr>
        ${cellXml(
          paraXml(runXml(r.label, { bold: r.bold, sz: 20 }), {
            after: 20,
            indentLeft: r.indentLeft,
          }),
          { widthDxa: col1Width, shading: r.shading, vAlign: 'center' }
        )}
        ${cellXml(
          paraXml(runXml(r.value ?? '', { bold: r.bold, sz: 20 }), {
            align: r.value === '☑' || r.value === '☐' || r.value === 'V' ? 'center' : 'left',
            after: 20,
          }),
          { widthDxa: col2Width, shading: r.shading, vAlign: 'center' }
        )}
      </w:tr>`;
    })
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalWidth}" w:type="dxa"/>
      ${ALL_BORDERS_SINGLE}
      ${CELL_MARGINS}
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="${col1Width}"/>
      <w:gridCol w:w="${col2Width}"/>
    </w:tblGrid>
    ${rowsXml}
  </w:tbl>`;
}

export function buildOpoCharacterizingDocumentXml(
  info: OpoCharacterizingInfo,
  _opo: HazardObject,
  org?: Organization
): string {
  const orgType: OrgType = org ? getOrgType(org) : 'legal_entity';
  const checkMark = (checked: boolean) => (checked ? '☑' : '☐');

  const titleXml = paraXml(
    runXml('Сведения, характеризующие опасный производственный объект', { bold: true, sz: 26 }),
    { align: 'center', before: 40, after: 180 }
  );

  // 1. ОПО
  const sec1Heading = paraXml(runXml('1. ОПО', { bold: true, sz: 22 }), {
    before: 80,
    after: 60,
    keepNext: true,
  });
  const sec1Table = twoColTableXml(
    [
      { label: '1.1. Полное наименование ОПО', value: info.fullName },
      {
        label:
          '1.2. Типовое наименование (именной код объекта) в соответствии с приложением № 1 к Правилам регистрации объектов в государственном реестре опасных производственных объектов, утвержденным постановлением Правительства Российской Федерации от 3 сентября 2025 г. № 1363',
        value: info.typicalName,
      },
      {
        label:
          '1.3. Цифровое обозначение раздела (подраздела) отраслевой принадлежности (вида деятельности), присвоенное объекту при идентификации ОПО заявителем в соответствии с приложением № 1 к Правилам регистрации объектов в государственном реестре опасных производственных объектов, утвержденным постановлением Правительства Российской Федерации от 3 сентября 2025 г. № 1363',
        value: info.industryCode,
      },
      { label: '1.4. Место нахождения (адрес) ОПО', value: info.address },
      {
        label:
          '1.5. Код общероссийского классификатора территорий муниципальных образований – места нахождения ОПО (ОКТМО)',
        value: info.oktmo,
      },
      {
        label: '1.6. Дата ввода объекта в эксплуатацию (при наличии сведений)',
        value: formatRuDateDisplay(info.commissioningDate),
      },
      {
        label:
          '1.7. Собственник(и) ОПО (в случае, если заявитель владеет ОПО на ином законном основании)',
        colSpan: true,
        shading: 'F8FAFC',
      },
      {
        label:
          '1.7.1. Полное наименование юридического лица, организационно-правовая форма или фамилия, имя, отчество (при наличии) индивидуального предпринимателя и физического лица',
        value: info.ownerName,
      },
      { label: '1.7.2. Идентификационный номер налогоплательщика (ИНН)', value: info.ownerInn },
    ],
    6100,
    3538
  );

  // 2. Процессы
  const sec2Heading = paraXml(
    runXml('2. Процессы (работы), которые осуществляются (выполняются) на ОПО ', { bold: true, sz: 22 }) +
      runXml('(указанные в приложении 1 к Федеральному закону № 116-ФЗ)', { italic: true, sz: 22 }),
    { before: 160, after: 60, keepNext: true }
  );
  const sec2Table = twoColTableXml(
    [
      { label: OPO_PROCESS_OPTIONS[0].label, value: checkMark(info.processes.p21) },
      {
        label: '2.2. Использование оборудования, работающего под избыточным давлением более 0,07 МПа',
        colSpan: true,
        shading: 'F8FAFC',
      },
      {
        label: 'а) пара, газа (в газообразном, сжиженном состоянии)',
        value: checkMark(info.processes.p22a),
        indentLeft: 240,
      },
      {
        label: 'б) воды при температуре нагрева более 115 градусов Цельсия',
        value: checkMark(info.processes.p22b),
        indentLeft: 240,
      },
      {
        label:
          'в) иных жидкостей при температуре, превышающей температуру их кипения при избыточном давлении 0,07 МПа',
        value: checkMark(info.processes.p22v),
        indentLeft: 240,
      },
      { label: OPO_PROCESS_OPTIONS[4].label, value: checkMark(info.processes.p23) },
      { label: OPO_PROCESS_OPTIONS[5].label, value: checkMark(info.processes.p24) },
      { label: OPO_PROCESS_OPTIONS[6].label, value: checkMark(info.processes.p25) },
      { label: OPO_PROCESS_OPTIONS[7].label, value: checkMark(info.processes.p26) },
    ],
    8400,
    1238
  );

  // 3. Класс опасности
  const sec3Heading = paraXml(
    runXml('3. Класс опасности ОПО и его числовое обозначение', { bold: true, sz: 22 }),
    { before: 160, after: 60, keepNext: true }
  );
  const sec3Table = twoColTableXml(
    OPO_HAZARD_CLASS_OPTIONS.map((opt) => ({
      label: opt.label,
      value: checkMark(info.hazardClass === opt.value),
    })),
    8400,
    1238
  );

  // 4. Классификация ОПО
  const sec4Heading = paraXml(runXml('4. Классификация ОПО:', { bold: true, sz: 22 }), {
    before: 160,
    after: 60,
    keepNext: true,
  });
  const sec4Rows: Array<{
    label: string;
    value?: string;
    colSpan?: boolean;
    shading?: string;
    indentLeft?: number;
  }> = [];
  OPO_CLASSIFICATION_OPTIONS.forEach((opt, idx) => {
    if (idx === 10) {
      sec4Rows.push({
        label: '4.11. Наличие факторов, предусмотренных пунктом 11 приложения 2 к Федеральному закону № 116-ФЗ',
        colSpan: true,
        shading: 'F8FAFC',
      });
    }
    sec4Rows.push({
      label: opt.label,
      value: checkMark(info.classification[opt.key]),
      indentLeft: opt.indent ? 240 : undefined,
    });
  });
  const sec4Table = twoColTableXml(sec4Rows, 8400, 1238);

  // 5. Виды деятельности
  const sec5Heading = paraXml(
    runXml('5. Виды деятельности, на осуществление которых требуется получение лицензии для эксплуатации ОПО', {
      bold: true,
      sz: 22,
    }),
    { before: 160, after: 60, keepNext: true }
  );
  const sec5Table = twoColTableXml(
    OPO_LICENSE_OPTIONS.map((opt) => ({
      label: opt.label,
      value: checkMark(info.licenses[opt.key]),
    })),
    8400,
    1238
  );

  // 6. Сведения о составе ОПО (6-column table)
  const sec6Heading = paraXml(runXml('6. Сведения о составе ОПО', { bold: true, sz: 22 }), {
    before: 180,
    after: 60,
    keepNext: true,
  });
  const cW = [520, 1700, 1450, 2100, 2768, 1100]; // sum = 9638 dxa
  const compHeaders = [
    '№ п/п',
    'Наименование предприятия или его цеха, площадки, участка, иного производственного объекта, здания, сооружения, входящих в состав ОПО',
    'Краткая характеристика опасности в соответствии с приложением 1 к Федеральному закону № 116-ФЗ',
    'Наименование опасного вещества; наименование, тип, марка, модель (при наличии), регистрационные или учетные номера (при наличии), заводские номера и (или) инвентарные номера (при наличии) технических устройств',
    'Проектные (эксплуатационные) характеристики технических устройств, опасного вещества, год изготовления и ввода в эксплуатацию технических устройств, зданий (сооружений) (при наличии таких сведений)',
    'Числовое обозначение процессов (работ), которые осуществляются на ОПО (2.1, 2.2, 2.3, 2.4, 2.5, 2.6)',
  ];
  const compHeaderRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${compHeaders
    .map((h, i) =>
      cellXml(paraXml(runXml(h, { bold: true, sz: 17 }), { align: 'center', after: 20 }), {
        widthDxa: cW[i],
        shading: 'F1F5F9',
        vAlign: 'center',
      })
    )
    .join('')}</w:tr>`;
  const compNumRow = `<w:tr>${[1, 2, 3, 4, 5, 6]
    .map((n, i) =>
      cellXml(paraXml(runXml(String(n), { bold: true, sz: 18 }), { align: 'center', after: 20 }), {
        widthDxa: cW[i],
        vAlign: 'center',
      })
    )
    .join('')}</w:tr>`;
  const effectiveRows: OpoCharacterizingCompositionRow[] =
    info.compositionRows.length > 0
      ? info.compositionRows
      : [
          {
            id: 'empty-1',
            siteName: '—',
            hazardBrief: '',
            substanceAndDevices: '',
            characteristicsAndYears: '',
            processCodes: '',
          },
        ];
  const compDataRows = effectiveRows
    .map(
      (row, idx) => `<w:tr>
        ${cellXml(paraXml(runXml(String(idx + 1), { sz: 18 }), { align: 'center', after: 20 }), {
          widthDxa: cW[0],
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(row.siteName, { sz: 18 }), { after: 20 }), { widthDxa: cW[1], vAlign: 'top' })}
        ${cellXml(paraXml(runXml(row.hazardBrief, { sz: 18 }), { after: 20 }), { widthDxa: cW[2], vAlign: 'top' })}
        ${cellXml(paraXml(runXml(row.substanceAndDevices, { sz: 18 }), { after: 20 }), {
          widthDxa: cW[3],
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(row.characteristicsAndYears, { sz: 18 }), { after: 20 }), {
          widthDxa: cW[4],
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(row.processCodes, { sz: 18 }), { align: 'center', after: 20 }), {
          widthDxa: cW[5],
          vAlign: 'top',
        })}
      </w:tr>`
    )
    .join('');

  const compSummaryRow = `<w:tr>
    ${cellXml(
      paraXml(
        runXml(
          'Суммарное количество опасного вещества по видам (в тоннах) на ОПО в соответствии с таблицами 1 и 2 приложения 2 к Федеральному закону № 116-ФЗ: ',
          { sz: 18 }
        ) + runXml(info.totalHazardousSubstances || '—', { bold: true, sz: 18 }),
        { after: 20 }
      ),
      { widthDxa: 9638, colSpan: 6, vAlign: 'center' }
    )}
  </w:tr>`;

  const sec6Table = `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9638" w:type="dxa"/>
      ${ALL_BORDERS_SINGLE}
      ${CELL_MARGINS}
    </w:tblPr>
    <w:tblGrid>
      ${cW.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}
    </w:tblGrid>
    ${compHeaderRow}
    ${compNumRow}
    ${compDataRows}
    ${compSummaryRow}
  </w:tbl>`;

  // 7. Количество опасных веществ < 500 м
  const sec7Para = paraXml(
    runXml(
      '7. Количество опасных веществ на ОПО (в тоннах), находящихся на расстоянии менее 500 метров на других ОПО заявителя или иной организации по видам в соответствии с таблицами 1 и 2 приложения 2 к Федеральному закону № 116-ФЗ (при наличии): ',
      { bold: true, sz: 20 }
    ) +
      runXml(info.nearbyHazardousSubstances.trim() || 'нет / не имеется', {
        underline: Boolean(info.nearbyHazardousSubstances.trim()),
        sz: 20,
      }),
    { before: 160, after: 120 }
  );

  // 8. Заявитель (conditional on orgType === 'individual_entrepreneur')
  const sec8Heading = paraXml(runXml('8. Заявитель', { bold: true, sz: 22 }), {
    before: 120,
    after: 60,
    keepNext: true,
  });

  let sec8Table = '';
  if (orgType === 'individual_entrepreneur') {
    sec8Table = twoColTableXml(
      [
        {
          label: IP_APPLICANT_LABELS.heading,
          value: '',
          bold: true,
          shading: 'F8FAFC',
        },
        { label: IP_APPLICANT_LABELS.fullName, value: info.applicant.ipFullName },
        { label: IP_APPLICANT_LABELS.inn, value: info.applicant.ipInn },
        { label: IP_APPLICANT_LABELS.ogrnip, value: info.applicant.ipOgrnip },
        { label: IP_APPLICANT_LABELS.passportAddress, value: info.applicant.ipPassportAddress },
        { label: IP_APPLICANT_LABELS.signature, value: info.applicant.ipSignature },
        {
          label: IP_APPLICANT_LABELS.signDate,
          value: formatRuDateDisplay(info.applicant.ipSignDate),
        },
      ],
      6000,
      3638
    );
  } else {
    const colA = 900;
    const colB = 5100;
    const colC = 3638;
    const ulRows: Array<{ code: string; label: string; value: string; bold?: boolean; shading?: string }> = [
      { code: '8.1', label: 'Юридическое лицо', value: '', bold: true, shading: 'F8FAFC' },
      { code: '8.1.1', label: 'Полное наименование юридического лица', value: info.applicant.orgFullName },
      {
        code: '8.1.2',
        label: 'Сокращенное наименование юридического лица (при наличии)',
        value: info.applicant.orgShortName,
      },
      { code: '8.1.3', label: 'Идентификационный номер налогоплательщика (ИНН)', value: info.applicant.orgInn },
      {
        code: '8.1.4',
        label: 'Основной государственный регистрационный номер (ОГРН)',
        value: info.applicant.orgOgrn,
      },
      { code: '8.1.5', label: 'Должность руководителя', value: info.applicant.directorPosition },
      {
        code: '8.1.6',
        label: 'Фамилия, имя и отчество (при наличии) руководителя юридического лица',
        value: info.applicant.directorFullName,
      },
      {
        code: '8.1.7',
        label:
          'Адрес места нахождения юридического лица с указанием административно-территориальной единицы, населенного пункта, улицы, номера дома (корпуса, строения), соответствующего ему почтового индекса',
        value: info.applicant.orgAddress,
      },
      {
        code: '8.1.8',
        label: 'Подпись руководителя юридического лица',
        value: info.applicant.directorSignature,
      },
      { code: '8.1.9', label: 'Дата подписания', value: formatRuDateDisplay(info.applicant.signDate) },
    ];

    sec8Table = `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="9638" w:type="dxa"/>
        ${ALL_BORDERS_SINGLE}
        ${CELL_MARGINS}
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="${colA}"/>
        <w:gridCol w:w="${colB}"/>
        <w:gridCol w:w="${colC}"/>
      </w:tblGrid>
      ${ulRows
        .map(
          (r) => `<w:tr>
            ${cellXml(paraXml(runXml(r.code, { bold: r.bold, sz: 20 }), { after: 20 }), {
              widthDxa: colA,
              shading: r.shading,
              vAlign: 'center',
            })}
            ${cellXml(paraXml(runXml(r.label, { bold: r.bold, sz: 20 }), { after: 20 }), {
              widthDxa: colB,
              shading: r.shading,
              vAlign: 'center',
            })}
            ${cellXml(paraXml(runXml(r.value, { sz: 20 }), { after: 20 }), {
              widthDxa: colC,
              shading: r.shading,
              vAlign: 'center',
            })}
          </w:tr>`
        )
        .join('')}
    </w:tbl>`;
  }

  const stampNote1 = paraXml(runXml('Место печати (при наличии)', { sz: 18 }), {
    align: 'right',
    before: 80,
    after: 120,
  });

  // 9. Реквизиты ОПО и территориального органа Ростехнадзора
  const sec9Heading = paraXml(
    runXml('9. Реквизиты ОПО и территориального органа Ростехнадзора', { bold: true, sz: 22 }),
    { before: 120, after: 60, keepNext: true }
  );
  const sec9Table = twoColTableXml(
    [
      { label: '9.1. Регистрационный номер', value: info.rtnDetails.regNumber },
      { label: '9.2. Временный номер (системный)', value: info.rtnDetails.tempNumber },
      { label: '9.3. Дата регистрации', value: formatRuDateDisplay(info.rtnDetails.regDate) },
      { label: '9.4. Дата внесения изменений', value: formatRuDateDisplay(info.rtnDetails.changeDate) },
      { label: '9.5. Полное наименование регистрирующего органа', value: info.rtnDetails.registeringBody },
      { label: '9.6. Должность уполномоченного лица', value: info.rtnDetails.authorizedPosition },
      {
        label: '9.7. Фамилия, имя, отчество (при наличии) уполномоченного лица',
        value: info.rtnDetails.authorizedFullName,
      },
      { label: '9.8. Подпись уполномоченного лица', value: info.rtnDetails.authorizedSignature },
      {
        label: '9.10. Дата подписания уполномоченным лицом',
        value: formatRuDateDisplay(info.rtnDetails.authorizedSignDate),
      },
    ],
    5600,
    4038
  );

  const stampNote2 = paraXml(runXml('Место печати (при наличии)', { sz: 18 }), {
    align: 'right',
    before: 80,
    after: 140,
  });

  const reliabilityHeading = paraXml(
    runXml('Сведения, характеризующие ОПО, достоверны.', { bold: true, sz: 20 }),
    { before: 60, after: 80 }
  );

  const dateDisplay = info.reliabilityDate
    ? formatRuDateDisplay(info.reliabilityDate)
    : '«____» ____________ 20____ г.';

  const reliabilityTable = `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9638" w:type="dxa"/>
      ${NO_BORDERS}
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="4800"/>
      <w:gridCol w:w="2200"/>
      <w:gridCol w:w="2638"/>
    </w:tblGrid>
    <w:tr>
      ${cellXml(
        paraXml(runXml(info.reliabilitySigner || '______________________________', { underline: true, sz: 19 }), {
          align: 'center',
          after: 20,
        }) +
          paraXml(runXml('должность, фамилия, имя, отчество (при наличии)', { sz: 15 }), {
            align: 'center',
            after: 0,
          }),
        { widthDxa: 4800, vAlign: 'bottom' }
      )}
      ${cellXml(
        paraXml(runXml('_______________', { sz: 19 }), { align: 'center', after: 20 }) +
          paraXml(runXml('(подпись)', { sz: 15 }), { align: 'center', after: 0 }),
        { widthDxa: 2200, vAlign: 'bottom' }
      )}
      ${cellXml(
        paraXml(runXml(dateDisplay, { sz: 19 }), { align: 'right', after: 60 }) +
          paraXml(runXml('Место печати (при наличии)', { sz: 17 }), { align: 'right', after: 0 }),
        { widthDxa: 2638, vAlign: 'bottom' }
      )}
    </w:tr>
  </w:tbl>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${titleXml}
    ${sec1Heading}
    ${sec1Table}
    ${sec2Heading}
    ${sec2Table}
    ${sec3Heading}
    ${sec3Table}
    ${sec4Heading}
    ${sec4Table}
    ${sec5Heading}
    ${sec5Table}
    ${sec6Heading}
    ${sec6Table}
    ${sec7Para}
    ${sec8Heading}
    ${sec8Table}
    ${stampNote1}
    ${sec9Heading}
    ${sec9Table}
    ${stampNote2}
    ${reliabilityHeading}
    ${reliabilityTable}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;
}

export async function generateOpoCharacterizingDocxBlob(
  info: OpoCharacterizingInfo,
  opo: HazardObject,
  org?: Organization
): Promise<Blob> {
  const documentXml = buildOpoCharacterizingDocumentXml(info, opo, org);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  const wordFolder = zip.folder('word');
  wordFolder?.file('document.xml', documentXml);
  wordFolder?.folder('_rels')?.file('document.xml.rels', docRelsXml);

  return await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

// ============================================================================
// PDF GENERATION (Multi-page A4 high-DPI canvas -> jsPDF, no window.open)
// ============================================================================

const PDF_W = 1240;
const PDF_H = 1754;
const MARGIN_X = 76;
const MARGIN_TOP = 72;
const MARGIN_BOTTOM = 76;
const CONTENT_W = PDF_W - MARGIN_X * 2;

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const raw = String(text ?? '');
  if (!raw.trim()) return [''];
  const paragraphs = raw.split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        // Handle extremely long single token
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export function buildOpoCharacterizingPdfInstance(
  info: OpoCharacterizingInfo,
  opo: HazardObject,
  org?: Organization
): jsPDF | null {
  if (typeof document === 'undefined') return null;
  const orgType: OrgType = org ? getOrgType(org) : 'legal_entity';
  const checkStr = (checked: boolean) => (checked ? '[ V ]' : '[   ]');

  const pages: HTMLCanvasElement[] = [];
  let currentCanvas: HTMLCanvasElement | null = null;
  let currentCtx: CanvasRenderingContext2D | null = null;
  let curY = MARGIN_TOP;

  const newPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = PDF_W;
    canvas.height = PDF_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, PDF_W, PDF_H);
    ctx.fillStyle = '#0f172a';
    pages.push(canvas);
    currentCanvas = canvas;
    currentCtx = ctx;
    curY = MARGIN_TOP;
    return ctx;
  };

  let ctx = newPage();
  if (!ctx) return null;

  const ensureSpace = (neededH: number) => {
    if (curY + neededH > PDF_H - MARGIN_BOTTOM) {
      const next = newPage();
      if (next) ctx = next;
    }
  };

  const drawHeading = (text: string, opts: { center?: boolean; size?: number; spaceBefore?: number } = {}) => {
    if (!ctx) return;
    const size = opts.size ?? 22;
    const lineH = size + 8;
    ctx.font = `bold ${size}px "Times New Roman", Times, Georgia, serif`;
    const lines = wrapLines(ctx, text, CONTENT_W);
    ensureSpace((opts.spaceBefore ?? 16) + lines.length * lineH + 10);
    curY += opts.spaceBefore ?? 16;
    ctx.fillStyle = '#0f172a';
    for (const line of lines) {
      if (opts.center) {
        const w = ctx.measureText(line).width;
        ctx.fillText(line, MARGIN_X + (CONTENT_W - w) / 2, curY + size);
      } else {
        ctx.fillText(line, MARGIN_X, curY + size);
      }
      curY += lineH;
    }
    curY += 6;
  };

  const drawTableRow = (
    cells: Array<{ text: string; width: number; bold?: boolean; center?: boolean; indent?: number }>,
    opts: { bg?: string; fontSize?: number; padY?: number } = {}
  ) => {
    if (!ctx) return;
    const fontSize = opts.fontSize ?? 17;
    const lineH = fontSize + 6;
    const padX = 12;
    const padY = opts.padY ?? 10;

    const wrappedPerCell = cells.map((cell) => {
      ctx!.font = `${cell.bold ? 'bold ' : ''}${fontSize}px "Times New Roman", Times, Georgia, serif`;
      const avail = Math.max(40, cell.width - padX * 2 - (cell.indent ?? 0));
      return wrapLines(ctx!, cell.text, avail);
    });

    const maxLines = Math.max(1, ...wrappedPerCell.map((l) => l.length));
    const rowH = maxLines * lineH + padY * 2;
    ensureSpace(rowH);

    let x = MARGIN_X;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const lines = wrappedPerCell[i];
      if (opts.bg) {
        ctx.fillStyle = opts.bg;
        ctx.fillRect(x, curY, cell.width, rowH);
      }
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(x, curY, cell.width, rowH);

      ctx.fillStyle = '#0f172a';
      ctx.font = `${cell.bold ? 'bold ' : ''}${fontSize}px "Times New Roman", Times, Georgia, serif`;
      const startY = curY + padY + fontSize - 2;
      lines.forEach((line, lIdx) => {
        if (cell.center) {
          const tw = ctx!.measureText(line).width;
          ctx!.fillText(line, x + (cell.width - tw) / 2, startY + lIdx * lineH);
        } else {
          ctx!.fillText(line, x + padX + (cell.indent ?? 0), startY + lIdx * lineH);
        }
      });

      x += cell.width;
    }

    curY += rowH;
  };

  // Document Title
  drawHeading('Сведения, характеризующие опасный производственный объект', {
    center: true,
    size: 26,
    spaceBefore: 4,
  });

  // 1. ОПО
  drawHeading('1. ОПО', { size: 21, spaceBefore: 12 });
  const c1W = 680;
  const c2W = CONTENT_W - c1W;
  drawTableRow([
    { text: '1.1. Полное наименование ОПО', width: c1W },
    { text: info.fullName || '—', width: c2W },
  ]);
  drawTableRow([
    {
      text: '1.2. Типовое наименование (именной код объекта) по приложению № 1 к Правилам регистрации ОПО (ПП РФ от 03.09.2025 № 1363)',
      width: c1W,
    },
    { text: info.typicalName || '—', width: c2W },
  ]);
  drawTableRow([
    {
      text: '1.3. Цифровое обозначение раздела (подраздела) отраслевой принадлежности (вида деятельности)',
      width: c1W,
    },
    { text: info.industryCode || '—', width: c2W },
  ]);
  drawTableRow([
    { text: '1.4. Место нахождения (адрес) ОПО', width: c1W },
    { text: info.address || '—', width: c2W },
  ]);
  drawTableRow([
    { text: '1.5. Код ОКТМО места нахождения ОПО', width: c1W },
    { text: info.oktmo || '—', width: c2W },
  ]);
  drawTableRow([
    { text: '1.6. Дата ввода объекта в эксплуатацию (при наличии сведений)', width: c1W },
    { text: formatRuDateDisplay(info.commissioningDate) || '—', width: c2W },
  ]);
  drawTableRow(
    [
      {
        text: '1.7. Собственник(и) ОПО (в случае, если заявитель владеет ОПО на ином законном основании)',
        width: CONTENT_W,
        bold: true,
      },
    ],
    { bg: '#f8fafc' }
  );
  drawTableRow([
    {
      text: '1.7.1. Полное наименование ЮЛ, ОПФ или ФИО ИП / физического лица',
      width: c1W,
    },
    { text: info.ownerName || '—', width: c2W },
  ]);
  drawTableRow([
    { text: '1.7.2. Идентификационный номер налогоплательщика (ИНН)', width: c1W },
    { text: info.ownerInn || '—', width: c2W },
  ]);

  // 2. Процессы
  drawHeading('2. Процессы (работы), которые осуществляются (выполняются) на ОПО (приложение 1 к 116-ФЗ)', {
    size: 21,
    spaceBefore: 18,
  });
  const pLabelW = CONTENT_W - 130;
  const pMarkW = 130;
  drawTableRow([
    { text: OPO_PROCESS_OPTIONS[0].label, width: pLabelW },
    { text: checkStr(info.processes.p21), width: pMarkW, center: true, bold: info.processes.p21 },
  ]);
  drawTableRow(
    [{ text: '2.2. Использование оборудования, работающего под избыточным давлением более 0,07 МПа', width: CONTENT_W, bold: true }],
    { bg: '#f8fafc' }
  );
  drawTableRow([
    { text: 'а) пара, газа (в газообразном, сжиженном состоянии)', width: pLabelW, indent: 18 },
    { text: checkStr(info.processes.p22a), width: pMarkW, center: true, bold: info.processes.p22a },
  ]);
  drawTableRow([
    { text: 'б) воды при температуре нагрева более 115 градусов Цельсия', width: pLabelW, indent: 18 },
    { text: checkStr(info.processes.p22b), width: pMarkW, center: true, bold: info.processes.p22b },
  ]);
  drawTableRow([
    {
      text: 'в) иных жидкостей при температуре, превышающей температуру их кипения при избыточном давлении 0,07 МПа',
      width: pLabelW,
      indent: 18,
    },
    { text: checkStr(info.processes.p22v), width: pMarkW, center: true, bold: info.processes.p22v },
  ]);
  drawTableRow([
    { text: OPO_PROCESS_OPTIONS[4].label, width: pLabelW },
    { text: checkStr(info.processes.p23), width: pMarkW, center: true, bold: info.processes.p23 },
  ]);
  drawTableRow([
    { text: OPO_PROCESS_OPTIONS[5].label, width: pLabelW },
    { text: checkStr(info.processes.p24), width: pMarkW, center: true, bold: info.processes.p24 },
  ]);
  drawTableRow([
    { text: OPO_PROCESS_OPTIONS[6].label, width: pLabelW },
    { text: checkStr(info.processes.p25), width: pMarkW, center: true, bold: info.processes.p25 },
  ]);
  drawTableRow([
    { text: OPO_PROCESS_OPTIONS[7].label, width: pLabelW },
    { text: checkStr(info.processes.p26), width: pMarkW, center: true, bold: info.processes.p26 },
  ]);

  // 3. Класс опасности
  drawHeading('3. Класс опасности ОПО и его числовое обозначение', { size: 21, spaceBefore: 18 });
  OPO_HAZARD_CLASS_OPTIONS.forEach((opt) => {
    const active = info.hazardClass === opt.value;
    drawTableRow([
      { text: opt.label, width: pLabelW, bold: active },
      { text: checkStr(active), width: pMarkW, center: true, bold: active },
    ]);
  });

  // 4. Классификация ОПО
  drawHeading('4. Классификация ОПО:', { size: 21, spaceBefore: 18 });
  OPO_CLASSIFICATION_OPTIONS.forEach((opt, idx) => {
    if (idx === 10) {
      drawTableRow(
        [
          {
            text: '4.11. Наличие факторов, предусмотренных пунктом 11 приложения 2 к Федеральному закону № 116-ФЗ',
            width: CONTENT_W,
            bold: true,
          },
        ],
        { bg: '#f8fafc' }
      );
    }
    const checked = info.classification[opt.key];
    drawTableRow([
      { text: opt.label, width: pLabelW, indent: opt.indent ? 18 : 0 },
      { text: checkStr(checked), width: pMarkW, center: true, bold: checked },
    ]);
  });

  // 5. Виды деятельности
  drawHeading('5. Виды деятельности, на осуществление которых требуется получение лицензии для эксплуатации ОПО', {
    size: 21,
    spaceBefore: 18,
  });
  OPO_LICENSE_OPTIONS.forEach((opt) => {
    const checked = info.licenses[opt.key];
    drawTableRow([
      { text: opt.label, width: pLabelW },
      { text: checkStr(checked), width: pMarkW, center: true, bold: checked },
    ]);
  });

  // 6. Состав ОПО
  drawHeading('6. Сведения о составе ОПО', { size: 21, spaceBefore: 18 });
  const compWidths = [58, 195, 165, 240, 300, 130]; // sum = 1088 = CONTENT_W
  drawTableRow(
    [
      { text: '№ п/п', width: compWidths[0], bold: true, center: true },
      { text: 'Наименование объекта, цеха, участка, здания, сооружения', width: compWidths[1], bold: true, center: true },
      { text: 'Краткая характеристика опасности (прил. 1 к 116-ФЗ)', width: compWidths[2], bold: true, center: true },
      { text: 'Опасное вещество; ТУ (тип, марка, рег. №, зав./инв. №)', width: compWidths[3], bold: true, center: true },
      { text: 'Характеристики ТУ / ОВ, годы изг. и ввода ТУ, ЗС', width: compWidths[4], bold: true, center: true },
      { text: 'Коды процессов (2.1–2.6)', width: compWidths[5], bold: true, center: true },
    ],
    { bg: '#f1f5f9', fontSize: 15, padY: 8 }
  );
  drawTableRow(
    [1, 2, 3, 4, 5, 6].map((n, idx) => ({
      text: String(n),
      width: compWidths[idx],
      bold: true,
      center: true,
    })),
    { fontSize: 15, padY: 6 }
  );
  const compRows = info.compositionRows.length > 0
    ? info.compositionRows
    : [{ id: 'empty', siteName: '—', hazardBrief: '', substanceAndDevices: '', characteristicsAndYears: '', processCodes: '' }];
  compRows.forEach((row, idx) => {
    drawTableRow(
      [
        { text: String(idx + 1), width: compWidths[0], center: true },
        { text: row.siteName || '', width: compWidths[1] },
        { text: row.hazardBrief || '', width: compWidths[2] },
        { text: row.substanceAndDevices || '', width: compWidths[3] },
        { text: row.characteristicsAndYears || '', width: compWidths[4] },
        { text: row.processCodes || '', width: compWidths[5], center: true },
      ],
      { fontSize: 15, padY: 8 }
    );
  });
  drawTableRow(
    [
      {
        text: `Суммарное количество опасного вещества по видам (в тоннах) на ОПО (табл. 1 и 2 прил. 2 к 116-ФЗ): ${
          info.totalHazardousSubstances || '—'
        }`,
        width: CONTENT_W,
      },
    ],
    { fontSize: 16, padY: 9 }
  );

  // 7. Опасные вещества < 500 м
  drawHeading(
    `7. Количество опасных веществ на ОПО (в тоннах), находящихся на расстоянии менее 500 метров на других ОПО заявителя или иной организации (при наличии): ${
      info.nearbyHazardousSubstances.trim() || 'нет'
    }`,
    { size: 18, spaceBefore: 16 }
  );

  // 8. Заявитель
  drawHeading('8. Заявитель', { size: 21, spaceBefore: 14 });
  if (orgType === 'individual_entrepreneur') {
    const ipW1 = 650;
    const ipW2 = CONTENT_W - ipW1;
    drawTableRow([{ text: IP_APPLICANT_LABELS.heading, width: CONTENT_W, bold: true }], { bg: '#f8fafc' });
    drawTableRow([
      { text: IP_APPLICANT_LABELS.fullName, width: ipW1 },
      { text: info.applicant.ipFullName || '—', width: ipW2 },
    ]);
    drawTableRow([
      { text: IP_APPLICANT_LABELS.inn, width: ipW1 },
      { text: info.applicant.ipInn || '—', width: ipW2 },
    ]);
    drawTableRow([
      { text: IP_APPLICANT_LABELS.ogrnip, width: ipW1 },
      { text: info.applicant.ipOgrnip || '—', width: ipW2 },
    ]);
    drawTableRow([
      { text: IP_APPLICANT_LABELS.passportAddress, width: ipW1 },
      { text: info.applicant.ipPassportAddress || '—', width: ipW2 },
    ]);
    drawTableRow([
      { text: IP_APPLICANT_LABELS.signature, width: ipW1 },
      { text: info.applicant.ipSignature || '', width: ipW2 },
    ]);
    drawTableRow([
      { text: IP_APPLICANT_LABELS.signDate, width: ipW1 },
      { text: formatRuDateDisplay(info.applicant.ipSignDate) || '—', width: ipW2 },
    ]);
  } else {
    const u0 = 96;
    const u1 = 560;
    const u2 = CONTENT_W - u0 - u1;
    drawTableRow(
      [
        { text: '8.1', width: u0, bold: true },
        { text: 'Юридическое лицо', width: u1, bold: true },
        { text: '', width: u2 },
      ],
      { bg: '#f8fafc' }
    );
    const ulItems: Array<[string, string, string]> = [
      ['8.1.1', 'Полное наименование юридического лица', info.applicant.orgFullName],
      ['8.1.2', 'Сокращенное наименование юридического лица (при наличии)', info.applicant.orgShortName],
      ['8.1.3', 'Идентификационный номер налогоплательщика (ИНН)', info.applicant.orgInn],
      ['8.1.4', 'Основной государственный регистрационный номер (ОГРН)', info.applicant.orgOgrn],
      ['8.1.5', 'Должность руководителя', info.applicant.directorPosition],
      ['8.1.6', 'Фамилия, имя и отчество (при наличии) руководителя юридического лица', info.applicant.directorFullName],
      [
        '8.1.7',
        'Адрес места нахождения юридического лица с указанием административно-территориальной единицы, населенного пункта, улицы, номера дома (корпуса, строения), соответствующего ему почтового индекса',
        info.applicant.orgAddress,
      ],
      ['8.1.8', 'Подпись руководителя юридического лица', info.applicant.directorSignature],
      ['8.1.9', 'Дата подписания', formatRuDateDisplay(info.applicant.signDate)],
    ];
    ulItems.forEach(([code, label, val]) => {
      drawTableRow([
        { text: code, width: u0 },
        { text: label, width: u1 },
        { text: val || (code === '8.1.8' ? '' : '—'), width: u2 },
      ]);
    });
  }

  ensureSpace(34);
  if (ctx) {
    ctx.font = '15px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = '#0f172a';
    const stampTxt = 'Место печати (при наличии)';
    ctx.fillText(stampTxt, PDF_W - MARGIN_X - ctx.measureText(stampTxt).width, curY + 22);
    curY += 32;
  }

  // 9. Реквизиты ОПО и территориального органа Ростехнадзора
  drawHeading('9. Реквизиты ОПО и территориального органа Ростехнадзора', { size: 21, spaceBefore: 18 });
  const rW1 = 580;
  const rW2 = CONTENT_W - rW1;
  const rtnItems: Array<[string, string]> = [
    ['9.1. Регистрационный номер', info.rtnDetails.regNumber],
    ['9.2. Временный номер (системный)', info.rtnDetails.tempNumber],
    ['9.3. Дата регистрации', formatRuDateDisplay(info.rtnDetails.regDate)],
    ['9.4. Дата внесения изменений', formatRuDateDisplay(info.rtnDetails.changeDate)],
    ['9.5. Полное наименование регистрирующего органа', info.rtnDetails.registeringBody],
    ['9.6. Должность уполномоченного лица', info.rtnDetails.authorizedPosition],
    ['9.7. Фамилия, имя, отчество (при наличии) уполномоченного лица', info.rtnDetails.authorizedFullName],
    ['9.8. Подпись уполномоченного лица', info.rtnDetails.authorizedSignature],
    ['9.10. Дата подписания уполномоченным лицом', formatRuDateDisplay(info.rtnDetails.authorizedSignDate)],
  ];
  rtnItems.forEach(([label, val]) => {
    drawTableRow([
      { text: label, width: rW1 },
      { text: val || '', width: rW2 },
    ]);
  });

  ensureSpace(34);
  if (ctx) {
    ctx.font = '15px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = '#0f172a';
    const stampTxt = 'Место печати (при наличии)';
    ctx.fillText(stampTxt, PDF_W - MARGIN_X - ctx.measureText(stampTxt).width, curY + 22);
    curY += 32;
  }

  // Footer reliability block
  ensureSpace(120);
  curY += 20;
  if (ctx) {
    ctx.font = 'bold 18px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText('Сведения, характеризующие ОПО, достоверны.', MARGIN_X, curY + 18);
    curY += 44;

    ctx.font = '17px "Times New Roman", Times, Georgia, serif';
    const signerText = info.reliabilitySigner || '_______________________________';
    ctx.fillText(`${signerText}`, MARGIN_X, curY + 17);
    ctx.fillText('________________', MARGIN_X + 540, curY + 17);
    const rDate = info.reliabilityDate
      ? formatRuDateDisplay(info.reliabilityDate)
      : '«____» ____________ 20____ г.';
    ctx.fillText(`${rDate}   М.П.`, MARGIN_X + 780, curY + 17);
    curY += 28;
    ctx.font = '13px "Times New Roman", Times, Georgia, serif';
    ctx.fillStyle = '#475569';
    ctx.fillText('должность, фамилия, имя, отчество (при наличии)', MARGIN_X + 60, curY + 13);
    ctx.fillText('(подпись)', MARGIN_X + 585, curY + 13);
  }

  // Page numbers
  pages.forEach((canvas, idx) => {
    const c = canvas.getContext('2d');
    if (!c) return;
    c.font = '14px "Times New Roman", Times, Georgia, serif';
    c.fillStyle = '#64748b';
    const label = `Страница ${idx + 1} из ${pages.length}`;
    const w = c.measureText(label).width;
    c.fillText(label, PDF_W - MARGIN_X - w, PDF_H - 36);
  });

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pages.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage();
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  });

  // Avoid unused warning
  void currentCanvas;
  void currentCtx;

  return pdf;
}

export function exportOpoCharacterizingPdf(
  info: OpoCharacterizingInfo,
  opo: HazardObject,
  org?: Organization
): boolean {
  const pdf = buildOpoCharacterizingPdfInstance(info, opo, org);
  if (!pdf) return false;
  pdf.save(opoCharacterizingFileName(opo, 'pdf'));
  return true;
}
