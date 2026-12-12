import { describe, expect, it } from 'vitest';
import {
  rankAndSelectSpotlightResults,
  selectBalancedSpotlightResults,
  SPOTLIGHT_MAX_ITEMS,
  type CategorizedSpotlightItem,
  type RankedSpotlightItem,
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

describe('rankAndSelectSpotlightResults', () => {
  it('ranks exact organization match #1 ahead of linked OPO, expertise, and task records', () => {
    const items: Record<RankedSpotlightItem['category'], RankedSpotlightItem[]> = {
      expertise: [
        {
          id: 'exp-1',
          category: 'expertise',
          primaryFields: ['ЭПБ резервуара РВС-500'],
          secondaryFields: ['ООО «ГазТехМонтаж»', '7701234567'],
        },
      ],
      opo: [
        {
          id: 'opo-1',
          category: 'opo',
          primaryFields: ['Площадка компрессорной станции'],
          secondaryFields: ['ООО «ГазТехМонтаж»', '7701234567'],
        },
      ],
      organization: [
        {
          id: 'org-1',
          category: 'organization',
          primaryFields: ['ООО «ГазТехМонтаж»', '7701234567'],
        },
      ],
      task: [
        {
          id: 'task-1',
          category: 'task',
          primaryFields: ['Выезд эксперта на объект'],
          secondaryFields: ['ООО «ГазТехМонтаж»'],
        },
      ],
    };

    const byName = rankAndSelectSpotlightResults(items, 'ГазТехМонтаж');
    expect(byName.map((r) => r.id)).toEqual(['org-1', 'exp-1', 'opo-1', 'task-1']);

    const byInn = rankAndSelectSpotlightResults(items, '7701234567');
    expect(byInn[0].id).toBe('org-1');
  });
});
