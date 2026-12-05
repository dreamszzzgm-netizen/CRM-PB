import { describe, expect, it } from 'vitest';
import { getChecklistProgress } from './task-progress';

describe('getChecklistProgress', () => {
  it('returns zeros for a missing or empty checklist', () => {
    expect(getChecklistProgress(undefined)).toEqual({
      total: 0,
      completed: 0,
      percent: 0,
      allDone: false,
    });
    expect(getChecklistProgress([])).toEqual({
      total: 0,
      completed: 0,
      percent: 0,
      allDone: false,
    });
  });

  it('counts completed items and calculates percentage', () => {
    expect(
      getChecklistProgress([
        { isChecked: true },
        { isChecked: false },
        { isChecked: true },
        { isChecked: false },
      ])
    ).toEqual({
      total: 4,
      completed: 2,
      percent: 50,
      allDone: false,
    });
  });

  it('marks allDone only when the checklist has items and every item is checked', () => {
    expect(getChecklistProgress([{ isChecked: true }, { isChecked: true }])).toEqual({
      total: 2,
      completed: 2,
      percent: 100,
      allDone: true,
    });
  });

  it('rounds percentage to the nearest integer', () => {
    expect(
      getChecklistProgress([{ isChecked: true }, { isChecked: false }, { isChecked: false }]).percent
    ).toBe(33);
  });
});
