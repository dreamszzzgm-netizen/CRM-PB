import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HazardObject, Organization } from '../types';
import {
  IP_APPLICANT_LABELS,
  buildOpoCharacterizingDocumentXml,
  createInitialOpoCharacterizingInfo,
  generateOpoCharacterizingDocxBlob,
  getMissingCharacterizingFields,
  importAssetsIntoCompositionRows,
} from './opo-characterizing';
import { getHazardObjects, saveHazardObject } from './storage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}

const makeLegalOrg = (): Organization => ({
  id: 'org-ul-1',
  name: 'ООО «ПромГазСервис»',
  shortName: 'ООО «ПГС»',
  legalForm: 'Общества с ограниченной ответственностью',
  orgType: 'legal_entity',
  inn: '7701234567',
  kpp: '770101001',
  ogrn: '1157746000123',
  legalAddress: '101000, г. Москва, ул. Мясницкая, д. 10, стр. 1',
  address: '101000, г. Москва, ул. Мясницкая, д. 10, стр. 1',
  director: 'Иванов Сергей Петрович',
  directorPosition: 'Генеральный директор',
  phone: '+7 (495) 111-22-33',
  email: 'info@pgs.example',
  contactPerson: 'Иванов С.П.',
  addedDate: '2026-01-01',
  allowNotifications: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const makeIpOrg = (): Organization => ({
  id: 'org-ip-1',
  name: 'ИП Смирнов Алексей Викторович',
  legalForm: 'Индивидуальные предприниматели',
  orgType: 'individual_entrepreneur',
  inn: '500109876543',
  ogrnip: '320508100012345',
  homeAddress: '140000, Московская обл., г. Люберцы, ул. Кирова, д. 5, кв. 12',
  address: '140000, Московская обл., г. Люберцы, ул. Кирова, д. 5, кв. 12',
  director: 'Смирнов Алексей Викторович',
  phone: '+7 (903) 555-66-77',
  email: 'ip@example.ru',
  contactPerson: 'Смирнов А.В.',
  addedDate: '2026-01-01',
  allowNotifications: true,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const makeOpo = (orgId: string): HazardObject => ({
  id: `opo-${orgId}`,
  organizationId: orgId,
  name: 'Сеть газопотребления котельной',
  address: '140000, Московская обл., г. Люберцы, Промышленный пр-д, д. 3',
  regNumber: 'А02-01234-0001',
  hazardClass: 'III',
  technicalDevices: [
    {
      id: 'tu-1',
      name: 'Котёл водогрейный',
      brandModel: 'КВ-ГМ-10',
      numberType: 'factory',
      numberValue: '45890',
      regNumber: '12-345',
      characteristics: 'Давление 0,6 МПа, 115 °C',
      manufactureYear: '2018',
      commissioningYear: '2019',
    },
  ],
  buildingsStructures: [
    {
      id: 'zs-1',
      name: 'Здание котельной',
      area: '320',
      length: '20',
      width: '16',
      height: '8',
      constructionYear: '2017',
      commissioningYear: '2019',
      cadastralNumber: '50:22:0010101:45',
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

describe('opo-characterizing', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new MemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('подтягивает ТУ и ЗС в раздел 6 (состав ОПО)', () => {
    const opo = makeOpo('org-ul-1');
    const rows = importAssetsIntoCompositionRows(opo);

    expect(rows).toHaveLength(2);
    expect(rows[0].substanceAndDevices).toContain('Котёл водогрейный');
    expect(rows[0].substanceAndDevices).toContain('Зав. № 45890');
    expect(rows[0].characteristicsAndYears).toContain('год изг. 2018');
    expect(rows[1].siteName).toBe('Здание котельной');
    expect(rows[1].substanceAndDevices).toContain('50:22:0010101:45');
    expect(rows[1].characteristicsAndYears).toContain('площадь 320 м²');
  });

  it('предзаполняет форму для юридического лица и фиксирует недостающие поля', () => {
    const org = makeLegalOrg();
    const opo = makeOpo(org.id);
    const info = createInitialOpoCharacterizingInfo(opo, org);

    expect(info.fullName).toBe(opo.name);
    expect(info.hazardClass).toBe('III');
    expect(info.applicant.orgFullName).toBe(org.name);
    expect(info.applicant.orgInn).toBe(org.inn);
    expect(info.applicant.orgOgrn).toBe(org.ogrn);
    expect(info.rtnDetails.regNumber).toBe(opo.regNumber);
    expect(info.rtnDetails.registeringBody).toContain('Центральное управление Ростехнадзора');

    const missing = getMissingCharacterizingFields(info, 'legal_entity');
    const keys = missing.map((m) => m.fieldKey);
    expect(keys).toContain('typicalName');
    expect(keys).toContain('oktmo');
    expect(keys).not.toContain('orgOgrn');
    expect(keys).not.toContain('ipOgrnip');
  });

  it('для ИП заполняет раздел 8 полями ИП и проверяет обязательные поля ИП', () => {
    const ipOrg = makeIpOrg();
    const opo = makeOpo(ipOrg.id);
    const info = createInitialOpoCharacterizingInfo(opo, ipOrg);

    expect(info.applicant.ipFullName).toBe('Смирнов Алексей Викторович');
    expect(info.applicant.ipInn).toBe('500109876543');
    expect(info.applicant.ipOgrnip).toBe('320508100012345');
    expect(info.applicant.ipPassportAddress).toContain('Люберцы');

    const xml = buildOpoCharacterizingDocumentXml(info, opo, ipOrg);
    expect(xml).toContain(IP_APPLICANT_LABELS.heading);
    expect(xml).toContain(IP_APPLICANT_LABELS.ogrnip);
    expect(xml).toContain(IP_APPLICANT_LABELS.passportAddress);
    expect(xml).toContain('320508100012345');
    expect(xml).not.toContain('8.1.4');
  });

  it('генерирует валидный DOCX-архив для ЮЛ с разделом 8.1 Юридическое лицо', async () => {
    const org = makeLegalOrg();
    const opo = makeOpo(org.id);
    const info = createInitialOpoCharacterizingInfo(opo, org);
    info.typicalName = 'Сеть газопотребления';
    info.industryCode = '11.2';
    info.oktmo = '45379000';
    info.processes.p21 = true;

    const blob = await generateOpoCharacterizingDocxBlob(info, opo, org);
    const buf = await blob.arrayBuffer();
    const zip = await JSZip.loadAsync(buf);
    const docXml = await zip.file('word/document.xml')?.async('string');

    expect(docXml).toBeTruthy();
    expect(docXml).toContain('Сведения, характеризующие опасный производственный объект');
    expect(docXml).toContain('8.1');
    expect(docXml).toContain('Юридическое лицо');
    expect(docXml).toContain('1157746000123');
    expect(docXml).toContain('Котёл водогрейный');
    expect(docXml).not.toContain(IP_APPLICANT_LABELS.ogrnip);
  });

  it('сохраняет characterizingInfo в HazardObject через saveHazardObject', () => {
    const org = makeIpOrg();
    const saved = saveHazardObject({
      organizationId: org.id,
      name: 'Котельная ИП',
      address: 'г. Люберцы',
      regNumber: 'А02-99999-0001',
      hazardClass: 'III',
    });

    const info = createInitialOpoCharacterizingInfo(saved, org);
    info.oktmo = '46748000';
    info.typicalName = 'Котельная';

    saveHazardObject({
      ...saved,
      characterizingInfo: info,
    });

    const reloaded = getHazardObjects().find((item) => item.id === saved.id);
    expect(reloaded?.characterizingInfo?.oktmo).toBe('46748000');
    expect(reloaded?.characterizingInfo?.applicant.ipOgrnip).toBe('320508100012345');
  });
});
