import { describe, expect, it } from 'vitest';
import {
  selectBalancedSpotlightResults,
  SPOTLIGHT_MAX_ITEMS,
  type CategorizedSpotlightItem,
} from './spotlight-search';

interface TestResult extends CategorizedSpotlightItem {
  label: string;
}

const makeItem = (
  category: TestResult['category'],
  index: number
): TestResult => ({
  id: `${category}-${index}`,
  category,
  label: `${category} ${index}`,
});

describe('selectBalancedSpotlightResults', () => {
  it('picks one item per core category when all 4 categories have matches', () => {
    const result = selectBalancedSpotlightResults({
      expertise: [makeItem('expertise', 1), makeItem('expertise', 2)],
      opo: [makeItem('opo', 1), makeItem('opo', 2)],
      organization: [makeItem('organization', 1), makeItem('organization', 2)],
      task: [makeItem('task', 1), makeItem('task', 2)],
    });

    expect(result).toHaveLength(SPOTLIGHT_MAX_ITEMS);
    expect(result.map((r) => r.category)).toEqual([
      'expertise',
      'opo',
      'organization',
      'task',
    ]);
  });

  it('fills up to 4 results from remaining categories when some categories are empty', () => {
    const result = selectBalancedSpotlightResults({
      expertise: [
        makeItem('expertise', 1),
        makeItem('expertise', 2),
        makeItem('expertise', 3),
      ],
      opo: [],
      organization: [makeItem('organization', 1)],
      task: [],
    });

    expect(result.map((r) => r.id)).toEqual([
      'expertise-1',
      'organization-1',
      'expertise-2',
      'expertise-3',
    ]);
  });

  it('returns empty array when limit is 0 or no matches exist', () => {
    expect(
      selectBalancedSpotlightResults({
        expertise: [],
        opo: [],
        organization: [],
        task: [],
      })
    ).toEqual([]);

    expect(
      selectBalancedSpotlightResults(
        {
          expertise: [makeItem('expertise', 1)],
          opo: [],
          organization: [],
          task: [],
        },
        0
      )
    ).toEqual([]);
  });
});
