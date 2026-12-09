import React, { useId, useMemo } from 'react';
import type { Project, ProjectStageStatus, Task, User } from '../../types';
import {
  PROJECT_STAGE_STATUS_LABELS,
  PROJECT_STATUS_META,
  calculateProjectProgress,
  formatProjectDate,
} from '../../lib/project-management';
import { TASK_STATUS_META, TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  buildProjectWorkflow,
  type ProjectWorkflowEdge,
  type ProjectWorkflowStageGroup,
  type ProjectWorkflowTaskNode,
} from '../../lib/project-workflow';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Clock,
  FolderKanban,
  Link2,
  ListChecks,
  Play,
  SkipForward,
  Users,
} from 'lucide-react';

const CARD_W = 520;
const TASK_H = 104;
const TASK_GAP = 14;
const STAGE_HEADER_H = 46;
const STAGE_GAP = 28;
const ROOT_H = 84;
const GAP = 38;
const PAD_X = 24;
const PAD_TOP = 18;
const DEP_GUTTER = 230;
const CANVAS_W = PAD_X * 2 + CARD_W + DEP_GUTTER;

const STAGE_STATUS_META: Record<
  ProjectStageStatus,
  { label: string; badgeClass: string; cardClass: string; icon: React.ReactNode }
> = {
  pending: {
    label: PROJECT_STAGE_STATUS_LABELS.pending,
    badgeClass:
      'border-[#DFE6ED] bg-[#F5F7FA] text-[#345064] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    cardClass: 'border-[#DFE6ED] dark:border-slate-800',
    icon: <Clock className="h-3 w-3" />,
  },
  ready: {
    label: PROJECT_STAGE_STATUS_LABELS.ready,
    badgeClass:
      'border-sky-200 bg-sky-50 text-[#0358A1] dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300',
    cardClass: 'border-sky-200 dark:border-sky-900',
    icon: <CircleDot className="h-3 w-3" />,
  },
  active: {
    label: PROJECT_STAGE_STATUS_LABELS.active,
    badgeClass:
      'border-[#0358A1]/30 bg-[#E8EFF3] text-[#0358A1] dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    cardClass: 'border-[#0358A1]/40 dark:border-sky-800',
    icon: <Play className="h-3 w-3" />,
  },
  completed: {
    label: PROJECT_STAGE_STATUS_LABELS.completed,
    badgeClass:
      'border-emerald-200 bg-emerald-50 text-[#0E7354] dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300',
    cardClass: 'border-emerald-200 dark:border-emerald-900',
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  skipped: {
    label: PROJECT_STAGE_STATUS_LABELS.skipped,
    badgeClass:
      'border-dashed border-[#DFE6ED] bg-[#F5F7FA] text-[#345064] dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400',
    cardClass: 'border-dashed border-[#DFE6ED] opacity-75 dark:border-slate-700',
    icon: <SkipForward className="h-3 w-3" />,
  },
};

function taskCountLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} задача`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} задачи`;
  return `${count} задач`;
}

function linkCountLabel(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} связь`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} связи`;
  return `${count} связей`;
}

function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function AssigneeStack({ task, users }: { task: Task; users: User[] }) {
  const ids = Array.from(
    new Set([task.headExecutorId, ...(task.assigneeIds || []), task.assigneeId].filter(Boolean))
  ) as string[];
  const assignees = ids
    .map((id) => users.find((user) => user.id === id))
    .filter((user): user is User => Boolean(user))
    .slice(0, 3);

  if (assignees.length === 0) return null;

  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] text-[#345064] dark:text-slate-400">
      <Users className="h-3 w-3" />
      <span className="flex -space-x-1.5">
        {assignees.map((user) => (
          <span
            key={user.id}
            title={user.fullName}
            className="grid h-5 w-5 place-items-center rounded-full border-2 border-white bg-[#E8EFF3] text-[8px] font-semibold text-[#0358A1] dark:border-slate-900 dark:bg-slate-800 dark:text-sky-300"
          >
            {initials(user.fullName)}
          </span>
        ))}
      </span>
    </span>
  );
}

function StageHeader({
  group,
  groupIndex,
}: {
  group: ProjectWorkflowStageGroup;
  groupIndex: number;
}) {
  const stage = group.stage;
  const meta = stage ? STAGE_STATUS_META[stage.status] : null;
  const completed = group.tasks.filter((node) => node.task.status === 'done').length;

  return (
    <div className="flex h-full items-center justify-between gap-3 rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] px-3.5 dark:border-slate-800 dark:bg-slate-800/50">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-[10px] font-bold text-[#0358A1] shadow-2xs dark:bg-slate-900 dark:text-sky-300">
          {groupIndex + 1}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="truncate text-[12px] font-semibold text-[#15324B] dark:text-slate-100"
              title={stage?.title || 'Вне этапов'}
            >
              {stage?.title || 'Вне этапов'}
            </span>
            {stage?.isMandatory && (
              <span className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[8.5px] font-bold text-[#BA2138] dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                обязательный
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[9.5px] text-[#345064] dark:text-slate-400">
            {taskCountLabel(group.tasks.length)} · готово {completed}
          </div>
        </div>
      </div>

      {meta && (
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${meta.badgeClass}`}
        >
          {meta.icon}
          {meta.label}
        </span>
      )}
    </div>
  );
}

const TaskCard: React.FC<{
  node: ProjectWorkflowTaskNode;
  users: User[];
  onOpenTask?: (taskId: string) => void;
  compact?: boolean;
}> = ({ node, users, onOpenTask, compact = false }) => {
  const task = node.task;
  const statusMeta = TASK_STATUS_META[task.status] || TASK_STATUS_META.new;
  const clickable = Boolean(onOpenTask);

  return (
    <div
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={() => onOpenTask?.(task.id)}
      onKeyDown={(event) => {
        if (!clickable) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenTask?.(task.id);
        }
      }}
      aria-label={`Задача: ${task.title}. Этап: ${node.stage?.title || 'вне этапов'}. Открыть задачу`}
      className={`group flex h-full flex-col justify-between rounded-xl border bg-white p-3 text-left shadow-[0_1px_2px_rgba(15,23,42,0.03),0_10px_24px_-20px_rgba(21,50,75,0.3)] transition-all dark:bg-slate-900 ${
        node.blocked
          ? 'border-amber-200 dark:border-amber-900'
          : 'border-[#DFE6ED] dark:border-slate-800'
      } ${
        clickable
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-[#0358A1]/45 hover:shadow-[0_2px_4px_rgba(15,23,42,0.04),0_18px_36px_-22px_rgba(3,88,161,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/40 dark:hover:border-sky-700'
          : ''
      } ${compact ? 'min-h-[116px]' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div
            className="line-clamp-2 text-[12.5px] font-semibold leading-snug text-[#15324B] dark:text-slate-100"
            title={task.title}
          >
            {task.title}
          </div>
          <div className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-[#345064]/75 dark:text-slate-500">
            {TASK_TYPE_LABELS[task.taskType]?.label || task.taskType}
          </div>
        </div>
        <span
          className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${statusMeta.pillClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#345064] dark:text-slate-400">
        <AssigneeStack task={task} users={users} />
        {task.deadline && (
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3 w-3" />
            {formatProjectDate(task.deadline)}
          </span>
        )}
        {node.dependenciesFrom.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-medium text-[#965510] dark:bg-amber-950/40 dark:text-amber-300">
            <Link2 className="h-2.5 w-2.5" />
            после: {node.dependenciesFrom.length}
          </span>
        )}
        {node.dependenciesTo.length > 0 && (
          <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 font-medium text-[#0358A1] dark:bg-sky-950/40 dark:text-sky-300">
            <Link2 className="h-2.5 w-2.5" />
            далее: {node.dependenciesTo.length}
          </span>
        )}
        {node.blocked && (
          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 font-medium text-[#965510] dark:bg-amber-950/40 dark:text-amber-300">
            <AlertTriangle className="h-2.5 w-2.5" />
            ждёт
          </span>
        )}
      </div>
    </div>
  );
};

export interface ProjectWorkflowMapProps {
  project: Project;
  tasks: Task[];
  users: User[];
  onOpenTask?: (taskId: string) => void;
}

export const ProjectWorkflowMap: React.FC<ProjectWorkflowMapProps> = ({
  project,
  tasks,
  users,
  onOpenTask,
}) => {
  const rawId = useId();
  const uid = rawId.replace(/:/g, '');
  const workflow = useMemo(() => buildProjectWorkflow(project, tasks), [project, tasks]);
  const progress = useMemo(() => calculateProjectProgress(project, tasks), [project, tasks]);
  const manager = users.find((user) => user.id === project.managerId);

  if (workflow.nodes.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#DFE6ED] bg-[#F5F7FA]/60 px-5 py-8 text-center text-xs text-[#345064] dark:border-slate-700 dark:bg-slate-800/30 dark:text-slate-400">
        В проекте пока нет задач. Добавьте задачу, чтобы построить схему работ.
      </div>
    );
  }

  let cursor = PAD_TOP + ROOT_H + GAP;
  const layouts = workflow.groups.map((group, groupIndex) => {
    const headerY = cursor;
    const tasksStart = headerY + STAGE_HEADER_H + 10;
    const taskLayouts = group.tasks.map((node, taskIndex) => ({
      node,
      y: tasksStart + taskIndex * (TASK_H + TASK_GAP),
    }));
    cursor = tasksStart + group.tasks.length * (TASK_H + TASK_GAP) + STAGE_GAP;
    return { group, groupIndex, headerY, taskLayouts };
  });
  const canvasHeight = cursor + 8;
  const centerX = PAD_X + CARD_W / 2;
  const taskYById = new Map<string, number>(
    layouts.flatMap((layout) =>
      layout.taskLayouts.map((item) => [item.node.task.id, item.y] as const)
    )
  );

  const sequencePaths: string[] = [];
  let previousBottom = PAD_TOP + ROOT_H;
  for (const layout of layouts) {
    sequencePaths.push(`M ${centerX} ${previousBottom} L ${centerX} ${layout.headerY}`);
    if (layout.taskLayouts.length > 0) {
      const firstTaskY = layout.taskLayouts[0].y;
      const lastTask = layout.taskLayouts[layout.taskLayouts.length - 1];
      sequencePaths.push(
        `M ${centerX} ${layout.headerY + STAGE_HEADER_H} L ${centerX} ${firstTaskY}`
      );
      previousBottom = lastTask.y + TASK_H;
    } else {
      previousBottom = layout.headerY + STAGE_HEADER_H;
    }
  }

  const dependencyPath = (edge: ProjectWorkflowEdge, index: number) => {
    const fromY = taskYById.get(edge.fromTaskId);
    const toY = taskYById.get(edge.toTaskId);
    if (fromY === undefined || toY === undefined) return null;
    const x1 = PAD_X + CARD_W;
    const y1 = fromY + TASK_H / 2;
    const x2 = PAD_X + CARD_W;
    const y2 = toY + TASK_H / 2;
    const bulge = 34 + (index % 5) * 20;
    return {
      path: `M ${x1} ${y1} C ${x1 + bulge} ${y1}, ${x2 + bulge} ${y2}, ${x2} ${y2}`,
      labelX: x1 + bulge * 0.72,
      labelY: (y1 + y2) / 2,
    };
  };

  return (
    <div className="space-y-3" role="region" aria-label="Схема задач проекта">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#345064] dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-5 bg-slate-300 dark:bg-slate-600" />
            этапы — сверху вниз
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-5 bg-sky-400" />
            зависимость
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-px w-5 border-t border-dashed border-amber-400" />
            ожидает зависимость
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5">
          <ListChecks className="h-3 w-3" />
          {taskCountLabel(workflow.nodes.length)} · {linkCountLabel(workflow.edges.length)} · {progress.percent}%
        </span>
      </div>

      <div className="hidden overflow-x-auto rounded-2xl border border-[#DFE6ED] bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
        <div
          className="relative mx-auto"
          style={{
            width: CANVAS_W,
            height: canvasHeight,
            backgroundImage:
              'radial-gradient(circle, rgba(148,163,184,0.24) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <svg
            className="pointer-events-none absolute inset-0"
            width={CANVAS_W}
            height={canvasHeight}
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <marker
                id={`${uid}-sequence-arrow`}
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L8 4 L0 8 Z" fill="#94A3B8" />
              </marker>
              <marker
                id={`${uid}-dependency-arrow`}
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L8 4 L0 8 Z" fill="#38BDF8" />
              </marker>
              <marker
                id={`${uid}-blocked-arrow`}
                viewBox="0 0 8 8"
                refX="6"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M0 0 L8 4 L0 8 Z" fill="#F59E0B" />
              </marker>
            </defs>

            {sequencePaths.map((path, index) => (
              <path
                key={`sequence-${index}`}
                d={path}
                stroke="#94A3B8"
                strokeWidth="1.5"
                markerEnd={`url(#${uid}-sequence-arrow)`}
              />
            ))}

            {workflow.edges.map((edge, index) => {
              const path = dependencyPath(edge, index);
              if (!path) return null;
              return (
                <g key={edge.id}>
                  <path
                    d={path.path}
                    stroke={edge.blocked ? '#F59E0B' : '#38BDF8'}
                    strokeWidth="1.8"
                    strokeDasharray={edge.blocked ? '5 4' : undefined}
                    markerEnd={`url(#${uid}-${edge.blocked ? 'blocked' : 'dependency'}-arrow)`}
                  />
                  {edge.dependencyCount > 1 && (
                    <g>
                      <rect
                        x={path.labelX - 11}
                        y={path.labelY - 7}
                        width="22"
                        height="14"
                        rx="7"
                        fill={edge.blocked ? '#FFFBEB' : '#F0F9FF'}
                        stroke={edge.blocked ? '#FCD34D' : '#BAE6FD'}
                        strokeWidth="1"
                      />
                      <text
                        x={path.labelX}
                        y={path.labelY + 3}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="600"
                        fill={edge.blocked ? '#B45309' : '#0369A1'}
                      >
                        {edge.dependencyCount}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          <div
            className="absolute rounded-2xl border border-[#DFE6ED] bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_12px_28px_-20px_rgba(21,50,75,0.3)] dark:border-slate-800 dark:bg-slate-900"
            style={{ left: PAD_X, top: PAD_TOP, width: CARD_W, height: ROOT_H }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#E8EFF3] text-[#0358A1] dark:bg-slate-800 dark:text-sky-300">
                  <FolderKanban className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#0358A1] dark:text-sky-400">
                      {project.number}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-semibold ${PROJECT_STATUS_META[project.status].pillClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${PROJECT_STATUS_META[project.status].dotClass}`}
                      />
                      {PROJECT_STATUS_META[project.status].label}
                    </span>
                  </div>
                  <div className="truncate text-[13px] font-semibold text-[#15324B] dark:text-slate-100">
                    {project.name}
                  </div>
                </div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[18px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
                  {progress.percent}%
                </div>
                <div className="text-[9.5px] text-[#345064] dark:text-slate-400">
                  {progress.done}/{progress.total}
                </div>
              </div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E8EFF3] dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-[#0358A1]"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-[#345064] dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Users className="h-2.5 w-2.5" />
                {manager?.fullName || 'Руководитель не назначен'}
              </span>
              <span>{taskCountLabel(workflow.nodes.length)}</span>
            </div>
          </div>

          {layouts.map((layout) => (
            <React.Fragment key={layout.group.stage?.id || `orphan-${layout.groupIndex}`}>
              <div
                className="absolute"
                style={{
                  left: PAD_X,
                  top: layout.headerY,
                  width: CARD_W,
                  height: STAGE_HEADER_H,
                }}
              >
                <StageHeader group={layout.group} groupIndex={layout.groupIndex} />
              </div>
              {layout.taskLayouts.map(({ node, y }) => (
                <div
                  key={node.task.id}
                  className="absolute"
                  style={{
                    left: PAD_X,
                    top: y,
                    width: CARD_W,
                    height: TASK_H,
                  }}
                >
                  <TaskCard node={node} users={users} onOpenTask={onOpenTask} />
                </div>
              ))}
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        <div className="rounded-2xl border border-[#DFE6ED] bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#E8EFF3] text-[#0358A1] dark:bg-slate-800 dark:text-sky-300">
                <FolderKanban className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-bold text-[#0358A1] dark:text-sky-400">
                  {project.number}
                </div>
                <div className="truncate text-[13px] font-semibold text-[#15324B] dark:text-slate-100">
                  {project.name}
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[18px] font-semibold tabular-nums text-[#15324B] dark:text-slate-100">
                {progress.percent}%
              </div>
              <div className="text-[9.5px] text-[#345064] dark:text-slate-400">
                {progress.done}/{progress.total}
              </div>
            </div>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#E8EFF3] dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0358A1]"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <div className="mt-1.5 text-[9.5px] text-[#345064] dark:text-slate-400">
            {taskCountLabel(workflow.nodes.length)} · {linkCountLabel(workflow.edges.length)}
          </div>
        </div>

        {workflow.groups.map((group, groupIndex) => (
          <div key={group.stage?.id || `orphan-${groupIndex}`} className="space-y-2">
            <div className="h-12">
              <StageHeader group={group} groupIndex={groupIndex} />
            </div>
            <div className="space-y-2">
              {group.tasks.map((node) => (
                <TaskCard
                  key={node.task.id}
                  node={node}
                  users={users}
                  onOpenTask={onOpenTask}
                  compact
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
