import { describe, expect, it } from 'vitest';
import { buildOrganizationPassportHtml, buildTaskPassportHtml } from './export-pdf';
import { escapeHtml } from './html-escape';
import type { DocumentItem, Expertise, HazardObject, Organization, Task } from '../types';

const PAYLOAD = '<img src=x onerror="alert(1)">';

const org = {
  id: 'org-1',
  name: `ООО ${PAYLOAD}`,
  legalForm: 'ООО',
  inn: '7701234567',
  address: 'г. Москва, ул. "Тестовая", 1',
  phone: '+7 495 000-00-00',
  email: 'test@example.ru',
  contactPerson: `Иванов ${PAYLOAD}`,
} as unknown as Organization;

const opos = [
  { id: 'opo-1', name: `Площадка ${PAYLOAD}`, regNumber: 'А01-00001', hazardClass: 'I', address: `адрес ${PAYLOAD}` },
] as unknown as HazardObject[];

const expertises = [
  {
    id: 'exp-1',
    name: `Экспертиза ${PAYLOAD}`,
    conclusionNumber: '12-ТУ-0001-2026',
    regNumber: 'РТН-1',
    type: 'technical_device',
    endDate: '2027-01-01',
    expertName: `Петров ${PAYLOAD}`,
  },
] as unknown as Expertise[];

const documents = [
  { id: 'doc-1', docType: 'Лицензия', fileName: `${PAYLOAD}.pdf`, date: '2025-01-01', endDate: '2027-01-01' },
] as unknown as DocumentItem[];

const task = {
  id: 'task-1',
  title: `Задача ${PAYLOAD}`,
  description: `Описание ${PAYLOAD}`,
  priority: 'high',
  status: 'new',
  taskType: 'expertiza_pb',
  expertiseNumber: '12-ТУ-0001-2026',
  registryNumber: 'РТН-1',
  registryDate: '2025-05-05',
  checklist: [{ id: 'cl-1', text: `Шаг ${PAYLOAD}`, isChecked: false }],
} as unknown as Task;

describe('escapeHtml', () => {
  it('escapes the characters that can break out of HTML text and attributes', () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });

  it('renders nullish values as an empty string', () => {
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(null)).toBe('');
  });

  it('keeps plain Cyrillic text untouched', () => {
    expect(escapeHtml('ООО «Ромашка», ИНН 7701234567')).toBe('ООО «Ромашка», ИНН 7701234567');
  });
});

describe('buildOrganizationPassportHtml', () => {
  const html = buildOrganizationPassportHtml(org, opos, expertises, documents);

  it('never emits a raw payload from organization fields', () => {
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  });

  it('escapes quotes inside attribute-adjacent values', () => {
    expect(html).toContain('ул. &quot;Тестовая&quot;');
  });

  it('escapes hazard object, expertise and document fields', () => {
    expect(html).toContain('Площадка &lt;img');
    expect(html).toContain('Экспертиза &lt;img');
    expect(html).toContain('Петров &lt;img');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;.pdf');
  });

  it('keeps the document structure intact', () => {
    expect(html).toContain('Справка-Паспорт промышленной безопасности');
    expect(html).toContain('12-ТУ-0001-2026');
    expect(html).toContain('7701234567');
  });
});

describe('buildTaskPassportHtml', () => {
  const html = buildTaskPassportHtml(task, org);

  it('never emits a raw payload from task fields', () => {
    expect(html).not.toContain(PAYLOAD);
    expect(html).toContain('Задача &lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('Описание &lt;img');
    expect(html).toContain('Шаг &lt;img');
  });

  it('escapes the organization name inside the task card', () => {
    expect(html).toContain('ООО &lt;img');
  });

  it('keeps the checklist and registry data visible', () => {
    expect(html).toContain('Контрольный чек-лист этапов');
    expect(html).toContain('12-ТУ-0001-2026');
    expect(html).toContain('РТН-1');
  });
});
