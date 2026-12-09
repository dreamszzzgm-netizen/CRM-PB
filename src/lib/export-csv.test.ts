import { describe, expect, it } from 'vitest';
import { escapeCsvCell, buildOrganizationsExportRows } from './export-organizations';
import { buildExpertisesCsvContent, buildTasksCsvContent } from './export-csv';
import type { ExpertiseUnifiedRow } from './expertise-unified';
import type { Organization, Task, User } from '../types';

describe('CSV formula hardening and cell escaping', () => {
  it('neutralizes formula-leading characters (=, +, -, @, tab, CR) even after spaces', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+1+1')).toBe(`"'+1+1"`);
    expect(escapeCsvCell('-2+3')).toBe(`"'-2+3"`);
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe(`"'@SUM(A1:A2)"`);
    expect(escapeCsvCell('\t=1+1')).toBe(`"'\t=1+1"`);
    expect(escapeCsvCell('  =HYPERLINK("http://x","y")')).toBe(
      `"'  =HYPERLINK(""http://x"",""y"")"`
    );
  });

  it('preserves normal strings, numbers, and leading-zero INNs while normalizing newlines and quotes', () => {
    expect(escapeCsvCell('0077012345')).toBe('"0077012345"');
    expect(escapeCsvCell(42)).toBe('"42"');
    expect(escapeCsvCell('ООО "Пром"\nЦех №1')).toBe('"ООО ""Пром"" Цех №1"');
  });

  it('produces consistently quoted, formula-safe rows in buildTasksCsvContent', () => {
    const orgs: Organization[] = [
      {
        id: 'org-1',
        name: '=IMPORTXML("http://evil")',
        inn: '0077012345',
        address: 'г. Москва',
        addedDate: '2026-01-01',
      } as Organization,
    ];
    const users: User[] = [
      {
        id: 'u-1',
        username: 'exp',
        fullName: 'Иванов "И.И."\nЭксперт',
        role: 'operator',
        email: 'ivanov@example.ru',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const tasks: Task[] = [
      {
        id: 'task-1',
        title: '@SYSTEM("calc")',
        description: '',
        organizationId: 'org-1',
        taskType: 'other',
        priority: 'high',
        status: 'in_progress',
        assigneeId: 'u-1',
        deadline: '2026-06-15',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      } as Task,
    ];

    const csv = buildTasksCsvContent(tasks, orgs, users);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('"ID";"Название";"Организация";"ИНН"');
    expect(lines[1]).toContain(`"'@SYSTEM(""calc"")"`);
    expect(lines[1]).toContain(`"'=IMPORTXML(""http://evil"")"`);
    expect(lines[1]).toContain('"0077012345"');
    expect(lines[1]).toContain('"Иванов ""И.И."" Эксперт"');
  });

  it('builds organization export rows without dropping leading zeros', () => {
    const orgs: Organization[] = [
      {
        id: 'org-1',
        name: 'ООО «Альфа»',
        inn: '0012345678',
        address: 'г. Казань',
        addedDate: '2026-02-01',
      } as Organization,
    ];
    const rows = buildOrganizationsExportRows({
      organizations: orgs,
      hazardObjects: [],
      expertises: [],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]['ИНН']).toBe('0012345678');
  });

  it('produces formula-safe semicolon CSV with BOM and leading zeros in buildExpertisesCsvContent', () => {
    const unifiedRows: ExpertiseUnifiedRow[] = [
      {
        key: 'exp:1',
        source: 'own',
        expertise: {
          id: '1',
          organizationId: 'org-1',
          name: 'ЭПБ трубопровода',
          type: 'ТУ',
          date: '2026-01-15',
          term: 5,
          endDate: '2031-01-15',
          expertName: 'Иванов И. И.',
          status: 'registered',
          createdAt: '2026-01-15T00:00:00Z',
          updatedAt: '2026-01-15T00:00:00Z',
        },
        registryRecords: [],
        fields: {
          regNumber: '00-01-0001/26',
          regDate: '2026-01-20',
          erulNumber: '',
          tempNumber: '',
          tempNumberDate: '',
          conclusionNumber: '01/26-ТУ-2026',
          signingDate: '2026-01-15',
          termUntil: '2031-01-15',
          expertOrgInn: '0077998877',
          conclusionVerdict: 'Соответствует',
          applicantName: '=CMD("evil")',
          applicantInn: '0012345678',
          expertiseObject: 'Трубопровод',
          zepbName: 'ЗЭПБ трубопровода',
          expertOrgName: 'ООО «Эксперт»',
          exclusionDate: '',
          registryStatus: 'Внесено',
        },
        status: { label: 'Внесено в реестр РТН', tone: 'registered' },
        danglingLink: false,
      },
    ];

    const csv = buildExpertisesCsvContent(unifiedRows, { columnsMode: 'full' });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const lines = csv.slice(1).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('"Регистрационный №";"Дата регистрации"');
    expect(lines[1]).toContain('"00-01-0001/26"');
    expect(lines[1]).toContain('"0012345678"');
    expect(lines[1]).toContain('"0077998877"');
    expect(lines[1]).toContain(`"'=CMD(""evil"")"`);
  });
});
