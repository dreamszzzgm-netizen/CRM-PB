import React, { useState, useEffect, useRef, useMemo, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import {
  TaskType,
  TaskPriority,
  TaskStatus,
  ExpertiseLifecycleStatus,
  TaskChecklistGroup,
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
  WAITING_REASON_PRESETS,
  shouldAutoCreateChecklist,
} from '../../lib/checklist-templates';
import {
  generateNextNumber,
  getTaskComments,
  addTaskComment,
  updateTaskComment,
  deleteTaskComment,
  getAuditLogs,
} from '../../lib/storage';
import {
  DEFAULT_CHECKLIST_GROUP_ID,
  DEFAULT_CHECKLIST_GROUP_TITLE,
  normalizeTaskChecklists,
  createChecklistGroupInState,
  renameChecklistGroupInState,
  deleteChecklistGroupInState,
  addChecklistItemInState,
  reorderChecklistItemInGroup,
  appendTemplateStepsToChecklist,
} from '../../lib/task-checklists';
import { exportTaskPassportPDF } from '../../lib/export-pdf';
import { DocxGenerateModal } from '../common/DocxGenerateModal';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { RegistryApplicationModal } from './RegistryApplicationModal';
import { TaskChecklistsManager } from './TaskChecklistsManager';
import { TaskCardWizard } from './TaskCardWizard';
import { AddReceivedDocumentModal } from './AddReceivedDocumentModal';
import { TaskCommentsSection } from './TaskCommentsSection';
import { getTaskNotificationRecipients } from '../../lib/task-comments';
import { useDialogA11y } from '../../hooks/useDialogA11y';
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
  Trash2,
  Printer,
  Upload,
  MessageSquare,
  History,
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
  Layers,
  LayoutList,
  Archive,
  ArchiveRestore,
  Copy,
  FolderKanban,
  Hourglass,
  Database,
} from 'lucide-react';

interface TaskDialogProps {
  isOpen: boolean;
  onClose: () => void;
  taskIdToEdit?: string | null;
}

type ActiveTab = 'main' | 'checklists' | 'documents' | 'history' | 'comments' | 'lifecycle';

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
    projects,
    documents,
    hazardObjects,
    currentUser,
    taskDraftPreset,
    setSelectedTaskId,
    createOrUpdateTask,
    deleteTask,
    cloneTask,
    setTaskArchived,
    unlinkDocumentFromTask,
    nomenclatureItems,
    issueNomenclatureNumber,
    addToast,
  } = useApp();

  const dialogTitleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fullTitleInputRef = useRef<HTMLInputElement>(null);
  const fullOrgSelectRef = useRef<HTMLSelectElement>(null);
  const wizardTitleInputRef = useRef<HTMLInputElement>(null);
  const wizardOrgTriggerRef = useRef<HTMLButtonElement>(null);
  const initialSnapshotRef = useRef<string>('');

  const [activeTab, setActiveTab] = useState<ActiveTab>('main');

  // Task Form State
  const [taskType, setTaskType] = useState<TaskType>('expertiza_pb');
  const [title, setTitle] = useState('');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [isDescExpanded, setIsDescExpanded] = useState(false);

  const [formMode, setFormMode] = useState<'wizard' | 'full'>('wizard');
  const [wizardStep, setWizardStep] = useState(0);
  const [organizationId, setOrganizationId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('new');
  const [assigneeId, setAssigneeId] = useState(currentUser.id);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([currentUser.id]);
  const [deadline, setDeadline] = useState(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );

  // OPO link (conditional on taskType)
  const [selectedOpoId, setSelectedOpoId] = useState<string>('');
  const [manualOpoText, setManualOpoText] = useState('');

  // Checklists & items
  const [checklists, setChecklists] = useState<TaskChecklistGroup[]>([]);
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);

  // Attachments & Centralized Registry Linked Documents
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  const [linkedDocumentIds, setLinkedDocumentIds] = useState<string[]>([]);
  const [isAddReceivedDocOpen, setIsAddReceivedDocOpen] = useState(false);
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
  const [projectId, setProjectId] = useState('');
  const [isWaiting, setIsWaiting] = useState(false);
  const [waitingReason, setWaitingReason] = useState('');
  const [isDocxModalOpen, setIsDocxModalOpen] = useState(false);
  const [isRegistryModalOpen, setIsRegistryModalOpen] = useState(false);
  const [isDiscardConfirmOpen, setIsDiscardConfirmOpen] = useState(false);

  // Chat messages
  const [comments, setComments] = useState<ReturnType<typeof getTaskComments>>([]);

  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    title?: string;
    organizationId?: string;
  }>({});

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

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        taskType,
        title,
        description,
        organizationId,
        priority,
        status,
        assigneeId,
        assigneeIds,
        deadline,
        selectedOpoId,
        manualOpoText,
        checklists,
        checklist,
        attachments: attachments.map((a) => a.id),
        linkedDocumentIds,
        expertiseStatus,
        expertiseNumber,
        plannedVisitDate,
        registryNumber,
        registryDate,
        fileName,
        nomenclatureId,
        projectId,
        isWaiting,
        waitingReason,
      }),
    [
      taskType,
      title,
      description,
      organizationId,
      priority,
      status,
      assigneeId,
      assigneeIds,
      deadline,
      selectedOpoId,
      manualOpoText,
      checklists,
      checklist,
      attachments,
      linkedDocumentIds,
      expertiseStatus,
      expertiseNumber,
      plannedVisitDate,
      registryNumber,
      registryDate,
      fileName,
      nomenclatureId,
      projectId,
      isWaiting,
      waitingReason,
    ]
  );

  const isDirty =
    Boolean(initialSnapshotRef.current) && currentSnapshot !== initialSnapshotRef.current;
  const hasChildDialogOpen =
    isDocxModalOpen || isRegistryModalOpen || isAddReceivedDocOpen || isDiscardConfirmOpen;

  const requestClose = useCallback(() => {
    if (isDirty && !isReadOnly) {
      setIsDiscardConfirmOpen(true);
      return;
    }
    onClose();
  }, [isDirty, isReadOnly, onClose]);

  const { containerRef } = useDialogA11y<HTMLDivElement>({
    isOpen,
    onClose: requestClose,
    closeOnEscape: !hasChildDialogOpen,
  });

  useEffect(() => {
    if (!isOpen) return;

    if (existingTask) {
      const nextDeadline = existingTask.deadline
        ? new Date(existingTask.deadline).toISOString().split('T')[0]
        : '';
      const normalizedChecklists = normalizeTaskChecklists(
        existingTask.checklists,
        existingTask.checklist
      );
      const nextAttachments = existingTask.attachments || [];
      const nextLinkedDocIds = existingTask.linkedDocumentIds || [];
      const primaryOpo = existingTask.opoLinks?.[0];
      const nextSelectedOpoId = primaryOpo?.opoId || '';
      const nextManualOpoText = primaryOpo?.manualText || '';
      const leadId = existingTask.assigneeId || currentUser.id;
      const nextAssigneeIds =
        existingTask.assigneeIds && existingTask.assigneeIds.length > 0
          ? Array.from(new Set([leadId, ...existingTask.assigneeIds]))
          : [leadId];
      const nextExpStatus = existingTask.expertiseStatus || 'planned';
      const nextExpNum = existingTask.expertiseNumber || '';
      const nextPlannedVisit = existingTask.plannedVisitDate || '';
      const nextRegNum = existingTask.registryNumber || '';
      const nextRegDate = existingTask.registryDate || '';
      const nextFileName = existingTask.fileName || '';
      const nextNomId = existingTask.nomenclatureId || '';
      const nextProjId = existingTask.projectId || '';
      const nextWaiting = Boolean(existingTask.isWaiting);
      const nextWaitingReason = existingTask.waitingReason || '';

      setTaskType(existingTask.taskType);
      setTitle(existingTask.title);
      setTitleManuallyEdited(true);
      setDescription(existingTask.description || '');
      setIsDescExpanded(Boolean(existingTask.description?.trim()));
      setOrganizationId(existingTask.organizationId);
      setPriority(existingTask.priority);
      setStatus(existingTask.status);
      setAssigneeId(leadId);
      setAssigneeIds(nextAssigneeIds);
      setFormMode('full');
      setWizardStep(0);
      setDeadline(nextDeadline);
      setChecklists(normalizedChecklists.groups);
      setChecklist(normalizedChecklists.items);
      setAttachments(nextAttachments);
      setLinkedDocumentIds(nextLinkedDocIds);
      setSelectedOpoId(nextSelectedOpoId);
      setManualOpoText(nextManualOpoText);
      setExpertiseStatus(nextExpStatus);
      setExpertiseNumber(nextExpNum);
      setPlannedVisitDate(nextPlannedVisit);
      setRegistryNumber(nextRegNum);
      setRegistryDate(nextRegDate);
      setFileName(nextFileName);
      setNomenclatureId(nextNomId);
      setNomenclatureIndex(existingTask.nomenclatureIndex || '');
      setProjectId(nextProjId);
      setIsWaiting(nextWaiting);
      setWaitingReason(nextWaitingReason);
      setComments(getTaskComments(existingTask.id));

      initialSnapshotRef.current = JSON.stringify({
        taskType: existingTask.taskType,
        title: existingTask.title,
        description: existingTask.description || '',
        organizationId: existingTask.organizationId,
        priority: existingTask.priority,
        status: existingTask.status,
        assigneeId: leadId,
        assigneeIds: nextAssigneeIds,
        deadline: nextDeadline,
        selectedOpoId: nextSelectedOpoId,
        manualOpoText: nextManualOpoText,
        checklists: normalizedChecklists.groups,
        checklist: normalizedChecklists.items,
        attachments: nextAttachments.map((a) => a.id),
        linkedDocumentIds: nextLinkedDocIds,
        expertiseStatus: nextExpStatus,
        expertiseNumber: nextExpNum,
        plannedVisitDate: nextPlannedVisit,
        registryNumber: nextRegNum,
        registryDate: nextRegDate,
        fileName: nextFileName,
        nomenclatureId: nextNomId,
        projectId: nextProjId,
        isWaiting: nextWaiting,
        waitingReason: nextWaitingReason,
      });
    } else {
      const initialType: TaskType = taskDraftPreset?.taskType || 'expertiza_pb';
      const preset = TASK_TYPE_DEFAULT_PRESETS[initialType];
      const templateSteps = shouldAutoCreateChecklist(initialType)
        ? DEFAULT_CHECKLIST_TEMPLATES[initialType] || []
        : [];
      const suggestedNom = nomenclatureItems.find(
        (n) => n.status === 'active' && n.taskType === initialType
      );
      const nextTitle = taskDraftPreset?.title || preset.title;
      const nextOrgId = taskDraftPreset?.organizationId || organizations[0]?.id || '';
      const nextDeadline = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0];
      const nextSelectedOpo = taskDraftPreset?.opoId || '';
      const nextGroups: TaskChecklistGroup[] =
        templateSteps.length > 0
          ? [
              {
                id: DEFAULT_CHECKLIST_GROUP_ID,
                title: DEFAULT_CHECKLIST_GROUP_TITLE,
                sortOrder: 1,
              },
            ]
          : [];
      const nextItems: TaskChecklistItem[] = templateSteps.map((text, idx) => ({
        id: `cl-${Date.now()}-${idx}`,
        taskId: '',
        checklistId: DEFAULT_CHECKLIST_GROUP_ID,
        text,
        isChecked: false,
        sortOrder: idx + 1,
      }));
      const nextNomId = suggestedNom?.id || '';
      const nextProjId = taskDraftPreset?.projectId || '';

      setTaskType(initialType);
      setTitle(nextTitle);
      setTitleManuallyEdited(Boolean(taskDraftPreset?.title));
      setDescription('');
      setIsDescExpanded(false);

      setOrganizationId(nextOrgId);
      setPriority('medium');
      setStatus('new');
      setAssigneeId(currentUser.id);
      setAssigneeIds([currentUser.id]);
      setFormMode('wizard');
      setWizardStep(0);
      setDeadline(nextDeadline);
      setSelectedOpoId(nextSelectedOpo);
      setManualOpoText('');
      setAttachments([]);
      setLinkedDocumentIds([]);
      setChecklists(nextGroups);
      setChecklist(nextItems);
      setExpertiseStatus('planned');
      setExpertiseNumber('');
      setPlannedVisitDate('');
      setRegistryNumber('');
      setRegistryDate('');
      setFileName('');
      setNomenclatureId(nextNomId);
      setNomenclatureIndex(suggestedNom?.index || '');
      setProjectId(nextProjId);
      setIsWaiting(false);
      setWaitingReason('');
      setComments([]);

      initialSnapshotRef.current = JSON.stringify({
        taskType: initialType,
        title: nextTitle,
        description: '',
        organizationId: nextOrgId,
        priority: 'medium',
        status: 'new',
        assigneeId: currentUser.id,
        assigneeIds: [currentUser.id],
        deadline: nextDeadline,
        selectedOpoId: nextSelectedOpo,
        manualOpoText: '',
        checklists: nextGroups,
        checklist: nextItems,
        attachments: [],
        linkedDocumentIds: [],
        expertiseStatus: 'planned',
        expertiseNumber: '',
        plannedVisitDate: '',
        registryNumber: '',
        registryDate: '',
        fileName: '',
        nomenclatureId: nextNomId,
        projectId: nextProjId,
        isWaiting: false,
        waitingReason: '',
      });
    }

    setAttachmentError('');
    setError('');
    setFieldErrors({});
    setIsDiscardConfirmOpen(false);
    setActiveTab('main');
  }, [taskIdToEdit, isOpen, existingTask?.id, taskDraftPreset]);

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

      const templateSteps = shouldAutoCreateChecklist(newType)
        ? DEFAULT_CHECKLIST_TEMPLATES[newType] || []
        : [];
      setChecklists(
        templateSteps.length > 0
          ? [
              {
                id: DEFAULT_CHECKLIST_GROUP_ID,
                title: DEFAULT_CHECKLIST_GROUP_TITLE,
                sortOrder: 1,
              },
            ]
          : []
      );
      setChecklist(
        templateSteps.map((text, idx) => ({
          id: `cl-${Date.now()}-${idx}`,
          taskId: '',
          checklistId: DEFAULT_CHECKLIST_GROUP_ID,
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

  const handleAddChecklistGroup = (input: { title: string; presetItems?: string[] }) => {
    if (!input.title.trim() || isReadOnly) return;
    const next = createChecklistGroupInState(checklists, checklist, {
      title: input.title,
      taskId: existingTask?.id || '',
      presetItems: input.presetItems,
    });
    setChecklists(next.groups);
    setChecklist(next.items);
  };

  const handleRenameChecklistGroup = (groupId: string, nextTitle: string) => {
    if (!nextTitle.trim() || isReadOnly) return;
    const next = renameChecklistGroupInState(checklists, checklist, groupId, nextTitle);
    setChecklists(next.groups);
    setChecklist(next.items);
  };

  const handleDeleteChecklistGroup = (groupId: string) => {
    if (isReadOnly) return;
    const next = deleteChecklistGroupInState(checklists, checklist, groupId);
    setChecklists(next.groups);
    setChecklist(next.items);
  };

  const handleAddChecklistStep = (
    checklistId: string,
    input: {
      text: string;
      assigneeId?: string;
      dueDate?: string;
    }
  ) => {
    if (!input.text.trim() || isReadOnly) return;
    const next = addChecklistItemInState(checklists, checklist, {
      ...input,
      taskId: existingTask?.id || '',
      checklistId,
    });
    setChecklists(next.groups);
    setChecklist(next.items);
  };

  const handleToggleChecklistLocal = (id: string) => {
    if (isReadOnly) return;
    const nowIso = new Date().toISOString();
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextChecked = !item.isChecked;
        return {
          ...item,
          isChecked: nextChecked,
          checkedAt: nextChecked ? nowIso : undefined,
          checkedBy: nextChecked ? currentUser.id : undefined,
          checkedByName: nextChecked ? currentUser.fullName : undefined,
        };
      })
    );
  };

  const handleUpdateChecklistStep = (
    id: string,
    patch: Partial<
      Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>
    >
  ) => {
    if (isReadOnly) return;
    const nowIso = new Date().toISOString();
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextChecked = patch.isChecked !== undefined ? patch.isChecked : item.isChecked;
        return {
          ...item,
          text: patch.text !== undefined ? patch.text.trim() : item.text,
          isChecked: nextChecked,
          checkedAt:
            patch.isChecked !== undefined
              ? nextChecked
                ? item.checkedAt || nowIso
                : undefined
              : item.checkedAt,
          checkedBy:
            patch.isChecked !== undefined
              ? nextChecked
                ? item.checkedBy || currentUser.id
                : undefined
              : item.checkedBy,
          checkedByName:
            patch.isChecked !== undefined
              ? nextChecked
                ? item.checkedByName || currentUser.fullName
                : undefined
              : item.checkedByName,
          checklistId:
            patch.checklistId !== undefined ? patch.checklistId : item.checklistId,
          assigneeId:
            patch.assigneeId !== undefined ? patch.assigneeId || undefined : item.assigneeId,
          dueDate:
            patch.dueDate !== undefined ? patch.dueDate || undefined : item.dueDate,
        };
      })
    );
  };

  const handleToggleAllChecklist = (targetChecked: boolean, checklistId?: string) => {
    if (isReadOnly || checklist.length === 0) return;
    const nowIso = new Date().toISOString();

    setChecklist((prev) =>
      prev.map((item) => {
        if (
          checklistId &&
          (item.checklistId || DEFAULT_CHECKLIST_GROUP_ID) !== checklistId
        ) {
          return item;
        }
        return {
          ...item,
          isChecked: targetChecked,
          checkedAt: targetChecked ? item.checkedAt || nowIso : undefined,
          checkedBy: targetChecked ? item.checkedBy || currentUser.id : undefined,
          checkedByName: targetChecked ? item.checkedByName || currentUser.fullName : undefined,
        };
      })
    );
  };

  const handleDeleteChecklistStep = (id: string) => {
    if (isReadOnly) return;
    setChecklist((prev) =>
      prev
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, sortOrder: idx + 1 }))
    );
  };

  const handleReorderChecklistStep = (id: string, direction: 'up' | 'down') => {
    if (isReadOnly) return;
    setChecklist((prev) => reorderChecklistItemInGroup(prev, id, direction));
  };

  const handleAppendTemplateSteps = (checklistId?: string) => {
    if (isReadOnly) return;
    const next = appendTemplateStepsToChecklist(
      checklists,
      checklist,
      taskType,
      existingTask?.id || '',
      checklistId
    );
    if (next.addedCount === 0) return;
    setChecklists(next.groups);
    setChecklist(next.items);
  };

  const handleClearCompletedSteps = (checklistId?: string) => {
    if (isReadOnly) return;
    setChecklist((prev) =>
      prev
        .filter((item) => {
          if (
            checklistId &&
            (item.checklistId || DEFAULT_CHECKLIST_GROUP_ID) !== checklistId
          ) {
            return true;
          }
          return !item.isChecked;
        })
        .map((item, idx) => ({ ...item, sortOrder: idx + 1 }))
    );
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

  const handleAddComment = (
    text: string,
    mentions: string[],
    options: { attachments: TaskAttachment[]; notifyUsers: boolean }
  ) => {
    if ((!text.trim() && options.attachments.length === 0) || !existingTask || isReadOnly) return;
    try {
      const comm = addTaskComment(existingTask.id, text.trim(), mentions, options);
      setComments((prev) => [...prev, comm]);

      const { mentionIds, participantIds } = getTaskNotificationRecipients(
        existingTask,
        currentUser.id,
        mentions,
        options.notifyUsers
      );
      const notifiedIds = [...mentionIds, ...participantIds];
      if (notifiedIds.length > 0) {
        const names = notifiedIds
          .map((id) => users.find((u) => u.id === id)?.fullName)
          .filter(Boolean)
          .join(', ');
        addToast({
          type: 'info',
          title: 'Уведомления направлены',
          message: names || `Отправлено сотрудникам: ${notifiedIds.length}`,
        });
      } else if (options.notifyUsers) {
        addToast({
          type: 'warning',
          title: 'Уведомления не отправлены',
          message: 'Нет других участников задачи — отметьте сотрудника через @.',
        });
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка', message: err.message });
    }
  };

  const handleEditComment = (
    commentId: string,
    text: string,
    mentions: string[],
    attachmentsList: TaskAttachment[]
  ) => {
    if ((!text.trim() && attachmentsList.length === 0) || isReadOnly) return;
    try {
      const prevComment = comments.find((c) => c.id === commentId);
      const prevMentions = new Set(prevComment?.mentions || []);
      const updated = updateTaskComment(commentId, text.trim(), mentions, {
        attachments: attachmentsList,
      });
      if (updated) {
        setComments((prev) => prev.map((c) => (c.id === commentId ? updated : c)));
        const addedMentionIds = (updated.mentions || []).filter(
          (id) => id !== currentUser.id && !prevMentions.has(id)
        );
        if (addedMentionIds.length > 0) {
          const names = addedMentionIds
            .map((id) => users.find((u) => u.id === id)?.fullName)
            .filter(Boolean)
            .join(', ');
          addToast({
            type: 'info',
            title: 'Уведомление об упоминании направлено',
            message: names || `Отправлено сотрудникам: ${addedMentionIds.length}`,
          });
        }
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка', message: err.message });
    }
  };

  const handleDeleteComment = (commentId: string) => {
    try {
      if (deleteTaskComment(commentId)) {
        setComments((prev) => prev.filter((c) => c.id !== commentId));
      }
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка', message: err.message });
    }
  };

  const focusInvalidField = (field: 'title' | 'organizationId') => {
    setActiveTab('main');
    if (formMode === 'wizard') {
      setWizardStep(field === 'title' ? 0 : 1);
      window.requestAnimationFrame(() => {
        if (field === 'title') {
          wizardTitleInputRef.current?.focus();
        } else {
          wizardOrgTriggerRef.current?.focus();
        }
      });
    } else {
      window.requestAnimationFrame(() => {
        if (field === 'title') {
          fullTitleInputRef.current?.focus();
        } else {
          fullOrgSelectRef.current?.focus();
        }
      });
    }
  };

  const validateWizardStep = (stepIndex: number): boolean => {
    if (stepIndex === 0 && !title.trim()) {
      setFieldErrors((prev) => ({ ...prev, title: 'Укажите название задачи' }));
      window.requestAnimationFrame(() => wizardTitleInputRef.current?.focus());
      return false;
    }
    if (stepIndex === 1 && !organizationId) {
      setFieldErrors((prev) => ({ ...prev, organizationId: 'Выберите организацию (заказчика)' }));
      window.requestAnimationFrame(() => wizardOrgTriggerRef.current?.focus());
      return false;
    }
    return true;
  };

  const saveTaskPayload = (overrideStatus?: TaskStatus) => {
    const nextErrors: { title?: string; organizationId?: string } = {};
    if (!title.trim()) {
      nextErrors.title = 'Укажите название задачи';
    }
    if (!organizationId) {
      nextErrors.organizationId = 'Выберите организацию (заказчика)';
    }

    if (nextErrors.title || nextErrors.organizationId) {
      setFieldErrors(nextErrors);
      setError('');
      focusInvalidField(nextErrors.title ? 'title' : 'organizationId');
      return;
    }

    setFieldErrors({});
    setError('');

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
      assigneeIds: Array.from(new Set([assigneeId, ...assigneeIds].filter(Boolean))),
      headExecutorId: assigneeId,
      authorId: existingTask?.authorId || currentUser.id,
      deadline: deadline
        ? new Date(deadline).toISOString()
        : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      tags: existingTask?.tags || [],
      expertiseStatus,
      expertiseNumber: expertiseNumber.trim() || undefined,
      plannedVisitDate: plannedVisitDate || undefined,
      registryNumber: registryNumber.trim() || undefined,
      registryDate: registryDate || undefined,
      fileName: fileName.trim() || attachments[0]?.name || undefined,
      attachments,
      linkedDocumentIds,
      nomenclatureId: nomenclatureId || undefined,
      nomenclatureIndex: nomenclatureIndex || undefined,
      projectId: projectId || undefined,
      projectStageId: existingTask?.projectStageId,
      dependsOnTaskIds: existingTask?.dependsOnTaskIds,
      predecessorId: existingTask?.predecessorId,
      projectTemplateId: existingTask?.projectTemplateId,
      isWaiting,
      waitingReason: isWaiting ? waitingReason.trim() || WAITING_REASON_PRESETS[1] : undefined,
      archived: existingTask?.archived,
      checklists,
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

  const currentPriorityMeta =
    PRIORITY_OPTIONS.find((p) => p.value === priority) || PRIORITY_OPTIONS[1];
  const currentStatusMeta = TASK_STATUS_META[status] || TASK_STATUS_META.new;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/55 backdrop-blur-xs animate-in fade-in"
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={dialogTitleId}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 focus:outline-none"
      >
        {/* Top Modal Header */}
        <div className="px-6 pt-5 pb-4 flex items-start justify-between bg-white dark:bg-slate-900">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-100 dark:border-blue-900 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <CheckSquare className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id={dialogTitleId}
                  className="text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight"
                >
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
                {isWaiting && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <Hourglass className="w-3 h-3" />
                    <span>Ожидание{waitingReason ? `: ${waitingReason}` : ''}</span>
                  </span>
                )}
                {existingTask?.archived && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                    <Archive className="w-3 h-3" />
                    <span>Архив</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {TASK_TYPE_LABELS[taskType]?.label} • Чек-листы ({checklists.length}):{' '}
                {completedSteps} из {checklist.length}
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
              onClick={requestClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 relative z-10" aria-hidden="true" />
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
            onClick={() => setActiveTab('checklists')}
            className={`py-2.5 border-b-2 text-sm font-medium transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === 'checklists'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
            <span>
              Чек-листы ({completedSteps}/{checklist.length})
            </span>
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
            <span>Документы ({attachments.length + linkedDocumentIds.length})</span>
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
              {/* Mode Switcher: Пошаговое заполнение / Все поля */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {formMode === 'wizard'
                    ? 'Пошаговое заполнение карточки задачи'
                    : 'Редактирование всех полей на одном экране'}
                </span>
                <div
                  role="group"
                  aria-label="Режим заполнения карточки задачи"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={formMode === 'wizard'}
                    onClick={() => setFormMode('wizard')}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      formMode === 'wizard'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Пошагово</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={formMode === 'full'}
                    onClick={() => setFormMode('full')}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      formMode === 'full'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-sky-400 shadow-xs border border-slate-200/80 dark:border-slate-700'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>Все поля</span>
                  </button>
                </div>
              </div>

              {formMode === 'wizard' ? (
                <TaskCardWizard
                  isEditMode={Boolean(existingTask)}
                  isReadOnly={isReadOnly}
                  isExpertise={Boolean(isExpertise)}
                  showOpoSection={showOpoSection}
                  taskType={taskType}
                  onTaskTypeChange={handleTaskTypeChange}
                  title={title}
                  onTitleChange={(nextTitle) => {
                    setTitle(nextTitle);
                    setTitleManuallyEdited(nextTitle.trim().length > 0);
                    if (nextTitle.trim()) {
                      setFieldErrors((prev) => ({ ...prev, title: undefined }));
                    }
                  }}
                  priority={priority}
                  onPriorityChange={setPriority}
                  status={status}
                  onStatusChange={setStatus}
                  organizationId={organizationId}
                  onOrganizationChange={(nextOrgId) => {
                    setOrganizationId(nextOrgId);
                    setSelectedOpoId('');
                    if (nextOrgId) {
                      setFieldErrors((prev) => ({ ...prev, organizationId: undefined }));
                    }
                    if (
                      projectId &&
                      projects.some((p) => p.id === projectId && p.organizationId !== nextOrgId)
                    ) {
                      setProjectId('');
                    }
                  }}
                  organizations={organizations}
                  selectedOpoId={selectedOpoId}
                  onSelectedOpoIdChange={setSelectedOpoId}
                  manualOpoText={manualOpoText}
                  onManualOpoTextChange={setManualOpoText}
                  clientOpos={clientOpos}
                  nomenclatureId={nomenclatureId}
                  onNomenclatureChange={(id, index) => {
                    setNomenclatureId(id);
                    setNomenclatureIndex(index);
                  }}
                  nomenclatureItems={nomenclatureItems}
                  projects={projects}
                  projectId={projectId}
                  onProjectChange={setProjectId}
                  expertiseNumber={expertiseNumber}
                  onExpertiseNumberChange={setExpertiseNumber}
                  onAutoNumber={handleAutoNumber}
                  assigneeId={assigneeId}
                  onAssigneeChange={setAssigneeId}
                  assigneeIds={assigneeIds}
                  onAssigneeIdsChange={setAssigneeIds}
                  users={users}
                  deadline={deadline}
                  onDeadlineChange={setDeadline}
                  checklists={checklists}
                  checklist={checklist}
                  onAddChecklistGroup={handleAddChecklistGroup}
                  onRenameChecklistGroup={handleRenameChecklistGroup}
                  onDeleteChecklistGroup={handleDeleteChecklistGroup}
                  onAddChecklistStep={handleAddChecklistStep}
                  onToggleChecklistStep={handleToggleChecklistLocal}
                  onUpdateChecklistStep={handleUpdateChecklistStep}
                  onDeleteChecklistStep={handleDeleteChecklistStep}
                  onReorderChecklistStep={handleReorderChecklistStep}
                  onToggleAllChecklist={handleToggleAllChecklist}
                  onAppendTemplateSteps={handleAppendTemplateSteps}
                  onClearCompletedSteps={handleClearCompletedSteps}
                  expertiseStatus={expertiseStatus}
                  onExpertiseStatusChange={setExpertiseStatus}
                  plannedVisitDate={plannedVisitDate}
                  onPlannedVisitDateChange={setPlannedVisitDate}
                  description={description}
                  onDescriptionChange={setDescription}
                  attachments={attachments}
                  attachmentError={attachmentError}
                  taskUploadItem={taskUploadItem}
                  onFilesSelected={handleFilesSelected}
                  onCancelUpload={handleCancelTaskUpload}
                  onRemoveAttachment={handleRemoveAttachment}
                  onOpenDocxModal={() => setIsDocxModalOpen(true)}
                  onSubmit={() => saveTaskPayload()}
                  currentStep={wizardStep}
                  onStepChange={setWizardStep}
                  fieldErrors={fieldErrors}
                  onValidateStep={validateWizardStep}
                  titleInputRef={wizardTitleInputRef}
                  orgTriggerRef={wizardOrgTriggerRef}
                />
              ) : (
                <>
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
                <label
                  htmlFor="full-task-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Название задачи <span className="text-[#BA2138] dark:text-rose-400">*</span>
                </label>
                <input
                  ref={fullTitleInputRef}
                  id="full-task-title"
                  type="text"
                  disabled={isReadOnly}
                  value={title}
                  aria-invalid={Boolean(fieldErrors.title)}
                  aria-describedby={fieldErrors.title ? 'full-task-title-error' : undefined}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleManuallyEdited(e.target.value.trim().length > 0);
                    if (e.target.value.trim()) {
                      setFieldErrors((prev) => ({ ...prev, title: undefined }));
                    }
                  }}
                  placeholder="Введите название задачи..."
                  className={`w-full h-10 px-3.5 text-sm rounded-xl border bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 font-medium ${
                    fieldErrors.title
                      ? 'border-[#BA2138] dark:border-rose-500 focus:ring-[#BA2138]/25 focus:border-[#BA2138]'
                      : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500/25 focus:border-blue-500'
                  }`}
                />
                {fieldErrors.title && (
                  <p
                    id="full-task-title-error"
                    role="alert"
                    className="mt-1.5 text-xs font-medium text-[#BA2138] dark:text-rose-400"
                  >
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              {/* Row 3: Организация (заказчик) + Срок выполнения */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="full-task-org"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Организация (заказчик) <span className="text-[#BA2138] dark:text-rose-400">*</span>
                  </label>
                  <div
                    className={`flex items-center rounded-xl border bg-white dark:bg-slate-800 focus-within:ring-2 overflow-hidden h-10 ${
                      fieldErrors.organizationId
                        ? 'border-[#BA2138] dark:border-rose-500 focus-within:ring-[#BA2138]/25 focus-within:border-[#BA2138]'
                        : 'border-slate-200 dark:border-slate-700 focus-within:ring-blue-500/25 focus-within:border-blue-500'
                    }`}
                  >
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <select
                      ref={fullOrgSelectRef}
                      id="full-task-org"
                      disabled={isReadOnly}
                      value={organizationId}
                      aria-invalid={Boolean(fieldErrors.organizationId)}
                      aria-describedby={
                        fieldErrors.organizationId ? 'full-task-org-error' : undefined
                      }
                      onChange={(e) => {
                        setOrganizationId(e.target.value);
                        setSelectedOpoId('');
                        if (e.target.value) {
                          setFieldErrors((prev) => ({ ...prev, organizationId: undefined }));
                        }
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
                  {fieldErrors.organizationId && (
                    <p
                      id="full-task-org-error"
                      role="alert"
                      className="mt-1.5 text-xs font-medium text-[#BA2138] dark:text-rose-400"
                    >
                      {fieldErrors.organizationId}
                    </p>
                  )}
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

              {/* Row 4.5: Проект + Режим ожидания от заказчика */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Проект / комплекс работ
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 focus-within:ring-2 focus-within:ring-blue-500/25 focus-within:border-blue-500 overflow-hidden h-10">
                    <div className="pl-3 pr-2.5 py-2 border-r border-slate-100 dark:border-slate-700 text-sky-500 flex items-center">
                      <FolderKanban className="w-4 h-4" />
                    </div>
                    <select
                      disabled={isReadOnly}
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                      className="w-full h-full px-3 text-sm bg-transparent text-slate-900 dark:text-white focus:outline-none cursor-pointer"
                    >
                      <option value="">Без привязки к проекту</option>
                      {projects
                        .filter(
                          (p) =>
                            (!organizationId || p.organizationId === organizationId || p.id === projectId) &&
                            p.status !== 'cancelled'
                        )
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.number} — {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col justify-end">
                  <label className="flex items-center gap-2.5 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      disabled={isReadOnly}
                      checked={isWaiting}
                      onChange={(e) => setIsWaiting(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <Hourglass className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Ожидание документов / действий заказчика
                    </span>
                  </label>
                </div>
              </div>

              {isWaiting && (
                <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {WAITING_REASON_PRESETS.map((presetReason) => (
                      <button
                        key={presetReason}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => setWaitingReason(presetReason)}
                        className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${
                          waitingReason === presetReason
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-100/60'
                        }`}
                      >
                        {presetReason}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={waitingReason}
                    onChange={(e) => setWaitingReason(e.target.value)}
                    placeholder="Укажите причину ожидания..."
                    className="w-full h-9 px-3 text-xs rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {existingTask && (
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-3.5 py-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Постановщик:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {users.find((u) => u.id === existingTask.authorId)?.fullName || 'Система'}
                    </strong>
                  </span>
                  <span>
                    Создана:{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {new Date(existingTask.createdAt).toLocaleDateString('ru-RU')}
                    </strong>
                  </span>
                  {existingTask.completedAt && (
                    <span>
                      Завершена:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {new Date(existingTask.completedAt).toLocaleDateString('ru-RU')}
                        {existingTask.completedByName ? ` (${existingTask.completedByName})` : ''}
                      </strong>
                    </span>
                  )}
                </div>
              )}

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

              {/* Row 5: Чек-листы и подзадачи */}
              <TaskChecklistsManager
                checklists={checklists}
                items={checklist}
                taskType={taskType}
                users={users}
                isReadOnly={isReadOnly}
                onAddChecklist={handleAddChecklistGroup}
                onRenameChecklist={handleRenameChecklistGroup}
                onDeleteChecklist={handleDeleteChecklistGroup}
                onAddItem={handleAddChecklistStep}
                onToggleItem={handleToggleChecklistLocal}
                onUpdateItem={handleUpdateChecklistStep}
                onDeleteItem={handleDeleteChecklistStep}
                onReorderItem={handleReorderChecklistStep}
                onToggleAllItems={handleToggleAllChecklist}
                onAppendTemplate={handleAppendTemplateSteps}
                onClearCompleted={handleClearCompletedSteps}
              />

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
                      onChange={(e) => setDescription(e.target.value)}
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
                      Вложить в задачу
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
                </>
              )}
            </div>
          )}

          {/* TAB 2: ЧЕК-ЛИСТЫ */}
          {activeTab === 'checklists' && (
            <TaskChecklistsManager
              checklists={checklists}
              items={checklist}
              taskType={taskType}
              users={users}
              isReadOnly={isReadOnly}
              onAddChecklist={handleAddChecklistGroup}
              onRenameChecklist={handleRenameChecklistGroup}
              onDeleteChecklist={handleDeleteChecklistGroup}
              onAddItem={handleAddChecklistStep}
              onToggleItem={handleToggleChecklistLocal}
              onUpdateItem={handleUpdateChecklistStep}
              onDeleteItem={handleDeleteChecklistStep}
              onReorderItem={handleReorderChecklistStep}
              onToggleAllItems={handleToggleAllChecklist}
              onAppendTemplate={handleAppendTemplateSteps}
              onClearCompleted={handleClearCompletedSteps}
            />
          )}

          {/* TAB 3: ДОКУМЕНТЫ */}
          {activeTab === 'documents' && (() => {
            const linkedCentralDocs = documents.filter((d) =>
              linkedDocumentIds.includes(d.id)
            );
            return (
            <div className="space-y-4">
              {/* Centralized Registry Received Documents */}
              <div className="p-3.5 rounded-2xl border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                      <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Полученные документы (централизованный реестр) — {linkedCentralDocs.length}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Файл регистрируется в общем реестре организации и автоматически привязывается к ОПО задачи.
                    </div>
                  </div>
                  {!isReadOnly && (
                    <PearlButton
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!organizationId}
                      icon={<FileCheck2 className="w-4 h-4" />}
                      onClick={() => setIsAddReceivedDocOpen(true)}
                    >
                      Добавить в реестр
                    </PearlButton>
                  )}
                </div>

                {linkedCentralDocs.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                    {linkedCentralDocs.map((doc) => {
                      const docOpo = doc.hazardObjectId
                        ? hazardObjects.find((o) => o.id === doc.hazardObjectId)
                        : undefined;
                      return (
                        <div
                          key={doc.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {doc.docType}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                              <span className="truncate">{doc.fileName}</span>
                              {docOpo && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 font-medium">
                                  ОПО: {docOpo.name}
                                </span>
                              )}
                              {doc.endDate && (
                                <span>
                                  до {new Date(doc.endDate).toLocaleDateString('ru-RU')}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {doc.fileDataUrl && (
                              <a
                                href={doc.fileDataUrl}
                                download={doc.fileName}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                title="Скачать файл"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                            )}
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (existingTask) {
                                    unlinkDocumentFromTask(existingTask.id, doc.id);
                                  }
                                  setLinkedDocumentIds((prev) =>
                                    prev.filter((id) => id !== doc.id)
                                  );
                                }}
                                className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                                title="Отвязать документ от задачи"
                              >
                                <X className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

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
            );
          })()}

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

          {/* TAB 4: КОММЕНТАРИИ К ЗАДАЧЕ (только для существующей задачи) */}
          {activeTab === 'comments' && existingTask && (
            <TaskCommentsSection
              task={existingTask}
              comments={comments}
              users={users}
              currentUser={currentUser}
              isReadOnly={isReadOnly}
              onAdd={handleAddComment}
              onEdit={handleEditComment}
              onDelete={handleDeleteComment}
              maxHeightClass="max-h-[400px]"
              autoFocusInput
            />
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
          <div className="flex items-center gap-2 flex-wrap">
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
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const cloned = cloneTask(existingTask.id);
                    if (cloned) {
                      setSelectedTaskId(cloned.id);
                    }
                  }}
                  icon={<Copy className="w-3.5 h-3.5" />}
                >
                  Копировать
                </PearlButton>

                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => setTaskArchived(existingTask.id, !existingTask.archived)}
                  icon={
                    existingTask.archived ? (
                      <ArchiveRestore className="w-3.5 h-3.5" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )
                  }
                >
                  {existingTask.archived ? 'Из архива' : 'В архив'}
                </PearlButton>

                {existingTask.status !== 'done' && (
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
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <PearlButton
              variant="secondary"
              size="md"
              onClick={requestClose}
            >
              Отмена
            </PearlButton>
            {!isReadOnly && !(activeTab === 'main' && formMode === 'wizard') && (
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
              tags: [],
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

      <AddReceivedDocumentModal
        isOpen={isAddReceivedDocOpen}
        onClose={() => setIsAddReceivedDocOpen(false)}
        taskId={existingTask?.id}
        organizationId={organizationId}
        defaultOpoId={selectedOpoId}
        alreadyLinkedDocIds={linkedDocumentIds}
        onDocumentLinked={(doc) => {
          setLinkedDocumentIds((prev) => Array.from(new Set([...prev, doc.id])));
        }}
      />

      <ConfirmDialog
        isOpen={isDiscardConfirmOpen}
        title="Несохранённые изменения"
        message="В карточке задачи есть несохранённые изменения. Закрыть окно без сохранения?"
        confirmText="Закрыть без сохранения"
        cancelText="Продолжить редактирование"
        isDestructive
        zIndexClass="z-[70]"
        onConfirm={() => {
          setIsDiscardConfirmOpen(false);
          onClose();
        }}
        onCancel={() => setIsDiscardConfirmOpen(false)}
      />
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
