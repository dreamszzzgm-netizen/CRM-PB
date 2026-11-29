import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  TaskType,
  TaskPriority,
  TaskStatus,
  ExpertiseLifecycleStatus,
  TaskChecklistItem,
  TaskAttachment,
} from '../../types';
import {
  TASK_TYPE_LABELS,
  TASK_TYPE_DEFAULT_PRESETS,
  TASK_WORKFLOW_STATUSES,
  TASK_STATUS_META,
  DEFAULT_CHECKLIST_TEMPLATES,
  EXPERTISE_LIFECYCLE_LABELS,
} from '../../lib/checklist-templates';
import {
  generateNextNumber,
  getTaskComments,
  addTaskComment,
  getAuditLogs,
  setAllTaskChecklistItems,
} from '../../lib/storage';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import { RegistryApplicationModal } from './RegistryApplicationModal';
import { PearlButton } from '../ui/pearl-button';
import { FileDropZone, type UploadDropzoneItem } from '../ui/file-drop-zone';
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
  ChevronDown,
  ChevronRight,
  Shield,
  Award,
  FileText,
  Paperclip,
  Info,
  Check,
  Download,
  Ban,
  RotateCcw,
  Hash,
} from 'lucide-react';

interface TaskDialogProps {
  isOpen: boolean;
  onClose: () => void;
  taskIdToEdit?: string | null;
}

type ActiveTab = 'main' | 'documents' | 'history' | 'comments' | 'lifecycle';

const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024; // 50 МБ
const MAX_INLINE_DATAURL_SIZE = 2 * 1024 * 1024; // 2 МБ для хранения dataUrl в localStorage
const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'png'];

const PRIORITY_OPTIONS: { value: TaskPriority; label: string; dotClass: string }[] = [
  { value: 'high', label: 'Высокий', dotClass: 'bg-rose-500' },
  { value: 'medium', label: 'Средний', dotClass: 'bg-amber-400' },
  { value: 'low', label: 'Низкий', dotClass: 'bg-emerald-500' },
];

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
};

const readFileAsDataUrl = (file: File): Promise<string | undefined> =>
  new Promise((resolve) => {
    if (file.size > MAX_INLINE_DATAURL_SIZE) {
      resolve(undefined);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(file);
  });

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
    nomenclatureItems,
    issueNomenclatureNumber,
    addToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('main');

  // Task Form State
  const [taskType, setTaskType] = useState<TaskType>('expertiza_pb');
  const [title, setTitle] = useState('');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [descManuallyEdited, setDescManuallyEdited] = useState(false);
  const [isDescExpanded, setIsDescExpanded] = useState(true);

  const [organizationId, setOrganizationId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('new');
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [tags, setTags] = useState<string[]>([]);

  // OPO link (conditional on taskType)
  const [selectedOpoId, setSelectedOpoId] = useState<string>('');
  const [manualOpoText, setManualOpoText] = useState('');

  // Checklist
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);
  const [newStepText, setNewStepText] = useState('');

  // Attachments
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState('');
  const [taskUploadItem, setTaskUploadItem] = useState<UploadDropzoneItem | null>(null);
  const taskUploadAbortedRef = useRef(false);

  // Expertise Lifecycle State (shown in edit mode for expertise tasks)
  const [expertiseStatus, setExpertiseStatus] = useState<ExpertiseLifecycleStatus>('planned');
  const [expertiseNumber, setExpertiseNumber] = useState('');
  const [plannedVisitDate, setPlannedVisitDate] = useState('');
  const [registryNumber, setRegistryNumber] = useState('');
  const [registryDate, setRegistryDate] = useState('');
  const [fileName, setFileName] = useState('');
  const [nomenclatureId, setNomenclatureId] = useState('');
  const [nomenclatureIndex, setNomenclatureIndex] = useState('');
  const [isDocxModalOpen, setIsDocxModalOpen] = useState(false);
  const [isRegistryModalOpen, setIsRegistryModalOpen] = useState(false);

  // Comments
  const [comments, setComments] = useState<ReturnType<typeof getTaskComments>>([]);
  const [commentText, setCommentText] = useState('');

  const [error, setError] = useState('');

  const isReadOnly = currentUser.role === 'viewer';
  const existingTask = taskIdToEdit ? tasks.find((t) => t.id === taskIdToEdit) : null;
  const isExpertise = TASK_TYPE_LABELS[taskType]?.isExpertise;
  const showOpoSection = TASK_TYPE_DEFAULT_PRESETS[taskType]?.showOpo ?? true;

  const taskHistory = useMemo(() => {
    if (!existingTask) return [];
    return getAuditLogs().filter(
      (log) => log.entityType === 'task' && log.entityId === existingTask.id
    );
  }, [existingTask, isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;

    if (existingTask) {
      setTaskType(existingTask.taskType);
      setTitle(existingTask.title);
      setTitleManuallyEdited(true);
      setDescription(existingTask.description || '');
      setDescManuallyEdited(true);
      setIsDescExpanded(true);
      setOrganizationId(existingTask.organizationId);
      setPriority(existingTask.priority);
      setStatus(existingTask.status);
      setAssigneeId(existingTask.assigneeId || currentUser.id);
      setDeadline(
        existingTask.deadline
          ? new Date(existingTask.deadline).toISOString().split('T')[0]
          : ''
      );
      setTags(existingTask.tags || []);
      setChecklist(existingTask.checklist || []);
      setAttachments(existingTask.attachments || []);

      const primaryOpo = existingTask.opoLinks?.[0];
      if (primaryOpo) {
        setSelectedOpoId(primaryOpo.opoId || '');
        setManualOpoText(primaryOpo.manualText || '');
      } else {
        setSelectedOpoId('');
        setManualOpoText('');
      }

      setExpertiseStatus(existingTask.expertiseStatus || 'planned');
      setExpertiseNumber(existingTask.expertiseNumber || '');
      setPlannedVisitDate(existingTask.plannedVisitDate || '');
      setRegistryNumber(existingTask.registryNumber || '');
      setRegistryDate(existingTask.registryDate || '');
      setFileName(existingTask.fileName || '');
      setNomenclatureId(existingTask.nomenclatureId || '');
      setNomenclatureIndex(existingTask.nomenclatureIndex || '');
      setComments(getTaskComments(existingTask.id));
    } else {
      const initialType: TaskType = 'expertiza_pb';
      const preset = TASK_TYPE_DEFAULT_PRESETS[initialType];
      const templateSteps = DEFAULT_CHECKLIST_TEMPLATES[initialType] || [];
      const suggestedNom = nomenclatureItems.find(
        (n) => n.status === 'active' && n.taskType === initialType
      );

      setTaskType(initialType);
      setTitle(preset.title);
      setTitleManuallyEdited(false);
      setDescription(preset.description);
      setDescManuallyEdited(false);
      setIsDescExpanded(true);

      setOrganizationId(organizations[0]?.id || '');
      setPriority('medium');
      setStatus('new');
      setAssigneeId(currentUser.id);
      setDeadline(
        new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      );
      setTags([preset.defaultTag]);
      setSelectedOpoId('');
      setManualOpoText('');
      setAttachments([]);
      setChecklist(
        templateSteps.map((text, idx) => ({
          id: `cl-${Date.now()}-${idx}`,
          taskId: '',
          text,
          isChecked: false,
          sortOrder: idx + 1,
        }))
      );
      setExpertiseStatus('planned');
      setExpertiseNumber('');
      setPlannedVisitDate('');
      setRegistryNumber('');
      setRegistryDate('');
      setFileName('');
      setNomenclatureId(suggestedNom?.id || '');
      setNomenclatureIndex(suggestedNom?.index || '');
      setComments([]);
    }

    setNewStepText('');
    setCommentText('');
    setAttachmentError('');
    setError('');
    setActiveTab('main');
  }, [taskIdToEdit, isOpen, existingTask?.id]);

  if (!isOpen) return null;

  const handleTaskTypeChange = (newType: TaskType) => {
    setTaskType(newType);
    const preset = TASK_TYPE_DEFAULT_PRESETS[newType];

    if (!preset.showOpo) {
      setSelectedOpoId('');
      setManualOpoText('');
    }

    if (!existingTask) {
      if (!titleManuallyEdited || !title.trim()) {
        setTitle(preset.title);
        setTitleManuallyEdited(false);
      }
      if (!descManuallyEdited || !description.trim()) {
        setDescription(preset.description);
        setDescManuallyEdited(false);
      }
      setTags(preset.defaultTag ? [preset.defaultTag] : []);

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

  const handleAutoNumber = () => {
    const targetNomId =
      nomenclatureId ||
      nomenclatureItems.find((n) => n.status === 'active' && n.taskType === taskType)?.id;
    if (targetNomId) {
      try {
        const res = issueNomenclatureNumber(targetNomId);
        setNomenclatureId(res.item.id);
        setNomenclatureIndex(res.item.index);
        setExpertiseNumber(res.number);
        return;
      } catch (err: any) {
        addToast({ type: 'error', title: 'Ошибка нумерации', message: err.message });
      }
    }
    const prefixMap: Record<string, string> = {
      expertiza_pb: 'ЭПБ',
      pmla: 'ПМЛА',
      audit_pb: 'АУДИТ',
      declaration_pb: 'ДЕКЛ',
    };
    const prefix = prefixMap[taskType] || 'ЭПБ';
    setExpertiseNumber(generateNextNumber(prefix));
  };

  const handleAddChecklistStep = () => {
    if (!newStepText.trim() || isReadOnly) return;
    const newItem: TaskChecklistItem = {
      id: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      taskId: existingTask?.id || '',
      text: newStepText.trim(),
      isChecked: false,
      sortOrder: checklist.length + 1,
    };
    setChecklist([...checklist, newItem]);
    setNewStepText('');
  };

  const handleToggleChecklistLocal = (id: string) => {
    if (isReadOnly) return;
    if (existingTask) {
      toggleChecklist(existingTask.id, id);
    }
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isChecked: !item.isChecked } : item
      )
    );
  };

  const handleToggleAllChecklist = () => {
    if (isReadOnly || checklist.length === 0) return;
    const allChecked = checklist.every((item) => item.isChecked);
    const targetChecked = !allChecked;
    const nowIso = new Date().toISOString();

    if (existingTask) {
      setAllTaskChecklistItems(existingTask.id, targetChecked);
    }
    setChecklist((prev) =>
      prev.map((item) => ({
        ...item,
        isChecked: targetChecked,
        checkedAt: targetChecked ? item.checkedAt || nowIso : undefined,
      }))
    );
  };

  const handleDeleteChecklistStep = (id: string) => {
    if (isReadOnly) return;
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  const handleFilesSelected = async (fileList: FileList | File[] | null) => {
    const filesArray = fileList ? Array.from(fileList) : [];
    if (filesArray.length === 0) return;
    setAttachmentError('');
    taskUploadAbortedRef.current = false;

    const added: TaskAttachment[] = [];
    const rejected: string[] = [];

    for (const file of filesArray) {
      if (taskUploadAbortedRef.current) break;

      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        rejected.push(`${file.name} (неподдерживаемый формат)`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_SIZE) {
        rejected.push(`${file.name} (превышен лимит 50 МБ)`);
        continue;
      }

      setTaskUploadItem({
        id: `task-up-${file.name}-${Date.now()}`,
        fileName: file.name,
        fileSize: file.size,
        progress: 35,
        status: 'uploading',
        icon: <FileText className="h-8 w-8 text-blue-500" />,
      });

      const dataUrl = await readFileAsDataUrl(file);
      if (taskUploadAbortedRef.current) {
        setTaskUploadItem(null);
        break;
      }

      setTaskUploadItem({
        id: `task-up-${file.name}-${Date.now()}`,
        fileName: file.name,
        fileSize: file.size,
        progress: 100,
        status: 'complete',
        icon: <FileText className="h-8 w-8 text-blue-500" />,
      });

      added.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        type: file.type || ext.toUpperCase(),
        dataUrl,
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.fullName,
      });
    }

    if (rejected.length > 0) {
      setAttachmentError(`Не добавлены: ${rejected.join(', ')}`);
    }

    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added]);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCancelTaskUpload = () => {
    taskUploadAbortedRef.current = true;
    setTaskUploadItem(null);
  };

  const handleRemoveAttachment = (id: string) => {
    if (isReadOnly) return;
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !existingTask) return;
    const comm = addTaskComment(existingTask.id, commentText.trim());
    setComments((prev) => [...prev, comm]);
    setCommentText('');
  };

  const saveTaskPayload = (overrideStatus?: TaskStatus) => {
    if (!title.trim()) {
      setError('Укажите название задачи');
      setActiveTab('main');
      return;
    }
    if (!organizationId) {
      setError('Выберите организацию (заказчика)');
      setActiveTab('main');
      return;
    }

    const opoItem = hazardObjects.find((o) => o.id === selectedOpoId);
    const opoLinks =
      showOpoSection && (selectedOpoId || manualOpoText.trim())
        ? [
            {
              id: existingTask?.opoLinks?.[0]?.id || `lnk-${Date.now()}`,
              taskId: existingTask?.id || '',
              opoId: selectedOpoId || undefined,
              opoName: opoItem?.name || manualOpoText.trim() || undefined,
              isManual: !selectedOpoId && !!manualOpoText.trim(),
              manualText: manualOpoText.trim() || undefined,
            },
          ]
        : [];

    const finalStatus: TaskStatus = existingTask
      ? overrideStatus || status
      : 'new';

    const savedTask = createOrUpdateTask({
      id: existingTask?.id,
      title: title.trim(),
      description: description.trim(),
      organizationId,
      taskType,
      expertiseId: existingTask?.expertiseId,
      priority,
      status: finalStatus,
      assigneeId,
      assigneeIds: [assigneeId],
      headExecutorId: assigneeId,
      authorId: existingTask?.authorId || currentUser.id,
      deadline: deadline
        ? new Date(deadline).toISOString()
        : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      tags,
      expertiseStatus,
      expertiseNumber: expertiseNumber.trim() || undefined,
      plannedVisitDate: plannedVisitDate || undefined,
      registryNumber: registryNumber.trim() || undefined,
      registryDate: registryDate || undefined,
      fileName: fileName.trim() || attachments[0]?.name || undefined,
      attachments,
      nomenclatureId: nomenclatureId || undefined,
      nomenclatureIndex: nomenclatureIndex || undefined,
      checklist,
      opoLinks,
    });

    if (!savedTask) return;
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveTaskPayload();
  };

  const currentOrg = organizations.find((o) => o.id === organizationId);
  const clientOpos = hazardObjects.filter((o) => o.organizationId === organizationId);
  const completedSteps = checklist.filter((c) => c.isChecked).length;
  const allStepsChecked = checklist.length > 0 && completedSteps === checklist.length;
  const progressPercent =
    checklist.length > 0 ? Math.round((completedSteps / checklist.length) * 100) : 0;

  const currentPriorityMeta =
    PRIORITY_OPTIONS.find((p) => p.value === priority) || PRIORITY_OPTIONS[1];
  const currentStatusMeta = TASK_STATUS_META[status] || TASK_STATUS_META.new;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/55 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Top Modal Header */}
        <div className="px-6 pt-5 pb-4 flex items-start justify-between bg-white dark:bg-slate-900">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-100 dark:border-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CheckSquare className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  {existingTask ? 'Редактирование задачи' : 'Создание задачи'}
                </h2>
                {expertiseNumber && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800 font-semibold">
                    {expertiseNumber}
                  </span>
                )}
                {existingTask && status === 'cancelled' && (
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                    Отменена
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {TASK_TYPE_LABELS[taskType]?.label} • Чек-лист: {completedSteps} из {checklist.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PearlButton
              variant="primary"
              size="xs"
              onClick={() => setIsDocxModalOpen(true)}
              icon={<FileText className="w-3.5 h-3.5" />}
              title="Сформировать документ DOCX по шаблону"
            >
              <span className="hidden sm:inline">DOCX</span>
            </PearlButton>
            {existingTask && taskType === 'expertiza_pb' && (
              <PearlButton
                variant="secondary"
                size="xs"
                onClick={() => setIsRegistryModalOpen(true)}
                icon={<FileCheck2 className="w-3.5 h-3.5" />}
                title="Заявление для внесения в реестр экспертиз"
              >
                <span className="hidden sm:inline">Заявление в реестр</span>
              </PearlButton>
            )}
            {existingTask && (
              <PearlButton
                variant="secondary"
                size="xs"
                onClick={() => exportTaskPassportPDF(existingTask, currentOrg)}
                icon={<Printer className="w-3.5 h-3.5" />}
                title="Печать карточки задачи"
              >
                <span className="hidden sm:inline">Карточка</span>
              </PearlButton>
            )}
            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* Underline Navigation Tabs */}
        <div className="flex items-center gap-5 px-6 border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('main')}
            className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'main'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Основное</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'documents'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Paperclip className="w-4 h-4" />
            <span>Документы ({attachments.length})</span>
          </button>

          {existingTask && (
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'history'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <History className="w-4 h-4" />
              <span>История</span>
            </button>
          )}

          {existingTask && (
            <button
              type="button"
              onClick={() => setActiveTab('comments')}
              className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'comments'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Комментарии ({comments.length})</span>
            </button>
          )}

          {existingTask && isExpertise && (
            <button
              type="button"
              onClick={() => setActiveTab('lifecycle')}
              className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                activeTab === 'lifecycle'
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Award className="w-4 h-4" />
              <span>Этапы ЭПБ</span>
            </button>
          )}
        </div>

        {/* Hidden Shared File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png"
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />

        {/* Scrollable Body */}
        <div className="flex-1 px-6 py-5 overflow-y-auto bg-white dark:bg-slate-900">
          {error && (
            <div className="mb-4 flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB 1: ОСНОВНОЕ */}
          {activeTab === 'main' && (
            <div className="space-y-4">
              {/* Row 1: Тип задачи + Статус + Приоритет */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Тип задачи <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-blue-600 dark:text-blue-400 flex items-center">
                      <FileText className="w-4 h-4" />
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={taskType}
                      onChange={(e) => handleTaskTypeChange(e.target.value as TaskType)}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      {Object.entries(TASK_TYPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Статус
                  </label>
                  {!existingTask ? (
                    <div
                      className="h-10 px-3 rounded-xl border border-blue-200/80 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 flex items-center gap-2 text-sm font-medium select-none"
                      title="Новой задаче автоматически присваивается статус «Новая»"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0" />
                      <span>Новая</span>
                    </div>
                  ) : status === 'cancelled' ? (
                    <div className="h-10 px-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 flex items-center gap-2 text-sm font-medium">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                      <span>Отменена</span>
                    </div>
                  ) : (
                    <div className="flex items-center rounded-xl border border-blue-200/80 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 focus-within:ring-2 focus-within:ring-blue-500/25 h-10 px-3 gap-2">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${currentStatusMeta.dotClass}`}
                      />
                      <select
                        disabled={isReadOnly}
                        value={status}
                        onChange={(e) => setStatus(e.target.value as TaskStatus)}
                        className="w-full h-full text-sm font-medium bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                      >
                        {TASK_WORKFLOW_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {TASK_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Приоритет
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 h-10 px-3 gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${currentPriorityMeta.dotClass}`}
                    />
                    <select
                      disabled={isReadOnly}
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TaskPriority)}
                      className="w-full h-full text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Row 2: Название задачи (автозаполнение от типа + редактируемое) */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Название задачи <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  disabled={isReadOnly}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleManuallyEdited(e.target.value.trim().length > 0);
                  }}
                  placeholder="Введите название задачи..."
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500 font-medium"
                />
              </div>

              {/* Row 3: Организация (заказчик) + Срок выполнения */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Организация (заказчик) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={organizationId}
                      onChange={(e) => {
                        setOrganizationId(e.target.value);
                        setSelectedOpoId('');
                      }}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none truncate cursor-pointer"
                    >
                      <option value="">Выберите организацию...</option>
                      {organizations.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} (ИНН: {org.inn})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Срок выполнения
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <input
                      type="date"
                      disabled={isReadOnly}
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Row 4: Ответственный + Номенклатура и регистрационный номер */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Ответственный
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center">
                      <User className="w-4 h-4" />
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Позиция номенклатуры дел
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-indigo-500 dark:text-indigo-400 flex items-center">
                      <Hash className="w-4 h-4" />
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={nomenclatureId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setNomenclatureId(id);
                        const found = nomenclatureItems.find((n) => n.id === id);
                        setNomenclatureIndex(found?.index || '');
                      }}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="">Без привязки к номенклатуре</option>
                      {nomenclatureItems
                        .filter((n) => n.status === 'active')
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.index} — {n.title}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-8">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Регистрационный номер документа / дела
                  </label>
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={expertiseNumber}
                    onChange={(e) => setExpertiseNumber(e.target.value)}
                    placeholder="Напр.: ЭПБ-03-01-012/2026"
                    className="w-full h-9 px-3 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                {!isReadOnly && (
                  <div className="sm:col-span-4">
                    <PearlButton
                      type="button"
                      variant="amber"
                      size="sm"
                      fullWidth
                      onClick={handleAutoNumber}
                      icon={<Sparkles className="w-3.5 h-3.5" />}
                      className="h-9"
                    >
                      Присвоить номер
                    </PearlButton>
                  </div>
                )}
              </div>

              {/* Conditional Row: Привязка к ОПО (показывается с учётом типа задачи) */}
              {showOpoSection && (
                <div className="p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Привязка к ОПО
                      </span>
                    </div>
                    {clientOpos.length === 0 && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">
                        У выбранной организации нет ОПО в реестре
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      disabled={isReadOnly || clientOpos.length === 0}
                      value={selectedOpoId}
                      onChange={(e) => setSelectedOpoId(e.target.value)}
                      className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    >
                      <option value="">— Без привязки к ОПО из реестра —</option>
                      {clientOpos.map((opo) => (
                        <option key={opo.id} value={opo.id}>
                          [{opo.hazardClass} кл.] {opo.name} ({opo.regNumber || 'б/н'})
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={manualOpoText}
                      onChange={(e) => setManualOpoText(e.target.value)}
                      placeholder="Или укажите объект / рег. номер вручную..."
                      className="w-full h-9 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                  </div>
                </div>
              )}

              {/* Row 5: Чек-лист выполнения (непосредственно в форме) */}
              <div className="rounded-2xl border border-blue-100 dark:border-slate-800 bg-blue-50/45 dark:bg-slate-800/40 overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Чек-лист выполнения
                    </span>
                  </div>

                  <div className="flex items-center gap-3 ml-auto">
                    {!isReadOnly && checklist.length > 0 && (
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-blue-200/90 dark:border-slate-700 bg-white/90 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none transition-colors shadow-2xs">
                        <input
                          type="checkbox"
                          checked={allStepsChecked}
                          onChange={handleToggleAllChecklist}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                        <span>{allStepsChecked ? 'Снять все' : 'Выбрать все'}</span>
                      </label>
                    )}

                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {completedSteps} из {checklist.length}
                      </span>
                      <div className="w-20 sm:w-24 h-2 rounded-full bg-blue-100 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-blue-600 rounded-full transition-all duration-300"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mx-3 mb-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80">
                  {checklist.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-slate-400">
                      Пункты чек-листа отсутствуют
                    </div>
                  ) : (
                    checklist.map((step) => (
                      <div
                        key={step.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2 group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <label className="flex items-center gap-3 flex-1 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={step.isChecked}
                            onChange={() => handleToggleChecklistLocal(step.id)}
                            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                          />
                          <span
                            className={`text-sm leading-snug ${
                              step.isChecked
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {step.text}
                          </span>
                        </label>

                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleDeleteChecklistStep(step.id)}
                            className="pearl-btn pearl-btn-secondary opacity-0 group-hover:opacity-100 focus:opacity-100 h-6 w-6 p-0 rounded-md hover:text-rose-500 transition-all"
                            title="Удалить пункт"
                          >
                            <Trash2 className="w-3.5 h-3.5 relative z-10" />
                          </button>
                        )}
                      </div>
                    ))
                  )}

                  {!isReadOnly && (
                    <div className="px-3 py-2 flex items-center gap-2 bg-slate-50/50 dark:bg-slate-900/60">
                      <input
                        type="text"
                        value={newStepText}
                        onChange={(e) => setNewStepText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddChecklistStep();
                          }
                        }}
                        placeholder="+ Добавить пункт чек-листа..."
                        className="flex-1 text-xs px-2 py-1 bg-transparent text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                      />
                      {newStepText.trim() && (
                        <PearlButton
                          variant="primary"
                          size="xs"
                          onClick={handleAddChecklistStep}
                          icon={<Plus className="w-3 h-3" />}
                        >
                          Добавить
                        </PearlButton>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Row 6: Дополнительное описание */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setIsDescExpanded((prev) => !prev)}
                  className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 transition-colors cursor-pointer"
                >
                  {isDescExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  )}
                  <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>Дополнительное описание</span>
                </button>

                {isDescExpanded && (
                  <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500">
                    <textarea
                      rows={3}
                      maxLength={1000}
                      disabled={isReadOnly}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setDescManuallyEdited(e.target.value.trim().length > 0);
                      }}
                      placeholder="Примечания, комментарии, ссылки на документы..."
                      className="w-full px-3.5 pt-2.5 pb-6 text-sm bg-transparent text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none resize-none"
                    />
                    <span className="absolute right-3 bottom-2 text-[11px] text-slate-400 select-none">
                      {description.length} / 1000
                    </span>
                  </div>
                )}
              </div>

              {/* Row 7: Прикрепление документов */}
              <div className="space-y-2">
                <div className="flex items-center gap-3 flex-wrap">
                  {!isReadOnly && (
                    <PearlButton
                      variant="secondary"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      icon={<Paperclip className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    >
                      Прикрепить файлы
                    </PearlButton>
                  )}
                  <span className="text-xs text-slate-400">
                    До 50 МБ, PDF, DOCX, XLSX, PNG
                  </span>
                </div>

                {attachmentError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    {attachmentError}
                  </p>
                )}

                {attachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="max-w-[180px] truncate font-medium">
                          {att.name}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          ({formatFileSize(att.size)})
                        </span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att.id)}
                            className="pearl-btn pearl-btn-secondary h-5 w-5 p-0 rounded-md hover:text-rose-500"
                            title="Удалить файл"
                          >
                            <X className="w-3 h-3 relative z-10" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ДОКУМЕНТЫ */}
          {activeTab === 'documents' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/20 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Генерация документа DOCX по шаблонам задачи
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Подстановка данных организации, ОПО, задачи и номенклатуры с проверкой заполненности полей.
                  </div>
                </div>
                <PearlButton
                  type="button"
                  variant="primary"
                  size="sm"
                  icon={<FileText className="w-4 h-4" />}
                  onClick={() => setIsDocxModalOpen(true)}
                >
                  Сформировать DOCX
                </PearlButton>
              </div>

              {!isReadOnly && (
                <FileDropZone
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png"
                  allowedMimeTypes={[
                    'application/pdf',
                    'application/msword',
                    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'application/vnd.ms-excel',
                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'image/png',
                  ]}
                  maxSizeBytes={MAX_ATTACHMENT_SIZE}
                  onFilesSelected={(files) => handleFilesSelected(files)}
                  upload={taskUploadItem}
                  onCancelUpload={handleCancelTaskUpload}
                  title="Перетащите документы сюда или нажмите для выбора"
                  description="До 50 МБ • Поддерживаются PDF, DOC/DOCX, XLS/XLSX, PNG"
                />
              )}

              {attachmentError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                  {attachmentError}
                </div>
              )}

              {attachments.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 text-sm text-slate-400">
                  К задаче пока не прикреплено ни одного документа
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {att.name}
                          </div>
                          <div className="text-xs text-slate-400">
                            {formatFileSize(att.size)} •{' '}
                            {new Date(att.uploadedAt).toLocaleDateString('ru-RU')}
                            {att.uploadedBy ? ` • ${att.uploadedBy}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {att.dataUrl && (
                          <a
                            href={att.dataUrl}
                            download={att.name}
                            className="p-2 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Скачать файл"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        )}
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att.id)}
                            className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                            title="Удалить документ"
                          >
                            <Trash2 className="w-3.5 h-3.5 relative z-10" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: ИСТОРИЯ (только для существующей задачи) */}
          {activeTab === 'history' && existingTask && (
            <div className="space-y-3">
              {taskHistory.length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400 text-sm">
                  Записи истории изменений по данной задаче пока отсутствуют
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {taskHistory.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-start justify-between gap-3 bg-white dark:bg-slate-900"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.details}
                        </div>
                        <div className="text-xs text-slate-400">
                          Пользователь: {item.username}
                        </div>
                      </div>
                      <span className="text-xs text-slate-400 whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString('ru-RU')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: КОММЕНТАРИИ (только для существующей задачи) */}
          {activeTab === 'comments' && existingTask && (
            <div className="space-y-4">
              {!isReadOnly && (
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Оставить комментарий по задаче..."
                    className="flex-1 h-10 px-3.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-500"
                  />
                  <PearlButton
                    type="submit"
                    variant="primary"
                    size="md"
                    icon={<Send className="w-3.5 h-3.5" />}
                    className="h-10"
                  >
                    Отправить
                  </PearlButton>
                </form>
              )}

              {comments.length === 0 ? (
                <div className="p-8 text-center border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 text-sm">
                  Комментариев по задаче пока нет
                </div>
              ) : (
                <div className="space-y-2.5">
                  {comments.map((comm) => (
                    <div
                      key={comm.id}
                      className="p-3.5 bg-slate-50/70 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-800 rounded-xl space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {comm.authorName}
                        </span>
                        <span className="text-slate-400">
                          {new Date(comm.createdAt).toLocaleString('ru-RU')}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {comm.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: ЭТАПЫ ЭПБ (только при редактировании профильных задач) */}
          {activeTab === 'lifecycle' && existingTask && isExpertise && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                {(
                  ['planned', 'drafting', 'completed', 'registered'] as ExpertiseLifecycleStatus[]
                ).map((stageKey, index) => {
                  const info = EXPERTISE_LIFECYCLE_LABELS[stageKey];
                  const isCurrent = expertiseStatus === stageKey;
                  return (
                    <button
                      key={stageKey}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setExpertiseStatus(stageKey)}
                      className={`pearl-btn p-3 rounded-xl text-left flex-col items-start whitespace-normal ${
                        isCurrent ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                      }`}
                    >
                      <div className="text-[10px] uppercase font-bold tracking-wider opacity-80 relative z-10">
                        Этап {index + 1}
                      </div>
                      <div className="text-xs font-bold mt-0.5 relative z-10">{info.shortLabel}</div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                {expertiseStatus === 'planned' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold text-sm">
                      <Calendar className="w-4 h-4" />
                      <span>Этап 1: Запланирован выезд эксперта на ОПО</span>
                    </div>
                    <div className="max-w-xs">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Планируемая дата выезда
                      </label>
                      <input
                        type="date"
                        disabled={isReadOnly}
                        value={plannedVisitDate}
                        onChange={(e) => setPlannedVisitDate(e.target.value)}
                        className="w-full h-10 px-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {expertiseStatus === 'drafting' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
                      <FileCheck2 className="w-4 h-4" />
                      <span>Этап 2: На оформлении</span>
                    </div>
                    <div className="flex items-end gap-2.5 max-w-md">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Номер заключения экспертизы
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={expertiseNumber}
                          onChange={(e) => setExpertiseNumber(e.target.value)}
                          placeholder="ЭПБ-2026-05"
                          className="w-full h-10 px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      {!isReadOnly && (
                        <PearlButton
                          variant="amber"
                          size="md"
                          onClick={handleAutoNumber}
                          icon={<Sparkles className="w-3.5 h-3.5" />}
                          className="h-10 shrink-0"
                        >
                          Авто-номер
                        </PearlButton>
                      )}
                    </div>
                  </div>
                )}

                {expertiseStatus === 'completed' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-semibold text-sm">
                      <Upload className="w-4 h-4" />
                      <span>Этап 3: Экспертиза оформлена</span>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Имя файла заключения
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={fileName}
                        onChange={(e) => setFileName(e.target.value)}
                        placeholder="Заключение_ЭПБ_2026.pdf"
                        className="w-full h-10 px-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                {expertiseStatus === 'registered' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                      <Award className="w-4 h-4" />
                      <span>Этап 4: Внесена в реестр Ростехнадзора</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Регистрационный номер РТН
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={registryNumber}
                          onChange={(e) => setRegistryNumber(e.target.value)}
                          placeholder="77-ТУ-04918-2026"
                          className="w-full h-10 px-3 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Дата внесения в реестр
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={registryDate}
                          onChange={(e) => setRegistryDate(e.target.value)}
                          className="w-full h-10 px-3 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Footer */}
        <div className="px-6 py-4 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            {existingTask && !isReadOnly && (
              <>
                {status !== 'cancelled' ? (
                  <PearlButton
                    variant="amber"
                    size="sm"
                    onClick={() => saveTaskPayload('cancelled')}
                    icon={<Ban className="w-3.5 h-3.5" />}
                  >
                    Отменить задачу
                  </PearlButton>
                ) : (
                  <PearlButton
                    variant="secondary"
                    size="sm"
                    onClick={() => saveTaskPayload('new')}
                    icon={<RotateCcw className="w-3.5 h-3.5" />}
                  >
                    Восстановить задачу
                  </PearlButton>
                )}

                <PearlButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    deleteTask(existingTask.id);
                    onClose();
                  }}
                  className="text-rose-600 dark:text-rose-400 hover:text-rose-700"
                >
                  Удалить
                </PearlButton>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <PearlButton
              variant="secondary"
              size="md"
              onClick={onClose}
            >
              Отмена
            </PearlButton>
            {!isReadOnly && (
              <PearlButton
                variant="primary"
                size="md"
                onClick={handleSubmit}
                icon={<Check className="w-4 h-4" />}
              >
                {existingTask ? 'Сохранить изменения' : 'Сохранить задачу'}
              </PearlButton>
            )}
          </div>
        </div>
      </div>

      {isDocxModalOpen && (
        <DocxGenerateModal
          scope="task"
          taskType={taskType}
          org={currentOrg}
          opo={hazardObjects.find((o) => o.id === selectedOpoId)}
          task={{
            ...(existingTask || {
              id: 'draft-task',
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              authorId: currentUser.id,
              assigneeIds: [assigneeId],
              tags,
            }),
            title: title.trim() || TASK_TYPE_DEFAULT_PRESETS[taskType]?.title || '',
            description,
            organizationId,
            assigneeId,
            deadline: deadline ? new Date(deadline).toISOString() : new Date().toISOString(),
            priority,
            status,
            taskType,
            expertiseNumber: expertiseNumber.trim() || undefined,
            registryNumber: registryNumber.trim() || undefined,
            nomenclatureId: nomenclatureId || undefined,
            nomenclatureIndex: nomenclatureIndex || undefined,
          }}
          nomenclature={nomenclatureItems.find((n) => n.id === nomenclatureId)}
          assigneeName={users.find((u) => u.id === assigneeId)?.fullName}
          authorName={
            users.find((u) => u.id === (existingTask?.authorId || currentUser.id))?.fullName ||
            currentUser.fullName
          }
          onClose={() => setIsDocxModalOpen(false)}
        />
      )}

      {isRegistryModalOpen && existingTask && (
        <RegistryApplicationModal
          task={existingTask}
          isOpen={isRegistryModalOpen}
          onClose={() => setIsRegistryModalOpen(false)}
          onSaved={(opoId) => {
            if (opoId) setSelectedOpoId(opoId);
          }}
        />
      )}
    </div>
  );
};
