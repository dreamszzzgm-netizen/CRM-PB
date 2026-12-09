import { describe, expect, it } from 'vitest';
import type { OpoTechnicalDevice } from '../types';
import {
  mergeOpoCharacterizingInfo,
  mergeTechnicalDevices,
  technicalDeviceFromPayload,
} from './opo-import';
import { parseOpoCharacterizingDocument } from './opo-characterizing-import';

const field = (value: string) => ({ value, sourceExcerpt: '' });

const baseDevice: OpoTechnicalDevice = {
  id: 'dev-1',
  name: 'РДНК-400М',
  numberType: 'factory',
  numberValue: '77075',
  characteristics: 'Рвх. 0,6 МПа.',
  manufactureYear: '2005',
  commissioningYear: '2005',
};

describe('upsert технических устройств ОПО', () => {
  it('обновляет существующее устройство по номеру и сохраняет id', () => {
    const result = mergeTechnicalDevices(
      [baseDevice],
      [
        {
          id: 'incoming',
          name: 'РДНК-400М',
          numberType: 'factory',
          numberValue: '77075',
          characteristics: 'Рвх. 0,6 МПа. Рвых. 0,005 МПа.',
          manufactureYear: '2005',
          commissioningYear: '2005',
        },
      ]
    );

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('dev-1');
    expect(result[0].characteristics).toBe('Рвх. 0,6 МПа. Рвых. 0,005 МПа.');
  });

  it('не затирает существующие поля пустыми значениями и добавляет новое устройство', () => {
    const result = mergeTechnicalDevices(
      [baseDevice],
      [
        {
          id: 'incoming',
          name: 'РДНК-400М',
          numberType: 'factory',
          numberValue: '77075',
          characteristics: '',
        },
        {
          id: 'incoming-2',
          name: 'Труба стальная',
          numberType: 'factory',
          characteristics: 'Давление от 0,3 до 0,6 МПа',
        },
      ]
    );

    expect(result).toHaveLength(2);
    expect(result[0].characteristics).toBe('Рвх. 0,6 МПа.');
    expect(result[1].name).toBe('Труба стальная');
  });

  it('преобразует распознанный payload в устройство ОПО', () => {
    const device = technicalDeviceFromPayload({
      name: field('РДНК-400М'),
      brandModel: field(''),
      numberType: field('factory'),
      numberValue: field('77075'),
      regNumber: field(''),
      characteristics: field('Рвх. 0,6 МПа.'),
      manufactureYear: field('2005'),
      commissioningYear: field('2005'),
    });

    expect(device).toMatchObject({
      name: 'РДНК-400М',
      numberType: 'factory',
      numberValue: '77075',
      manufactureYear: '2005',
    });
  });

  it('дополняет сведения ОПО, не сбрасывая уже отмеченные процессы', () => {
    const existing = {
      fullName: 'Старое имя',
      typicalName: '',
      industryCode: '',
      address: '',
      oktmo: '',
      commissioningDate: '',
      ownerName: '',
      ownerInn: '',
      processes: {
        p21: true,
        p22a: false,
        p22b: false,
        p22v: false,
        p23: false,
        p24: false,
        p25: false,
        p26: false,
      },
      hazardClass: 'III' as const,
      classification: {
        c41: false,
        c42: false,
        c43: false,
        c44: true,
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
      licenses: { l51: false, l52: false, l53: false },
      compositionRows: [
        {
          id: 'row-1',
          siteName: 'Площадка ГРП',
          hazardBrief: '',
          substanceAndDevices: '',
          characteristicsAndYears: '',
          processCodes: '',
        },
      ],
      totalHazardousSubstances: '',
      nearbyHazardousSubstances: '',
      applicant: {
        orgFullName: '',
        orgShortName: '',
        orgInn: '',
        orgOgrn: '',
        directorPosition: '',
        directorFullName: '',
        orgAddress: '',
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
        regNumber: '',
        tempNumber: '',
        regDate: '',
        changeDate: '',
        registeringBody: '',
        authorizedPosition: '',
        authorizedFullName: '',
        authorizedSignature: '',
        authorizedSignDate: '',
      },
      reliabilitySigner: '',
      reliabilityDate: '',
    };

    const merged = mergeOpoCharacterizingInfo(existing, {
      ...existing,
      fullName: 'Сеть газопотребления',
      processes: { ...existing.processes, p21: false, p23: true },
      compositionRows: [
        {
          id: 'row-2',
          siteName: 'Площадка ГРП',
          hazardBrief: 'Использование газа',
          substanceAndDevices: 'РДНК-400М',
          characteristicsAndYears: '',
          processCodes: '2.1',
        },
      ],
    });

    expect(merged.fullName).toBe('Сеть газопотребления');
    expect(merged.processes.p21).toBe(true);
    expect(merged.processes.p23).toBe(true);
    expect(merged.compositionRows).toHaveLength(1);
    expect(merged.compositionRows[0].hazardBrief).toBe('Использование газа');
  });
});

describe('парсер «Сведения, характеризующие ОПО»', () => {
  it('извлекает организацию, ОПО и технические устройства из layout PDF', () => {
    const pages = [
      [
        { str: 'Сведения, характеризующие опасный производственный объект', x: 125, y: 786 },
        { str: '1.1.', x: 60, y: 741 },
        { str: 'Полное наименование ОПО', x: 79, y: 741 },
        { str: 'Сеть газопотребления', x: 338, y: 741 },
        { str: '1.4.', x: 60, y: 501 },
        { str: 'Место нахождения (адрес) ОПО', x: 79, y: 501 },
        { str: 'г. Каменка, ул. Пирогова, 2', x: 338, y: 507 },
        { str: '1.6.', x: 60, y: 426 },
        { str: 'Дата ввода объекта в эксплуатацию', x: 79, y: 426 },
        { str: '2005', x: 338, y: 426 },
      ],
      [],
      [
        { str: '6.', x: 57, y: 789 },
        { str: 'Сведения о составе ОПО', x: 69, y: 789 },
        { str: '1.', x: 64, y: 510 },
        { str: 'Площадка', x: 100, y: 483 },
        { str: 'газорегуляторного', x: 80, y: 471 },
        { str: 'пункта', x: 108, y: 459 },
        { str: 'РДНК', x: 289, y: 510 },
        { str: '-', x: 318, y: 510 },
        { str: '400М', x: 322, y: 510 },
        { str: 'Зав №', x: 289, y: 498 },
        { str: '77075', x: 321, y: 498 },
        { str: 'Природный газ', x: 283, y: 471 },
        { str: 'Рвх. 0,6 МПа.', x: 370, y: 510 },
        { str: 'Год изготовления', x: 370, y: 483 },
        { str: '-', x: 456, y: 483 },
        { str: '2005', x: 462, y: 483 },
        { str: 'Ввод в эксплуатацию', x: 370, y: 471 },
        { str: '-', x: 474, y: 471 },
        { str: '2005', x: 480, y: 471 },
        { str: '2.1', x: 532, y: 510 },
        { str: 'Суммарное', x: 60, y: 339 },
      ],
      [
        { str: '8.1.3', x: 63, y: 711 },
        { str: 'Идентификационный номер налогоплательщика', x: 97, y: 711 },
        { str: '7712345678', x: 357, y: 711 },
        { str: '8.1.4', x: 63, y: 684 },
        { str: 'Основной государственный регистрационный', x: 97, y: 684 },
        { str: '1047712345678', x: 357, y: 684 },
      ],
    ];

    const parsed = parseOpoCharacterizingDocument(pages);

    expect(parsed).not.toBeNull();
    expect(parsed?.organization.inn.value).toBe('7712345678');
    expect(parsed?.organization.ogrn.value).toBe('1047712345678');
    expect(parsed?.hazardObject.name.value).toBe('Сеть газопотребления');
    expect(parsed?.hazardObject.address.value).toBe('г. Каменка, ул. Пирогова, 2');
    expect(parsed?.technicalDevices).toHaveLength(1);
    expect(parsed?.technicalDevices?.[0].name.value).toBe('РДНК-400М');
    expect(parsed?.technicalDevices?.[0].numberValue.value).toBe('77075');
    expect(parsed?.opoCharacterizing?.compositionRows).toHaveLength(1);
  });
});
