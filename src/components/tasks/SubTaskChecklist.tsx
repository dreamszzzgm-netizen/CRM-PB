import React, { useMemo, useState } from 'react';
import { TaskChecklistItem, TaskType, User } from '../../types';
import { DEFAULT_CHECKLIST_TEMPLATES } from '../../lib/checklist-templates';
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
  onAdd: (input: { text: string; assigneeId?: string; dueDate?: string }) => void;
  onToggle: (itemId: string) => void;
  onUpdate: (
    itemId: string,
    patch: Partial<Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate'>>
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

  const todayIso = formatLocalDateISO(new Date());

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
    [items]
  );

  const totalCount = sortedItems.length;
  const completedCount = sortedItems.filter((item) => item.isChecked).length;
  const activeCount = totalCount - completedCount;
  const allChecked = totalCount > 0 && completedCount === totalCount;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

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
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditText('');
    setEditAssigneeId('');
    setEditDueDate('');
  };

  const commitEditing = (itemId: string) => {
    const trimmed = editText.trim();
    if (!trimmed) return;
    onUpdate(itemId, {
      text: trimmed,
      assigneeId: editAssigneeId || undefined,
      dueDate: editDueDate || undefined,
    });
    cancelEditing();
  };

  return (
    <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-800/40 overflow-hidden">
      {/* Header & Progress Bar */}
      <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 bg-white/80 dark:bg-slate-900/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-md bg-[#0358A1] text-white flex items-center justify-center shrink-0">
              <ListChecks className="w-3.5 h-3.5" />
            </span>
            <div>
              <span className="text-[13.5px] font-semibold text-[#15324B] dark:text-slate-100">
                Подзадачи и чек-лист
              </span>
              <span className="ml-2 text-[11.5px] font-semibold tabular-nums text-[#0358A1] dark:text-sky-400">
                {completedCount}/{totalCount} ({progressPercent}%)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {!isReadOnly && hasMissingTemplateSteps && onAppendTemplate && (
              <button
                type="button"
                onClick={onAppendTemplate}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#E8EFF3] dark:hover:bg-slate-700 text-[11px] font-medium text-[#0358A1] dark:text-sky-300 transition-colors cursor-pointer"
                title="Добавить стандартные этапы для данного типа задачи"
              >
                <Sparkles className="w-3 h-3" />
                <span>Типовые этапы</span>
              </button>
            )}

            {!isReadOnly && totalCount > 0 && (
              <button
                type="button"
                onClick={() => onToggleAll(!allChecked)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-[#E8EFF3] dark:hover:bg-slate-700 text-[11px] font-medium text-[#345064] dark:text-slate-200 transition-colors cursor-pointer"
              >
                <CheckCheck className="w-3 h-3 text-[#0358A1] dark:text-sky-400" />
                <span>{allChecked ? 'Снять все' : 'Отметить все'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Track */}
        <div className="space-y-1">
          <div className="w-full h-2 rounded-full bg-[#E8EFF3] dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                allChecked ? 'bg-[#0E7354]' : 'bg-[#0358A1]'
              }`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          {allChecked && (
            <div className="flex items-center gap-1 text-[11px] font-medium text-[#0E7354] dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              <span>Все подзадачи выполнены</span>
            </div>
          )}
        </div>

        {/* Filter & Cleanup Bar */}
        {totalCount > 0 && (
          <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
            <div
              role="group"
              aria-label="Фильтр подзадач"
              className="inline-flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800 p-0.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700"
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
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-2xs border border-[#DFE6ED] dark:border-slate-700'
                      : 'text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {!isReadOnly && completedCount > 0 && onClearCompleted && (
              <button
                type="button"
                onClick={onClearCompleted}
                className="text-[11px] font-medium text-[#345064] dark:text-slate-400 hover:text-[#BA2138] dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                Очистить выполненные
              </button>
            )}
          </div>
        )}
      </div>

      {/* Checklist Items */}
      <div className="bg-white dark:bg-slate-900 divide-y divide-[#DFE6ED]/70 dark:divide-slate-800">
        {visibleItems.length === 0 ? (
          <div className="px-4 py-5 text-center text-xs text-[#345064]/75 dark:text-slate-400">
            {totalCount === 0
              ? 'Подзадачи пока не добавлены. Создайте первый пункт чек-листа ниже.'
              : filter === 'active'
              ? 'Нет незавершённых подзадач.'
              : 'Нет выполненных подзадач.'}
          </div>
        ) : (
          visibleItems.map((step) => {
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
                <div
                  key={step.id}
                  className="px-3.5 py-2.5 bg-[#F5F7FA]/80 dark:bg-slate-800/60 space-y-2"
                >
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
                    className="w-full h-8 px-2.5 text-[13px] rounded-md border border-[#0358A1] bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={editAssigneeId}
                      onChange={(e) => setEditAssigneeId(e.target.value)}
                      aria-label="Исполнитель подзадачи"
                      className="h-7 px-2 text-[11px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-200"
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
                      className="h-7 px-2 text-[11px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-200"
                    />
                    <div className="flex items-center gap-1 ml-auto">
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
              );
            }

            return (
              <div
                key={step.id}
                className={`px-3.5 ${compact ? 'py-2' : 'py-2.5'} flex items-start justify-between gap-2 group hover:bg-[#F5F7FA]/75 dark:hover:bg-slate-800/40 transition-colors`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    disabled={isReadOnly}
                    checked={step.isChecked}
                    onChange={() => onToggle(step.id)}
                    aria-label={`Отметить подзадачу «${step.text}»`}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] cursor-pointer shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => (isReadOnly ? undefined : onToggle(step.id))}
                      onDoubleClick={() => startEditing(step)}
                      className={`text-left text-[13px] leading-snug break-words w-full ${
                        isReadOnly ? 'cursor-default' : 'cursor-pointer'
                      } ${
                        step.isChecked
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-[#15324B] dark:text-slate-100'
                      }`}
                    >
                      {step.text}
                    </button>

                    {(assignedUser || stepDueIso) && (
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        {assignedUser && (
                          <span className="inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300">
                            <UserIcon className="w-2.5 h-2.5" />
                            <span>{formatShortName(assignedUser.fullName)}</span>
                          </span>
                        )}
                        {stepDueIso && (
                          <span
                            className={`inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.5 rounded tabular-nums ${
                              isStepOverdue
                                ? 'bg-rose-50 text-[#BA2138] dark:bg-rose-950/50 dark:text-rose-300 font-semibold'
                                : 'bg-slate-100 text-[#345064] dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            <Calendar className="w-2.5 h-2.5" />
                            <span>{formatDateShort(stepDueIso)}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {!isReadOnly && (
                  <div className="flex items-center gap-0.5 shrink-0 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                    {filter === 'all' && sortedItems.length > 1 && (
                      <>
                        <button
                          type="button"
                          disabled={isFirst}
                          onClick={() => onReorder(step.id, 'up')}
                          className="h-6 w-6 inline-flex items-center justify-center rounded text-[#345064] dark:text-slate-400 hover:bg-[#E8EFF3] dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          title="Переместить выше"
                          aria-label={`Переместить «${step.text}» выше`}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={() => onReorder(step.id, 'down')}
                          className="h-6 w-6 inline-flex items-center justify-center rounded text-[#345064] dark:text-slate-400 hover:bg-[#E8EFF3] dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-default"
                          title="Переместить ниже"
                          aria-label={`Переместить «${step.text}» ниже`}
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => startEditing(step)}
                      className="h-6 w-6 inline-flex items-center justify-center rounded text-[#345064] dark:text-slate-400 hover:text-[#0358A1] hover:bg-[#E8EFF3] dark:hover:bg-slate-700 cursor-pointer"
                      title="Редактировать подзадачу"
                      aria-label={`Редактировать «${step.text}»`}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(step.id)}
                      className="h-6 w-6 inline-flex items-center justify-center rounded text-[#345064] dark:text-slate-400 hover:text-[#BA2138] hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="Удалить подзадачу"
                      aria-label={`Удалить «${step.text}»`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Quick-Add Subtask Composer */}
      {!isReadOnly && (
        <div className="p-3 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/80 space-y-2">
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
              className="flex-1 h-8 px-2.5 text-[12.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/60 focus:outline-none focus:border-[#0358A1] focus:ring-2 focus:ring-[#0358A1]/15"
            />
            <button
              type="button"
              onClick={() => setShowMetaInputs((prev) => !prev)}
              aria-expanded={showMetaInputs}
              className={`h-8 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                showMetaInputs || newAssigneeId || newDueDate
                  ? 'border-[#0358A1] bg-[#E8EFF3] dark:bg-sky-950/50 text-[#0358A1] dark:text-sky-300'
                  : 'border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:bg-[#E8EFF3]/60'
              }`}
              title="Назначить исполнителя и срок для подзадачи"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Детали</span>
            </button>
            <PearlButton
              type="button"
              variant="primary"
              size="xs"
              disabled={!newText.trim()}
              onClick={() => handleAddSubmit()}
              icon={<Plus className="w-3.5 h-3.5" />}
              className="h-8"
            >
              Добавить
            </PearlButton>
          </div>

          {showMetaInputs && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="flex items-center gap-1.5 flex-1 min-w-[150px]">
                <UserIcon className="w-3.5 h-3.5 text-[#345064]/70 shrink-0" />
                <select
                  value={newAssigneeId}
                  onChange={(e) => setNewAssigneeId(e.target.value)}
                  aria-label="Исполнитель новой подзадачи"
                  className="w-full h-7 px-2 text-[11px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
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
                <Calendar className="w-3.5 h-3.5 text-[#345064]/70 shrink-0" />
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  aria-label="Срок новой подзадачи"
                  className="h-7 px-2 text-[11px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-200 focus:outline-none focus:border-[#0358A1]"
                />
              </div>
              {(newAssigneeId || newDueDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setNewAssigneeId('');
                    setNewDueDate('');
                  }}
                  className="h-7 px-1.5 rounded text-[11px] text-[#345064] hover:text-[#BA2138] inline-flex items-center gap-0.5 cursor-pointer"
                  title="Сбросить детали"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
