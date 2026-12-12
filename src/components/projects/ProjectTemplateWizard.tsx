import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { TaskType } from '../../types';
import { PREDEFINED_PROJECT_TEMPLATES } from '../../lib/project-templates';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  addDaysToDateKey,
  buildProjectTaskPlan,
  calculateProjectPlannedEndDate,
  formatProjectDate,
  todayDateKey,
  type ProjectTaskPlanOverride,
} from '../../lib/project-management';
import { PearlButton } from '@/components/ui/pearl-button';
import { ArrowRight, CalendarDays, Check, FolderKanban, Sparkles, X } from 'lucide-react';

interface ProjectTemplateWizardProps {
  isOpen: boolean;
  onClose: () => void;
}

const inputClass =
  'w-full px-3 py-2 text-[13px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 focus:border-[#0358A1]';

const labelClass =
  'block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400 mb-1.5';

export const ProjectTemplateWizard: React.FC<ProjectTemplateWizardProps> = ({
  isOpen,
  onClose,
}) => {
  const {
    organizations,
    hazardObjects,
    users,
    currentUser,
    createProject,
    openProjectDetail,
  } = useApp();

  const [templateId, setTemplateId] = useState(PREDEFINED_PROJECT_TEMPLATES[0]?.id || '');
  const [organizationId, setOrganizationId] = useState('');
  const [hazardObjectId, setHazardObjectId] = useState('');
  const [managerId, setManagerId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(todayDateKey());
  const [overrides, setOverrides] = useState<Record<number, ProjectTaskPlanOverride>>({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const creationKeyRef = useRef('');

  const template =
    PREDEFINED_PROJECT_TEMPLATES.find((item) => item.id === templateId) ||
    PREDEFINED_PROJECT_TEMPLATES[0];
  const activeOrganizations = useMemo(
    () => organizations.filter((organization) => !organization.archived),
    [organizations]
  );
  const availableUsers = useMemo(
    () => users.filter((user) => user.role !== 'viewer'),
    [users]
  );
  const orgOpos = useMemo(
    () => hazardObjects.filter((opo) => opo.organizationId === organizationId),
    [hazardObjects, organizationId]
  );

  const plan = useMemo(
    () =>
      template
        ? buildProjectTaskPlan({
            template,
            startDate,
            defaultAssigneeId: managerId,
            overrides,
          })
        : [],
    [template, startDate, managerId, overrides]
  );
  const includedIndexes = useMemo(
    () => new Set(plan.map((item) => item.templateIndex)),
    [plan]
  );
  const plannedEndDate = calculateProjectPlannedEndDate(plan);
  const durationDays = useMemo(() => {
    if (!template || !startDate) return 0;
    const maxDays = template.tasks.reduce(
      (max, task, index) =>
        includedIndexes.has(index) ? Math.max(max, task.daysToDeadline || 0) : max,
      0
    );
    return maxDays;
  }, [template, includedIndexes, startDate]);

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsSaving(false);
    const defaultOrg = activeOrganizations[0];
    const defaultManager =
      currentUser.role !== 'viewer' ? currentUser.id : availableUsers[0]?.id || '';
    setTemplateId(PREDEFINED_PROJECT_TEMPLATES[0]?.id || '');
    setOrganizationId(defaultOrg?.id || '');
    setHazardObjectId('');
    setManagerId(defaultManager);
    setAssigneeIds(defaultManager ? [defaultManager] : []);
    setStartDate(todayDateKey());
    setOverrides({});
    creationKeyRef.current = `project-template-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }, [isOpen]);

  useEffect(() => {
    if (!organizationId) {
      setHazardObjectId('');
      return;
    }
    if (hazardObjectId && !orgOpos.some((opo) => opo.id === hazardObjectId)) {
      setHazardObjectId('');
    }
  }, [organizationId, orgOpos, hazardObjectId]);

  if (!isOpen || !template) return null;

  const isReadOnly = currentUser.role === 'viewer';

  const updateOverride = (index: number, patch: ProjectTaskPlanOverride) => {
    setOverrides((prev) => ({ ...prev, [index]: { ...prev[index], ...patch } }));
  };

  const toggleTask = (index: number, mandatory: boolean) => {
    if (mandatory) return;
    const isExcluded = overrides[index]?.excluded === true;
    updateOverride(index, { excluded: !isExcluded });
  };

  const toggleAssignee = (userId: string) => {
    setAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const dependencyLabel = (index: number): string => {
    const task = template.tasks[index];
    const dependencies = Array.isArray(task.predecessorIndexes)
      ? task.predecessorIndexes
      : task.predecessorIndex !== undefined
      ? [task.predecessorIndex]
      : [];
    const labels = dependencies
      .filter((dependencyIndex) => includedIndexes.has(dependencyIndex))
      .map((dependencyIndex) => template.tasks[dependencyIndex]?.title)
      .filter(Boolean);
    return labels.length > 0 ? `После: ${labels.join(' · ')}` : 'Первый этап';
  };

  const handleSubmit = () => {
    if (isReadOnly || isSaving) return;
    if (!organizationId) {
      setError('Выберите организацию-заказчика');
      return;
    }
    if (!managerId) {
      setError('Назначьте руководителя проекта');
      return;
    }
    if (!startDate) {
      setError('Укажите дату начала проекта');
      return;
    }
    if (plan.length === 0) {
      setError('Оставьте хотя бы одну задачу в проекте');
      return;
    }

    setIsSaving(true);
    try {
      const result = createProject({
        mode: 'template',
        templateId: template.id,
        name: template.name,
        description: template.description,
        organizationId,
        hazardObjectId: hazardObjectId || undefined,
        managerId,
        assigneeIds: Array.from(new Set([managerId, ...assigneeIds])),
        startDate,
        overrides,
        creationKey: creationKeyRef.current,
      });
      if (result.created) openProjectDetail(result.project.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать проект');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-none sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#15324B] dark:text-slate-100">
                Создание проекта по шаблону
              </h2>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-0.5">
                Проверьте состав работ, сроки и ответственных до создания проекта
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {PREDEFINED_PROJECT_TEMPLATES.map((item) => {
                const selected = item.id === template.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTemplateId(item.id);
                      setOverrides({});
                    }}
                    className={`text-left p-4 rounded-xl border transition-all ${
                      selected
                        ? 'border-[#0358A1] bg-[#E8EFF3]/60 dark:bg-sky-950/30 ring-2 ring-[#0358A1]/15'
                        : 'border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#0358A1]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-semibold text-[13px] text-[#15324B] dark:text-slate-100">
                        {item.name}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-300 font-semibold shrink-0">
                        {item.tasks.length} задач
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-1.5 line-clamp-2">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/70 dark:bg-slate-900/50 p-4">
              <div>
                <label className={labelClass} htmlFor="wizard-org">
                  Организация *
                </label>
                <select
                  id="wizard-org"
                  value={organizationId}
                  onChange={(event) => setOrganizationId(event.target.value)}
                  className={inputClass}
                >
                  <option value="">Выберите организацию</option>
                  {activeOrganizations.map((organization) => (
                    <option key={organization.id} value={organization.id}>
                      {organization.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="wizard-opo">
                  ОПО
                </label>
                <select
                  id="wizard-opo"
                  value={hazardObjectId}
                  onChange={(event) => setHazardObjectId(event.target.value)}
                  className={inputClass}
                  disabled={!organizationId}
                >
                  <option value="">Без привязки</option>
                  {orgOpos.map((opo) => (
                    <option key={opo.id} value={opo.id}>
                      {opo.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="wizard-start">
                  Дата начала *
                </label>
                <input
                  id="wizard-start"
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="wizard-manager">
                  Руководитель *
                </label>
                <select
                  id="wizard-manager"
                  value={managerId}
                  onChange={(event) => setManagerId(event.target.value)}
                  className={inputClass}
                >
                  <option value="">Выберите руководителя</option>
                  {availableUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className={labelClass}>Исполнители проекта</label>
              <div className="flex flex-wrap gap-2">
                {availableUsers.map((user) => {
                  const selected = assigneeIds.includes(user.id);
                  return (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => toggleAssignee(user.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11.5px] transition-colors ${
                        selected
                          ? 'border-[#0358A1] bg-[#0358A1] text-white'
                          : 'border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#345064] dark:text-slate-300'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {user.fullName.split(' ')[0]} {user.fullName.split(' ')[1]?.[0] || ''}.
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#DFE6ED] dark:border-slate-700 overflow-hidden">
              <div className="px-4 py-3 bg-[#F5F7FA] dark:bg-slate-800/70 border-b border-[#DFE6ED] dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100">
                  Состав проекта
                </div>
                <div className="text-[11.5px] text-[#345064] dark:text-slate-400">
                  Задач: {plan.length} · Обязательных:{' '}
                  {plan.filter((item) => item.isMandatory).length} · Срок:{' '}
                  {formatProjectDate(plannedEndDate)} ({durationDays} дн.)
                </div>
              </div>
              <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
                {template.tasks.map((task, index) => {
                  const mandatory = task.isMandatory !== false;
                  const excluded = !mandatory && overrides[index]?.excluded === true;
                  const planItem = plan.find((item) => item.templateIndex === index);
                  const plannedDate =
                    overrides[index]?.deadline ||
                    addDaysToDateKey(startDate, Math.max(0, task.daysToDeadline || 0));
                  return (
                    <div
                      key={`${template.id}-${index}`}
                      className={`p-3.5 flex flex-col lg:flex-row lg:items-center gap-3 ${
                        excluded ? 'opacity-45 bg-slate-50/70 dark:bg-slate-900/40' : ''
                      }`}
                    >
                      <label className="flex items-start gap-2.5 min-w-0 lg:w-[42%] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!excluded}
                          disabled={mandatory}
                          onChange={() => toggleTask(index, mandatory)}
                          className="mt-0.5 accent-[#0358A1]"
                          aria-label={`Включить задачу ${task.title}`}
                        />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[12.5px] font-semibold text-[#15324B] dark:text-slate-100">
                              {index + 1}. {task.title}
                            </span>
                            {mandatory ? (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-[#BA2138] border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-900">
                                обязательно
                              </span>
                            ) : (
                              <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-[#345064] border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                                опционально
                              </span>
                            )}
                          </span>
                          <span className="block text-[10.5px] text-[#345064] dark:text-slate-400 mt-0.5">
                            {TASK_TYPE_LABELS[task.taskType as TaskType]?.label || task.taskType} ·{' '}
                            {dependencyLabel(index)}
                          </span>
                        </span>
                      </label>
                      <div className="grid grid-cols-2 gap-2 lg:flex-1">
                        <div>
                          <span className="block text-[9.5px] uppercase tracking-wider text-[#345064] dark:text-slate-500 mb-1">
                            Срок
                          </span>
                          <input
                            type="date"
                            value={plannedDate}
                            min={startDate}
                            disabled={excluded}
                            onChange={(event) =>
                              updateOverride(index, { deadline: event.target.value })
                            }
                            className="w-full h-8 px-2 text-[11.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <span className="block text-[9.5px] uppercase tracking-wider text-[#345064] dark:text-slate-500 mb-1">
                            Исполнитель
                          </span>
                          <select
                            value={planItem?.assigneeId || managerId}
                            disabled={excluded}
                            onChange={(event) =>
                              updateOverride(index, { assigneeId: event.target.value })
                            }
                            className="w-full h-8 px-2 text-[11.5px] rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100"
                          >
                            {availableUsers.map((user) => (
                              <option key={user.id} value={user.id}>
                                {user.fullName}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="text-[12px] text-[#BA2138] dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-4 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11.5px] text-[#345064] dark:text-slate-400 flex items-center gap-2">
            <CalendarDays className="w-3.5 h-3.5" />
            План: {formatProjectDate(startDate)} — {formatProjectDate(plannedEndDate)}
          </div>
          <div className="flex items-center gap-2">
            <PearlButton type="button" variant="secondary" size="md" onClick={onClose}>
              Отмена
            </PearlButton>
            {!isReadOnly && (
              <PearlButton
                type="button"
                variant="primary"
                size="md"
                onClick={handleSubmit}
                disabled={isSaving}
                icon={<FolderKanban className="w-4 h-4" />}
                trailingIcon={<ArrowRight className="w-4 h-4" />}
              >
                {isSaving ? 'Создание…' : `Создать проект (${plan.length} задач)`}
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
