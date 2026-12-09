import type {
  HazardClass,
  OpoCharacterizingCompositionRow,
  OpoCharacterizingInfo,
  TechnicalDeviceNumberType,
} from '../types';
import type {
  RecognizedDocumentPayload,
  RecognizedField,
  RecognizedTechnicalDevicePayload,
} from './document-intake';

export interface PdfLayoutItem {
  str: string;
  x: number;
  y: number;
}

interface PageLayoutItem extends PdfLayoutItem {
  page: number;
}

interface LayoutCell {
  x: number;
  text: string;
}

interface LayoutLine {
  page: number;
  y: number;
  cells: LayoutCell[];
  text: string;
}

const field = (value = ''): RecognizedField => ({ value, sourceExcerpt: '' });

function clean(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/([A-ZА-Я0-9])\s*-\s*([A-ZА-Я0-9])/g, '$1-$2')
    .replace(/(\d),\s+(\d)/g, '$1,$2')
    .replace(/"\s+/g, '"')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

function buildLines(items: PageLayoutItem[]): LayoutLine[] {
  const byPage = new Map<number, PageLayoutItem[]>();
  for (const item of items) {
    const text = clean(item.str);
    if (!text) continue;
    const list = byPage.get(item.page) || [];
    list.push({ ...item, str: text });
    byPage.set(item.page, list);
  }

  const lines: LayoutLine[] = [];
  for (const [page, list] of byPage) {
    const sorted = [...list].sort((a, b) => b.y - a.y || a.x - b.x);
    let current: { y: number; cells: LayoutCell[] } | null = null;

    const flush = () => {
      if (!current) return;
      const cells = [...current.cells].sort((a, b) => a.x - b.x);
      lines.push({
        page,
        y: current.y,
        cells,
        text: cells.map((cell) => cell.text).join(' '),
      });
    };

    for (const item of sorted) {
      if (!current || Math.abs(current.y - item.y) > 4) {
        flush();
        current = { y: item.y, cells: [{ x: item.x, text: item.str }] };
      } else {
        current.cells.push({ x: item.x, text: item.str });
      }
    }
    flush();
  }

  return lines.sort((a, b) => a.page - b.page || b.y - a.y);
}

function isSectionLabel(text: string): boolean {
  return /^\d+(?:\.\d+)*\.?\s/.test(text) || /^[а-в]\)\s/.test(text);
}

function lineValue(line: LayoutLine, minX: number): string {
  return clean(
    line.cells
      .filter((cell) => cell.x >= minX)
      .map((cell) => cell.text)
      .join(' ')
  );
}

function extractField(lines: LayoutLine[], pattern: RegExp, minX = 300): string {
  const index = lines.findIndex((line) => pattern.test(line.text));
  if (index < 0) return '';

  const labelLine = lines[index];
  const parts: string[] = [];
  const sameLine = lineValue(labelLine, minX);
  if (sameLine) parts.push(sameLine);

  if (!sameLine && index > 0) {
    const previous = lines[index - 1];
    if (
      previous.page === labelLine.page &&
      Math.abs(previous.y - labelLine.y) <= 20 &&
      !isSectionLabel(previous.text)
    ) {
      const value = lineValue(previous, minX);
      if (value) parts.push(value);
    }
  }

  for (let i = index + 1; i < lines.length && i <= index + 12; i += 1) {
    const line = lines[i];
    if (Math.abs(labelLine.y - line.y) > 45) break;
    if (isSectionLabel(line.text)) break;
    const value = lineValue(line, minX);
    if (value) {
      parts.push(value);
    } else if (parts.length > 0) {
      break;
    }
  }
  return clean(parts.join(' ')).replace(/[,;]\s*$/, '');
}

function findItem(
  items: PageLayoutItem[],
  page: number,
  pattern: RegExp,
  options?: { xMax?: number; yMin?: number; yMax?: number }
): PdfLayoutItem | undefined {
  const xMax = options?.xMax ?? 140;
  const yMin = options?.yMin ?? -Infinity;
  const yMax = options?.yMax ?? Infinity;
  return items.find(
    (item) =>
      item.page === page &&
      item.x <= xMax &&
      item.y >= yMin &&
      item.y <= yMax &&
      pattern.test(clean(item.str))
  );
}

function hasMark(
  items: PageLayoutItem[],
  page: number,
  labelPattern: RegExp,
  nextLabelPattern: RegExp | null,
  labelOptions?: { xMax?: number; yMin?: number; yMax?: number }
): boolean {
  const label = findItem(items, page, labelPattern, labelOptions);
  if (!label) return false;

  const next = nextLabelPattern
    ? items
        .filter(
          (item) =>
            item.page === page &&
            item.x <= (labelOptions?.xMax ?? 140) &&
            item.y < label.y - 2 &&
            nextLabelPattern.test(clean(item.str))
        )
        .sort((a, b) => b.y - a.y)[0]
    : undefined;

  const endY = next?.y ?? 0;
  return items.some(
    (item) =>
      item.page === page &&
      item.x > 500 &&
      item.y > endY &&
      item.y <= label.y + 12 &&
      clean(item.str) === 'V'
  );
}

interface TableRow {
  siteName: string;
  hazardBrief: string;
  substanceAndDevices: string;
  characteristicsAndYears: string;
  processCodes: string;
}

function columnText(items: PageLayoutItem[], minX: number, maxX: number): string {
  return clean(
    [...items]
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .filter((item) => item.x >= minX && item.x < maxX)
      .map((item) => clean(item.str))
      .join(' ')
  );
}

function extractCompositionRows(items: PageLayoutItem[]): TableRow[] {
  const pageItems = items.filter((item) => item.page === 3);
  const markers = pageItems
    .filter(
      (item) =>
        item.x < 80 &&
        item.y > 340 &&
        item.y < 520 &&
        /^\d+\.$/.test(clean(item.str))
    )
    .sort((a, b) => b.y - a.y);
  if (markers.length === 0) return [];

  const summary = pageItems.find((item) => clean(item.str).startsWith('Суммарное'));

  return markers.map((marker, index) => {
    const nextMarker = markers[index + 1];
    const endY = nextMarker ? nextMarker.y : summary ? summary.y : 0;
    const band = pageItems.filter((item) => item.y > endY && item.y <= marker.y + 8);

    return {
      siteName: columnText(band, 75, 170),
      hazardBrief: columnText(band, 170, 270),
      substanceAndDevices: columnText(band, 270, 365),
      characteristicsAndYears: columnText(band, 365, 520),
      processCodes: columnText(band, 520, Infinity),
    };
  });
}

function extractYear(text: string, label: string): string {
  const match = text.match(new RegExp(`${label}\\s*[-–—]?\\s*(\\d{4})`, 'i'));
  return match?.[1] || '';
}

function deviceFromRow(row: TableRow): RecognizedTechnicalDevicePayload | null {
  const raw = row.substanceAndDevices;
  if (!raw) return null;

  const devicePart = raw.split(/\s+(?:Природный газ|по ГОСТ|ГОСТ\s)/i)[0].trim();
  if (!devicePart) return null;

  const factory = devicePart.match(/Зав\.?\s*№\s*([^\s,;]+)/i);
  const inventory = devicePart.match(/Инв\.?\s*№\s*([^\s,;]+)/i);
  const numberType: TechnicalDeviceNumberType | '' = factory
    ? 'factory'
    : inventory
    ? 'inventory'
    : '';

  const name = devicePart
    .replace(/Зав\.?\s*№.*$/i, '')
    .replace(/Инв\.?\s*№.*$/i, '')
    .trim();

  if (!name) return null;

  const characteristics = row.characteristicsAndYears
    .replace(/Год изготовления[\s\S]*?(?=Ввод в эксплуатацию|$)/i, '')
    .replace(/Ввод в эксплуатацию[\s\S]*$/i, '')
    .trim();

  return {
    name: field(name),
    brandModel: field(''),
    numberType: field(numberType),
    numberValue: field(factory?.[1] || inventory?.[1] || ''),
    regNumber: field(''),
    characteristics: field(characteristics),
    manufactureYear: field(extractYear(row.characteristicsAndYears, 'Год изготовления')),
    commissioningYear: field(extractYear(row.characteristicsAndYears, 'Ввод в эксплуатацию')),
  };
}

function emptyExpertise(): RecognizedDocumentPayload['expertise'] {
  return {
    objectType: field(),
    objectName: field(),
    conclusionTitle: field(),
    conclusionNumber: field(),
    conclusionDate: field(),
    validUntil: field(),
    expertOrgName: field(),
    expertOrgInn: field(),
    experts: field(),
    regNumber: field(),
    regDate: field(),
    verdict: field(),
  };
}

export function parseOpoCharacterizingDocument(
  pages: PdfLayoutItem[][]
): RecognizedDocumentPayload | null {
  const items = pages.flatMap((pageItems, pageIndex) =>
    pageItems.map((item) => ({ ...item, page: pageIndex + 1 }))
  );
  const allText = items.map((item) => clean(item.str)).join(' ');
  if (!/Сведения,\s*характеризующие\s+опасный\s+производственный\s+объект/i.test(allText)) {
    return null;
  }

  const lines = buildLines(items);
  const opoName = extractField(lines, /^1\.1\./);
  if (!opoName) return null;

  const typicalRaw = extractField(lines, /^1\.2\./);
  const typicalName = typicalRaw.replace(/\s*\(наименование[\s\S]*$/i, '').trim();
  const industryRaw = extractField(lines, /^1\.3\./);
  const industryCode = industryRaw.match(/^([IVX]+)\./)?.[1] || industryRaw;
  const opoAddress = extractField(lines, /^1\.4\./);
  const oktmo = extractField(lines, /^1\.5\./);
  const commissioningDate = extractField(lines, /^1\.6\./);
  const ownerName = extractField(lines, /^1\.7\.1\./);
  const ownerInn = extractField(lines, /^1\.7\.2\./);

  const orgFullName = extractField(lines, /^8\.1\.1/);
  const orgShortName = extractField(lines, /^8\.1\.2/);
  const orgInn = extractField(lines, /^8\.1\.3/);
  const orgOgrn = extractField(lines, /^8\.1\.4/);
  const directorPosition = extractField(lines, /^8\.1\.5/);
  const directorFullName = extractField(lines, /^8\.1\.6/);
  const orgAddress = extractField(lines, /^8\.1\.7/);

  const regNumber = extractField(lines, /^9\.1\./);
  const tempNumber = extractField(lines, /^9\.2\./);
  const regDate = extractField(lines, /^9\.3\./);
  const changeDate = extractField(lines, /^9\.4\./);
  const registeringBody = extractField(lines, /^9\.5\./);

  const processes = {
    p21: hasMark(items, 1, /^2\.1\./, /^2\.2\./),
    p22a: hasMark(items, 1, /^а\)$/, /^б\)$/, { yMin: 130, yMax: 160 }),
    p22b: hasMark(items, 1, /^б\)$/, /^в\)$/, { yMin: 110, yMax: 140 }),
    p22v: hasMark(items, 1, /^в\)$/, /^2\.3\./, { yMin: 90, yMax: 120 }),
    p23: hasMark(items, 1, /^2\.3\./, /^2\.4\./, { yMin: 40, yMax: 90 }),
    p24: hasMark(items, 2, /^2\.4\./, /^2\.5\./),
    p25: hasMark(items, 2, /^2\.5\./, /^2\.6\./),
    p26: hasMark(items, 2, /^2\.6\./, /^3\./),
  };

  const hazardClass: HazardClass = hasMark(items, 2, /^3\.1\./, /^3\.2\./)
    ? 'I'
    : hasMark(items, 2, /^3\.2\./, /^3\.3\./)
    ? 'II'
    : hasMark(items, 2, /^3\.3\./, /^3\.4\./)
    ? 'III'
    : 'IV';

  const classification = {
    c41: hasMark(items, 2, /^4\.1\./, /^4\.2\./),
    c42: hasMark(items, 2, /^4\.2\./, /^4\.3\./),
    c43: hasMark(items, 2, /^4\.3\./, /^4\.4\./),
    c44: hasMark(items, 2, /^4\.4\./, /^4\.5\./),
    c45: hasMark(items, 2, /^4\.5\./, /^4\.6\./),
    c46: hasMark(items, 2, /^4\.6\./, /^4\.7\./),
    c47: hasMark(items, 2, /^4\.7\./, /^4\.8\./),
    c48: hasMark(items, 2, /^4\.8\./, /^4\.9\./),
    c49: hasMark(items, 2, /^4\.9\./, /^4\.10\./),
    c410: hasMark(items, 2, /^4\.10\./, /^4\.11\./),
    c411Oopt: false,
    c411Shelf: false,
    c411Waters: false,
    c411ArtificialIsland: false,
    c412: hasMark(items, 2, /^4\.12\./, /^5\./),
  };

  const licenses = {
    l51: hasMark(items, 2, /^5\.1\./, /^5\.2\./),
    l52: hasMark(items, 2, /^5\.2\./, /^5\.3\./),
    l53: hasMark(items, 2, /^5\.3\./, null),
  };

  const tableRows = extractCompositionRows(items);
  const compositionRows: OpoCharacterizingCompositionRow[] = tableRows.map((row, index) => ({
    id: `opo-comp-${index + 1}`,
    siteName: row.siteName,
    hazardBrief: row.hazardBrief,
    substanceAndDevices: row.substanceAndDevices,
    characteristicsAndYears: row.characteristicsAndYears,
    processCodes: row.processCodes,
  }));

  const technicalDevices = tableRows
    .map(deviceFromRow)
    .filter((device): device is RecognizedTechnicalDevicePayload => Boolean(device));

  const summaryLine = lines.find((line) => line.text.startsWith('Суммарное'));
  const totalHazardousSubstances = summaryLine
    ? clean(
        summaryLine.cells
          .filter((cell) => cell.x > 500)
          .map((cell) => cell.text)
          .join(' ')
      )
    : '';

  const characterizingInfo: OpoCharacterizingInfo = {
    fullName: opoName,
    typicalName,
    industryCode,
    address: opoAddress,
    oktmo,
    commissioningDate,
    ownerName,
    ownerInn,
    processes,
    hazardClass,
    classification,
    licenses,
    compositionRows,
    totalHazardousSubstances,
    nearbyHazardousSubstances: '',
    applicant: {
      orgFullName,
      orgShortName,
      orgInn,
      orgOgrn,
      directorPosition,
      directorFullName,
      orgAddress,
      directorSignature: '',
      signDate: '',
      ipFullName: '',
      ipInn: '',
      ipOgrnip: '',
      ipPassportAddress: '',
      ipSignature: '',
      ipSignDate: '',
    },
    rtnDetails: {
      regNumber,
      tempNumber,
      regDate,
      changeDate,
      registeringBody,
      authorizedPosition: '',
      authorizedFullName: '',
      authorizedSignature: '',
      authorizedSignDate: '',
    },
    reliabilitySigner: directorFullName,
    reliabilityDate: '',
  };

  return {
    detectedDocKind: 'Сведения, характеризующие ОПО',
    summary: `Сведения, характеризующие ОПО «${opoName}»; технических устройств: ${technicalDevices.length}`,
    isScanOrImage: false,
    organization: {
      fullName: field(orgFullName),
      shortName: field(orgShortName),
      inn: field(orgInn),
      kpp: field(''),
      ogrn: field(orgOgrn),
      legalAddress: field(orgAddress),
      actualAddress: field(''),
      director: field(directorFullName),
      directorPosition: field(directorPosition),
      phone: field(''),
      email: field(''),
      contactPerson: field(''),
      bankName: field(''),
      bik: field(''),
      settlementAccount: field(''),
      correspondentAccount: field(''),
    },
    hazardObject: {
      name: field(opoName),
      regNumber: field(regNumber),
      hazardClass: field(hazardClass),
      address: field(opoAddress),
      operatingOrgName: field(orgFullName),
      operatingOrgInn: field(orgInn),
      additionalCharacteristics: field(''),
    },
    expertise: emptyExpertise(),
    document: {
      docType: field('Сведения, характеризующие ОПО'),
      title: field('Сведения, характеризующие опасный производственный объект'),
      docNumber: field(''),
      docDate: field(''),
      organizationName: field(orgFullName),
      opoRef: field(regNumber || opoName),
      taskOrProjectHint: field(''),
      validUntil: field(''),
      version: field('1'),
    },
    technicalDevices,
    opoCharacterizing: characterizingInfo,
  };
}
