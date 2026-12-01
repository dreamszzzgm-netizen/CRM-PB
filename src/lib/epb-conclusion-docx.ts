import JSZip from 'jszip';
import type {
  ExpertiseParticipant,
  ExpertiseType,
  ExpertOrgProfile,
  HazardObject,
  Organization,
} from '../types';

export interface EpbConclusionExpertInput {
  fullName: string;
  role: string;
  certificateType?: string;
  certificateNumber?: string;
  attestationArea?: string;
  category?: string;
  issuedAt?: string;
  validUntil?: string;
}

export interface EpbConclusionDocxInput {
  expertOrg: ExpertOrgProfile;
  customerOrg?: Partial<Organization>;
  opo?: Partial<HazardObject>;
  conclusionNumber?: string;
  expertiseName: string;
  expertiseType: ExpertiseType;
  objectSerialNumber?: string;
  objectUsageMode?: 'planned' | 'operating';
  date?: string;
  regNumber?: string;
  orderNumber?: string;
  orderDate?: string;
  experts: EpbConclusionExpertInput[];
}

const MONTHS_GENITIVE_RU = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];

function escapeXml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatDateRu(iso?: string): string {
  const clean = (iso || '').trim();
  if (!clean) return '';
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}.${match[2]}.${match[1]}`;
  }
  return clean;
}

function formatQuoteDateRu(iso?: string): string {
  const clean = (iso || '').trim();
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    const year = new Date().getFullYear();
    return `«__» __________ ${year} г.`;
  }
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const monthName = MONTHS_GENITIVE_RU[monthIdx] || match[2];
  return `«${day}» ${monthName} ${year} г.`;
}

function extractYear(iso?: string): string {
  const match = (iso || '').trim().match(/^(\d{4})/);
  return match ? match[1] : String(new Date().getFullYear());
}

export function getTitleTypeSubtitle(
  type: ExpertiseType,
  usageMode: 'planned' | 'operating' = 'planned'
): string {
  switch (type) {
    case 'ТУ':
      return usageMode === 'operating'
        ? 'НА ТЕХНИЧЕСКОЕ УСТРОЙСТВО, ПРИМЕНЯЕМОЕ НА ОПАСНОМ ПРОИЗВОДСТВЕННОМ ОБЪЕКТЕ'
        : 'НА ТЕХНИЧЕСКОЕ УСТРОЙСТВО, ПЛАНИРУЕМОЕ К ПРИМЕНЕНИЮ НА ОПАСНОМ ПРОИЗВОДСТВЕННОМ ОБЪЕКТЕ';
    case 'ЗС':
      return 'НА ЗДАНИЯ И СООРУЖЕНИЯ НА ОПАСНОМ ПРОИЗВОДСТВЕННОМ ОБЪЕКТЕ';
    case 'ТП':
      return 'НА ДОКУМЕНТАЦИЮ НА ТЕХНИЧЕСКОЕ ПЕРЕВООРУЖЕНИЕ ОПАСНОГО ПРОИЗВОДСТВЕННОГО ОБЪЕКТА';
    case 'ДК':
      return 'НА ДОКУМЕНТАЦИЮ НА КОНСЕРВАЦИЮ ОПАСНОГО ПРОИЗВОДСТВЕННОГО ОБЪЕКТА';
    case 'ДЛ':
      return 'НА ДОКУМЕНТАЦИЮ НА ЛИКВИДАЦИЮ ОПАСНОГО ПРОИЗВОДСТВЕННОГО ОБЪЕКТА';
    default:
      return 'НА ОПАСНОМ ПРОИЗВОДСТВЕННОМ ОБЪЕКТЕ';
  }
}

export function parseRegNumberBoxCells(
  regNumber?: string,
  fallbackYear?: string
): { g1: string[]; g2: string[]; g3: string[]; g4: string[] } {
  const yearChars = (fallbackYear || String(new Date().getFullYear()))
    .padEnd(4, ' ')
    .slice(0, 4)
    .split('');

  const clean = (regNumber || '').trim();
  if (!clean) {
    return {
      g1: ['', ''],
      g2: ['', ''],
      g3: ['', '', '', '', ''],
      g4: yearChars,
    };
  }

  const parts = clean.split(/[-/\s]+/).filter(Boolean);
  if (parts.length >= 4) {
    const padChars = (s: string, len: number) =>
      s
        .slice(0, len)
        .padEnd(len, ' ')
        .split('')
        .map((c) => (c === ' ' ? '' : c));
    return {
      g1: padChars(parts[0], 2),
      g2: padChars(parts[1], 2),
      g3: padChars(parts[2], 5),
      g4: padChars(parts[3], 4),
    };
  }

  const compact = clean.replace(/[-/\s]+/g, '');
  const pick = (start: number, len: number) =>
    Array.from({ length: len }, (_, i) => compact[start + i] || '');

  return {
    g1: pick(0, 2),
    g2: pick(2, 2),
    g3: pick(4, 5),
    g4: compact.length > 9 ? pick(9, 4) : yearChars,
  };
}

function rFonts() {
  return '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>';
}

interface RunOptions {
  bold?: boolean;
  underline?: boolean;
  italic?: boolean;
  sz?: number; // half-points (e.g. 24 = 12pt)
}

function runXml(text: string, opts: RunOptions = {}): string {
  const sz = opts.sz ?? 22;
  const parts = [
    rFonts(),
    opts.bold ? '<w:b/><w:bCs/>' : '',
    opts.italic ? '<w:i/><w:iCs/>' : '',
    opts.underline ? '<w:u w:val="single"/>' : '',
    `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`,
  ]
    .filter(Boolean)
    .join('');

  return `<w:r><w:rPr>${parts}</w:rPr><w:t xml:space="preserve">${escapeXml(
    text
  )}</w:t></w:r>`;
}

interface ParaOptions {
  align?: 'left' | 'center' | 'right' | 'both';
  before?: number;
  after?: number;
  line?: number;
  firstLine?: number;
  keepNext?: boolean;
}

function paraXml(runs: string, opts: ParaOptions = {}): string {
  const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const spacingAttrs = [
    opts.before !== undefined ? `w:before="${opts.before}"` : '',
    opts.after !== undefined ? `w:after="${opts.after}"` : 'w:after="0"',
    opts.line !== undefined ? `w:line="${opts.line}" w:lineRule="auto"` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const ind =
    opts.firstLine !== undefined
      ? `<w:ind w:firstLine="${opts.firstLine}"/>`
      : '';
  const keepNext = opts.keepNext ? '<w:keepNext/>' : '';
  const pPr = `<w:pPr>${keepNext}<w:spacing ${spacingAttrs}/>${ind}${jc}</w:pPr>`;
  return `<w:p>${pPr}${runs}</w:p>`;
}

const BORDER_SINGLE_4 = 'w:val="single" w:sz="4" w:space="0" w:color="000000"';
const BORDER_NONE = 'w:val="none" w:sz="0" w:space="0" w:color="auto"';

const ALL_BORDERS_SINGLE = `<w:tblBorders>
  <w:top ${BORDER_SINGLE_4}/>
  <w:left ${BORDER_SINGLE_4}/>
  <w:bottom ${BORDER_SINGLE_4}/>
  <w:right ${BORDER_SINGLE_4}/>
  <w:insideH ${BORDER_SINGLE_4}/>
  <w:insideV ${BORDER_SINGLE_4}/>
</w:tblBorders>`;

const NO_BORDERS = `<w:tblBorders>
  <w:top ${BORDER_NONE}/>
  <w:left ${BORDER_NONE}/>
  <w:bottom ${BORDER_NONE}/>
  <w:right ${BORDER_NONE}/>
  <w:insideH ${BORDER_NONE}/>
  <w:insideV ${BORDER_NONE}/>
</w:tblBorders>`;

const CELL_MARGINS = `<w:tblCellMar>
  <w:top w:w="70" w:type="dxa"/>
  <w:left w:w="100" w:type="dxa"/>
  <w:bottom w:w="70" w:type="dxa"/>
  <w:right w:w="100" w:type="dxa"/>
</w:tblCellMar>`;

interface CellOptions {
  widthDxa: number;
  colSpan?: number;
  vAlign?: 'top' | 'center' | 'bottom';
  borders?: string;
  shading?: string;
}

function cellXml(contentXml: string, opts: CellOptions): string {
  const gridSpan =
    opts.colSpan && opts.colSpan > 1 ? `<w:gridSpan w:val="${opts.colSpan}"/>` : '';
  const vAlign = opts.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : '';
  const tcBorders = opts.borders ? `<w:tcBorders>${opts.borders}</w:tcBorders>` : '';
  const shd = opts.shading
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>`
    : '';
  return `<w:tc>
    <w:tcPr>
      <w:tcW w:w="${opts.widthDxa}" w:type="dxa"/>
      ${gridSpan}
      ${tcBorders}
      ${shd}
      ${vAlign}
    </w:tcPr>
    ${contentXml}
  </w:tc>`;
}

function buildHeader2Xml(
  objectLabel: string,
  expertOrgShort: string,
  conclusionNumber: string
): string {
  // Content width ~ 9638 dxa
  const c1 = 3800;
  const c2 = 3400;
  const c3 = 2438;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="9638" w:type="dxa"/>
      ${ALL_BORDERS_SINGLE}
      <w:tblCellMar>
        <w:top w:w="40" w:type="dxa"/>
        <w:left w:w="80" w:type="dxa"/>
        <w:bottom w:w="40" w:type="dxa"/>
        <w:right w:w="80" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="${c1}"/>
      <w:gridCol w:w="${c2}"/>
      <w:gridCol w:w="${c3}"/>
    </w:tblGrid>
    <w:tr>
      ${cellXml(paraXml(runXml(objectLabel || 'Объект экспертизы', { sz: 18 }), { align: 'center' }), {
        widthDxa: c1,
        vAlign: 'center',
      })}
      ${cellXml(paraXml(runXml(expertOrgShort || 'Экспертная организация', { sz: 18 }), { align: 'center' }), {
        widthDxa: c2,
        vAlign: 'center',
      })}
      ${cellXml(
        paraXml(
          runXml(
            `Заключение ЭПБ${conclusionNumber ? `\n№ ${conclusionNumber}` : ''}`,
            { sz: 18 }
          ),
          { align: 'center' }
        ),
        { widthDxa: c3, vAlign: 'center' }
      )}
    </w:tr>
  </w:tbl>
  ${paraXml('', { after: 80 })}
</w:hdr>`;
}

function buildFooter2Xml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr><w:jc w:val="right"/></w:pPr>
    <w:r>
      <w:rPr>${rFonts()}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
      <w:fldChar w:fldCharType="begin"/>
    </w:r>
    <w:r>
      <w:rPr>${rFonts()}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
      <w:instrText xml:space="preserve"> PAGE </w:instrText>
    </w:r>
    <w:r>
      <w:rPr>${rFonts()}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
      <w:fldChar w:fldCharType="separate"/>
    </w:r>
    <w:r>
      <w:rPr>${rFonts()}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
      <w:t>2</w:t>
    </w:r>
    <w:r>
      <w:rPr>${rFonts()}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr>
      <w:fldChar w:fldCharType="end"/>
    </w:r>
  </w:p>
</w:ftr>`;
}

export function buildEpbConclusionXmlParts(input: EpbConclusionDocxInput): {
  documentXml: string;
  header2Xml: string;
  footer2Xml: string;
} {
  const {
    expertOrg,
    customerOrg,
    opo,
    conclusionNumber = '',
    expertiseName,
    expertiseType,
    objectSerialNumber = '',
    objectUsageMode = 'planned',
    date = '',
    regNumber = '',
    orderNumber = '',
    orderDate = '',
    experts,
  } = input;

  const year = extractYear(date);
  const fullObjectName = objectSerialNumber.trim()
    ? `${expertiseName.trim()}, зав. № ${objectSerialNumber.trim()}`
    : expertiseName.trim();

  const operatingOrgDisplay = (
    customerOrg?.shortName ||
    customerOrg?.name ||
    ''
  ).trim();

  const expertOrgShort = (
    expertOrg.shortName ||
    expertOrg.fullName ||
    ''
  ).trim();

  const innKppParts = [
    expertOrg.inn.trim() ? expertOrg.inn.trim() : '',
    expertOrg.kpp.trim() ? expertOrg.kpp.trim() : '',
  ].filter(Boolean);
  const innKppLine =
    innKppParts.length > 0 ? `ИНН/КПП ${innKppParts.join(' / ')}` : '';

  const phoneEmailParts = [
    expertOrg.phone.trim() ? `телефон: ${expertOrg.phone.trim()}` : '',
    expertOrg.email.trim() ? expertOrg.email.trim() : '',
  ].filter(Boolean);
  const phoneEmailLine = phoneEmailParts.join(', ');

  // Page 1 usable width with margins left=1134, right=1134 on 11906 A4 = 9638 dxa
  const W = 9638;

  // 1. Expert organization title header (Page 1)
  const headerLinesXml: string[] = [];
  if (expertOrg.fullName.trim()) {
    headerLinesXml.push(
      paraXml(runXml(expertOrg.fullName.trim(), { bold: true, underline: true, sz: 28 }), {
        align: 'center',
        after: 40,
        line: 240,
      })
    );
  }
  if (expertOrg.legalAddress.trim()) {
    headerLinesXml.push(
      paraXml(runXml(`Юридический адрес: ${expertOrg.legalAddress.trim()}`, { sz: 18 }), {
        align: 'center',
        after: 20,
      })
    );
  }
  if (expertOrg.postalAddress.trim()) {
    headerLinesXml.push(
      paraXml(runXml(`Почтовый адрес: ${expertOrg.postalAddress.trim()}`, { sz: 18 }), {
        align: 'center',
        after: 20,
      })
    );
  }
  if (innKppLine) {
    headerLinesXml.push(
      paraXml(runXml(innKppLine, { sz: 18 }), {
        align: 'center',
        after: 20,
      })
    );
  }
  if (phoneEmailLine) {
    headerLinesXml.push(
      paraXml(runXml(phoneEmailLine, { sz: 18 }), {
        align: 'center',
        after: 60,
      })
    );
  }
  if (headerLinesXml.length === 0) {
    headerLinesXml.push(
      paraXml(runXml('Наименование экспертной организации', { bold: true, underline: true, sz: 26 }), {
        align: 'center',
        after: 120,
      })
    );
  }

  // 2. Title block
  const titleBlockXml = [
    paraXml(
      runXml(
        `ЗАКЛЮЧЕНИЕ${conclusionNumber.trim() ? ` № ${conclusionNumber.trim()}` : ' № ___'}`,
        { bold: true, sz: 24 }
      ),
      { align: 'center', before: 320, after: 40 }
    ),
    paraXml(runXml('ЭКСПЕРТИЗЫ ПРОМЫШЛЕННОЙ БЕЗОПАСНОСТИ', { bold: true, sz: 24 }), {
      align: 'center',
      after: 40,
    }),
    paraXml(runXml(getTitleTypeSubtitle(expertiseType, objectUsageMode), { bold: true, sz: 22 }), {
      align: 'center',
      after: 220,
      line: 240,
    }),
  ].join('');

  // 3. Control object name with bottom line + caption
  const controlObjectTableXml = `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${W}" w:type="dxa"/>
      ${NO_BORDERS}
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="${W}"/></w:tblGrid>
    <w:tr>
      ${cellXml(
        paraXml(runXml(fullObjectName || '—', { bold: true, sz: 24 }), {
          align: 'center',
          after: 40,
        }),
        {
          widthDxa: W,
          borders: `<w:bottom ${BORDER_SINGLE_4}/>`,
        }
      )}
    </w:tr>
  </w:tbl>
  ${paraXml(runXml('(наименование объекта контроля)', { sz: 18 }), {
    align: 'center',
    before: 30,
    after: 220,
  })}`;

  // 4. 5-row OPO & Operating org table
  const opoCol1 = 3600;
  const opoCol2 = W - opoCol1;
  const opoRows: Array<[string, string]> = [
    ['Наименование ОПО', opo?.name?.trim() || ''],
    ['Регистрационный номер ОПО', opo?.regNumber?.trim() || ''],
    ['Класс опасности ОПО', opo?.hazardClass?.trim() || ''],
    ['Местонахождение (адрес) ОПО', opo?.address?.trim() || ''],
    ['Эксплуатирующая организация', operatingOrgDisplay],
  ];

  const opoTableXml = `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${W}" w:type="dxa"/>
      ${NO_BORDERS}
      <w:tblCellMar>
        <w:top w:w="50" w:type="dxa"/>
        <w:left w:w="60" w:type="dxa"/>
        <w:bottom w:w="50" w:type="dxa"/>
        <w:right w:w="60" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="${opoCol1}"/>
      <w:gridCol w:w="${opoCol2}"/>
    </w:tblGrid>
    ${opoRows
      .map(
        ([label, val]) => `<w:tr>
          ${cellXml(paraXml(runXml(label, { bold: true, sz: 22 })), {
            widthDxa: opoCol1,
            vAlign: 'top',
          })}
          ${cellXml(paraXml(runXml(val, { sz: 22 })), {
            widthDxa: opoCol2,
            vAlign: 'top',
          })}
        </w:tr>`
      )
      .join('')}
  </w:tbl>`;

  // 5. Reg. № grid boxes
  const regBoxes = parseRegNumberBoxCells(regNumber, year);
  const boxW = 360;
  const gapW = 240;
  const labelW = 1400;
  const padLeft = 600;
  const regGridCols = [
    padLeft,
    labelW,
    boxW,
    boxW,
    gapW,
    boxW,
    boxW,
    gapW,
    boxW,
    boxW,
    boxW,
    boxW,
    boxW,
    gapW,
    boxW,
    boxW,
    boxW,
    boxW,
  ];
  const regTotalW = regGridCols.reduce((a, b) => a + b, 0);

  const boxCell = (ch: string) =>
    cellXml(
      paraXml(runXml(ch, { bold: true, sz: 22 }), { align: 'center' }),
      {
        widthDxa: boxW,
        vAlign: 'center',
        borders: `<w:top ${BORDER_SINGLE_4}/><w:left ${BORDER_SINGLE_4}/><w:bottom ${BORDER_SINGLE_4}/><w:right ${BORDER_SINGLE_4}/>`,
      }
    );
  const gapCell = (w: number) =>
    cellXml(paraXml(''), { widthDxa: w, vAlign: 'center' });

  const regNumberRowXml = `${paraXml('', { after: 200 })}
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="${regTotalW}" w:type="dxa"/>
      ${NO_BORDERS}
      <w:tblCellMar>
        <w:top w:w="50" w:type="dxa"/>
        <w:left w:w="20" w:type="dxa"/>
        <w:bottom w:w="50" w:type="dxa"/>
        <w:right w:w="20" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid>
      ${regGridCols.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}
    </w:tblGrid>
    <w:tr>
      ${gapCell(padLeft)}
      ${cellXml(paraXml(runXml('Рег. №', { bold: true, sz: 22 }), { align: 'right' }), {
        widthDxa: labelW,
        vAlign: 'center',
      })}
      ${regBoxes.g1.map(boxCell).join('')}
      ${gapCell(gapW)}
      ${regBoxes.g2.map(boxCell).join('')}
      ${gapCell(gapW)}
      ${regBoxes.g3.map(boxCell).join('')}
      ${gapCell(gapW)}
      ${regBoxes.g4.map(boxCell).join('')}
    </w:tr>
  </w:tbl>`;

  // 6. Signature block & City/Year footer on Page 1
  const directorPos = (expertOrg.directorPosition || 'Генеральный директор').trim();
  const directorName = expertOrg.directorName.trim();
  const quoteDate = formatQuoteDateRu(date);
  const cityLine = [expertOrg.city.trim(), `${year} г.`].filter(Boolean).join(' ');

  const signatureXml = [
    paraXml('', { after: 720 }),
    paraXml(runXml(directorPos, { sz: 22 }), { align: 'right', after: 30 }),
    expertOrgShort
      ? paraXml(runXml(expertOrgShort, { sz: 22 }), { align: 'right', after: 30 })
      : '',
    paraXml(
      runXml(directorName ? `________ ${directorName}` : '________ /________________/', {
        sz: 22,
      }),
      { align: 'right', after: 30 }
    ),
    paraXml(runXml(quoteDate, { sz: 22 }), { align: 'right', after: 900 }),
    paraXml(runXml(cityLine, { bold: true, sz: 22 }), { align: 'center', after: 0 }),
  ]
    .filter(Boolean)
    .join('');

  // Section 1 break (Page 1 with outer border)
  const section1BreakXml = `<w:p>
    <w:pPr>
      <w:sectPr>
        <w:type w:val="nextPage"/>
        <w:pgSz w:w="11906" w:h="16838"/>
        <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>
        <w:pgBorders w:offsetFrom="page">
          <w:top w:val="single" w:sz="12" w:space="24" w:color="000000"/>
          <w:left w:val="single" w:sz="12" w:space="24" w:color="000000"/>
          <w:bottom w:val="single" w:sz="12" w:space="24" w:color="000000"/>
          <w:right w:val="single" w:sz="12" w:space="24" w:color="000000"/>
        </w:pgBorders>
      </w:sectPr>
    </w:pPr>
  </w:p>`;

  // ==================== PAGE 2 ====================
  // 1.2 Сведения об экспертной организации
  const orgCol1 = 3400;
  const orgCol2 = W - orgCol1;
  const orgDisplay12 =
    expertOrg.fullName.trim() && expertOrg.shortName.trim()
      ? `${expertOrg.fullName.trim()} (${expertOrg.shortName.trim()})`
      : expertOrg.fullName.trim() || expertOrg.shortName.trim();

  const licenseParts = [
    expertOrg.licenseNumber.trim() ? `№ ${expertOrg.licenseNumber.trim()}` : '',
    expertOrg.licenseDate.trim() ? `от ${formatDateRu(expertOrg.licenseDate)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const licenseSubParts = [
    expertOrg.licenseTempNumber.trim()
      ? `временный ${expertOrg.licenseTempNumber.trim()}`
      : '',
    expertOrg.licenseTerm.trim()
      ? `срок действия - ${expertOrg.licenseTerm.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join(', ');
  const licenseDisplay = [
    licenseParts,
    licenseSubParts ? `(${licenseSubParts})` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const section12Xml = [
    paraXml(runXml('1.2 Сведения об экспертной организации', { bold: true, sz: 22 }), {
      before: 60,
      after: 100,
      firstLine: 420,
      keepNext: true,
    }),
    `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="${W}" w:type="dxa"/>
        ${ALL_BORDERS_SINGLE}
        ${CELL_MARGINS}
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="${orgCol1}"/>
        <w:gridCol w:w="${orgCol2}"/>
      </w:tblGrid>
      <w:tr>
        ${cellXml(paraXml(runXml('Наименование организации', { bold: true, sz: 20 })), {
          widthDxa: orgCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(orgDisplay12, { sz: 20 })), {
          widthDxa: orgCol2,
          vAlign: 'top',
        })}
      </w:tr>
      <w:tr>
        ${cellXml(
          paraXml(
            runXml(
              'Дата выдачи и номер лицензии на деятельность по проведению экспертизы промышленной безопасности',
              { bold: true, sz: 20 }
            )
          ),
          { widthDxa: orgCol1, vAlign: 'top' }
        )}
        ${cellXml(paraXml(runXml(licenseDisplay, { sz: 20 })), {
          widthDxa: orgCol2,
          vAlign: 'top',
        })}
      </w:tr>
      <w:tr>
        ${cellXml(
          paraXml(
            runXml('Сведения о лаборатории неразрушающего контроля', { bold: true, sz: 20 }),
            { align: 'center' }
          ),
          { widthDxa: W, colSpan: 2, vAlign: 'center' }
        )}
      </w:tr>
      <w:tr>
        ${cellXml(paraXml(runXml('Свидетельство об аттестации №', { sz: 20 })), {
          widthDxa: orgCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(expertOrg.lnkCertNumber.trim(), { sz: 20 })), {
          widthDxa: orgCol2,
          vAlign: 'top',
        })}
      </w:tr>
      <w:tr>
        ${cellXml(paraXml(runXml('Дата регистрации', { sz: 20 })), {
          widthDxa: orgCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(formatDateRu(expertOrg.lnkRegDate), { sz: 20 })), {
          widthDxa: orgCol2,
          vAlign: 'top',
        })}
      </w:tr>
      <w:tr>
        ${cellXml(paraXml(runXml('Свидетельство действительно', { sz: 20 })), {
          widthDxa: orgCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(formatDateRu(expertOrg.lnkValidUntil), { sz: 20 })), {
          widthDxa: orgCol2,
          vAlign: 'top',
        })}
      </w:tr>
    </w:tbl>`,
  ].join('');

  // 1.3 Сведения об экспертах
  const minExpertCols = Math.max(experts.length, 3);
  const expListPadded: Array<EpbConclusionExpertInput | null> = Array.from(
    { length: minExpertCols },
    (_, i) => experts[i] || null
  );
  const expLabelCol = 2300;
  const expDataCol = Math.floor((W - expLabelCol) / minExpertCols);
  const expCols = [
    expLabelCol,
    ...Array.from({ length: minExpertCols }, (_, idx) =>
      idx === minExpertCols - 1
        ? W - expLabelCol - expDataCol * (minExpertCols - 1)
        : expDataCol
    ),
  ];

  const certDisplay = (exp: EpbConclusionExpertInput | null): string => {
    if (!exp) return 'Удостоверение';
    const type = (exp.certificateType || 'Удостоверение').trim();
    const num = (exp.certificateNumber || '').trim();
    return num ? `${type} ${num}` : type;
  };

  const expertTableRows: Array<{
    label: string;
    getVal: (exp: EpbConclusionExpertInput | null) => string;
    center?: boolean;
  }> = [
    { label: 'Ф.И.О.:', getVal: (e) => e?.fullName || '' },
    { label: 'Полномочия в рамках экспертизы:', getVal: (e) => e?.role || '' },
    {
      label: 'Сведения о квалификационной аттестации:',
      getVal: certDisplay,
      center: true,
    },
    { label: 'Область аттестации:', getVal: (e) => e?.attestationArea || '' },
    { label: 'Категория', getVal: (e) => e?.category || '' },
    { label: 'Выдано:', getVal: (e) => formatDateRu(e?.issuedAt) },
    { label: 'Срок действия:', getVal: (e) => formatDateRu(e?.validUntil) },
  ];

  const orderIntroText = `В соответствии с приказом № ${
    orderNumber.trim() || '___'
  } от ${
    orderDate.trim() ? formatDateRu(orderDate) : '__________'
  } экспертиза промышленной безопасности проведена следующими специалистами:`;

  const section13Xml = [
    paraXml(runXml('1.3 Сведения об экспертах', { bold: true, sz: 22 }), {
      before: 200,
      after: 80,
      firstLine: 420,
      keepNext: true,
    }),
    paraXml(runXml(orderIntroText, { sz: 21 }), {
      align: 'both',
      after: 100,
      firstLine: 420,
      line: 240,
      keepNext: true,
    }),
    `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="${W}" w:type="dxa"/>
        ${ALL_BORDERS_SINGLE}
        ${CELL_MARGINS}
      </w:tblPr>
      <w:tblGrid>
        ${expCols.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}
      </w:tblGrid>
      ${expertTableRows
        .map(
          (row, rowIdx) => `<w:tr>
            ${cellXml(
              paraXml(runXml(row.label, { bold: true, sz: 19 }), {
                align: rowIdx === 0 ? 'center' : 'left',
              }),
              { widthDxa: expCols[0], vAlign: 'center' }
            )}
            ${expListPadded
              .map((exp, colIdx) =>
                cellXml(
                  paraXml(runXml(row.getVal(exp), { sz: 19 }), {
                    align: row.center ? 'center' : 'left',
                  }),
                  { widthDxa: expCols[colIdx + 1], vAlign: 'center' }
                )
              )
              .join('')}
          </w:tr>`
        )
        .join('')}
    </w:tbl>`,
  ].join('');

  // 2. Наименование объекта экспертизы
  const usagePhrase =
    objectUsageMode === 'operating'
      ? 'эксплуатируемый'
      : 'планируемый к эксплуатации';
  const opoNameQuoted = opo?.name?.trim() ? `«${opo.name.trim()}»` : '—';
  const opoClassText = opo?.hazardClass?.trim()
    ? `${opo.hazardClass.trim()} класс опасности`
    : '';
  const opoAddrText = opo?.address?.trim() ? `по адресу: ${opo.address.trim()}` : '';

  const section2SentenceParts = [
    `Объектом экспертизы, на который распространяется действие настоящего заключения экспертизы, является ${
      expertiseName.trim() || '—'
    }`,
    objectSerialNumber.trim() ? `зав. № ${objectSerialNumber.trim()}` : '',
    operatingOrgDisplay ? `${usagePhrase} ${operatingOrgDisplay}` : '',
    opo?.name?.trim() ? `на опасном производственном объекте ${opoNameQuoted}` : '',
    opoClassText,
    opoAddrText,
  ].filter(Boolean);

  const section2Xml = [
    paraXml(
      runXml(
        '2. Наименование объекта экспертизы, на который распространяется действие заключения экспертизы',
        { bold: true, sz: 22 }
      ),
      {
        before: 220,
        after: 100,
        firstLine: 420,
        keepNext: true,
      }
    ),
    paraXml(runXml(`${section2SentenceParts.join(', ')}.`, { sz: 21 }), {
      align: 'both',
      after: 120,
      firstLine: 420,
      line: 250,
    }),
  ].join('');

  // 3. Данные о заказчике
  const custCol1 = 3400;
  const custCol2 = W - custCol1;
  const customerLegalForm = (customerOrg?.legalForm || '').trim().toUpperCase();

  const section3Xml = [
    paraXml(runXml('3. Данные о заказчике', { bold: true, sz: 22 }), {
      before: 160,
      after: 100,
      firstLine: 420,
      keepNext: true,
    }),
    `<w:tbl>
      <w:tblPr>
        <w:tblW w:w="${W}" w:type="dxa"/>
        ${ALL_BORDERS_SINGLE}
        ${CELL_MARGINS}
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="${custCol1}"/>
        <w:gridCol w:w="${custCol2}"/>
      </w:tblGrid>
      <w:tr>
        ${cellXml(paraXml(runXml('Наименование организации', { bold: true, sz: 20 })), {
          widthDxa: custCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(customerOrg?.name?.trim() || '', { sz: 20 })), {
          widthDxa: custCol2,
          vAlign: 'top',
        })}
      </w:tr>
      <w:tr>
        ${cellXml(paraXml(runXml('Организационно правовая форма', { bold: true, sz: 20 })), {
          widthDxa: custCol1,
          vAlign: 'top',
        })}
        ${cellXml(paraXml(runXml(customerLegalForm, { sz: 20 })), {
          widthDxa: custCol2,
          vAlign: 'top',
        })}
      </w:tr>
    </w:tbl>`,
  ].join('');

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${headerLinesXml.join('')}
    ${titleBlockXml}
    ${controlObjectTableXml}
    ${opoTableXml}
    ${regNumberRowXml}
    ${signatureXml}
    ${section1BreakXml}
    ${section12Xml}
    ${section13Xml}
    ${section2Xml}
    ${section3Xml}
    <w:sectPr>
      <w:headerReference w:type="default" r:id="rIdHdr2"/>
      <w:footerReference w:type="default" r:id="rIdFtr2"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1417" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return {
    documentXml,
    header2Xml: buildHeader2Xml(
      fullObjectName,
      expertOrgShort,
      conclusionNumber.trim()
    ),
    footer2Xml: buildFooter2Xml(),
  };
}

export async function generateEpbConclusionDocxBlob(
  input: EpbConclusionDocxInput
): Promise<Blob> {
  const { documentXml, header2Xml, footer2Xml } =
    buildEpbConclusionXmlParts(input);

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/header2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>
  <Override PartName="/word/footer2.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdHdr2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header2.xml"/>
  <Relationship Id="rIdFtr2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer2.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.folder('_rels')?.file('.rels', rootRelsXml);
  const wordFolder = zip.folder('word');
  wordFolder?.file('document.xml', documentXml);
  wordFolder?.file('header2.xml', header2Xml);
  wordFolder?.file('footer2.xml', footer2Xml);
  wordFolder?.folder('_rels')?.file('document.xml.rels', docRelsXml);

  return await zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

export function epbConclusionFileName(
  conclusionNumber?: string,
  expertiseName?: string
): string {
  const numPart = (conclusionNumber || '').trim();
  const base = numPart || (expertiseName || 'Заключение_ЭПБ').trim().slice(0, 40);
  const safe =
    base.replace(/[^\w\u0400-\u04FF.-]+/g, '_').replace(/^_+|_+$/g, '') ||
    'document';
  return `Заключение_ЭПБ_${safe}.docx`;
}

export function mergeExpertsWithParticipants(
  expertNames: string[],
  participants: ExpertiseParticipant[]
): EpbConclusionExpertInput[] {
  const cleanNames = expertNames.map((n) => n.trim()).filter(Boolean);
  const participantByName = new Map(
    participants.map((p) => [p.fullName.trim().toLowerCase(), p])
  );

  const result: EpbConclusionExpertInput[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < cleanNames.length; i++) {
    const name = cleanNames[i];
    const key = name.toLowerCase();
    seen.add(key);
    const matched = participantByName.get(key);
    result.push({
      fullName: name,
      role:
        matched?.role ||
        (i === 0 ? 'Ответственный эксперт' : 'Эксперт по ПБ'),
      certificateType: matched?.certificateType || 'Удостоверение',
      certificateNumber: matched?.certificateNumber || '',
      attestationArea: matched?.attestationArea || '',
      category: matched?.category || '',
      issuedAt: matched?.issuedAt || '',
      validUntil: matched?.validUntil || '',
    });
  }

  for (const p of participants) {
    const key = p.fullName.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    result.push({
      fullName: p.fullName.trim(),
      role: p.role || 'Эксперт по ПБ',
      certificateType: p.certificateType || 'Удостоверение',
      certificateNumber: p.certificateNumber || '',
      attestationArea: p.attestationArea || '',
      category: p.category || '',
      issuedAt: p.issuedAt || '',
      validUntil: p.validUntil || '',
    });
  }

  if (result.length === 0) {
    result.push({
      fullName: '',
      role: 'Ответственный эксперт',
      certificateType: 'Удостоверение',
    });
  }

  return result;
}
