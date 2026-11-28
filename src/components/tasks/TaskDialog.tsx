import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Task,
  TaskType,
  TaskPriority,
  TaskStatus,
  ExpertiseLifecycleStatus,
  TaskChecklistItem,
} from '../../types';
import { TASK_TYPE_LABELS, DEFAULT_CHECKLIST_TEMPLATES, EXPERTISE_LIFECYCLE_LABELS } from '../../lib/checklist-templates';
import { TASK_TEMPLATES, findTaskTemplateByTitle } from '../../lib/task-templates';
import { generateNextNumber } from '../../lib/storage';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import {
  CheckSquare,
  X,
  Building2,
  User,
  Calendar,
  AlertCircle,
  FileCheck2,
  Plus,
  Trash2,
  Printer,
  Upload,
  MessageSquare,
  History,
  Send,
  Sparkles,
  ChevronRight,
  Shield,
  Award,
} from 'lucide-react';
import { getTaskComments, addTaskComment } from '../../lib/storage';

interface TaskDialogProps {
  isOpen: boolean;
  onClose: () => void;
  taskIdToEdit?: string | null;
}

type ActiveTab = 'main' | 'checklist' | 'lifecycle' | 'comments';

export const TaskDialog: React.FC<TaskDialogProps> = ({
  isOpen,
  onClose,
  taskIdToEdit,
}) => {
  const {
    tasks,
    organizations,
    users,
    hazardObjects,
    currentUser,
    createOrUpdateTask,
    deleteTask,
    toggleChecklist,
  } = useApp();

  const [activeTab, setActiveTab] = useState<ActiveTab>('main');

  // Task Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('expertiza_pb');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('new');
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [tags, setTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');

  // Шаблон задачи: автозаполнение названия, описания и типа задачи
  const [templateId, setTemplateId] = useState('');
  const [descAutoFilled, setDescAutoFilled] = useState(false);

  // OPO link
  const [selectedOpoId, setSelectedOpoId] = useState<string>('');
  const [manualOpoText, setManualOpoText] = useState('');

  // Expertise Lifecycle State
  const [expertiseStatus, setExpertiseStatus] = useState<ExpertiseLifecycleStatus>('planned');
  const [expertiseNumber, setExpertiseNumber] = useState('');
  const [plannedVisitDate, setPlannedVisitDate] = useState('');
  const [registryNumber, setRegistryNumber] = useState('');
  const [registryDate, setRegistryDate] = useState('');
  const [fileName, setFileName] = useState('');

  // Checklist
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);
  const [newStepText, setNewStepText] = useState('');

  // Comments
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState('');

  const [error, setError] = useState('');

  const isReadOnly = currentUser.role === 'viewer';
  const isExpertise = TASK_TYPE_LABELS[taskType]?.isExpertise;

  const existingTask = taskIdToEdit ? tasks.find((t) => t.id === taskIdToEdit) : null;

  useEffect(() => {
    if (existingTask) {
      setTitle(existingTask.title);
      setDescription(existingTask.description || '');
      setOrganizationId(existingTask.organizationId);
      setTaskType(existingTask.taskType);
      setPriority(existingTask.priority);
      setStatus(existingTask.status);
      setAssigneeId(existingTask.assigneeId || currentUser.id);
      setDeadline(
        existingTask.deadline
          ? new Date(existingTask.deadline).toISOString().split('T')[0]
          : ''
      );
      setTags(existingTask.tags || []);
      setExpertiseStatus(existingTask.expertiseStatus || 'planned');
      setExpertiseNumber(existingTask.expertiseNumber || '');
      setPlannedVisitDate(existingTask.plannedVisitDate || '');
      setRegistryNumber(existingTask.registryNumber || '');
      setRegistryDate(existingTask.registryDate || '');
      setFileName(existingTask.fileName || '');
      setChecklist(existingTask.checklist || []);

      const primaryOpo = existingTask.opoLinks?.[0];
      if (primaryOpo) {
        setSelectedOpoId(primaryOpo.opoId || '');
        setManualOpoText(primaryOpo.manualText || '');
      } else {
        setSelectedOpoId('');
        setManualOpoText('');
      }

      setComments(getTaskComments(existingTask.id));
    } else {
      // New Task defaults
      setTitle('');
      setDescription('');
      setTemplateId('');
      setDescAutoFilled(false);
      const defaultOrgId = organizations[0]?.id || '';
      setOrganizationId(defaultOrgId);
      setTaskType('expertiza_pb');
      setPriority('medium');
      setStatus('new');
      setAssigneeId(currentUser.id);
      setDeadline(
        new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
      setTags(['ЭПБ']);
      setExpertiseStatus('planned');
      setExpertiseNumber('');
      setPlannedVisitDate('');
      setRegistryNumber('');
      setRegistryDate('');
      setFileName('');
      setSelectedOpoId('');
      setManualOpoText('');

      // Load initial template checklist
      const templateSteps = DEFAULT_CHECKLIST_TEMPLATES['expertiza_pb'] || [];
      setChecklist(
        templateSteps.map((text, idx) => ({
          id: `cl-${Date.now()}-${idx}`,
          taskId: '',
          text,
          isChecked: false,
          sortOrder: idx + 1,
        }))
      );
      setComments([]);
    }
    setError('');
    setActiveTab('main');
  }, [taskIdToEdit, isOpen, existingTask]);

  if (!isOpen) return null;

  // Handle task type change and auto-populate checklist
  const handleTaskTypeChange = (newType: TaskType) => {
    setTaskType(newType);
    if (!existingTask) {
      const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[newType] || [];
      setChecklist(
        templateSteps.map((text, idx) => ({
          id: `cl-${Date.now()}-${idx}`,
          taskId: '',
          text,
          isChecked: false,
          sortOrder: idx + 1,
        }))
      );
    }
  };

  // Автозаполнение описания по введённому названию (шаблоны типовых задач)
  const handleTitleChange = (value: string) => {
    setTitle(value);
    if (existingTask) return;
    const tpl = findTaskTemplateByTitle(value);
    // не затираем описание, введённое вручную
    if (tpl && (description === '' || descAutoFilled)) {
      setDescription(tpl.description);
      setDescAutoFilled(true);
    }
  };

  // Выбор шаблона задачи: название + описание + тип задачи (и чек-лист по типу)
  const handleTemplateSelect = (value: string) => {
    setTemplateId(value);
    if (!value) return;
    const tpl = TASK_TEMPLATES.find((t) => t.id === value);
    if (!tpl) return;
    setTitle(tpl.title);
    setDescription(tpl.description);
    setDescAutoFilled(true);
    if (!existingTask) {
      handleTaskTypeChange(tpl.taskType);
    }
  };

  // Generate next numbering
  const handleAutoNumber = () => {
    const prefixMap: Record<string, string> = {
      expertiza_pb: 'ЭПБ',
      pmla: 'ПМЛА',
      audit_pb: 'АУДИТ',
      declaration_pb: 'ДЕКЛ',
    };
    const prefix = prefixMap[taskType] || 'ЭПБ';
    const nextNum = generateNextNumber(prefix);
    setExpertiseNumber(nextNum);
  };

  const handleAddChecklistStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStepText.trim()) return;
    const newItem: TaskChecklistItem = {
      id: `cl-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      taskId: existingTask?.id || '',
      text: newStepText.trim(),
      isChecked: false,
      sortOrder: checklist.length + 1,
    };
    setChecklist([...checklist, newItem]);
    setNewStepText('');
  };

  const handleToggleChecklistLocal = (id: string) => {
    if (existingTask) {
      toggleChecklist(existingTask.id, id);
    }
    setChecklist(
      checklist.map((item) =>
        item.id === id ? { ...item, isChecked: !item.isChecked } : item
      )
    );
  };

  const handleDeleteChecklistStep = (id: string) => {
    setChecklist(checklist.filter((item) => item.id !== id));
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !existingTask) return;
    const comm = addTaskComment(existingTask.id, commentText.trim());
    setComments([...comments, comm]);
    setCommentText('');
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && newTagInput.trim()) {
      e.preventDefault();
      if (!tags.includes(newTagInput.trim())) {
        setTags([...tags, newTagInput.trim()]);
      }
      setNewTagInput('');
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Укажите название задачи');
      setActiveTab('main');
      return;
    }
    if (!organizationId) {
      setError('Выберите организацию (клиента)');
      setActiveTab('main');
      return;
    }

    const opoItem = hazardObjects.find((o) => o.id === selectedOpoId);
    const opoLinks = selectedOpoId || manualOpoText ? [{
      id: `lnk-${Date.now()}`,
      taskId: existingTask?.id || '',
      opoId: selectedOpoId || undefined,
      opoName: opoItem?.name || manualOpoText || undefined,
      isManual: !selectedOpoId && !!manualOpoText,
      manualText: manualOpoText || undefined,
    }] : [];

    createOrUpdateTask({
      id: existingTask?.id,
      title: title.trim(),
      description: description.trim(),
      organizationId,
      taskType,
      priority,
      status,
      assigneeId,
      assigneeIds: [assigneeId],
      headExecutorId: assigneeId,
      authorId: existingTask?.authorId || currentUser.id,
      deadline: deadline ? new Date(deadline).toISOString() : new Date().toISOString(),
      tags,
      expertiseStatus,
      expertiseNumber: expertiseNumber.trim() || undefined,
      plannedVisitDate: plannedVisitDate || undefined,
      registryNumber: registryNumber.trim() || undefined,
      registryDate: registryDate || undefined,
      fileName: fileName.trim() || undefined,
      checklist,
      opoLinks,
    });

    onClose();
  };

  const currentOrg = organizations.find((o) => o.id === organizationId);
  const clientOpos = hazardObjects.filter((o) => o.organizationId === organizationId);
  const completedSteps = checklist.filter((c) => c.isChecked).length;
  const progressPercent = checklist.length > 0 ? Math.round((completedSteps / checklist.length) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Modal Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400 shrink-0">
              <CheckSquare className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {existingTask ? 'Редактирование задачи' : 'Создание задачи / ЭПБ'}
                </h2>
                {expertiseNumber && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold">
                    {expertiseNumber}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {TASK_TYPE_LABELS[taskType]?.label} • Чек-лист: {completedSteps}/{checklist.length} ({progressPercent}%)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {existingTask && (
              <button
                type="button"
                onClick={() => exportTaskPassportPDF(existingTask, currentOrg)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
                title="Печать карточки задачи"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Карточка</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            onClick={() => setActiveTab('main')}
            className={`py-3 px-3.5 border-b-2 text-sm font-semibold transition-colors ${
              activeTab === 'main'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            Параметры и ОПО
          </button>

          <button
            onClick={() => setActiveTab('checklist')}
            className={`py-3 px-3.5 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              activeTab === 'checklist'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <span>Чек-лист этапов</span>
            <span className="text-xs px-1.5 py-0.2 bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 rounded-full font-bold">
              {completedSteps}/{checklist.length}
            </span>
          </button>

          {isExpertise && (
            <button
              onClick={() => setActiveTab('lifecycle')}
              className={`py-3 px-3.5 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === 'lifecycle'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>Жизненный цикл ЭПБ</span>
              <span className="text-xs px-1.5 py-0.2 bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 rounded-full font-bold">
                4 шага
              </span>
            </button>
          )}

          {existingTask && (
            <button
              onClick={() => setActiveTab('comments')}
              className={`py-3 px-3.5 border-b-2 text-sm font-semibold transition-colors flex items-center gap-1.5 ${
                activeTab === 'comments'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>Обсуждение</span>
              <span className="text-xs px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 rounded-full font-bold">
                {comments.length}
              </span>
            </button>
          )}
        </div>

        {/* Content Container */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30">
          
          {error && (
            <div className="mb-4 flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB 1: MAIN PARAMETERS */}
          {activeTab === 'main' && (
            <div className="space-y-4">
              
              {!existingTask && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Шаблон задачи (автозаполнение названия и описания)
                  </label>
                  <select
                    value={templateId}
                    disabled={isReadOnly}
                    onChange={(e) => handleTemplateSelect(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">— Ввести название вручную —</option>
                    {TASK_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Выберите типовую задачу — название, описание и тип задачи заполнятся автоматически.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Название задачи *
                </label>
                <input
                  type="text"
                  required
                  disabled={isReadOnly}
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Провести ЭПБ сосуда, работающего под давлением Р-101"
                  list="task-template-titles"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                />
                {!existingTask && (
                  <datalist id="task-template-titles">
                    {TASK_TEMPLATES.map((t) => (
                      <option key={t.id} value={t.title} />
                    ))}
                  </datalist>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Организация (Заказчик) *
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={organizationId}
                    onChange={(e) => {
                      setOrganizationId(e.target.value);
                      setSelectedOpoId('');
                    }}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name} (ИНН: {org.inn})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Тип задачи / Экспертизы
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={taskType}
                    onChange={(e) => handleTaskTypeChange(e.target.value as TaskType)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {Object.entries(TASK_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label} {v.isExpertise ? '★' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* OPO Link Section */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-blue-500" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Привязка к ОПО предприятия
                    </span>
                  </div>
                  {clientOpos.length === 0 && (
                    <span className="text-xs text-amber-600 dark:text-amber-400">
                      У выбранного клиента нет зарегистрированных ОПО
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Выбрать из реестра ОПО клиента
                    </label>
                    <select
                      disabled={isReadOnly || clientOpos.length === 0}
                      value={selectedOpoId}
                      onChange={(e) => setSelectedOpoId(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Без привязки к конкретному ОПО --</option>
                      {clientOpos.map((opo) => (
                        <option key={opo.id} value={opo.id}>
                          [{opo.hazardClass} кл.] {opo.name} ({opo.regNumber || 'б/н'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Либо указать наименование/номер вручную
                    </label>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={manualOpoText}
                      onChange={(e) => setManualOpoText(e.target.value)}
                      placeholder="Резервуарный парк №2, поз. Е-12"
                      className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Assignee, Deadline & Status Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Ответственный эксперт
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Дедлайн исполнения
                  </label>
                  <input
                    type="date"
                    disabled={isReadOnly}
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                    Приоритет
                  </label>
                  <select
                    disabled={isReadOnly}
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="high">🔴 Высокий (Срочно)</option>
                    <option value="medium">🟡 Средний</option>
                    <option value="low">🟢 Низкий</option>
                  </select>
                </div>
              </div>

              {/* Status */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Общий статус задачи
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                  {[
                    { id: 'new', label: 'Новая', color: 'border-slate-300 text-slate-700' },
                    { id: 'in_progress', label: 'В работе', color: 'border-blue-500 text-blue-700 bg-blue-50' },
                    { id: 'waiting', label: 'Ожидание', color: 'border-violet-500 text-violet-700 bg-violet-50' },
                    { id: 'review', label: 'На проверке', color: 'border-amber-500 text-amber-700 bg-amber-50' },
                    { id: 'done', label: 'Завершена', color: 'border-emerald-500 text-emerald-700 bg-emerald-50' },
                    { id: 'cancelled', label: 'Отменена', color: 'border-rose-300 text-rose-700' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setStatus(s.id as TaskStatus)}
                      className={`py-2 px-2 text-xs font-bold rounded-xl border text-center transition-all ${
                        status === s.id
                          ? 'ring-2 ring-blue-600 ring-offset-1 font-black bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Техническое задание / Описание задачи
                </label>
                <textarea
                  rows={3}
                  disabled={isReadOnly}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setDescAutoFilled(false);
                  }}
                  placeholder="Цели экспертизы, состав обследования, номера дефектоскопического оборудования..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                  Теги и метки
                </label>
                <div className="flex flex-wrap items-center gap-1.5 p-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl min-h-[42px]">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 text-xs px-2 py-0.5 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 rounded-lg font-medium"
                    >
                      <span>#{tag}</span>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTag(tag)}
                          className="hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {!isReadOnly && (
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder="+ Добавить тег (Enter)"
                      className="text-xs bg-transparent border-none focus:outline-none px-2 py-1 flex-1 min-w-[120px]"
                    />
                  )}
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: CHECKLIST */}
          {activeTab === 'checklist' && (
            <div className="space-y-4">
              
              {/* Progress bar */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Прогресс выполнения этапов
                  </span>
                  <span className="font-bold text-blue-600">
                    {completedSteps} из {checklist.length} ({progressPercent}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Add Custom Step */}
              {!isReadOnly && (
                <form onSubmit={handleAddChecklistStep} className="flex gap-2">
                  <input
                    type="text"
                    value={newStepText}
                    onChange={(e) => setNewStepText(e.target.value)}
                    placeholder="Добавить новый пункт чек-листа..."
                    className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Добавить</span>
                  </button>
                </form>
              )}

              {/* Steps List */}
              <div className="space-y-2">
                {checklist.map((step, idx) => (
                  <div
                    key={step.id}
                    className={`p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                      step.isChecked
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <label className="flex items-start gap-3 flex-1 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        disabled={isReadOnly}
                        checked={step.isChecked}
                        onChange={() => handleToggleChecklistLocal(step.id)}
                        className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
                      />
                      <div>
                        <div className={`text-sm font-medium ${step.isChecked ? 'line-through text-slate-400 dark:text-slate-500' : 'text-slate-900 dark:text-slate-100'}`}>
                          {step.text}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Этап #{idx + 1}
                        </div>
                      </div>
                    </label>

                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => handleDeleteChecklistStep(step.id)}
                        className="text-slate-400 hover:text-rose-500 p-1 rounded-lg transition-colors"
                        title="Удалить пункт"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

            </div>
          )}

          {/* TAB 3: LIFECYCLE (4 STAGES OF INDUSTRIAL SAFETY EXPERTISE) */}
          {activeTab === 'lifecycle' && isExpertise && (
            <div className="space-y-6">
              
              {/* Visual 4-Step Pipeline Header */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                {(['planned', 'drafting', 'completed', 'registered'] as ExpertiseLifecycleStatus[]).map(
                  (stageKey, index) => {
                    const info = EXPERTISE_LIFECYCLE_LABELS[stageKey];
                    const isCurrent = expertiseStatus === stageKey;
                    return (
                      <button
                        key={stageKey}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => setExpertiseStatus(stageKey)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          isCurrent
                            ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-400 ring-offset-2'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-[10px] uppercase font-bold tracking-wider opacity-80">
                          Этап {index + 1}
                        </div>
                        <div className="text-xs font-bold mt-0.5">{info.shortLabel}</div>
                      </button>
                    );
                  }
                )}
              </div>

              {/* Stage Specific Fields Card */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4 shadow-xs">
                
                {/* 1. Planned */}
                {expertiseStatus === 'planned' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-sm">
                      <Calendar className="w-4 h-4" />
                      <span>Этап 1: Запланирован выезд эксперта на ОПО</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Укажите планируемую дату выезда экспертной группы для проведения визуально-измерительного и неразрушающего контроля.
                    </p>
                    <div className="max-w-xs">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                        Планируемая дата выезда
                      </label>
                      <input
                        type="date"
                        disabled={isReadOnly}
                        value={plannedVisitDate}
                        onChange={(e) => setPlannedVisitDate(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {/* 2. Drafting with Nomenclature Auto-Numbering */}
                {expertiseStatus === 'drafting' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-bold text-sm">
                      <FileCheck2 className="w-4 h-4" />
                      <span>Этап 2: На оформлении (Присвоение номенклатурного номера)</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Эксперт оформляет заключение экспертизы. Присвойте официальный внутренний номер из счётчика номенклатуры.
                    </p>
                    <div className="flex items-end gap-3 max-w-md">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                          Номер заключения экспертизы
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={expertiseNumber}
                          onChange={(e) => setExpertiseNumber(e.target.value)}
                          placeholder="ЭПБ-2026-05"
                          className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={handleAutoNumber}
                          className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0"
                          title="Автоматически взять следующий номер из счётчика"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Авто-номер</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. Completed (Attach File) */}
                {expertiseStatus === 'completed' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
                      <Upload className="w-4 h-4" />
                      <span>Этап 3: Экспертиза оформлена (Прикрепление файла Word/PDF)</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Заключение составлено, подписано ЭЦП эксперта и готово к подаче в Ростехнадзор.
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                        Имя прикрепленного файла заключения
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={fileName}
                        onChange={(e) => setFileName(e.target.value)}
                        placeholder="Заключение_ЭПБ_2026_03_ДКВР.pdf"
                        className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {/* 4. Registered in Rostekhnadzor */}
                {expertiseStatus === 'registered' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                      <Award className="w-4 h-4" />
                      <span>Этап 4: Внесена в реестр Ростехнадзора</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Заполните официальную карточку уведомления о внесении заключения в реестр РТН.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                          Регистрационный номер РТН *
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={registryNumber}
                          onChange={(e) => setRegistryNumber(e.target.value)}
                          placeholder="77-ТУ-04918-2026"
                          className="w-full px-3.5 py-2 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase mb-1">
                          Дата внесения в реестр
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={registryDate}
                          onChange={(e) => setRegistryDate(e.target.value)}
                          className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

              </div>
            </div>
          )}

          {/* TAB 4: COMMENTS & DISCUSSION */}
          {activeTab === 'comments' && existingTask && (
            <div className="space-y-4">
              
              {/* Comment Input */}
              {!isReadOnly && (
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Оставить комментарий или замечание эксперта..."
                    className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm font-semibold transition-colors flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    <span>Отправить</span>
                  </button>
                </form>
              )}

              {/* Comments Stream */}
              {comments.length === 0 ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 text-sm">
                  Комментариев по задаче пока нет
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map((comm) => (
                    <div
                      key={comm.id}
                      className="p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {comm.authorName}
                        </span>
                        <span className="text-slate-400">
                          {new Date(comm.createdAt).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {comm.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Modal Bottom Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
          <div>
            {existingTask && !isReadOnly && (
              <button
                type="button"
                onClick={() => {
                  deleteTask(existingTask.id);
                  onClose();
                }}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 p-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                Удалить задачу
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              Отмена
            </button>
            {!isReadOnly && (
              <button
                type="button"
                onClick={handleSubmit}
                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-sm transition-colors cursor-pointer"
              >
                {existingTask ? 'Сохранить изменения' : 'Создать задачу'}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
