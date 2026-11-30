import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { CalendarColorKey, TaskType, TaskTypeCalendarColors } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  CALENDAR_COLOR_OPTIONS,
  getCalendarColorOption,
  getDefaultTaskTypeColors,
} from '../../lib/calendar-colors';
import { PearlButton } from '../ui/pearl-button';
import { X, Palette, RotateCcw, Check } from 'lucide-react';

interface TaskTypeColorsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const TaskTypeColorsModal: React.FC<TaskTypeColorsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    calendarTaskColors,
    updateCalendarTaskColors,
    resetCalendarTaskColors,
    currentUser,
  } = useApp();

  const [draftColors, setDraftColors] = useState<TaskTypeCalendarColors>(calendarTaskColors);
  const isReadOnly = currentUser.role === 'viewer';

  useEffect(() => {
    if (isOpen) {
      setDraftColors(calendarTaskColors);
    }
  }, [isOpen, calendarTaskColors]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const taskTypes = Object.keys(TASK_TYPE_LABELS) as TaskType[];

  const handleSelectColor = (taskType: TaskType, colorKey: CalendarColorKey) => {
    if (isReadOnly) return;
    setDraftColors((prev) => ({ ...prev, [taskType]: colorKey }));
  };

  const handleReset = () => {
    if (isReadOnly) return;
    const defaults = resetCalendarTaskColors();
    setDraftColors(defaults);
  };

  const handleSave = () => {
    if (isReadOnly) return;
    updateCalendarTaskColors(draftColors);
    onClose();
  };

  const isDefault =
    JSON.stringify(draftColors) === JSON.stringify(getDefaultTaskTypeColors());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-colors-modal-title"
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300 flex items-center justify-center">
              <Palette className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="task-colors-modal-title"
                className="text-sm font-semibold text-[#15324B] dark:text-slate-100"
              >
                Цветовое кодирование типов задач
              </h2>
              <p className="text-[11.5px] text-[#345064] dark:text-slate-400">
                Настройте цвет для каждого типа задачи — он применяется к событиям в сетке календаря и повестке дня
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
        <div className="overflow-y-auto p-5 divide-y divide-[#DFE6ED] dark:divide-slate-800">
          {taskTypes.map((taskType) => {
            const meta = TASK_TYPE_LABELS[taskType];
            const selectedColorKey = draftColors[taskType] || 'blue';
            const selectedOption = getCalendarColorOption(selectedColorKey);

            return (
              <div
                key={taskType}
                className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span
                    className={`w-3 h-3 rounded-full shrink-0 ${selectedOption.dotClass}`}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#15324B] dark:text-slate-100 truncate">
                      {meta.label}
                    </div>
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[10.5px] font-medium px-2 py-0.5 rounded border ${selectedOption.chipClass}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${selectedOption.dotClass}`} />
                        Пример события · {selectedOption.label}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Color Swatches */}
                <div
                  role="radiogroup"
                  aria-label={`Цвет для «${meta.label}»`}
                  className="flex items-center gap-1.5 flex-wrap shrink-0"
                >
                  {CALENDAR_COLOR_OPTIONS.map((opt) => {
                    const isActive = selectedColorKey === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        disabled={isReadOnly}
                        title={opt.label}
                        onClick={() => handleSelectColor(taskType, opt.key)}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-transform cursor-pointer disabled:cursor-default ${
                          opt.dotClass
                        } ${
                          isActive
                            ? 'ring-2 ring-offset-2 ring-[#15324B] dark:ring-white dark:ring-offset-slate-900 scale-110'
                            : 'opacity-80 hover:opacity-100 hover:scale-105'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5 text-white stroke-[2.5]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/70 dark:bg-slate-800/50">
          <div>
            {!isReadOnly && (
              <PearlButton
                type="button"
                variant="secondary"
                size="sm"
                icon={<RotateCcw className="w-3.5 h-3.5" />}
                disabled={isDefault}
                onClick={handleReset}
              >
                По умолчанию
              </PearlButton>
            )}
          </div>

          <div className="flex items-center gap-2">
            <PearlButton type="button" variant="secondary" size="sm" onClick={onClose}>
              {isReadOnly ? 'Закрыть' : 'Отмена'}
            </PearlButton>
            {!isReadOnly && (
              <PearlButton type="button" variant="primary" size="sm" onClick={handleSave}>
                Применить цвета
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
