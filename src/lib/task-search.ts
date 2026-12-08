import { Task } from '../types';

/**
 * Checks whether a task matches a free-text search query across its title,
 * description, organization name, organization INN (preserving leading zeros),
 * expertise/registry numbers, tags, and waiting reason.
 */
export const matchesTaskSearch = (
  task: Pick<
    Task,
    'title' | 'description' | 'expertiseNumber' | 'registryNumber' | 'tags' | 'waitingReason'
  >,
  rawQuery: string,
  organizationName?: string,
  organizationInn?: string
): boolean => {
  const query = rawQuery.toLowerCase().trim();
  if (!query) return true;

  if (task.title.toLowerCase().includes(query)) return true;
  if ((task.description || '').toLowerCase().includes(query)) return true;
  if ((organizationName || '').toLowerCase().includes(query)) return true;
  if ((organizationInn || '').toLowerCase().includes(query)) return true;
  if ((task.expertiseNumber || '').toLowerCase().includes(query)) return true;
  if ((task.registryNumber || '').toLowerCase().includes(query)) return true;
  if ((task.tags || []).some((tag) => tag.toLowerCase().includes(query))) return true;
  if ((task.waitingReason || '').toLowerCase().includes(query)) return true;

  return false;
};
