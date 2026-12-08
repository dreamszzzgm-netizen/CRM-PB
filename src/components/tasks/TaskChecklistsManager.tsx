import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { TaskChecklistGroup, TaskChecklistItem, TaskType, User } from '../../types';
import {
  CHECKLIST_GROUP_PRESETS,
  DEFAULT_CHECKLIST_TEMPLATES,
  TASK_TYPE_LABELS,
} from '../../lib/checklist-templates';
import { normalizeTaskChecklists } from '../../lib/task-checklists';
import { getChecklistProgress } from '../../lib/task-progress';
import { PearlButton } from '../ui/pearl-button';
import { SubTaskChecklist } from './SubTaskChecklist';

export interface TaskChecklistsManagerProps {
  checklists?: TaskChecklistGroup[];
  items: TaskChecklistItem[];
  taskType: TaskType;
  users: User[];
  isReadOnly?: boolean;
  compact?: boolean;
  flat?: boolean;
  hideSummaryHeader?: boolean;
  onAddChecklist: (input: { title: string; presetItems?: string[] }) => void;
  onRenameChecklist: (groupId: string, title: string) => void;
  onDeleteChecklist: (groupId: string) => void;
  onAddItem: (
    checklistId: string,
    input: { text: string; assigneeId?: string; dueDate?: string }
  ) => void;
  onToggleItem: (itemId: string) => void;
  onUpdateItem: (
    itemId: string,
    patch: Partial<
      Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>
    >
  ) => void;
  onDeleteItem: (itemId: string) => void;
  onReorderItem: (itemId: string, direction: 'up' | 'down') => void;
  onToggleAllItems: (targetChecked: boolean, checklistId?: string) => void;
  onAppendTemplate?: (checklistId: string) => void;
  onClearCompleted?: (checklistId: string) => void;
}

const TASK_TEMPLATE_PRESET_ID = '__task_type_template__';

export const TaskChecklistsManager: React.FC<TaskChecklistsManagerProps> = ({
  checklists,
  items,
  taskType,
  users,
  isReadOnly = false,
  compact = false,
  flat = false,
  hideSummaryHeader = false,
  onAddChecklist,
  onRenameChecklist,
  onDeleteChecklist,
  onAddItem,
  onToggleItem,
  onUpdateItem,
  onDeleteItem,
  onReorderItem,
  onToggleAllItems,
  onAppendTemplate,
  onClearCompleted,
}) => {
  const { groups, items: normalizedItems } = useMemo(
    () => normalizeTaskChecklists(checklists, items),
    [checklists, items]
  );

  const overallProgress = useMemo(
    () => getChecklistProgress(normalizedItems),
    [normalizedItems]
  );

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());

  // Create checklist form state
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('empty');

  // Rename checklist state
  const [renamingGroupId, setRenamingGroupId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  // Inline delete confirmation state
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const taskTemplateSteps = DEFAULT_CHECKLIST_TEMPLATES[taskType] || [];
  const taskTypeLabel = TASK_TYPE_LABELS[taskType]?.label || 'Вид работ';

  const presetOptions = useMemo(() => {
    const base = CHECKLIST_GROUP_PRESETS.map((preset) => ({
      id: preset.id,
      title: preset.title,
      items: preset.items,
      hint: preset.items.length > 0 ? `${preset.items.length} п.` : 'пустой',
    }));
    if (taskTemplateSteps.length > 0) {
      base.splice(1, 0, {
        id: TASK_TEMPLATE_PRESET_ID,
        title: `Этапы: ${taskTypeLabel}`,
        items: taskTemplateSteps,
        hint: `${taskTemplateSteps.length} п.`,
      });
    }
    return base;
  }, [taskTemplateSteps, taskTypeLabel]);

  const toggleCollapse = (groupId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const openCreateForm = () => {
    if (isReadOnly) return;
    setIsCreating(true);
    setNewTitle('');
    setTitleTouched(false);
    setSelectedPresetId('empty');
  };

  const closeCreateForm = () => {
    setIsCreating(false);
    setNewTitle('');
    setTitleTouched(false);
    setSelectedPresetId('empty');
  };

  const handleSelectPreset = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = presetOptions.find((p) => p.id === presetId);
    if (!found) return;
    if (!titleTouched || !newTitle.trim()) {
      setNewTitle(presetId === 'empty' ? '' : found.title);
    }
  };

  const handleCreateChecklist = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isReadOnly) return;
    const chosenPreset = presetOptions.find((p) => p.id === selectedPresetId);
    const resolvedTitle =
      newTitle.trim() || (selectedPresetId !== 'empty' ? chosenPreset?.title || '' : '');
    if (!resolvedTitle) return;

    onAddChecklist({
      title: resolvedTitle,
      presetItems: chosenPreset?.items && chosenPreset.items.length > 0 ? chosenPreset.items : undefined,
    });
    closeCreateForm();
  };

  const startRename = (group: TaskChecklistGroup) => {
    if (isReadOnly) return;
    setRenamingGroupId(group.id);
    setRenameValue(group.title);
    setConfirmDeleteGroupId(null);
  };

  const commitRename = (groupId: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) return;
    onRenameChecklist(groupId, trimmed);
    setRenamingGroupId(null);
    setRenameValue('');
  };

  const cancelRename = () => {
    setRenamingGroupId(null);
    setRenameValue('');
  };

  return (
    <div className="space-y-3">
      {/* Overall Checklists Summary Bar */}
      {(!hideSummaryHeader || (!isReadOnly && (groups.length > 0 || isCreating))) && (
        <div
          className={
            flat
              ? 'space-y-2'
              : 'rounded-2xl border border-[#DFE6ED] bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800 dark:bg-slate-900'
          }
        >
          {!hideSummaryHeader ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  {!flat && (
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] dark:border-slate-700 dark:bg-slate-800">
                      <ListChecks className="h-4.5 w-4.5 text-[#0358A1] dark:text-sky-400" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={
                          flat
                            ? 'text-[13px] font-semibold text-[#15324B] dark:text-slate-100'
                            : 'text-[14.5px] font-semibold tracking-tight text-[#15324B] dark:text-slate-100'
                        }
                      >
                        Чек-листы
                      </h3>
                      {overallProgress.total > 0 ? (
                        <span className="text-xs font-medium tabular-nums text-[#345064] dark:text-slate-400">
                          {overallProgress.completed}/{overallProgress.total} · {overallProgress.percent}%
                        </span>
                      ) : (
                        <span className="text-xs tabular-nums text-[#345064]/75 dark:text-slate-400">
                          {groups.length > 0 ? `${groups.length}` : '0'}
                        </span>
                      )}
                    </div>
                    {!flat && (
                      <p className="text-[11.5px] text-[#345064] dark:text-slate-400 tabular-nums">
                        {overallProgress.total > 0
                          ? `Выполнено ${overallProgress.completed} из ${overallProgress.total} пунктов (${overallProgress.percent}%)`
                          : groups.length > 0
                          ? 'Добавьте пункты в чек-листы ниже'
                          : 'Чек-листы пока не созданы'}
                      </p>
                    )}
                  </div>
                </div>

                {!isReadOnly && (
                  <PearlButton
                    type="button"
                    variant={isCreating ? 'secondary' : flat ? 'secondary' : 'primary'}
                    size="xs"
                    onClick={() => (isCreating ? closeCreateForm() : openCreateForm())}
                    icon={isCreating ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  >
                    {isCreating ? 'Скрыть форму' : flat ? 'Чек-лист' : 'Добавить чек-лист'}
                  </PearlButton>
                )}
              </div>

              {overallProgress.total > 0 && (
                <div className={flat ? 'flex items-center gap-2' : 'mt-3 flex items-center gap-2.5'}>
                  <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#E8EFF3] dark:bg-slate-800">
                    <motion.div
                      className={`h-full rounded-full ${
                        overallProgress.allDone ? 'bg-[#0E7354]' : 'bg-[#0358A1]'
                      }`}
                      initial={false}
                      animate={{ width: `${overallProgress.percent}%` }}
                      transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                    />
                  </div>
                  {!flat && (
                    <span
                      className={`w-10 text-right text-xs font-semibold tabular-nums ${
                        overallProgress.allDone
                          ? 'text-[#0E7354] dark:text-emerald-400'
                          : 'text-[#0358A1] dark:text-sky-400'
                      }`}
                    >
                      {overallProgress.percent}%
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-end">
              <PearlButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => (isCreating ? closeCreateForm() : openCreateForm())}
                icon={isCreating ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              >
                {isCreating ? 'Скрыть форму' : 'Добавить чек-лист'}
              </PearlButton>
            </div>
          )}

        {/* Inline Checklist Group Creation Panel */}
        <AnimatePresence initial={false}>
          {isCreating && !isReadOnly && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 space-y-3 rounded-xl border border-[#0358A1]/25 bg-[#F5F7FA]/80 p-3 dark:border-sky-800/50 dark:bg-slate-800/60">
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-checklist-group-title"
                    className="block text-xs font-semibold text-[#15324B] dark:text-slate-200"
                  >
                    Название нового чек-листа
                  </label>
                  <input
                    id="new-checklist-group-title"
                    type="text"
                    autoFocus
                    value={newTitle}
                    onChange={(e) => {
                      setNewTitle(e.target.value);
                      setTitleTouched(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateChecklist();
                      } else if (e.key === 'Escape') {
                        closeCreateForm();
                      }
                    }}
                    placeholder="Например: Документы от заказчика, Выезд на ОПО..."
                    className="h-9 w-full rounded-lg border border-[#DFE6ED] bg-white px-3 text-xs text-[#15324B] placeholder:text-[#345064]/55 focus:border-[#0358A1] focus:outline-none focus:ring-2 focus:ring-[#0358A1]/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#345064] dark:text-slate-400">
                    <Sparkles className="h-3 w-3 text-[#0358A1] dark:text-sky-400" />
                    <span>Шаблон наполнения (необязательно)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {presetOptions.map((preset) => {
                      const active = selectedPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleSelectPreset(preset.id)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-[#0358A1] bg-[#0358A1] text-white dark:border-sky-600 dark:bg-sky-600'
                              : 'border-[#DFE6ED] bg-white text-[#345064] hover:bg-[#E8EFF3]/70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>{preset.title}</span>
                          <span
                            className={`rounded px-1 text-[10px] ${
                              active
                                ? 'bg-white/20 text-white'
                                : 'bg-[#F5F7FA] text-[#345064]/80 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {preset.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-0.5">
                  <PearlButton
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={closeCreateForm}
                  >
                    Отмена
                  </PearlButton>
                  <PearlButton
                    type="button"
                    variant="primary"
                    size="xs"
                    disabled={
                      !newTitle.trim() && selectedPresetId === 'empty'
                    }
                    onClick={() => handleCreateChecklist()}
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Создать чек-лист
                  </PearlButton>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      {/* Empty state if 0 checklists */}
      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DFE6ED] bg-[#F5F7FA]/70 px-5 py-7 text-center dark:border-slate-700 dark:bg-slate-900/50">
          <ListChecks className="mx-auto mb-2 h-8 w-8 text-[#0358A1]/50 dark:text-sky-400/50" />
          <p className="text-sm font-medium text-[#15324B] dark:text-slate-200">
            В задаче пока нет ни одного чек-листа
          </p>
          <p className="mt-1 text-xs text-[#345064] dark:text-slate-400">
            Создайте свой чек-лист или добавьте готовый набор этапов в один клик.
          </p>

          {!isReadOnly && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <PearlButton
                type="button"
                variant="primary"
                size="xs"
                onClick={openCreateForm}
                icon={<Plus className="h-3.5 w-3.5" />}
              >
                Создать чек-лист
              </PearlButton>
              {presetOptions
                .filter((p) => p.id !== 'empty')
                .slice(0, 3)
                .map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onAddChecklist({
                        title: preset.title,
                        presetItems: preset.items,
                      })
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFE6ED] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#0358A1] transition-colors hover:bg-[#E8EFF3] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>+ {preset.title}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => {
            const groupItems = normalizedItems.filter(
              (item) => item.checklistId === group.id
            );
            const groupProgress = getChecklistProgress(groupItems);
            const isCollapsed = collapsedIds.has(group.id);
            const isRenaming = renamingGroupId === group.id;
            const isConfirmingDelete = confirmDeleteGroupId === group.id;

            return (
              <div
                key={group.id}
                className={
                  flat
                    ? 'border-t border-[#DFE6ED]/70 pt-3 first:border-t-0 first:pt-0 dark:border-slate-800'
                    : 'overflow-hidden rounded-2xl border border-[#DFE6ED] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800 dark:bg-slate-900'
                }
              >
                {/* Checklist Group Header */}
                <div
                  className={
                    flat
                      ? 'flex flex-wrap items-center justify-between gap-2 pb-1.5'
                      : 'flex flex-wrap items-center justify-between gap-2 border-b border-[#DFE6ED] bg-[#F5F7FA]/75 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50'
                  }
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCollapse(group.id)}
                      aria-expanded={!isCollapsed}
                      aria-label={
                        isCollapsed
                          ? `Развернуть чек-лист «${group.title}»`
                          : `Свернуть чек-лист «${group.title}»`
                      }
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[#345064] transition-colors hover:bg-[#E8EFF3] dark:text-slate-300 dark:hover:bg-slate-700"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {isRenaming ? (
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename(group.id);
                            } else if (e.key === 'Escape') {
                              cancelRename();
                            }
                          }}
                          aria-label="Новое название чек-листа"
                          className="h-7 min-w-0 flex-1 rounded-md border border-[#0358A1] bg-white px-2 text-xs font-semibold text-[#15324B] focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <PearlButton
                          type="button"
                          variant="primary"
                          size="xs"
                          disabled={!renameValue.trim()}
                          onClick={() => commitRename(group.id)}
                        >
                          ОК
                        </PearlButton>
                        <PearlButton
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={cancelRename}
                        >
                          Отмена
                        </PearlButton>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleCollapse(group.id)}
                        onDoubleClick={() => startRename(group)}
                        className="truncate text-left text-[13.5px] font-semibold text-[#15324B] hover:text-[#0358A1] dark:text-slate-100 dark:hover:text-sky-300 cursor-pointer"
                        title={
                          isReadOnly
                            ? group.title
                            : `${group.title} (двойной клик для переименования)`
                        }
                      >
                        {group.title}
                      </button>
                    )}
                  </div>

                  {/* Per-group progress & actions */}
                  {!isRenaming && (
                    <div className="flex shrink-0 items-center gap-2">
                      {flat ? (
                        <span
                          className={`text-[11px] font-medium tabular-nums ${
                            groupProgress.allDone
                              ? 'text-[#0E7354] dark:text-emerald-400'
                              : 'text-[#345064] dark:text-slate-400'
                          }`}
                        >
                          {groupProgress.completed}/{groupProgress.total} · {groupProgress.percent}%
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DFE6ED] bg-white px-2 py-0.5 text-[11px] font-medium tabular-nums dark:border-slate-700 dark:bg-slate-900">
                          <span
                            className={`grid h-3.5 w-3.5 place-items-center rounded-full ${
                              groupProgress.allDone
                                ? 'bg-[#0E7354] text-white'
                                : 'bg-[#E8EFF3] text-[#345064] dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </span>
                          <span className="text-[#345064] dark:text-slate-300">
                            {groupProgress.completed}/{groupProgress.total}
                          </span>
                          <span
                            className={`font-semibold ${
                              groupProgress.allDone
                                ? 'text-[#0E7354] dark:text-emerald-400'
                                : 'text-[#0358A1] dark:text-sky-400'
                            }`}
                          >
                            {groupProgress.percent}%
                          </span>
                        </div>
                      )}

                      {!isReadOnly && (
                        isConfirmingDelete ? (
                          <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] dark:border-rose-800/60 dark:bg-rose-950/50">
                            <span className="font-medium text-[#BA2138] dark:text-rose-300">
                              Удалить ({groupItems.length} п.)?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteChecklist(group.id);
                                setConfirmDeleteGroupId(null);
                              }}
                              className="cursor-pointer rounded bg-[#BA2138] px-1.5 py-0.5 font-semibold text-white hover:bg-rose-700"
                            >
                              Да
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteGroupId(null)}
                              className="cursor-pointer rounded px-1.5 py-0.5 font-medium text-[#345064] hover:bg-white dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => startRename(group)}
                              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] transition-colors hover:bg-[#E8EFF3] hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-700"
                              title="Переименовать чек-лист"
                              aria-label={`Переименовать чек-лист «${group.title}»`}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (groupItems.length === 0) {
                                  onDeleteChecklist(group.id);
                                } else {
                                  setConfirmDeleteGroupId(group.id);
                                }
                              }}
                              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] transition-colors hover:bg-rose-50 hover:text-[#BA2138] dark:text-slate-400 dark:hover:bg-rose-950/40"
                              title="Удалить чек-лист"
                              aria-label={`Удалить чек-лист «${group.title}»`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>

                {/* Checklist Items Body */}
                {!isCollapsed && (
                  <SubTaskChecklist
                    embedded
                    flat={flat}
                    compact={compact}
                    items={groupItems}
                    taskType={taskType}
                    users={users}
                    isReadOnly={isReadOnly}
                    availableGroups={groups}
                    currentGroupId={group.id}
                    onAdd={(input) => onAddItem(group.id, input)}
                    onToggle={onToggleItem}
                    onUpdate={onUpdateItem}
                    onDelete={onDeleteItem}
                    onReorder={onReorderItem}
                    onToggleAll={(checked) => onToggleAllItems(checked, group.id)}
                    onAppendTemplate={
                      onAppendTemplate ? () => onAppendTemplate(group.id) : undefined
                    }
                    onClearCompleted={
                      onClearCompleted ? () => onClearCompleted(group.id) : undefined
                    }
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
