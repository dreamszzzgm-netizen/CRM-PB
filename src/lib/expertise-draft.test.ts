import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExpertiseDraft } from './expertise-draft';
import {
  buildExpertisePayload,
  calculateExpertiseEndDate,
  validateExpertiseDraft,
} from './expertise-draft';
import { getExpertises, saveExpertise } from './storage';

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

const validDraft: ExpertiseDraft = {
  organizationId: 'org-1',
  name: '  ЭПБ парового котла ДКВР-10/13  ',
  type: 'ТУ',
  date: '2026-11-30',
  term: 5,
  expertName: '  Иванов И.И.  ',
  status: 'in_progress',
  hazardObjectId: 'opo-1',
};

describe('calculateExpertiseEndDate', () => {
  it('добавляет календарные годы к дате заключения', () => {
    expect(calculateExpertiseEndDate('2026-11-30', 5)).toBe('2031-11-30');
    expect(calculateExpertiseEndDate('2024-02-29', 1)).toBe('2025-02-28');
  });

  it('отвергает некорректную дату или срок вне диапазона 1–5 лет', () => {
    expect(calculateExpertiseEndDate('2026-02-30', 1)).toBeNull();
    expect(calculateExpertiseEndDate('30.11.2026', 1)).toBeNull();
    expect(calculateExpertiseEndDate('2026-11-30', 0)).toBeNull();
    expect(calculateExpertiseEndDate('2026-11-30', 6)).toBeNull();
    expect(calculateExpertiseEndDate('2026-11-30', 2.5)).toBeNull();
  });
});

describe('validateExpertiseDraft', () => {
  it('принимает заполненный черновик', () => {
    expect(validateExpertiseDraft(validDraft)).toEqual({ ok: true, errors: [] });
  });

  it('требует организацию, название, эксперта и корректные дату и срок', () => {
    const result = validateExpertiseDraft({
      ...validDraft,
      organizationId: '',
      name: '   ',
      expertName: '',
      date: '2026-02-30',
      term: 6,
    });

    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(5);
  });

  it('использует fallback-эксперта, если поле пусто', () => {
    const result = validateExpertiseDraft(
      { ...validDraft, expertName: '   ' },
      'Смирнов А.А.'
    );
    expect(result.ok).toBe(true);
  });
});

describe('buildExpertisePayload', () => {
  it('нормализует текст и не выдумывает регистрационные номера и даты', () => {
    const payload = buildExpertisePayload(validDraft, 'Смирнов А.А.');

    expect(payload).not.toBeNull();
    expect(payload).toMatchObject({
      organizationId: 'org-1',
      name: 'ЭПБ парового котла ДКВР-10/13',
      type: 'ТУ',
      date: '2026-11-30',
      term: 5,
      endDate: '2031-11-30',
      expertName: 'Иванов И.И.',
      status: 'in_progress',
      hazardObjectId: 'opo-1',
    });
    expect(payload?.conclusionNumber).toBeUndefined();
    expect(payload?.regNumber).toBeUndefined();
    expect(payload?.regDate).toBeUndefined();
  });

  it('возвращает null для невалидного черновика', () => {
    expect(
      buildExpertisePayload({ ...validDraft, organizationId: '' })
    ).toBeNull();
  });
});

describe('storage round-trip', () => {
  it('сохраняет новую экспертизу и читает её после перезагрузки', () => {
    const payload = buildExpertisePayload(validDraft, 'Смирнов А.А.');
    if (!payload) throw new Error('payload must be valid');

    const saved = saveExpertise(payload);
    const stored = getExpertises().find((e) => e.id === saved.id);

    expect(stored).toMatchObject({
      organizationId: 'org-1',
      name: 'ЭПБ парового котла ДКВР-10/13',
      type: 'ТУ',
      status: 'in_progress',
      endDate: '2031-11-30',
    });
    expect(stored?.conclusionNumber).toBeUndefined();
  });
});
