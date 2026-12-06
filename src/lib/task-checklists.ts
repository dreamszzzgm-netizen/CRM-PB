import { TaskChecklistGroup, TaskChecklistItem, TaskType } from '../types';
import { DEFAULT_CHECKLIST_TEMPLATES } from './checklist-templates';

export const DEFAULT_CHECKLIST_GROUP_ID = 'default';
export const DEFAULT_CHECKLIST_GROUP_TITLE = 'Основной чек-лист';

export interface NormalizedTaskChecklists {
  groups: TaskChecklistGroup[];
  items: TaskChecklistItem[];
}

export function normalizeTaskChecklists(
  rawGroups?: TaskChecklistGroup[] | null,
  rawItems?: TaskChecklistItem[] | null
): NormalizedTaskChecklists {
  const items = Array.isArray(rawItems) ? rawItems : [];
  const groupsInput = Array.isArray(rawGroups) ? rawGroups : [];

  const groupsMap = new Map<string, TaskChecklistGroup>();
  groupsInput
    .slice()
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .forEach((group, idx) => {
      if (!group?.id) return;
      groupsMap.set(group.id, {
        ...group,
        title: group.title?.trim() || DEFAULT_CHECKLIST_GROUP_TITLE,
        sortOrder: group.sortOrder || idx + 1,
      });
    });

  // If there are items without a matching group (legacy or initial tasks), ensure default group exists
  const needsDefaultGroup =
    groupsMap.size === 0 && items.length > 0
      ? true
      : items.some((item) => !item.checklistId || !groupsMap.has(item.checklistId));

  if (needsDefaultGroup && !groupsMap.has(DEFAULT_CHECKLIST_GROUP_ID)) {
    const firstExisting = Array.from(groupsMap.values())[0];
    if (!firstExisting) {
      groupsMap.set(DEFAULT_CHECKLIST_GROUP_ID, {
        id: DEFAULT_CHECKLIST_GROUP_ID,
        title: DEFAULT_CHECKLIST_GROUP_TITLE,
        sortOrder: 1,
      });
    }
  }

  const groups = Array.from(groupsMap.values())
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((group, idx) => ({ ...group, sortOrder: idx + 1 }));

  const fallbackGroupId = groups[0]?.id || DEFAULT_CHECKLIST_GROUP_ID;

  const normalizedItems = items
    .slice()
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .map((item, idx) => ({
      ...item,
      checklistId:
        item.checklistId && groupsMap.has(item.checklistId)
          ? item.checklistId
          : fallbackGroupId,
      sortOrder: item.sortOrder || idx + 1,
    }));

  return { groups, items: normalizedItems };
}

export function createChecklistGroupInState(
  rawGroups: TaskChecklistGroup[] | undefined,
  rawItems: TaskChecklistItem[] | undefined,
  input: {
    title: string;
    taskId?: string;
    presetItems?: string[];
  }
): NormalizedTaskChecklists & { createdGroup: TaskChecklistGroup } {
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    throw new Error('Название чек-листа не может быть пустым');
  }

  const { groups, items } = normalizeTaskChecklists(rawGroups, rawItems);
  const now = Date.now();
  const createdGroup: TaskChecklistGroup = {
    id: `clg-${now}-${Math.random().toString(36).slice(2, 6)}`,
    title: trimmedTitle,
    sortOrder: groups.length + 1,
    createdAt: new Date(now).toISOString(),
  };

  const maxItemOrder = items.reduce((max, i) => Math.max(max, i.sortOrder || 0), 0);
  const newItems: TaskChecklistItem[] = (input.presetItems || [])
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text, idx) => ({
      id: `cl-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      taskId: input.taskId || '',
      checklistId: createdGroup.id,
      text,
      isChecked: false,
      sortOrder: maxItemOrder + idx + 1,
    }));

  return {
    groups: [...groups, createdGroup],
    items: [...items, ...newItems],
    createdGroup,
  };
}

export function renameChecklistGroupInState(
  rawGroups: TaskChecklistGroup[] | undefined,
  rawItems: TaskChecklistItem[] | undefined,
  groupId: string,
  title: string
): NormalizedTaskChecklists {
  const trimmedTitle = title.trim();
  if (!trimmedTitle) {
    throw new Error('Название чек-листа не может быть пустым');
  }

  const { groups, items } = normalizeTaskChecklists(rawGroups, rawItems);
  const nextGroups = groups.map((group) =>
    group.id === groupId ? { ...group, title: trimmedTitle } : group
  );

  return { groups: nextGroups, items };
}

export function deleteChecklistGroupInState(
  rawGroups: TaskChecklistGroup[] | undefined,
  rawItems: TaskChecklistItem[] | undefined,
  groupId: string
): NormalizedTaskChecklists {
  const { groups, items } = normalizeTaskChecklists(rawGroups, rawItems);
  const remainingGroups = groups
    .filter((group) => group.id !== groupId)
    .map((group, idx) => ({ ...group, sortOrder: idx + 1 }));

  const remainingItems = items
    .filter((item) => item.checklistId !== groupId)
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

  return { groups: remainingGroups, items: remainingItems };
}

export function addChecklistItemInState(
  rawGroups: TaskChecklistGroup[] | undefined,
  rawItems: TaskChecklistItem[] | undefined,
  input: {
    text: string;
    taskId?: string;
    checklistId?: string;
    assigneeId?: string;
    dueDate?: string;
  }
): NormalizedTaskChecklists & { createdItem: TaskChecklistItem } {
  const trimmed = input.text.trim();
  if (!trimmed) {
    throw new Error('Текст пункта чек-листа не может быть пустым');
  }

  let { groups, items } = normalizeTaskChecklists(rawGroups, rawItems);
  let targetGroupId = input.checklistId;

  if (!targetGroupId || !groups.some((g) => g.id === targetGroupId)) {
    if (groups.length === 0) {
      const defaultGroup: TaskChecklistGroup = {
        id: DEFAULT_CHECKLIST_GROUP_ID,
        title: DEFAULT_CHECKLIST_GROUP_TITLE,
        sortOrder: 1,
      };
      groups = [defaultGroup];
    }
    targetGroupId = groups[0].id;
  }

  const maxOrder = items.reduce((max, item) => Math.max(max, item.sortOrder || 0), 0);
  const createdItem: TaskChecklistItem = {
    id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: input.taskId || '',
    checklistId: targetGroupId,
    text: trimmed,
    isChecked: false,
    sortOrder: maxOrder + 1,
    assigneeId: input.assigneeId || undefined,
    dueDate: input.dueDate ? input.dueDate.split('T')[0] : undefined,
  };

  return {
    groups,
    items: [...items, createdItem],
    createdItem,
  };
}

export function reorderChecklistItemInGroup(
  items: TaskChecklistItem[],
  itemId: string,
  direction: 'up' | 'down'
): TaskChecklistItem[] {
  const sortedAll = [...items].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  const target = sortedAll.find((i) => i.id === itemId);
  if (!target) return items;

  const groupKey = target.checklistId || DEFAULT_CHECKLIST_GROUP_ID;
  const groupItems = sortedAll.filter(
    (i) => (i.checklistId || DEFAULT_CHECKLIST_GROUP_ID) === groupKey
  );
  const groupIdx = groupItems.findIndex((i) => i.id === itemId);
  const swapIdx = direction === 'up' ? groupIdx - 1 : groupIdx + 1;
  if (groupIdx === -1 || swapIdx < 0 || swapIdx >= groupItems.length) {
    return items;
  }

  const neighbor = groupItems[swapIdx];
  const allIdxA = sortedAll.findIndex((i) => i.id === target.id);
  const allIdxB = sortedAll.findIndex((i) => i.id === neighbor.id);
  const nextAll = [...sortedAll];
  nextAll[allIdxA] = neighbor;
  nextAll[allIdxB] = target;

  return nextAll.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
}

export function appendTemplateStepsToChecklist(
  rawGroups: TaskChecklistGroup[] | undefined,
  rawItems: TaskChecklistItem[] | undefined,
  taskType: TaskType,
  taskId = '',
  targetGroupId?: string
): NormalizedTaskChecklists & { addedCount: number } {
  const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[taskType] || [];
  let { groups, items } = normalizeTaskChecklists(rawGroups, rawItems);
  if (templateSteps.length === 0) {
    return { groups, items, addedCount: 0 };
  }

  if (!targetGroupId || !groups.some((g) => g.id === targetGroupId)) {
    if (groups.length === 0) {
      groups = [
        {
          id: DEFAULT_CHECKLIST_GROUP_ID,
          title: DEFAULT_CHECKLIST_GROUP_TITLE,
          sortOrder: 1,
        },
      ];
    }
    targetGroupId = groups[0].id;
  }

  const groupItems = items.filter((i) => i.checklistId === targetGroupId);
  const existingSet = new Set(groupItems.map((i) => i.text.trim().toLowerCase()));
  const missing = templateSteps.filter((s) => !existingSet.has(s.trim().toLowerCase()));
  if (missing.length === 0) {
    return { groups, items, addedCount: 0 };
  }

  const maxOrder = items.reduce((max, i) => Math.max(max, i.sortOrder || 0), 0);
  const now = Date.now();
  const additions: TaskChecklistItem[] = missing.map((text, idx) => ({
    id: `cl-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
    taskId,
    checklistId: targetGroupId,
    text,
    isChecked: false,
    sortOrder: maxOrder + idx + 1,
  }));

  return {
    groups,
    items: [...items, ...additions],
    addedCount: additions.length,
  };
}
