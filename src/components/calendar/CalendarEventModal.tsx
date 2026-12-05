import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CALENDAR_EVENT_TYPE_LABELS,
  CalendarEventItem,
  CalendarEventType,
} from '../../types';
import { TASK_STATUS_META } from '../../lib/checklist-templates';
import { PearlButton } from '../ui/pearl-button';
import {
  X,
  Calendar as CalendarIcon,
  Clock,
  Link2,
  Unlink,
  Search,
  Building2,
  Trash2,
  Check,
  ExternalLink,
} from 'lucide-react';

interface CalendarEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDate?: string | null;
  eventToEdit?: CalendarEventItem | null;
}

const toLocalDateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatDeadlineShort = (iso?: string): string => {
  if (!iso) return '';
  const datePart = iso.split('T')[0];
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return datePart;
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export const CalendarEventModal: React.FC<CalendarEventModalProps> = ({
  isOpen,
  onClose,
  initialDate,
  eventToEdit,
}) => {
  const {
    tasks,
    organizations,
    currentUser,
    createOrUpdateCalendarEvent,
    deleteCalendarEvent,
    setSelectedTaskId,
    setIsNewTaskOpen,
  } = useApp();

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => toLocalDateKey(new Date()));
  const [time, setTime] = useState('');
  const [eventType, setEventType] = useState<CalendarEventType>('meeting');
  const [description, setDescription] = useState('');
  const [taskId, setTaskId] = useState<string>('');
  const [organizationId, setOrganizationId] = useState<string>('');
  const [taskSearch, setTaskSearch] = useState('');
  const [showCompletedTasks, setShowCompletedTasks] = useState(false);
  const [error, setError] = useState('');

  const isReadOnly = currentUser.role === 'viewer';

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setTaskSearch('');

    if (eventToEdit) {
      setTitle(eventToEdit.title);
      setDate(eventToEdit.date || toLocalDateKey(new Date()));
      setTime(eventToEdit.time || '');
      setEventType(eventToEdit.eventType || 'meeting');
      setDescription(eventToEdit.description || '');
      setTaskId(eventToEdit.taskId || '');
      setOrganizationId(eventToEdit.organizationId || '');
      const linked = eventToEdit.taskId
        ? tasks.find((t) => t.id === eventToEdit.taskId)
        : undefined;
      setShowCompletedTasks(
        linked ? linked.status === 'done' || linked.status === 'cancelled' : false
      );
    } else {
      setTitle('');
      setDate(initialDate || toLocalDateKey(new Date()));
      setTime('');
      setEventType('meeting');
      setDescription('');
      setTaskId('');
      setOrganizationId('');
      setShowCompletedTasks(false);
    }
  }, [isOpen, eventToEdit, initialDate, tasks]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const orgById = useMemo(() => {
    const map = new Map<string, string>();
    organizations.forEach((o) => map.set(o.id, o.shortName || o.name));
    return map;
  }, [organizations]);

  const selectedTask = useMemo(
    () => (taskId ? tasks.find((t) => t.id === taskId) : undefined),
    [tasks, taskId]
  );

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks
      .filter((t) => {
        const isClosed = t.status === 'done' || t.status === 'cancelled';
        if (!showCompletedTasks && isClosed && t.id !== taskId) return false;
        if (!q) return true;
        const orgName = (orgById.get(t.organizationId) || '').toLowerCase();
        return t.title.toLowerCase().includes(q) || orgName.includes(q);
      })
      .sort((a, b) => {
        const aClosed = a.status === 'done' || a.status === 'cancelled' ? 1 : 0;
        const bClosed = b.status === 'done' || b.status === 'cancelled' ? 1 : 0;
        if (aClosed !== bClosed) return aClosed - bClosed;
        return (a.deadline || '').localeCompare(b.deadline || '');
      });
  }, [tasks, taskSearch, showCompletedTasks, taskId, orgById]);

  const handleSelectTask = (pickedId: string) => {
    if (isReadOnly) return;
    setTaskId(pickedId);
    const picked = tasks.find((t) => t.id === pickedId);
    if (picked) {
      if (!organizationId || (selectedTask && organizationId === selectedTask.organizationId)) {
        setOrganizationId(picked.organizationId || '');
      }
      if (!title.trim()) {
        setTitle(picked.title);
      }
    }
  };

  const handleUnlinkTask = () => {
    if (isReadOnly) return;
    if (selectedTask && organizationId === selectedTask.organizationId) {
      setOrganizationId('');
    }
    setTaskId('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    if (!title.trim()) {
      setError('Укажите название события');
      return;
    }
    if (!date) {
      setError('Укажите дату события');
      return;
    }

    createOrUpdateCalendarEvent({
      id: eventToEdit?.id,
      title: title.trim(),
      date,
      time: time.trim() || undefined,
      eventType,
      description: description.trim() || undefined,
      taskId: taskId || undefined,
      organizationId: organizationId || undefined,
    });

    onClose();
  };

  const handleDelete = () => {
    if (!eventToEdit || isReadOnly) return;
    deleteCalendarEvent(eventToEdit.id);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cal-event-modal-title"
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300 flex items-center justify-center">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="cal-event-modal-title"
                className="text-sm font-semibold text-[#15324B] dark:text-slate-100"
              >
                {eventToEdit ? 'Редактирование события календаря' : 'Новое событие календаря'}
              </h2>
              <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
                Создайте событие и при необходимости привяжите его к существующей задаче CRM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#345064] hover:text-[#15324B] hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
              Название события <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              disabled={isReadOnly}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Согласование программы выезда на ОПО"
              className="w-full h-9 px-3 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
            />
          </div>

          {/* Date, Time, Event Type */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
                Дата <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={date}
                disabled={isReadOnly}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
                Время
              </label>
              <div className="relative">
                <Clock className="w-3.5 h-3.5 text-[#345064]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="time"
                  value={time}
                  disabled={isReadOnly}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
                Тип события
              </label>
              <select
                value={eventType}
                disabled={isReadOnly}
                onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
              >
                {(Object.keys(CALENDAR_EVENT_TYPE_LABELS) as CalendarEventType[]).map((key) => (
                  <option key={key} value={key}>
                    {CALENDAR_EVENT_TYPE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Link to Existing Task */}
          <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-950/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />
                <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                  Связь с задачей из списка
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#345064] dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showCompletedTasks}
                  onChange={(e) => setShowCompletedTasks(e.target.checked)}
                  className="rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1]"
                />
                Показывать завершённые задачи
              </label>
            </div>

            {selectedTask ? (
              <div className="rounded-lg border border-[#0358A1]/40 dark:border-sky-500/40 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                      {selectedTask.title}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300">
                      {TASK_STATUS_META[selectedTask.status]?.label || selectedTask.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#345064] dark:text-slate-400">
                    {orgById.get(selectedTask.organizationId) && (
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="w-3 h-3 opacity-70" />
                        {orgById.get(selectedTask.organizationId)}
                      </span>
                    )}
                    {selectedTask.deadline && (
                      <span className="tabular-nums">
                        Дедлайн: {formatDeadlineShort(selectedTask.deadline)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTaskId(selectedTask.id);
                      setIsNewTaskOpen(true);
                    }}
                    className="h-7 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-[11px] font-medium text-[#0358A1] dark:text-sky-300 hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Открыть
                  </button>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleUnlinkTask}
                      className="h-7 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 text-[11px] font-medium text-[#345064] hover:text-rose-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" />
                      Отвязать
                    </button>
                  )}
                </div>
              </div>
            ) : taskId ? (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 flex items-center justify-between text-xs text-amber-800 dark:text-amber-300">
                <span>Привязанная задача (ID: {taskId}) не найдена в текущем списке.</span>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => setTaskId('')}
                    className="underline font-medium cursor-pointer"
                  >
                    Очистить связь
                  </button>
                )}
              </div>
            ) : (
              <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
                Выберите задачу ниже, чтобы связать событие с карточкой задачи (необязательно).
              </p>
            )}

            {/* Task Search & Select List */}
            {!isReadOnly && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#345064]/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Поиск задачи по названию или организации..."
                    className="w-full h-8 pl-8 pr-3 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
                  />
                </div>

                <div
                  role="listbox"
                  aria-label="Список существующих задач"
                  className="max-h-44 overflow-y-auto rounded-lg border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-[#DFE6ED]/70 dark:divide-slate-800"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={!taskId}
                    onClick={handleUnlinkTask}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      !taskId
                        ? 'bg-[#E8EFF3]/70 dark:bg-slate-800 font-semibold text-[#0358A1] dark:text-sky-300'
                        : 'text-[#345064] dark:text-slate-400 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span>Без привязки к задаче</span>
                    {!taskId && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>

                  {filteredTasks.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[#345064]/80 dark:text-slate-500">
                      Подходящих задач не найдено
                    </div>
                  ) : (
                    filteredTasks.map((t) => {
                      const isPicked = taskId === t.id;
                      const orgLabel = orgById.get(t.organizationId);
                      const statusMeta = TASK_STATUS_META[t.status];
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="option"
                          aria-selected={isPicked}
                          onClick={() => handleSelectTask(t.id)}
                          className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isPicked
                              ? 'bg-[#E8EFF3]/90 dark:bg-slate-800 text-[#15324B] dark:text-slate-100'
                              : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/50 text-[#15324B] dark:text-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">{t.title}</div>
                            <div className="text-[11px] text-[#345064] dark:text-slate-400 flex items-center gap-2 truncate">
                              {orgLabel && <span className="truncate">{orgLabel}</span>}
                              {t.deadline && (
                                <span className="shrink-0 tabular-nums">
                                  до {formatDeadlineShort(t.deadline)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300 font-medium">
                              {statusMeta?.label || t.status}
                            </span>
                            {isPicked && (
                              <Check className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-300" />
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Organization (optional) */}
          <div>
            <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
              Организация (необязательно)
            </label>
            <select
              value={organizationId}
              disabled={isReadOnly}
              onChange={(e) => setOrganizationId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
            >
              <option value="">Не выбрана</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.shortName || org.name} (ИНН {org.inn})
                </option>
              ))}
            </select>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#15324B] dark:text-slate-200 mb-1.5">
              Комментарий / детали
            </label>
            <textarea
              rows={3}
              value={description}
              disabled={isReadOnly}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Дополнительная информация по событию, повестка или место проведения..."
              className="w-full p-2.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-[#15324B] dark:text-slate-100 resize-y focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#DFE6ED] dark:border-slate-800">
            <div>
              {eventToEdit && !isReadOnly && (
                <PearlButton
                  type="button"
                  variant="danger"
                  size="sm"
                  icon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={handleDelete}
                >
                  Удалить
                </PearlButton>
              )}
            </div>

            <div className="flex items-center gap-2">
              <PearlButton type="button" variant="secondary" size="sm" onClick={onClose}>
                {isReadOnly ? 'Закрыть' : 'Отмена'}
              </PearlButton>
              {!isReadOnly && (
                <PearlButton type="submit" variant="primary" size="sm">
                  {eventToEdit ? 'Сохранить изменения' : 'Создать событие'}
                </PearlButton>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
