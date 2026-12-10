import type {
  Expertise,
  HazardObject,
  NomenclatureItem,
  Organization,
  Task,
  TaskStatus,
} from '../types';
import {
  buildRegistryApplicationValues,
  getMissingRegistryApplicationFields,
  isClosedTaskStatus,
  type RegistryApplicationField,
} from './registry-application';

export function pruneSelectedTaskIds(
  selectedIds: string[],
  visibleTasks: ReadonlyArray<Pick<Task, 'id'>>
): string[] {
  if (selectedIds.length === 0 || visibleTasks.length === 0) return [];
  const visibleIdSet = new Set(visibleTasks.map((task) => task.id));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of selectedIds) {
    if (visibleIdSet.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

export function toggleTaskIdSelection(selectedIds: string[], taskId: string): string[] {
  if (selectedIds.includes(taskId)) {
    return selectedIds.filter((id) => id !== taskId);
  }
  return [...selectedIds, taskId];
}

export function areAllTasksSelected(
  selectedIds: string[],
  visibleTasks: ReadonlyArray<Pick<Task, 'id'>>
): boolean {
  if (visibleTasks.length === 0 || selectedIds.length === 0) return false;
  const selectedSet = new Set(selectedIds);
  return visibleTasks.every((task) => selectedSet.has(task.id));
}

export function areSomeTasksSelected(
  selectedIds: string[],
  visibleTasks: ReadonlyArray<Pick<Task, 'id'>>
): boolean {
  if (visibleTasks.length === 0 || selectedIds.length === 0) return false;
  const selectedSet = new Set(selectedIds);
  let matched = 0;
  for (const task of visibleTasks) {
    if (selectedSet.has(task.id)) matched += 1;
  }
  return matched > 0 && matched < visibleTasks.length;
}

export function toggleSelectAllTaskIds(
  selectedIds: string[],
  visibleTasks: ReadonlyArray<Pick<Task, 'id'>>
): string[] {
  if (visibleTasks.length === 0) return [];
  if (areAllTasksSelected(selectedIds, visibleTasks)) {
    return [];
  }
  return visibleTasks.map((task) => task.id);
}

export function buildAssigneePatch(
  task: Pick<Task, 'assigneeIds'>,
  assigneeId: string
): Pick<Task, 'assigneeId' | 'headExecutorId' | 'assigneeIds'> {
  return {
    assigneeId,
    headExecutorId: assigneeId,
    assigneeIds: Array.from(new Set([assigneeId, ...(task.assigneeIds || [])])),
  };
}

export interface BulkStatusBlockedItem {
  task: Task;
  missingFields: RegistryApplicationField[];
}

export interface BulkStatusPartitionResult {
  allowed: Task[];
  blocked: BulkStatusBlockedItem[];
}

export function partitionBulkStatusTargets(params: {
  taskIds: string[];
  nextStatus: TaskStatus;
  tasks: Task[];
  organizations: Organization[];
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  nomenclatureItems: NomenclatureItem[];
}): BulkStatusPartitionResult {
  const {
    taskIds,
    nextStatus,
    tasks,
    organizations,
    hazardObjects,
    expertises,
    nomenclatureItems,
  } = params;

  const targetIds = new Set(taskIds);
  const allowed: Task[] = [];
  const blocked: BulkStatusBlockedItem[] = [];
  const requiresRegistryCheck = isClosedTaskStatus(nextStatus);

  for (const task of tasks) {
    if (!targetIds.has(task.id)) continue;

    if (requiresRegistryCheck && task.taskType === 'expertiza_pb') {
      const expertise = task.expertiseId
        ? expertises.find((item) => item.id === task.expertiseId)
        : undefined;
      const organization = organizations.find((item) => item.id === task.organizationId);
      const opoId = task.opoLinks?.[0]?.opoId;
      const opo = opoId ? hazardObjects.find((item) => item.id === opoId) : undefined;
      const nomenclature = task.nomenclatureId
        ? nomenclatureItems.find((item) => item.id === task.nomenclatureId)
        : undefined;

      const values = buildRegistryApplicationValues({
        task: { ...task, status: nextStatus },
        expertise,
        organization,
        opo,
        participants: expertise?.participants,
        nomenclature,
      });
      const missingFields = getMissingRegistryApplicationFields(values);

      if (missingFields.length > 0) {
        blocked.push({ task, missingFields });
        continue;
      }
    }

    allowed.push(task);
  }

  return { allowed, blocked };
}

export interface TaskBulkEmailTargetResult {
  key: string;
  label: string;
  expertise: Expertise | null;
  organization: Organization | null;
  opo: HazardObject | null;
  applicantName?: string;
}

export function buildTaskBulkEmailTargets(params: {
  selectedTaskIds: string[];
  tasks: Task[];
  organizations: Organization[];
  expertises: Expertise[];
  hazardObjects: HazardObject[];
}): TaskBulkEmailTargetResult[] {
  const { selectedTaskIds, tasks, organizations, expertises, hazardObjects } = params;
  if (selectedTaskIds.length === 0) return [];

  const taskById = new Map(tasks.map((t) => [t.id, t] as const));
  const orgById = new Map(organizations.map((o) => [o.id, o] as const));
  const expById = new Map(expertises.map((e) => [e.id, e] as const));
  const opoById = new Map(hazardObjects.map((h) => [h.id, h] as const));

  const targets: TaskBulkEmailTargetResult[] = [];
  for (const taskId of selectedTaskIds) {
    const task = taskById.get(taskId);
    if (!task) continue;
    const organization = task.organizationId
      ? orgById.get(task.organizationId) || null
      : null;
    const expertise = task.expertiseId
      ? expById.get(task.expertiseId) || null
      : null;
    const linkedOpoId = task.opoLinks?.[0]?.opoId || expertise?.hazardObjectId;
    const opo = linkedOpoId ? opoById.get(linkedOpoId) || null : null;
    const label = task.expertiseNumber?.trim()
      ? `${task.expertiseNumber.trim()} — ${task.title}`
      : task.title;

    targets.push({
      key: `task:${task.id}`,
      label,
      expertise,
      organization,
      opo,
      applicantName: organization?.name,
    });
  }

  return targets;
}

