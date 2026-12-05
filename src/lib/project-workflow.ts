import type { Project, ProjectStage, Task } from '../types';

export interface ProjectWorkflowTaskNode {
  task: Task;
  stage: ProjectStage | null;
  stageIndex: number;
  taskIndex: number;
  dependenciesFrom: string[];
  dependenciesTo: string[];
  blocked: boolean;
}

export interface ProjectWorkflowStageGroup {
  stage: ProjectStage | null;
  index: number;
  tasks: ProjectWorkflowTaskNode[];
}

export interface ProjectWorkflowEdge {
  id: string;
  fromTaskId: string;
  toTaskId: string;
  fromTaskTitle: string;
  toTaskTitle: string;
  fromStageId?: string;
  toStageId?: string;
  dependencyCount: number;
  blocked: boolean;
}

export interface ProjectWorkflow {
  nodes: ProjectWorkflowTaskNode[];
  groups: ProjectWorkflowStageGroup[];
  edges: ProjectWorkflowEdge[];
}

export function buildProjectWorkflow(project: Project, tasks: Task[]): ProjectWorkflow {
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const stageByTaskId = new Map<string, ProjectStage>();

  for (const stage of project.stages) {
    for (const taskId of stage.taskIds) {
      stageByTaskId.set(taskId, stage);
    }
  }

  const groups: ProjectWorkflowStageGroup[] = [...project.stages]
    .sort((a, b) => a.order - b.order)
    .map((stage, index) => {
      const stageTasks = stage.taskIds
        .map((taskId) => tasksById.get(taskId))
        .filter((task): task is Task => Boolean(task))
        .map((task, taskIndex): ProjectWorkflowTaskNode => ({
          task,
          stage,
          stageIndex: index,
          taskIndex,
          dependenciesFrom: [],
          dependenciesTo: [],
          blocked: task.status === 'waiting',
        }));

      return { stage, index, tasks: stageTasks };
    });

  const orphanTasks = tasks
    .filter((task) => task.projectId === project.id && !stageByTaskId.has(task.id))
    .map((task, taskIndex): ProjectWorkflowTaskNode => ({
      task,
      stage: null,
      stageIndex: project.stages.length,
      taskIndex,
      dependenciesFrom: [],
      dependenciesTo: [],
      blocked: task.status === 'waiting',
    }));

  if (orphanTasks.length > 0) {
    groups.push({
      stage: null,
      index: project.stages.length,
      tasks: orphanTasks,
    });
  }

  const nodes = groups.flatMap((group) => group.tasks);
  const nodeByTaskId = new Map(nodes.map((node) => [node.task.id, node]));
  const edgeByPair = new Map<string, ProjectWorkflowEdge>();

  for (const dependency of project.dependencies) {
    const fromTask = tasksById.get(dependency.dependsOnTaskId);
    const toTask = tasksById.get(dependency.taskId);

    if (!fromTask || !toTask) continue;

    const key = `${fromTask.id}->${toTask.id}`;
    const fromStage = stageByTaskId.get(fromTask.id);
    const toStage = stageByTaskId.get(toTask.id);
    const blocked = toTask.status === 'waiting';
    const existing = edgeByPair.get(key);

    if (existing) {
      existing.dependencyCount += 1;
      existing.blocked = existing.blocked || blocked;
      continue;
    }

    edgeByPair.set(key, {
      id: key,
      fromTaskId: fromTask.id,
      toTaskId: toTask.id,
      fromTaskTitle: fromTask.title,
      toTaskTitle: toTask.title,
      fromStageId: fromStage?.id,
      toStageId: toStage?.id,
      dependencyCount: 1,
      blocked,
    });
  }

  const edges = Array.from(edgeByPair.values());
  for (const edge of edges) {
    nodeByTaskId.get(edge.fromTaskId)?.dependenciesTo.push(edge.toTaskId);
    nodeByTaskId.get(edge.toTaskId)?.dependenciesFrom.push(edge.fromTaskId);
  }

  return { nodes, groups, edges };
}
