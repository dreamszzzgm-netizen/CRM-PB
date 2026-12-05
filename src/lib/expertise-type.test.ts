import { describe, expect, it } from 'vitest';
import {
  EXPERTISE_TYPE_OPTIONS,
  getExpertiseTypeLabel,
  isKnownExpertiseType,
} from './expertise-draft';

describe('типы объектов экспертизы', () => {
  it('содержит ровно пять типов в заданном порядке', () => {
    expect(EXPERTISE_TYPE_OPTIONS.map((option) => option.value)).toEqual([
      'ТУ',
      'ЗС',
      'ТП',
      'ДК',
      'ДЛ',
    ]);
  });

  it('использует точные подписи типов', () => {
    expect(EXPERTISE_TYPE_OPTIONS.map((option) => option.label)).toEqual([
      'ТУ (Технические устройства)',
      'ЗС (Здания и сооружения)',
      'ТП (Документация на техническое перевооружение)',
      'ДК (Документация на консервацию)',
      'ДЛ (Документация на ликвидацию)',
    ]);
  });

  it('распознаёт только актуальные типы', () => {
    for (const value of ['ТУ', 'ЗС', 'ТП', 'ДК', 'ДЛ']) {
      expect(isKnownExpertiseType(value), value).toBe(true);
    }
    for (const value of ['ПМЛА', 'Декларация', 'Здания', 'Технические устройства', 'Прочее', '']) {
      expect(isKnownExpertiseType(value), value).toBe(false);
    }
  });

  it('возвращает подпись для актуального типа', () => {
    expect(getExpertiseTypeLabel('ТУ')).toBe('ТУ (Технические устройства)');
    expect(getExpertiseTypeLabel('ТП')).toBe(
      'ТП (Документация на техническое перевооружение)'
    );
    expect(getExpertiseTypeLabel('ДЛ')).toBe('ДЛ (Документация на ликвидацию)');
  });

  it('сохраняет читаемость устаревших значений из уже сохранённых данных', () => {
    expect(getExpertiseTypeLabel('ПМЛА')).toBe('ПМЛА (устаревший тип)');
    expect(getExpertiseTypeLabel('Декларация')).toBe('Декларация ПБ (устаревший тип)');
    expect(getExpertiseTypeLabel('Здания')).toBe('Здания (устаревший тип)');
    expect(getExpertiseTypeLabel('Технические устройства')).toBe(
      'Технические устройства (устаревший тип)'
    );
    expect(getExpertiseTypeLabel('Прочее')).toBe('Прочее (устаревший тип)');
  });

  it('не теряет неизвестное значение и пустоту', () => {
    expect(getExpertiseTypeLabel('СВОЙ')).toBe('СВОЙ');
    expect(getExpertiseTypeLabel('')).toBe('—');
    expect(getExpertiseTypeLabel(undefined)).toBe('—');
  });
});
