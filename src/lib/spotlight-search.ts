export type SpotlightCategory = 'expertise' | 'opo' | 'organization' | 'task';

export const SPOTLIGHT_CATEGORY_ORDER: SpotlightCategory[] = [
  'expertise',
  'opo',
  'organization',
  'task',
];

export const SPOTLIGHT_MAX_ITEMS = 4;

export interface CategorizedSpotlightItem {
  id: string;
  category: SpotlightCategory;
}

export interface RankedSpotlightItem extends CategorizedSpotlightItem {
  primaryFields?: (string | undefined)[];
  secondaryFields?: (string | undefined)[];
}

const LEGAL_FORM_PREFIX_RE =
  /^(ооо|оао|зао|пао|ао|ип|фгуп|муп|гуп|ано|нко|фгбу|гбу|гаоу|фгаоу)\s+/i;

const normalizeSpotlightText = (value?: string): string =>
  (value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'„“]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeSpotlightCode = (value?: string): string =>
  (value || '').toLowerCase().replace(/[\s-]+/g, '').trim();

const stripLegalFormPrefix = (normalized: string): string =>
  normalized.replace(LEGAL_FORM_PREFIX_RE, '').trim();

export function scoreSpotlightMatch(
  item: Pick<RankedSpotlightItem, 'category' | 'primaryFields' | 'secondaryFields'>,
  rawQuery: string
): number {
  const normQuery = normalizeSpotlightText(rawQuery);
  const compactQuery = normalizeSpotlightCode(rawQuery);
  if (!normQuery && !compactQuery) return 0;

  let bestScore = 0;

  for (const rawField of item.primaryFields || []) {
    if (!rawField) continue;
    const normField = normalizeSpotlightText(rawField);
    const strippedField = stripLegalFormPrefix(normField);
    const compactField = normalizeSpotlightCode(rawField);

    if (
      (normQuery && (normField === normQuery || strippedField === normQuery)) ||
      (compactQuery && compactField === compactQuery)
    ) {
      bestScore = Math.max(bestScore, 400);
    } else if (
      (normQuery &&
        (normField.startsWith(normQuery) || strippedField.startsWith(normQuery))) ||
      (compactQuery && compactField.startsWith(compactQuery))
    ) {
      bestScore = Math.max(bestScore, 300);
    } else if (
      (normQuery && normField.includes(normQuery)) ||
      (compactQuery && compactField.includes(compactQuery))
    ) {
      bestScore = Math.max(bestScore, 200);
    }
  }

  if (bestScore === 0) {
    for (const rawField of item.secondaryFields || []) {
      if (!rawField) continue;
      const normField = normalizeSpotlightText(rawField);
      const compactField = normalizeSpotlightCode(rawField);
      if (
        (normQuery && normField.includes(normQuery)) ||
        (compactQuery && compactField.includes(compactQuery))
      ) {
        bestScore = Math.max(bestScore, 100);
      }
    }
  }

  return bestScore;
}

/**
 * Selects up to `limit` (default 4) search results while balancing representation
 * across the 4 primary CRM categories (Экспертизы, ОПО, Клиенты, Задачи) via
 * round-robin selection so no single category crowds out the others.
 */
export function selectBalancedSpotlightResults<T extends CategorizedSpotlightItem>(
  itemsByCategory: Record<SpotlightCategory, T[]>,
  limit: number = SPOTLIGHT_MAX_ITEMS
): T[] {
  if (limit <= 0) return [];

  const queues = SPOTLIGHT_CATEGORY_ORDER.map((category) => ({
    category,
    items: itemsByCategory[category] || [],
    cursor: 0,
  }));

  const selected: T[] = [];
  const seenIds = new Set<string>();

  while (selected.length < limit) {
    let addedInRound = false;

    for (const queue of queues) {
      while (queue.cursor < queue.items.length) {
        const candidate = queue.items[queue.cursor];
        queue.cursor += 1;
        if (!seenIds.has(candidate.id)) {
          seenIds.add(candidate.id);
          selected.push(candidate);
          addedInRound = true;
          break;
        }
      }
      if (selected.length >= limit) break;
    }

    if (!addedInRound) break;
  }

  return selected;
}

/**
 * Ranks spotlight candidates by match precision first (exact/prefix primary match
 * such as an organization name or INN ranks #1 ahead of linked OPO/expertise records),
 * then fills remaining slots with balanced category diversity.
 */
export function rankAndSelectSpotlightResults<T extends RankedSpotlightItem>(
  itemsByCategory: Record<SpotlightCategory, T[]>,
  rawQuery: string,
  limit: number = SPOTLIGHT_MAX_ITEMS
): T[] {
  if (limit <= 0) return [];

  const categoryPriority: Record<SpotlightCategory, number> = {
    organization: 4,
    expertise: 3,
    opo: 2,
    task: 1,
  };

  const scoredByCategory: Record<SpotlightCategory, T[]> = {
    expertise: [],
    opo: [],
    organization: [],
    task: [],
  };

  const allScored: { item: T; score: number }[] = [];

  for (const category of SPOTLIGHT_CATEGORY_ORDER) {
    const items = itemsByCategory[category] || [];
    const withScores = items
      .map((item) => ({ item, score: scoreSpotlightMatch(item, rawQuery) }))
      .sort((a, b) => b.score - a.score);
    scoredByCategory[category] = withScores.map((entry) => entry.item);
    allScored.push(...withScores);
  }

  const strongMatches = allScored
    .filter((entry) => entry.score >= 300)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return categoryPriority[b.item.category] - categoryPriority[a.item.category];
    });

  if (strongMatches.length === 0) {
    // Check if there are direct primary substring matches (>= 200) vs secondary-only (100)
    const maxScore = Math.max(0, ...allScored.map((e) => e.score));
    if (maxScore >= 200) {
      const primaryFirst = allScored
        .filter((e) => e.score >= 200)
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return categoryPriority[b.item.category] - categoryPriority[a.item.category];
        })
        .map((e) => e.item);
      const selected: T[] = [];
      const seen = new Set<string>();
      for (const item of primaryFirst) {
        if (selected.length >= limit) break;
        if (!seen.has(item.id)) {
          seen.add(item.id);
          selected.push(item);
        }
      }
      if (selected.length < limit) {
        const balanced = selectBalancedSpotlightResults(scoredByCategory, limit * 2);
        for (const item of balanced) {
          if (selected.length >= limit) break;
          if (!seen.has(item.id)) {
            seen.add(item.id);
            selected.push(item);
          }
        }
      }
      return selected;
    }
    return selectBalancedSpotlightResults(scoredByCategory, limit);
  }

  const selected: T[] = [];
  const seenIds = new Set<string>();

  for (const entry of strongMatches) {
    if (selected.length >= limit) break;
    if (!seenIds.has(entry.item.id)) {
      seenIds.add(entry.item.id);
      selected.push(entry.item);
    }
  }

  if (selected.length < limit) {
    const balancedRemainder = selectBalancedSpotlightResults(scoredByCategory, limit * 2);
    for (const item of balancedRemainder) {
      if (selected.length >= limit) break;
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        selected.push(item);
      }
    }
  }

  return selected;
}
