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
