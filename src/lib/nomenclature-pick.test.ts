import { describe, expect, it } from 'vitest';
import type { NomenclatureItem } from '../types';
import { pickNomenclatureForExpertise } from './nomenclature-pick';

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
  });

  it('падает на первую позицию ЭПБ, если точного совпадения по типу нет', () => {
    expect(pickNomenclatureForExpertise(items, 'ДЛ')?.id).toBe('nom-tu');
  });

  it('падает на первую активную позицию, если позиций ЭПБ нет', () => {
    const onlyOther = [items[2]];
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
