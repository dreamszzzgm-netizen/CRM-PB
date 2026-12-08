import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NomenclatureItem } from '../types';
import {
  computeNextExpertiseConclusionNumber,
  extractExpertiseTypeFromDocType,
  extractMonthYearForConclusionNumber,
  formatExpertiseConclusionNumber,
  pickNomenclatureForExpertise,
} from './nomenclature-pick';
import {
  deleteExpertise,
  generateNomenclatureNumber,
  getNomenclatureItems,
  saveExpertise,
  saveNomenclatureItem,
} from './storage';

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

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const makeItem = (
  overrides: Partial<NomenclatureItem> & { id: string }
): NomenclatureItem => ({
  index: '03-01',
  title: 'Заключения ЭПБ технических устройств',
  docType: 'Заключение ЭПБ (ТУ)',
  taskType: 'expertiza_pb',
  prefix: 'ЭПБ',
  nextSequence: 1,
  retentionPeriod: 'Постоянно',
  status: 'active',
  usedCount: 0,
  createdAt: '2026-01-10T09:00:00Z',
  authorId: 'user-1',
  authorName: 'Смирнов Алексей Викторович',
  updatedAt: '2026-01-10T09:00:00Z',
  history: [],
  ...overrides,
});

const items: NomenclatureItem[] = [
  makeItem({ id: 'nom-tu', index: '03-01', docType: 'Заключение ЭПБ (ТУ)' }),
  makeItem({ id: 'nom-zs', index: '03-02', docType: 'Заключение ЭПБ (ЗС)' }),
  makeItem({ id: 'nom-tp', index: '03-03', docType: 'Заключение ЭПБ (ТП)' }),
  makeItem({
    id: 'nom-pmla',
    index: '04-01',
    docType: 'План ПМЛА',
    taskType: 'pmla',
    prefix: 'ПМЛА',
  }),
];

describe('pickNomenclatureForExpertise', () => {
  it('выбирает позицию ЭПБ, соответствующую типу объекта', () => {
    expect(pickNomenclatureForExpertise(items, 'ЗС')?.id).toBe('nom-zs');
    expect(pickNomenclatureForExpertise(items, 'ТУ')?.id).toBe('nom-tu');
    expect(pickNomenclatureForExpertise(items, 'ТП')?.id).toBe('nom-tp');
  });

  it('не подбирает позицию номенклатуры, если тип экспертизы не выбран', () => {
    expect(pickNomenclatureForExpertise(items, '')).toBeUndefined();
    expect(pickNomenclatureForExpertise(items, undefined)).toBeUndefined();
  });

  it('падает на первую позицию ЭПБ, если точного совпадения по типу нет', () => {
    expect(pickNomenclatureForExpertise(items, 'ДЛ')?.id).toBe('nom-tu');
  });

  it('падает на первую активную позицию, если позиций ЭПБ нет', () => {
    const onlyOther = [items[3]];
    expect(pickNomenclatureForExpertise(onlyOther, 'ТУ')?.id).toBe('nom-pmla');
  });

  it('пропускает архивные позиции и возвращает undefined для пустого списка', () => {
    const archived = [
      makeItem({ id: 'nom-arch', status: 'archived' }),
      makeItem({ id: 'nom-active', index: '03-03', docType: 'Заключение ЭПБ (ТУ)' }),
    ];
    expect(pickNomenclatureForExpertise(archived, 'ТУ')?.id).toBe('nom-active');
    expect(pickNomenclatureForExpertise([], 'ТУ')).toBeUndefined();
  });
});

describe('computeNextExpertiseConclusionNumber', () => {
  it('не присваивает номер, пока не выбран тип экспертизы', () => {
    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: '',
        date: '2026-01-15',
        nomenclatureItems: items,
      })
    ).toBeNull();

    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: undefined,
        regDate: '2026-01-15',
        nomenclatureItems: items,
      })
    ).toBeNull();
  });

  it('формирует номер заключения по формату <порядковый>/<месяц>-<тип>-<год>', () => {
    const res = computeNextExpertiseConclusionNumber({
      expertiseType: 'ЗС',
      regDate: '2026-01-20',
      date: '2026-03-10',
      nomenclatureItems: items,
    });

    expect(res?.number).toBe('1/01-ЗС-2026');
    expect(res?.sequence).toBe(1);
    expect(res?.month).toBe('01');
    expect(res?.year).toBe(2026);
    expect(res?.nomenclatureItem?.id).toBe('nom-zs');
  });

  it('автоматически подставляет код типа (ЗС, ТУ, ТП, ДК, ДЛ) и использует дату заключения при пустой дате реестра', () => {
    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: 'ТУ',
        date: '2026-05-12',
        nomenclatureItems: items,
      })?.number
    ).toBe('1/05-ТУ-2026');

    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: 'ТП',
        date: '2026-11-03',
        nomenclatureItems: items,
      })?.number
    ).toBe('1/11-ТП-2026');

    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: 'ДК',
        date: '2026-02-01',
        nomenclatureItems: items,
      })?.number
    ).toBe('1/02-ДК-2026');

    expect(
      computeNextExpertiseConclusionNumber({
        expertiseType: 'ДЛ',
        date: '2026-09-09',
        nomenclatureItems: items,
      })?.number
    ).toBe('1/09-ДЛ-2026');
  });

  it('пропускает уже занятые номера заключений', () => {
    const res = computeNextExpertiseConclusionNumber({
      expertiseType: 'ЗС',
      date: '2026-01-15',
      nomenclatureItems: items,
      existingNumbers: ['1/01-ЗС-2026', '2/01-ЗС-2026'],
    });
    expect(res?.number).toBe('3/01-ЗС-2026');
    expect(res?.sequence).toBe(3);
  });

  it('корректно извлекает код типа и месяц/год', () => {
    expect(extractExpertiseTypeFromDocType('Заключение ЭПБ (ЗС)')).toBe('ЗС');
    expect(extractExpertiseTypeFromDocType('План ПМЛА')).toBeNull();
    expect(extractMonthYearForConclusionNumber('', '2026-01-08')).toEqual({
      month: '01',
      year: 2026,
    });
    expect(formatExpertiseConclusionNumber(1, 'ЗС', '01', 2026)).toBe('1/01-ЗС-2026');
  });
});

describe('generateNomenclatureNumber with expertiseType rule', () => {
  it('запрещает выдачу номера заключения, если тип экспертизы пустой', () => {
    const nom = saveNomenclatureItem({
      index: '03-99',
      title: 'Заключения ЭПБ (ЗС)',
      docType: 'Заключение ЭПБ (ЗС)',
      taskType: 'expertiza_pb',
      prefix: 'ЭПБ',
      nextSequence: 1,
    });

    expect(() =>
      generateNomenclatureNumber(nom.id, { expertiseType: '', date: '2026-01-15' })
    ).toThrow(/сначала выберите тип экспертизы/i);
  });

  it('присваивает номер формата 1/01-ЗС-2026 и увеличивает счётчик при наличии типа', () => {
    const nom = saveNomenclatureItem({
      index: '03-98',
      title: 'Заключения ЭПБ (ЗС)',
      docType: 'Заключение ЭПБ (ЗС)',
      taskType: 'expertiza_pb',
      prefix: 'ЭПБ',
      nextSequence: 1,
    });

    const issued = generateNomenclatureNumber(nom.id, {
      expertiseType: 'ЗС',
      regDate: '2026-01-18',
    });

    expect(issued.number).toBe('1/01-ЗС-2026');
    expect(issued.item.nextSequence).toBe(2);
    expect(issued.item.usedCount).toBe(1);
  });

  it('ведёт сквозную нумерацию через все типы ЭПБ (1/12-ТУ-2026, 2/12-ЗС-2026, 3/12-ТП-2026) и откатывает счётчик при удалении последнего', () => {
    const seeded = getNomenclatureItems();
    const nomTu = seeded.find((n) => n.id === 'nom-03-01')!;
    const nomZs = seeded.find((n) => n.id === 'nom-03-02')!;
    const nomTp = seeded.find((n) => n.id === 'nom-03-03')!;

    const first = generateNomenclatureNumber(nomTu.id, {
      expertiseType: 'ТУ',
      date: '2026-12-08',
    });
    const exp1 = saveExpertise({
      organizationId: 'org-1',
      name: 'ЭПБ ТУ 1',
      type: 'ТУ',
      date: '2026-12-08',
      conclusionNumber: first.number,
    });

    const second = generateNomenclatureNumber(nomZs.id, {
      expertiseType: 'ЗС',
      date: '2026-12-08',
    });
    const exp2 = saveExpertise({
      organizationId: 'org-1',
      name: 'ЭПБ ЗС 2',
      type: 'ЗС',
      date: '2026-12-08',
      conclusionNumber: second.number,
    });

    const third = generateNomenclatureNumber(nomTp.id, {
      expertiseType: 'ТП',
      date: '2026-12-08',
    });

    expect(first.number).toBe('1/12-ТУ-2026');
    expect(second.number).toBe('2/12-ЗС-2026');
    expect(third.number).toBe('3/12-ТП-2026');

    // Удаление последнего (3/12-ТП-2026 не сохранялся, сохранены 1 и 2; после отката nextSequence=4 -> проверим после сохранения 3)
    const exp3 = saveExpertise({
      organizationId: 'org-1',
      name: 'ЭПБ ТП 3',
      type: 'ТП',
      date: '2026-12-08',
      conclusionNumber: third.number,
    });
    deleteExpertise(exp3.id);

    const reissuedThird = generateNomenclatureNumber(nomTp.id, {
      expertiseType: 'ТП',
      date: '2026-12-08',
    });
    expect(reissuedThird.number).toBe('3/12-ТП-2026');

    // exp1 and exp2 still exist so next after reissuedThird is 4
    expect(exp1.conclusionNumber).toBe('1/12-ТУ-2026');
    expect(exp2.conclusionNumber).toBe('2/12-ЗС-2026');
  });
});
