import { describe, expect, it } from 'vitest';
import {
  REGISTRY_APPLICATION_FIELDS,
  buildRegistryApplicationTemplate,
  buildRegistryApplicationValues,
  buildRegistryExpertisePayload,
  canCloseExpertiseTask,
  getMissingRegistryApplicationFields,
  isClosedTaskStatus,
  upsertPrimaryOpoLink,
  type RegistryApplicationInput,
} from './registry-application';

const completeInput: RegistryApplicationInput = {
  task: {
    id: 'task-1',
    title: 'Провести экспертизу',
    organizationId: 'org-1',
    taskType: 'expertiza_pb',
    status: 'in_progress',
    expertiseNumber: '401/10-ТУ-2026',
    expertiseDate: '2026-10-15',
  },
  expertise: {
    id: 'exp-1',
    organizationId: 'org-1',
    name: 'ЗАКЛЮЧЕНИЕ № 401/10-ТУ-2026 ЭКСПЕРТИЗЫ ПРОМЫШЛЕННОЙ БЕЗОПАСНОСТИ',
    type: 'ТУ',
    date: '2026-10-15',
    term: 5,
    endDate: '2030-09-23',
    expertName: 'Иванов Иван Иванович',
    status: 'approved',
    conclusionNumber: '401/10-ТУ-2026',
    verdict: 'Объект экспертизы соответствует требованиям промышленной безопасности',
    expertOrgInn: '7708123456',
    expertiseObject: 'Технические устройства, применяемые на опасном производственном объекте',
    objectPurpose: 'Для насыщения жидкости углекислым газом',
    regionalOffice: 'Центральное территориальное управление Ростехнадзора',
    attachedDocuments: 'Заключение 401 УДХ 8.pdf',
    participants: [
      {
        id: 'p-1',
        fullName: 'Иванов Иван Иванович',
        role: 'Эксперт',
        certificateType: 'Номер квалификационного удостоверения',
        certificateNumber: 'АЭ.22.065514.001',
      },
    ],
  },
  organization: {
    id: 'org-1',
    name: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "ВЕРТИКАЛЬ"',
    shortName: 'ООО "ВЕРТИКАЛЬ"',
    inn: '0001234567',
    director: 'Иванов Иван Иванович',
    phone: '+7(938)9166557',
    responsiblePhone: '+7(938)9166558',
    email: 'vb07@mail.ru',
    additionalEmail: 'vr07@mail.ru',
    legalAddress: 'г. Москва, ул. Промышленная, д. 10',
  },
  opo: {
    id: 'opo-1',
    organizationId: 'org-1',
    name: 'Сосуд для хранения жидкой двуокиси углерода УДХ-8',
    address: 'г. Москва, промплощадка №2',
    regNumber: 'А34-00000-0001',
    hazardClass: 'II',
    factoryNumber: '148',
  },
  nomenclature: {
    id: 'nom-1',
    name: 'Заключение ЭПБ',
    index: '03-01',
    prefix: 'ЭПБ',
  } as any,
};

describe('registry application fields', () => {
  it('describes every section of the PDF sample', () => {
    expect(REGISTRY_APPLICATION_FIELDS).toHaveLength(26);
    expect(new Set(REGISTRY_APPLICATION_FIELDS.map((f) => f.section)).size).toBe(12);
    expect(REGISTRY_APPLICATION_FIELDS[0].label).toBe('Цель обращения');
  });

  it('maps data from expertise, organization, OPO, participants and nomenclature', () => {
    const values = buildRegistryApplicationValues(completeInput);
    expect(values.purpose).toBe('Внесение заключения экспертизы промышленной безопасности в Реестр');
    expect(values.agency).toBe('Ростехнадзор');
    expect(values.orgInn).toBe('0001234567');
    expect(values.orgShortName).toBe('ООО "ВЕРТИКАЛЬ"');
    expect(values.expertCertificateNumber).toBe('АЭ.22.065514.001');
    expect(values.opoRegNumber).toBe('А34-00000-0001');
    expect(values.factoryNumber).toBe('148');
    expect(values.conclusionRegNumber).toBe('401/10-ТУ-2026');
  });

  it('formats ISO dates for the registry application', () => {
    const values = buildRegistryApplicationValues(completeInput);
    expect(values.signDate).toBe('15.10.2026');
    expect(values.safeOperationTerm).toBe('23.09.2030');
  });

  it('reports every missing field with its section and label', () => {
    const input = structuredClone(completeInput);
    input.organization!.inn = '';
    input.organization!.director = '   ';
    input.expertise!.participants = [];
    const values = buildRegistryApplicationValues(input);
    const missing = getMissingRegistryApplicationFields(values);
    const keys = missing.map((f) => f.key);
    expect(keys).toContain('orgInn');
    expect(keys).toContain('orgDirector');
    expect(keys).toContain('expertCertificateNumber');
    expect(missing.every((f) => f.section && f.label)).toBe(true);
  });

  it('does not allow closing a task while fields are missing', () => {
    const input = structuredClone(completeInput);
    input.expertise!.regionalOffice = '';
    const incomplete = buildRegistryApplicationValues(input);
    expect(canCloseExpertiseTask(incomplete)).toBe(false);
    expect(canCloseExpertiseTask(buildRegistryApplicationValues(completeInput))).toBe(true);
  });

  it('treats both done and cancelled as closed task statuses', () => {
    expect(isClosedTaskStatus('done')).toBe(true);
    expect(isClosedTaskStatus('cancelled')).toBe(true);
    expect(isClosedTaskStatus('in_progress')).toBe(false);
    expect(isClosedTaskStatus(undefined)).toBe(false);
  });

  it('maps certificate data from the first participant edited in the UI', () => {
    const input = structuredClone(completeInput);
    input.participants = [
      { id: 'p-0', fullName: 'Первый', role: 'Эксперт' },
      {
        id: 'p-1',
        fullName: 'Второй',
        role: 'Эксперт',
        certificateType: 'Номер квалификационного удостоверения',
        certificateNumber: 'АЭ.22.065514.001',
      },
    ];
    const values = buildRegistryApplicationValues(input);
    expect(values.expertCertificateNumber).toBe('');
  });

  it('does not build a partial nomenclature number', () => {
    const input = structuredClone(completeInput);
    input.expertise!.conclusionNumber = '';
    input.task!.expertiseNumber = '';
    input.nomenclature = { id: 'nom-1', prefix: 'ЭПБ' } as any;
    expect(buildRegistryApplicationValues(input).conclusionRegNumber).toBe('');
    input.nomenclature = { id: 'nom-1', index: '03-01' } as any;
    expect(buildRegistryApplicationValues(input).conclusionRegNumber).toBe('');
    input.nomenclature = { id: 'nom-1', prefix: 'ЭПБ', index: '03-01' } as any;
    expect(buildRegistryApplicationValues(input).conclusionRegNumber).toBe('ЭПБ-03-01');
  });

  it('builds expertise payload from values entered manually without a linked card', () => {
    const now = new Date('2026-11-29T10:00:00.000Z');
    const payload = buildRegistryExpertisePayload({
      task: { organizationId: 'org-1', title: 'Провести экспертизу' },
      draft: {
        name: 'ЗАКЛЮЧЕНИЕ № TEST-401',
        conclusionNumber: 'TEST-401/10-ТУ-2026',
        verdict: 'Тестовое заключение: соответствует',
        expertiseObject: 'Тестовый объект экспертизы',
        objectPurpose: 'Тестовое назначение объекта',
        expertOrgInn: '7708123499',
        regionalOffice: 'Тестовое территориальное управление Ростехнадзора',
        attachedDocuments: 'Заключение_TEST.pdf',
      },
      participants: [
        {
          id: 'p-1',
          fullName: 'Тестов Эксперт',
          role: 'Эксперт',
          certificateType: 'Номер квалификационного удостоверения',
          certificateNumber: 'АЭ.22.065514.TEST',
        },
      ],
      expertName: 'Тестов Руководитель',
      now,
    });

    expect(payload.organizationId).toBe('org-1');
    expect(payload.name).toBe('ЗАКЛЮЧЕНИЕ № TEST-401');
    expect(payload.conclusionNumber).toBe('TEST-401/10-ТУ-2026');
    expect(payload.verdict).toBe('Тестовое заключение: соответствует');
    expect(payload.expertiseObject).toBe('Тестовый объект экспертизы');
    expect(payload.objectPurpose).toBe('Тестовое назначение объекта');
    expect(payload.expertOrgInn).toBe('7708123499');
    expect(payload.regionalOffice).toBe('Тестовое территориальное управление Ростехнадзора');
    expect(payload.attachedDocuments).toBe('Заключение_TEST.pdf');
    expect(payload.participants?.[0].certificateNumber).toBe('АЭ.22.065514.TEST');
    expect(payload.date).toBe('2026-11-29');
    expect(payload.endDate).toBe('2031-11-29');
    expect(payload.expertName).toBe('Тестов Руководитель');
  });

  it('uses safe defaults for a new expertise card created from the registry modal', () => {
    const payload = buildRegistryExpertisePayload({
      task: { organizationId: 'org-1', title: 'Провести экспертизу' },
      draft: {},
      participants: [],
      expertName: 'Тестов Руководитель',
      now: new Date('2026-11-29T10:00:00.000Z'),
    });

    expect(payload.name).toBe('Провести экспертизу');
    expect(payload.type).toBe('ТУ');
    expect(payload.date).toBe('2026-11-29');
    expect(payload.endDate).toBe('2031-11-29');
    expect(payload.status).toBe('in_progress');
    expect(payload.term).toBe(5);
  });

  it('keeps the selected OPO as the primary task link', () => {
    const links = [
      { id: 'lnk-old', taskId: 'task-1', opoId: 'opo-old', opoName: 'Старое ОПО' },
      { id: 'lnk-other', taskId: 'task-1', opoId: 'opo-other' },
    ];

    const added = upsertPrimaryOpoLink(links, 'task-1', 'opo-new');
    expect(added[0].opoId).toBe('opo-new');
    expect(added[0].taskId).toBe('task-1');
    expect(added.slice(1).map((l) => l.opoId)).toEqual(['opo-old', 'opo-other']);

    const promoted = upsertPrimaryOpoLink(links, 'task-1', 'opo-other');
    expect(promoted[0].id).toBe('lnk-other');
    expect(promoted.slice(1).map((l) => l.opoId)).toEqual(['opo-old']);
  });

  it('builds a DOCX template containing a placeholder for every field', () => {
    const template = buildRegistryApplicationTemplate();
    for (const field of REGISTRY_APPLICATION_FIELDS) {
      expect(template.bodyTemplate).toContain(`{{${field.key}}}`);
    }
  });
});
