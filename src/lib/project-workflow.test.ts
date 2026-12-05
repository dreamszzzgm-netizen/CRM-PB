import { describe, expect, it } from 'vitest';
import type { Project, ProjectStage, Task } from '../types';
import { buildProjectWorkflow } from './project-workflow';

const stage = (id: string, order: number, taskIds: string[]): ProjectStage => ({
  id,
  projectId: 'project-1',
  title: `Этап ${order + 1}`,
  order,
  isMandatory: true,
  taskIds,
  status: 'pending',
});

const task = (
  id: string,
  status: Task['status'] = 'new',
  projectId: string | undefined = 'project-1'
): Task => ({
  id,
  title: `Задача ${id}`,
  description: '',
  organizationId: 'org-1',
  projectId,
  assigneeId: 'user-1',
  assigneeIds: ['user-1'],
  authorId: 'user-1',
  createdAt: '2026-12-01T00:00:00.000Z',
  deadline: '2026-12-31T00:00:00.000Z',
  priority: 'medium',
  status,
  taskType: 'expertiza_pb',
  tags: [],
  updatedAt: '2026-12-01T00:00:00.000Z',
});

const project = (stages: ProjectStage[], dependencies: Project['dependencies']): Project => ({
  id: 'project-1',
  number: 'PR-001',
  name: 'Проект',
  description: '',
  organizationId: 'org-1',
  managerId: 'user-1',
  assigneeIds: ['user-1'],
  startDate: '2026-12-01',
  plannedEndDate: '2026-12-31',
  status: 'in_progress',
  stages,
  dependencies,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('buildProjectWorkflow', () => {
  it('orders task nodes by stage order and task order inside the stage', () => {
    const result = buildProjectWorkflow(
      project([stage('stage-2', 2, ['task-3']), stage('stage-1', 1, ['task-1', 'task-2'])], []),
      [task('task-1'), task('task-2'), task('task-3')]
    );

    expect(result.groups.map((group) => group.stage?.id)).toEqual(['stage-1', 'stage-2']);
    expect(result.groups[0].tasks.map((node) => node.task.id)).toEqual(['task-1', 'task-2']);
    expect(result.nodes.map((node) => node.task.id)).toEqual(['task-1', 'task-2', 'task-3']);
  });

  it('builds task-level edges and marks a blocked target task', () => {
    const result = buildProjectWorkflow(
      project(
        [stage('stage-1', 1, ['task-1']), stage('stage-2', 2, ['task-2'])],
        [{ id: 'dep-1', projectId: 'project-1', taskId: 'task-2', dependsOnTaskId: 'task-1', type: 'finish_to_start' }]
      ),
      [task('task-1', 'done'), task('task-2', 'waiting')]
    );

    expect(result.edges).toHaveLength(1);
    expect(result.edges[0]).toMatchObject({
      fromTaskId: 'task-1',
      toTaskId: 'task-2',
      fromStageId: 'stage-1',
      toStageId: 'stage-2',
      blocked: true,
      dependencyCount: 1,
    });
    expect(result.nodes[1].dependenciesFrom).toEqual(['task-1']);
  });

  it('deduplicates duplicate task dependencies and counts them', () => {
    const result = buildProjectWorkflow(
      project(
        [stage('stage-1', 1, ['task-1']), stage('stage-2', 2, ['task-2'])],
        [
          { id: 'dep-1', projectId: 'project-1', taskId: 'task-2', dependsOnTaskId: 'task-1', type: 'finish_to_start' },
          { id: 'dep-2', projectId: 'project-1', taskId: 'task-2', dependsOnTaskId: 'task-1', type: 'finish_to_start' },
        ]
      ),
      [task('task-1'), task('task-2')]
    );

    expect(result.edges).toHaveLength(1);
    expect(result.edges[0].dependencyCount).toBe(2);
  });

  it('includes project tasks that are not assigned to a stage in a fallback group', () => {
    const result = buildProjectWorkflow(
      project([stage('stage-1', 1, ['task-1'])], []),
      [task('task-1'), task('task-orphan')]
    );

    expect(result.groups).toHaveLength(2);
    expect(result.groups[1].stage).toBeNull();
    expect(result.groups[1].tasks.map((node) => node.task.id)).toEqual(['task-orphan']);
  });

  it('ignores dependencies with missing tasks', () => {
    const result = buildProjectWorkflow(
      project(
        [stage('stage-1', 1, ['task-1'])],
        [{ id: 'dep-1', projectId: 'project-1', taskId: 'missing', dependsOnTaskId: 'task-1', type: 'finish_to_start' }]
      ),
      [task('task-1')]
    );

    expect(result.edges).toHaveLength(0);
  });
});
