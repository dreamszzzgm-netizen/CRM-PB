import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Project, TaskType } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import { addDaysToDateKey, todayDateKey } from '../../lib/project-management';
import { PearlButton } from '@/components/ui/pearl-button';
import { FolderKanban, Save, X } from 'lucide-react';

interface ProjectFormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  project?: Project | null;
}

const inputClass =
  'w-full px-3 py-2 text-[13px] rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/20 focus:border-[#0358A1]';

const labelClass =
  'block text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400 mb-1.5';

export const ProjectFormDialog: React.FC<ProjectFormDialogProps> = ({
  isOpen,
  onClose,
  project,
}) => {
  const {
    organizations,
    hazardObjects,
    users,
    currentUser,
    createProject,
    updateProject,
    openProjectDetail,
  } = useApp();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [hazardObjectId, setHazardObjectId] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('expertiza_pb');
  const [managerId, setManagerId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [startDate, setStartDate] = useState(todayDateKey());
  const [plannedEndDate, setPlannedEndDate] = useState(addDaysToDateKey(todayDateKey(), 14));
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const creationKeyRef = useRef('');

  const isEdit = Boolean(project);
  const isReadOnly = currentUser.role === 'viewer';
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

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    setIsSaving(false);
    if (project) {
      setName(project.name);
      setDescription(project.description || '');
      setOrganizationId(project.organizationId);
      setHazardObjectId(project.hazardObjectId || '');
      setTaskType(project.taskType || 'expertiza_pb');
      setManagerId(project.managerId);
      setAssigneeIds(project.assigneeIds || []);
      setStartDate(project.startDate);
      setPlannedEndDate(project.plannedEndDate);
      return;
    }

    const defaultOrg = activeOrganizations[0];
    const defaultManager =
      currentUser.role !== 'viewer' ? currentUser.id : availableUsers[0]?.id || '';
    setName('');
    setDescription('');
    setOrganizationId(defaultOrg?.id || '');
    setHazardObjectId('');
    setTaskType('expertiza_pb');
    setManagerId(defaultManager);
    setAssigneeIds(defaultManager ? [defaultManager] : []);
    setStartDate(todayDateKey());
    setPlannedEndDate(addDaysToDateKey(todayDateKey(), 14));
    creationKeyRef.current = `project-form-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }, [isOpen, project?.id]);

  useEffect(() => {
    if (!organizationId) {
      setHazardObjectId('');
      return;
    }
    if (hazardObjectId && !orgOpos.some((opo) => opo.id === hazardObjectId)) {
      setHazardObjectId('');
    }
  }, [organizationId, orgOpos, hazardObjectId]);

  if (!isOpen) return null;

  const toggleAssignee = (userId: string) => {
    setAssigneeIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (!isEdit && value && (!plannedEndDate || plannedEndDate < value)) {
      setPlannedEndDate(addDaysToDateKey(value, 14));
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isReadOnly || isSaving) return;

    if (!name.trim()) {
      setError('Укажите наименование проекта');
      return;
    }
    if (!organizationId) {
      setError('Выберите организацию-заказчика');
      return;
    }
    if (!managerId) {
      setError('Назначьте руководителя проекта');
      return;
    }
    if (!startDate || !plannedEndDate) {
      setError('Укажите плановые даты начала и завершения');
      return;
    }
    if (plannedEndDate < startDate) {
      setError('Дата завершения не может быть раньше даты начала');
      return;
    }

    setIsSaving(true);
    try {
      if (project) {
        updateProject(project.id, {
          name: name.trim(),
          description: description.trim(),
          organizationId,
          hazardObjectId: hazardObjectId || undefined,
          taskType,
          managerId,
          assigneeIds: Array.from(new Set([managerId, ...assigneeIds])),
          startDate,
          plannedEndDate,
        });
      } else {
        const result = createProject({
          mode: 'manual',
          name: name.trim(),
          description: description.trim(),
          organizationId,
          hazardObjectId: hazardObjectId || undefined,
          taskType,
          managerId,
          assigneeIds: Array.from(new Set([managerId, ...assigneeIds])),
          startDate,
          plannedEndDate,
          creationKey: creationKeyRef.current,
        });
        if (result.created) openProjectDetail(result.project.id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить проект');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-none sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DFE6ED] dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 flex items-center justify-center shrink-0">
              <FolderKanban className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[#15324B] dark:text-slate-100">
                {isEdit ? 'Редактирование проекта' : 'Новый проект'}
              </h2>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-0.5">
                {isEdit
                  ? 'Изменения параметров фиксируются в истории проекта'
                  : 'Карточка проекта создаётся вручную, задачи можно добавить позже'}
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4">
              <div>
                <label className={labelClass}>Номер проекта</label>
                <div className="h-[38px] px-3 flex items-center rounded-lg border border-dashed border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800/60 font-mono text-xs text-[#0358A1] dark:text-sky-400">
                  {project?.number || 'Автоматически'}
                </div>
              </div>
              <div>
                <label className={labelClass} htmlFor="project-name">
                  Наименование *
                </label>
                <input
                  id="project-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={inputClass}
                  placeholder="Например: Комплекс ЭПБ и ПМЛА для котельной"
                  autoFocus
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} htmlFor="project-org">
                  Организация-заказчик *
                </label>
                <select
                  id="project-org"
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
                <label className={labelClass} htmlFor="project-opo">
                  ОПО
                </label>
                <select
                  id="project-opo"
                  value={hazardObjectId}
                  onChange={(event) => setHazardObjectId(event.target.value)}
                  className={inputClass}
                  disabled={!organizationId}
                >
                  <option value="">Без привязки к ОПО</option>
                  {orgOpos.map((opo) => (
                    <option key={opo.id} value={opo.id}>
                      {opo.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} htmlFor="project-task-type">
                  Тип задачи
                </label>
                <select
                  id="project-task-type"
                  value={taskType}
                  onChange={(event) => setTaskType(event.target.value as TaskType)}
                  className={inputClass}
                >
                  {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((type) => (
                    <option key={type} value={type}>
                      {TASK_TYPE_LABELS[type].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass} htmlFor="project-manager">
                  Руководитель *
                </label>
                <select
                  id="project-manager"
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass} htmlFor="project-start">
                  Дата начала *
                </label>
                <input
                  id="project-start"
                  type="date"
                  value={startDate}
                  onChange={(event) => handleStartDateChange(event.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="project-end">
                  Плановая дата завершения *
                </label>
                <input
                  id="project-end"
                  type="date"
                  value={plannedEndDate}
                  min={startDate}
                  onChange={(event) => setPlannedEndDate(event.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Исполнители</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-[#DFE6ED] dark:border-slate-700 p-3 max-h-40 overflow-y-auto">
                {availableUsers.map((user) => (
                  <label
                    key={user.id}
                    className="flex items-center gap-2 text-[12px] text-[#15324B] dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={assigneeIds.includes(user.id)}
                      onChange={() => toggleAssignee(user.id)}
                      className="accent-[#0358A1]"
                    />
                    <span className="truncate">{user.fullName}</span>
                    <span className="text-[10px] text-[#345064] dark:text-slate-500 ml-auto">
                      {user.role === 'admin' ? 'админ' : 'эксперт'}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="project-description">
                Описание
              </label>
              <textarea
                id="project-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                className={`${inputClass} resize-y`}
                placeholder="Дополнительные сведения, объем работ, особые условия..."
              />
            </div>

            {error && (
              <div className="text-[12px] text-[#BA2138] dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3 py-2">
                {error}
              </div>
            )}
          </div>

          <div className="px-5 sm:px-6 py-4 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-900/60 flex items-center justify-between gap-3">
            <PearlButton type="button" variant="secondary" size="md" onClick={onClose}>
              Отмена
            </PearlButton>
            {!isReadOnly && (
              <PearlButton
                type="submit"
                variant="primary"
                size="md"
                disabled={isSaving}
                icon={<Save className="w-4 h-4" />}
              >
                {isSaving ? 'Сохранение…' : isEdit ? 'Сохранить' : 'Создать проект'}
              </PearlButton>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
