import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { buildExpertiseUnifiedRows } from './expertise-unified';
import {
  buildExpertisesExportRows,
  buildExpertisesWorkbook,
  resolveExpertiseExportSelection,
} from './export-xls';
import { ZEPB_SENTINEL_UNLIMITED_DATE } from './zepb-import';
import type {
  Expertise,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../types';

const ORGS: Organization[] = [
  {
    id: 'org-1',
    name: 'ООО «ПромГазСервис»',
    inn: '7701234567',
    phone: '+7 (495) 000-00-01',
    email: 'info@promgaz.ru',
    addedDate: '2026-01-10',
    allowNotifications: true,
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
];

const OPOS: HazardObject[] = [
  {
    id: 'opo-1',
    organizationId: 'org-1',
    name: 'Площадка газопотребления № 1',
    regNumber: 'А01-12345-0001',
    hazardClass: 'III',
    address: 'г. Москва, ул. Промышленная, д. 1',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-01-10T09:00:00Z',
  },
];

const EXPERTISES: Expertise[] = [
  {
    id: 'exp-1',
    organizationId: 'org-1',
    hazardObjectId: 'opo-1',
    name: 'ЭПБ котла парового ДЕ-10-14',
    type: 'ТУ',
    conclusionNumber: 'ЭПБ-2026-015',
    date: '2026-03-15',
    term: 5,
    endDate: '2031-03-15',
    expertName: 'Иванов И.И.',
    expertNames: ['Иванов И.И.', 'Петрова А.С.'],
    verdict: 'Соответствует требованиям промышленной безопасности',
    status: 'registered',
    regNumber: '77-ТУ-00123-2026',
    regDate: '2026-03-20',
    createdAt: '2026-03-15T10:00:00Z',
    updatedAt: '2026-03-20T12:00:00Z',
  },
];

const ZEPB_RECORDS: ZepbRegistryRecord[] = [
  {
    id: 'zepb-imported-1',
    regNumber: '77-ТУ-00123-2026',
    regDate: '2026-03-20',
    erulNumber: 'ЕРУЛ-99881',
    tempNumber: 'ВР-12',
    tempNumberDate: '2026-03-18',
    conclusionNumber: 'ЭПБ-2026-015',
    signingDate: '2026-03-15',
    termUntil: '2031-03-15',
    expertOrgInn: '7709998877',
    conclusionVerdict: 'Соответствует',
    applicant: 'ООО «ПромГазСервис»',
    applicantInnOrg: '7701234567',
    applicantInnIp: '',
    expertiseObject: 'Котел ДЕ-10-14',
    zepbName: 'ЭПБ котла парового ДЕ-10-14',
    expertOrgName: 'ООО «ЭкспертПром»',
    exclusionDate: '',
    registryStatus: 'Действует',
    importedAt: '2026-03-21T08:00:00Z',
    updatedAt: '2026-03-21T08:00:00Z',
  },
  {
    id: 'zepb-imported-only',
    regNumber: '77-ЗС-00456-2026',
    regDate: '2026-04-01',
    erulNumber: 'ЕРУЛ-77440',
    tempNumber: '',
    tempNumberDate: '',
    conclusionNumber: 'ЭПБ-2026-099',
    signingDate: '2026-03-28',
    termUntil: ZEPB_SENTINEL_UNLIMITED_DATE,
    expertOrgInn: '7709998877',
    conclusionVerdict: 'Соответствует',
    applicant: 'АО «СтройМаш»',
    applicantInnOrg: '7712345678',
    applicantInnIp: '',
    expertiseObject: 'Здание котельной',
    zepbName: 'ЭПБ здания котельной',
    expertOrgName: 'ООО «ЭкспертПром»',
    exclusionDate: '',
    registryStatus: 'Действует',
    importedAt: '2026-04-02T08:00:00Z',
    updatedAt: '2026-04-02T08:00:00Z',
  },
];

describe('export-xls expertises workbook builder', () => {
  it('maps own CRM and imported ZEPB rows with experts, OPO, types, and unlimited dates', () => {
    const unified = buildExpertiseUnifiedRows({
      expertises: EXPERTISES,
      zepbRegistry: ZEPB_RECORDS,
      organizations: ORGS,
      hazardObjects: OPOS,
    });

    const rows = buildExpertisesExportRows(unified);
    expect(rows).toHaveLength(3);

    expect(rows[0]).toMatchObject({
      '№ п/п': 1,
      'Источник': 'Своя',
      'Статус': 'Внесено в реестр Ростехнадзора',
      'Тип ЭПБ': 'ТУ (Технические устройства)',
      'Регистрационный №': '77-ТУ-00123-2026',
      'Эксперты': 'Иванов И.И., Петрова А.С.',
      'Срок действия (лет)': 5,
      'ОПО': 'Площадка газопотребления № 1',
      'Наименование заявителя': 'ООО «ПромГазСервис»',
    });

    expect(rows[1]).toMatchObject({
      '№ п/п': 2,
      'Источник': 'Импорт',
      'Регистрационный №': '77-ТУ-00123-2026',
      'Номер ЕРУЛ': 'ЕРУЛ-99881',
      'Наименование заявителя': 'ООО «ПромГазСервис»',
    });

    expect(rows[2]).toMatchObject({
      '№ п/п': 3,
      'Источник': 'Импорт',
      'Тип ЭПБ': '—',
      'Регистрационный №': '77-ЗС-00456-2026',
      'Срок дальнейшей безопасной эксплуатации': 'Бессрочно',
      'Наименование заявителя': 'АО «СтройМаш»',
    });
  });

  it('builds a valid multi-sheet XLSX workbook with autofilter, column widths, and summary sheet', () => {
    const unified = buildExpertiseUnifiedRows({
      expertises: EXPERTISES,
      zepbRegistry: ZEPB_RECORDS,
      organizations: ORGS,
      hazardObjects: OPOS,
    });

    const { workbook, count, fileName } = buildExpertisesWorkbook(unified, {
      scopeLabel: 'ООО «ПромГазСервис»',
    });

    expect(count).toBe(3);
    expect(fileName).toMatch(/^Реестр_Экспертиз_ПБ_ООО_«ПромГазСервис»_\d{4}-\d{2}-\d{2}\.xlsx$/);
    expect(workbook.SheetNames).toEqual(['Реестр Экспертиз ПБ', 'Сводка']);

    const mainSheet = workbook.Sheets['Реестр Экспертиз ПБ'];
    expect(mainSheet['!cols']?.length).toBeGreaterThan(15);
    expect(mainSheet['!autofilter']?.ref).toMatch(/^A1:[A-Z]+4$/);

    // Round-trip write & read via XLSX binary buffer
    const buffer = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
    const parsed = XLSX.read(buffer, { type: 'array' });
    const parsedRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsed.Sheets['Реестр Экспертиз ПБ']
    );
    expect(parsedRows).toHaveLength(3);
    expect(parsedRows[0]['Регистрационный №']).toBe('77-ТУ-00123-2026');

    const summaryRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      parsed.Sheets['Сводка']
    );
    expect(summaryRows[0]).toMatchObject({
      'Показатель': 'Всего строк в выгрузке',
      'Значение': 3,
    });
    expect(summaryRows[1]).toMatchObject({
      'Показатель': 'Область выгрузки',
      'Значение': 'ООО «ПромГазСервис»',
    });
  });

  it('supports visible-columns filtering and handles empty export input cleanly', () => {
    const unified = buildExpertiseUnifiedRows({
      expertises: EXPERTISES,
      zepbRegistry: ZEPB_RECORDS,
      organizations: ORGS,
      hazardObjects: OPOS,
    });

    const filtered = buildExpertisesExportRows(unified, {
      columnsMode: 'visible',
      visibleColumnIds: ['regNumber', 'applicantName'],
    });
    expect(Object.keys(filtered[0])).toEqual([
      '№ п/п',
      'Регистрационный №',
      'Наименование заявителя',
    ]);

    const emptyWb = buildExpertisesWorkbook([]);
    expect(emptyWb.count).toBe(0);
    const parsedEmpty = XLSX.utils.sheet_to_json<Record<string, unknown>>(
      emptyWb.workbook.Sheets['Реестр Экспертиз ПБ']
    );
    expect(parsedEmpty[0]['Наименование ЗЭПБ']).toBe('Нет записей для экспорта');
  });

  it('respects visibleColumnIds order and resolves selected/filtered/all scopes', () => {
    const unified = buildExpertiseUnifiedRows({
      expertises: EXPERTISES,
      zepbRegistry: ZEPB_RECORDS,
      organizations: ORGS,
      hazardObjects: OPOS,
    });

    const reordered = buildExpertisesExportRows(unified, {
      columnsMode: 'visible',
      visibleColumnIds: ['applicantName', 'conclusionNumber', 'status'],
    });
    expect(Object.keys(reordered[0])).toEqual([
      '№ п/п',
      'Наименование заявителя',
      '№ заключения от экспертной организации',
      'Статус',
    ]);

    const selectedScope = resolveExpertiseExportSelection({
      scope: 'selected',
      filteredRows: unified,
      selectedRows: [unified[1]],
      allRows: unified,
      hasActiveFilters: true,
    });
    expect(selectedScope.rows).toEqual([unified[1]]);
    expect(selectedScope.scopeLabel).toBe('выбранные');

    const filteredScope = resolveExpertiseExportSelection({
      scope: 'filtered',
      filteredRows: [unified[0]],
      selectedRows: [],
      allRows: unified,
      hasActiveFilters: true,
    });
    expect(filteredScope.rows).toEqual([unified[0]]);
    expect(filteredScope.scopeLabel).toBe('фильтр');

    const allScope = resolveExpertiseExportSelection({
      scope: 'all',
      filteredRows: [unified[0]],
      selectedRows: [unified[1]],
      allRows: unified,
      hasActiveFilters: true,
    });
    expect(allScope.rows).toEqual(unified);
    expect(allScope.scopeLabel).toBeUndefined();
  });
});

