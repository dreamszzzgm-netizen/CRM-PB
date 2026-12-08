import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { TaskChecklistGroup, TaskChecklistItem, TaskType, User } from '../../types';
import { DEFAULT_CHECKLIST_TEMPLATES } from '../../lib/checklist-templates';
import { getChecklistProgress } from '../../lib/task-progress';
import { formatLocalDateISO } from '../../lib/task-deadline';
import { PearlButton } from '../ui/pearl-button';
import {
  Check,
  Plus,
  Trash2,
  Pencil,
  ChevronUp,
  ChevronDown,
  Calendar,
  User as UserIcon,
  Sparkles,
  ListChecks,
  CheckCheck,
  X,
} from 'lucide-react';

type SubtaskFilter = 'all' | 'active' | 'done';

interface SubTaskChecklistProps {
  items: TaskChecklistItem[];
  taskType: TaskType;
  users: User[];
  isReadOnly?: boolean;
  compact?: boolean;
  embedded?: boolean;
  flat?: boolean;
  availableGroups?: TaskChecklistGroup[];
  currentGroupId?: string;
  onAdd: (input: { text: string; assigneeId?: string; dueDate?: string }) => void;
  onToggle: (itemId: string) => void;
  onUpdate: (
    itemId: string,
    patch: Partial<
      Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>
    >
  ) => void;
  onDelete: (itemId: string) => void;
  onReorder: (itemId: string, direction: 'up' | 'down') => void;
  onToggleAll: (targetChecked: boolean) => void;
  onAppendTemplate?: () => void;
  onClearCompleted?: () => void;
}

const formatShortName = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || '';
  return `${parts[0]} ${parts[1][0]}.`;
};

const formatDateShort = (dateStr: string): string => {
  const clean = dateStr.split('T')[0];
  const [y, m, d] = clean.split('-');
  if (!y || !m || !d) return clean;
  return `${d}.${m}.${y}`;
};

export const SubTaskChecklist: React.FC<SubTaskChecklistProps> = ({
  items,
  taskType,
  users,
  isReadOnly = false,
  compact = false,
  embedded = false,
  flat = false,
  availableGroups,
  currentGroupId,
  onAdd,
  onToggle,
  onUpdate,
  onDelete,
  onReorder,
  onToggleAll,
  onAppendTemplate,
  onClearCompleted,
}) => {
  const [filter, setFilter] = useState<SubtaskFilter>('all');
  const [newText, setNewText] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [showMetaInputs, setShowMetaInputs] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editAssigneeId, setEditAssigneeId] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editGroupId, setEditGroupId] = useState('');

  const todayIso = formatLocalDateISO(new Date());

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [items]
  );

  const { total: totalCount, completed: completedCount, percent: progressPercent, allDone: allChecked } =
    getChecklistProgress(sortedItems);
  const activeCount = totalCount - completedCount;

  const visibleItems = useMemo(() => {
    if (filter === 'active') return sortedItems.filter((item) => !item.isChecked);
    if (filter === 'done') return sortedItems.filter((item) => item.isChecked);
    return sortedItems;
  }, [sortedItems, filter]);

  const hasMissingTemplateSteps = useMemo(() => {
    if (!onAppendTemplate) return false;
    const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[taskType] || [];
    if (templateSteps.length === 0) return false;
    const existingSet = new Set(sortedItems.map((i) => i.text.trim().toLowerCase()));
    return templateSteps.some((step) => !existingSet.has(step.trim().toLowerCase()));
  }, [onAppendTemplate, taskType, sortedItems]);

  const handleAddSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = newText.trim();
    if (!trimmed || isReadOnly) return;
    onAdd({
      text: trimmed,
      assigneeId: newAssigneeId || undefined,
      dueDate: newDueDate || undefined,
    });
    setNewText('');
    setNewDueDate('');
    setNewAssigneeId('');
  };

  const startEditing = (item: TaskChecklistItem) => {
    if (isReadOnly) return;
    setEditingId(item.id);
    setEditText(item.text);
    setEditAssigneeId(item.assigneeId || '');
    setEditDueDate(item.dueDate ? item.dueDate.split('T')[0] : '');
    setEditGroupId(item.checklistId || currentGroupId || '');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditText('');
    setEditAssigneeId('');
    setEditDueDate('');
    setEditGroupId('');
  };

  const commitEditing = (itemId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onUpdate(itemId, {
      text: trimmed,
      assigneeId: editAssigneeId || undefined,
      dueDate: editDueDate || undefined,
      ...(editGroupId && editGroupId !== currentGroupId ? { checklistId: editGroupId } : {}),
    });
    cancelEditing();
  };

  return (
    <div
      className={
        flat
          ? 'bg-transparent'
          : embedded
          ? 'bg-white dark:bg-slate-900'
          : 'overflow-hidden rounded-2xl border border-[#DFE6ED] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03),0_18px_44px_-30px_rgba(21,50,75,0.35)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/30'
      }
    >
      <div
        className={`${
          flat
            ? 'border-b border-[#DFE6ED]/70 pb-2 dark:border-slate-800'
            : `border-b border-[#DFE6ED] bg-white dark:border-slate-800 dark:bg-slate-900 ${
                embedded ? 'px-3.5 py-2.5' : 'px-4 py-4'
              }`
        }`}
      >
        {!embedded && (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#DFE6ED] bg-[#F5F7FA] dark:border-slate-700 dark:bg-slate-800">
                <ListChecks className="h-5 w-5 text-[#0358A1] dark:text-sky-400" />
              </div>
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
                  Выполнение задачи
                </h3>
                <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
                  Чек-лист и подзадачи
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {!isReadOnly && hasMissingTemplateSteps && onAppendTemplate && (
                <button
                  type="button"
                  onClick={onAppendTemplate}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DFE6ED] bg-white px-2 py-1 text-[11px] font-medium text-[#0358A1] transition-colors hover:bg-[#E8EFF3] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                  title="Добавить стандартные этапы для данного типа задачи"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Типовые этапы</span>
                </button>
              )}

              {!isReadOnly && totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleAll(!allChecked)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DFE6ED] bg-white px-2 py-1 text-[11px] font-medium text-[#345064] transition-colors hover:bg-[#E8EFF3] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <CheckCheck className="h-3 w-3 text-[#0358A1] dark:text-sky-400" />
                  <span>{allChecked ? 'Снять все' : 'Отметить все'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {!embedded && (
          <div className="mt-4 inline-flex max-w-full flex-wrap items-center gap-2.5 rounded-full border border-[#DFE6ED] py-1 pl-1.5 pr-3 dark:border-slate-700">
            <span
              className={`grid h-5 w-5 place-items-center rounded-full border ${
                allChecked
                  ? 'border-[#0E7354] bg-[#0E7354] text-white'
                  : 'border-[#DFE6ED] text-[#345064] dark:border-slate-600 dark:text-slate-400'
              }`}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <span className="text-xs font-medium tabular-nums text-[#345064] dark:text-slate-300">
              {completedCount} из {totalCount}
            </span>
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#E8EFF3] dark:bg-slate-800">
              <motion.div
                className={`h-full rounded-full ${allChecked ? 'bg-[#0E7354]' : 'bg-[#0358A1]'}`}
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ type: 'spring', stiffness: 120, damping: 20 }}
              />
            </div>
            <span className="w-9 text-right text-xs font-semibold tabular-nums text-[#0358A1] dark:text-sky-400">
              {progressPercent}%
            </span>
          </div>
        )}

        {!embedded && allChecked && (
          <div className="mt-2 flex items-center gap-1 text-[11px] font-medium text-[#0E7354] dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            <span>Все подзадачи выполнены</span>
          </div>
        )}

        {(totalCount > 0 || (embedded && !isReadOnly && hasMissingTemplateSteps && onAppendTemplate)) && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
              embedded ? '' : 'mt-3'
            }`}
          >
            {totalCount > 0 ? (
              <div
                role="group"
                aria-label="Фильтр подзадач"
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFE6ED] bg-[#F5F7FA] p-0.5 dark:border-slate-700 dark:bg-slate-800"
              >
                {(
                  [
                    { id: 'all', label: `Все (${totalCount})` },
                    { id: 'active', label: `В работе (${activeCount})` },
                    { id: 'done', label: `Готово (${completedCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      filter === tab.id
                        ? 'border border-[#DFE6ED] bg-white text-[#0358A1] shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-sky-300'
                        : 'text-[#345064] hover:text-[#15324B] dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] text-[#345064]/75 dark:text-slate-400">
                Пункты чек-листа ещё не добавлены
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {embedded && !isReadOnly && hasMissingTemplateSteps && onAppendTemplate && (
                <button
                  type="button"
                  onClick={onAppendTemplate}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFE6ED] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0358A1] transition-colors hover:bg-[#E8EFF3] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:bg-slate-700"
                  title="Добавить стандартные этапы для данного типа задачи"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Типовые этапы</span>
                </button>
              )}

              {embedded && !isReadOnly && totalCount > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleAll(!allChecked)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#DFE6ED] bg-white px-2 py-0.5 text-[11px] font-medium text-[#345064] transition-colors hover:bg-[#E8EFF3] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <CheckCheck className="h-3 w-3 text-[#0358A1] dark:text-sky-400" />
                  <span>{allChecked ? 'Снять все' : 'Отметить все'}</span>
                </button>
              )}

              {!isReadOnly && completedCount > 0 && onClearCompleted && (
                <button
                  type="button"
                  onClick={onClearCompleted}
                  className="cursor-pointer text-[11px] font-medium text-[#345064] transition-colors hover:text-[#BA2138] dark:text-slate-400 dark:hover:text-rose-400"
                >
                  Очистить выполненные
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={flat ? 'py-2' : 'bg-white px-4 py-4 dark:bg-slate-900'}>
        {visibleItems.length === 0 ? (
          <div
            className={`rounded-lg border border-dashed border-[#DFE6ED] px-4 py-4 text-center text-xs text-[#345064]/75 dark:border-slate-700 dark:text-slate-400 ${
              flat ? 'bg-transparent' : 'bg-[#F5F7FA]/60 dark:bg-slate-800/30 py-6'
            }`}
          >
            {totalCount === 0
              ? 'Подзадачи пока не добавлены. Создайте первый пункт чек-листа ниже.'
              : filter === 'active'
              ? 'Нет незавершённых подзадач.'
              : 'Нет выполненных подзадач.'}
          </div>
        ) : (
          <ul className={flat ? 'space-y-0.5' : 'relative space-y-0.5 pl-5'}>
            {!flat && (
              <span className="absolute bottom-4 left-[9px] top-0 w-px bg-[#DFE6ED] dark:bg-slate-700" />
            )}
            {visibleItems.map((step) => {
              const globalIndex = sortedItems.findIndex((i) => i.id === step.id);
              const isFirst = globalIndex === 0;
              const isLast = globalIndex === sortedItems.length - 1;
              const isEditing = editingId === step.id;
              const assignedUser = step.assigneeId
                ? users.find((u) => u.id === step.assigneeId)
                : undefined;
              const stepDueIso = step.dueDate ? step.dueDate.split('T')[0] : '';
              const isStepOverdue = Boolean(stepDueIso && !step.isChecked && stepDueIso < todayIso);

              if (isEditing) {
                return (
                  <li key={step.id} className="relative py-1">
                    {!flat && (
                      <span className="absolute -left-[11px] top-6 h-px w-3 bg-[#DFE6ED] dark:bg-slate-700" />
                    )}
                    <div className="space-y-2 rounded-xl border border-[#0358A1]/30 bg-[#F5F7FA]/80 p-2.5 dark:border-sky-800/50 dark:bg-slate-800/60">
                      <input
                        type="text"
                        autoFocus
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitEditing(step.id);
                          } else if (e.key === 'Escape') {
                            cancelEditing();
                          }
                        }}
                        aria-label="Редактировать текст подзадачи"
                        className="h-8 w-full rounded-md border border-[#0358A1] bg-white px-2.5 text-[13px] text-[#15324B] focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={editAssigneeId}
                          onChange={(e) => setEditAssigneeId(e.target.value)}
                          aria-label="Исполнитель подзадачи"
                          className="h-7 rounded-md border border-[#DFE6ED] bg-white px-2 text-[11px] text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <option value="">Без исполнителя</option>
                          {users.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.fullName}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={editDueDate}
                          onChange={(e) => setEditDueDate(e.target.value)}
                          aria-label="Срок подзадачи"
                          className="h-7 rounded-md border border-[#DFE6ED] bg-white px-2 text-[11px] text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        />
                        {availableGroups && availableGroups.length > 1 && (
                          <select
                            value={editGroupId}
                            onChange={(e) => setEditGroupId(e.target.value)}
                            aria-label="Чек-лист пункта"
                            className="h-7 rounded-md border border-[#DFE6ED] bg-white px-2 text-[11px] text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            {availableGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.title}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                          <PearlButton
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={cancelEditing}
                          >
                            Отмена
                          </PearlButton>
                          <PearlButton
                            type="button"
                            variant="primary"
                            size="xs"
                            disabled={!editText.trim()}
                            onClick={() => commitEditing(step.id)}
                          >
                            Сохранить
                          </PearlButton>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              }

              return (
                <li key={step.id} className="relative">
                  {!flat && (
                    <span className="absolute -left-[11px] top-1/2 h-px w-3 bg-[#DFE6ED] dark:bg-slate-700" />
                  )}
                  <div
                    className={`group flex items-start gap-2.5 rounded-lg transition-colors hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60 ${
                      flat ? 'px-1.5 py-1.5' : `px-2 ${compact ? 'py-1.5' : 'py-2'}`
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => onToggle(step.id)}
                      aria-label={`Отметить подзадачу «${step.text}»`}
                      aria-pressed={step.isChecked}
                      className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border transition-colors ${
                        step.isChecked
                          ? 'border-[#15324B] bg-[#15324B] text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                          : 'border-[#DFE6ED] bg-white dark:border-slate-600 dark:bg-slate-900'
                      } ${isReadOnly ? 'cursor-default' : 'cursor-pointer'}`}
                    >
                      <AnimatePresence>
                        {step.isChecked && (
                          <motion.span
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            exit={{ scale: 0 }}
                            transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                          >
                            <Check className="h-2.5 w-2.5" strokeWidth={3} />
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => (isReadOnly ? undefined : onToggle(step.id))}
                        onDoubleClick={() => startEditing(step)}
                        className={`w-full break-words text-left text-[13px] leading-snug ${
                          isReadOnly ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          step.isChecked
                            ? 'text-[#345064]/70 line-through dark:text-slate-500'
                            : 'text-[#15324B] dark:text-slate-100'
                        }`}
                      >
                        {step.text}
                      </button>

                      {(assignedUser || stepDueIso || (step.isChecked && (step.checkedByName || step.checkedAt))) && (
                        <div
                          className={`mt-0.5 flex flex-wrap items-center ${
                            flat ? 'gap-x-2 gap-y-0.5 text-[11px] text-[#345064]/80 dark:text-slate-400' : 'mt-1 gap-2'
                          }`}
                        >
                          {assignedUser && (
                            <span
                              className={
                                flat
                                  ? 'inline-flex items-center gap-1'
                                  : 'inline-flex items-center gap-1 rounded bg-[#E8EFF3] px-1.5 py-0.5 text-[10.5px] text-[#345064] dark:bg-slate-800 dark:text-slate-300'
                              }
                            >
                              {!flat && <UserIcon className="h-2.5 w-2.5" />}
                              <span>{formatShortName(assignedUser.fullName)}</span>
                            </span>
                          )}
                          {stepDueIso && (
                            <span
                              className={
                                flat
                                  ? `inline-flex items-center gap-1 tabular-nums ${
                                      isStepOverdue
                                        ? 'font-semibold text-[#BA2138] dark:text-rose-300'
                                        : ''
                                    }`
                                  : `inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] tabular-nums ${
                                      isStepOverdue
                                        ? 'bg-rose-50 font-semibold text-[#BA2138] dark:bg-rose-950/50 dark:text-rose-300'
                                        : 'bg-slate-100 text-[#345064] dark:bg-slate-800 dark:text-slate-300'
                                    }`
                              }
                            >
                              {!flat && <Calendar className="h-2.5 w-2.5" />}
                              <span>{formatDateShort(stepDueIso)}</span>
                            </span>
                          )}
                          {step.isChecked && (step.checkedByName || step.checkedAt) && (
                            <span
                              className={
                                flat
                                  ? 'inline-flex items-center gap-1 text-[#0E7354] dark:text-emerald-400'
                                  : 'inline-flex items-center gap-1 rounded bg-emerald-50/80 px-1.5 py-0.5 text-[10px] text-[#0E7354] dark:bg-emerald-950/40 dark:text-emerald-300'
                              }
                            >
                              {!flat && <Check className="h-2.5 w-2.5" />}
                              <span>
                                {step.checkedByName ? formatShortName(step.checkedByName) : 'Выполнено'}
                                {step.checkedAt ? ` · ${formatDateShort(step.checkedAt)}` : ''}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {!isReadOnly && (
                      <div className="flex shrink-0 items-center gap-0.5 opacity-85 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                        {filter === 'all' && sortedItems.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={isFirst}
                              onClick={() => onReorder(step.id, 'up')}
                              className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] hover:bg-[#E8EFF3] disabled:cursor-default disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-700 sm:inline-flex"
                              title="Переместить выше"
                              aria-label={`Переместить «${step.text}» выше`}
                            >
                              <ChevronUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isLast}
                              onClick={() => onReorder(step.id, 'down')}
                              className="hidden h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] hover:bg-[#E8EFF3] disabled:cursor-default disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-700 sm:inline-flex"
                              title="Переместить ниже"
                              aria-label={`Переместить «${step.text}» ниже`}
                            >
                              <ChevronDown className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditing(step)}
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] hover:bg-[#E8EFF3] hover:text-[#0358A1] dark:text-slate-400 dark:hover:bg-slate-700"
                          title="Редактировать подзадачу"
                          aria-label={`Редактировать «${step.text}»`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(step.id)}
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-[#345064] hover:bg-rose-50 hover:text-[#BA2138] dark:text-slate-400 dark:hover:bg-rose-950/40"
                          title="Удалить подзадачу"
                          aria-label={`Удалить «${step.text}»`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {!isReadOnly && (
        <div
          className={
            flat
              ? 'space-y-2 border-t border-[#DFE6ED]/70 pt-2.5 dark:border-slate-800'
              : 'space-y-2 border-t border-[#DFE6ED] bg-[#F5F7FA] p-3 dark:border-slate-800 dark:bg-slate-900/80'
          }
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSubmit();
                }
              }}
              placeholder="+ Добавить подзадачу или шаг чек-листа..."
              aria-label="Новая подзадача"
              className="h-8 flex-1 rounded-md border border-[#DFE6ED] bg-white px-2.5 text-[12.5px] text-[#15324B] placeholder:text-[#345064]/60 focus:border-[#0358A1] focus:outline-none focus:ring-2 focus:ring-[#0358A1]/15 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => setShowMetaInputs((prev) => !prev)}
              aria-expanded={showMetaInputs}
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                showMetaInputs || newAssigneeId || newDueDate
                  ? 'border-[#0358A1] bg-[#E8EFF3] text-[#0358A1] dark:border-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                  : 'border-[#DFE6ED] bg-white text-[#345064] hover:bg-[#E8EFF3]/60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
              title="Назначить исполнителя и срок для подзадачи"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Детали</span>
            </button>
            <PearlButton
              type="button"
              variant="primary"
              size="xs"
              disabled={!newText.trim()}
              onClick={() => handleAddSubmit()}
              icon={<Plus className="h-3.5 w-3.5" />}
              className="h-8"
            >
              Добавить
            </PearlButton>
          </div>

          {showMetaInputs && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="flex min-w-[150px] flex-1 items-center gap-1.5">
                <UserIcon className="h-3.5 w-3.5 shrink-0 text-[#345064]/70" />
                <select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  aria-label="Исполнитель новой подзадачи"
                  className="h-7 w-full rounded-md border border-[#DFE6ED] bg-white px-2 text-[11px] text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">Исполнитель не указан</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[#345064]/70" />
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  aria-label="Срок новой подзадачи"
                  className="h-7 rounded-md border border-[#DFE6ED] bg-white px-2 text-[11px] text-[#15324B] focus:border-[#0358A1] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
              {(newAssigneeId || newDueDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setNewAssigneeId('');
                    setNewDueDate('');
                  }}
                  className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[11px] text-[#345064] hover:text-[#BA2138]"
                  title="Сбросить детали"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
