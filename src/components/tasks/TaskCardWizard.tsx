import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Building2,
  Calendar,
  FileText,
  FolderKanban,
  Hash,
  Paperclip,
  Plus,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  ExpertiseLifecycleStatus,
  HazardObject,
  NomenclatureItem,
  Organization,
  Project,
  TaskAttachment,
  TaskChecklistGroup,
  TaskChecklistItem,
  TaskPriority,
  TaskStatus,
  TaskType,
  User,
} from '../../types';
import {
  EXPERTISE_LIFECYCLE_LABELS,
  TASK_STATUS_META,
  TASK_TYPE_LABELS,
  TASK_WORKFLOW_STATUSES,
} from '../../lib/checklist-templates';
import { TaskChecklistsManager } from './TaskChecklistsManager';
import { FileDropZone, type UploadDropzoneItem } from '../ui/file-drop-zone';
import { PearlButton } from '../ui/pearl-button';
import {
  MultistepForm,
  MultistepFormStep,
  multistepFadeInUp,
} from '@/components/ui/multistep-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

const WIZARD_STEPS: MultistepFormStep[] = [
  {
    id: 'basics',
    title: 'Тип и задача',
    description: 'Выберите вид работ, приоритет и сформулируйте название карточки',
  },
  {
    id: 'client',
    title: 'Заказчик и ОПО',
    description: 'Привяжите организацию, опасный объект и номенклатуру дел',
  },
  {
    id: 'team',
    title: 'Команда и срок',
    description: 'Назначьте ответственного, соисполнителей, дедлайн и теги',
  },
  {
    id: 'checklist',
    title: 'Чек-лист',
    description: 'Настройте этапы выполнения задачи и подзадачи',
  },
  {
    id: 'details',
    title: 'Описание и файлы',
    description: 'Добавьте примечания, вложения и проверьте сводку перед сохранением',
  },
];

const PRIORITY_CARDS: {
  value: TaskPriority;
  label: string;
  hint: string;
  dotClass: string;
}[] = [
  {
    value: 'high',
    label: 'Высокий',
    hint: 'Срочный контроль и выезд',
    dotClass: 'bg-rose-500',
  },
  {
    value: 'medium',
    label: 'Средний',
    hint: 'Плановая работа по графику',
    dotClass: 'bg-amber-400',
  },
  {
    value: 'low',
    label: 'Низкий',
    hint: 'Без жёсткой срочности',
    dotClass: 'bg-emerald-500',
  },
];

const QUICK_TAGS = ['ЭПБ', 'ПМЛА', 'Аудит', 'Декларация ПБ', 'Резервуары', 'Котёл', 'РТН', 'Договор'];

const MAX_ATTACHMENT_SIZE = 50 * 1024 * 1024;

const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
};

const addDaysIso = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];
};

export interface TaskCardWizardProps {
  isEditMode: boolean;
  isReadOnly: boolean;
  isExpertise: boolean;
  showOpoSection: boolean;
  taskType: TaskType;
  onTaskTypeChange: (nextType: TaskType) => void;
  title: string;
  onTitleChange: (nextTitle: string) => void;
  priority: TaskPriority;
  onPriorityChange: (nextPriority: TaskPriority) => void;
  status: TaskStatus;
  onStatusChange: (nextStatus: TaskStatus) => void;
  organizationId: string;
  onOrganizationChange: (nextOrgId: string) => void;
  organizations: Organization[];
  selectedOpoId: string;
  onSelectedOpoIdChange: (nextOpoId: string) => void;
  manualOpoText: string;
  onManualOpoTextChange: (nextText: string) => void;
  clientOpos: HazardObject[];
  nomenclatureId: string;
  onNomenclatureChange: (id: string, index: string) => void;
  nomenclatureItems: NomenclatureItem[];
  projects: Project[];
  projectId: string;
  onProjectChange: (nextProjectId: string) => void;
  expertiseNumber: string;
  onExpertiseNumberChange: (nextNum: string) => void;
  onAutoNumber: () => void;
  assigneeId: string;
  onAssigneeChange: (nextUserId: string) => void;
  assigneeIds: string[];
  onAssigneeIdsChange: (nextIds: string[]) => void;
  users: User[];
  deadline: string;
  onDeadlineChange: (nextDate: string) => void;
  tags: string[];
  onTagsChange: (nextTags: string[]) => void;
  checklists: TaskChecklistGroup[];
  checklist: TaskChecklistItem[];
  onAddChecklistGroup: (input: { title: string; presetItems?: string[] }) => void;
  onRenameChecklistGroup: (groupId: string, title: string) => void;
  onDeleteChecklistGroup: (groupId: string) => void;
  onAddChecklistStep: (
    checklistId: string,
    input: { text: string; assigneeId?: string; dueDate?: string }
  ) => void;
  onToggleChecklistStep: (id: string) => void;
  onUpdateChecklistStep: (
    id: string,
    patch: Partial<
      Pick<TaskChecklistItem, 'text' | 'isChecked' | 'assigneeId' | 'dueDate' | 'checklistId'>
    >
  ) => void;
  onDeleteChecklistStep: (id: string) => void;
  onReorderChecklistStep: (id: string, direction: 'up' | 'down') => void;
  onToggleAllChecklist: (targetChecked: boolean, checklistId?: string) => void;
  onAppendTemplateSteps: (checklistId: string) => void;
  onClearCompletedSteps: (checklistId: string) => void;
  expertiseStatus: ExpertiseLifecycleStatus;
  onExpertiseStatusChange: (next: ExpertiseLifecycleStatus) => void;
  plannedVisitDate: string;
  onPlannedVisitDateChange: (next: string) => void;
  description: string;
  onDescriptionChange: (nextDesc: string) => void;
  attachments: TaskAttachment[];
  attachmentError: string;
  taskUploadItem: UploadDropzoneItem | null;
  onFilesSelected: (files: FileList | File[] | null) => void;
  onCancelUpload: () => void;
  onRemoveAttachment: (id: string) => void;
  onOpenDocxModal: () => void;
  onSubmit: () => void;
}

export const TaskCardWizard: React.FC<TaskCardWizardProps> = ({
  isEditMode,
  isReadOnly,
  isExpertise,
  showOpoSection,
  taskType,
  onTaskTypeChange,
  title,
  onTitleChange,
  priority,
  onPriorityChange,
  status,
  onStatusChange,
  organizationId,
  onOrganizationChange,
  organizations,
  selectedOpoId,
  onSelectedOpoIdChange,
  manualOpoText,
  onManualOpoTextChange,
  clientOpos,
  nomenclatureId,
  onNomenclatureChange,
  nomenclatureItems,
  projects,
  projectId,
  onProjectChange,
  expertiseNumber,
  onExpertiseNumberChange,
  onAutoNumber,
  assigneeId,
  onAssigneeChange,
  assigneeIds,
  onAssigneeIdsChange,
  users,
  deadline,
  onDeadlineChange,
  tags,
  onTagsChange,
  checklists,
  checklist,
  onAddChecklistGroup,
  onRenameChecklistGroup,
  onDeleteChecklistGroup,
  onAddChecklistStep,
  onToggleChecklistStep,
  onUpdateChecklistStep,
  onDeleteChecklistStep,
  onReorderChecklistStep,
  onToggleAllChecklist,
  onAppendTemplateSteps,
  onClearCompletedSteps,
  expertiseStatus,
  onExpertiseStatusChange,
  plannedVisitDate,
  onPlannedVisitDateChange,
  description,
  onDescriptionChange,
  attachments,
  attachmentError,
  taskUploadItem,
  onFilesSelected,
  onCancelUpload,
  onRemoveAttachment,
  onOpenDocxModal,
  onSubmit,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [customTagInput, setCustomTagInput] = useState('');

  const activeNomenclature = useMemo(
    () => nomenclatureItems.filter((item) => item.status === 'active'),
    [nomenclatureItems]
  );

  const selectedOrg = useMemo(
    () => organizations.find((org) => org.id === organizationId),
    [organizations, organizationId]
  );

  const selectedOpo = useMemo(
    () => clientOpos.find((opo) => opo.id === selectedOpoId),
    [clientOpos, selectedOpoId]
  );

  const leadUser = useMemo(
    () => users.find((user) => user.id === assigneeId),
    [users, assigneeId]
  );

  const orgProjects = useMemo(
    () =>
      projects.filter(
        (p) => (!organizationId || p.organizationId === organizationId) && p.status !== 'cancelled'
      ),
    [projects, organizationId]
  );

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId),
    [projects, projectId]
  );

  const isStepValid = useMemo(() => {
    switch (currentStep) {
      case 0:
        return title.trim().length > 0;
      case 1:
        return organizationId.trim().length > 0;
      case 2:
        return Boolean(assigneeId);
      case 3:
        return true;
      case 4:
        return title.trim().length > 0 && organizationId.trim().length > 0;
      default:
        return true;
    }
  }, [currentStep, title, organizationId, assigneeId]);

  const toggleCoExecutor = (userId: string) => {
    if (isReadOnly) return;
    if (userId === assigneeId) return; // Ответственный всегда входит в команду
    const next = assigneeIds.includes(userId)
      ? assigneeIds.filter((id) => id !== userId)
      : [...assigneeIds, userId];
    onAssigneeIdsChange(Array.from(new Set([assigneeId, ...next].filter(Boolean))));
  };

  const toggleTag = (tag: string) => {
    if (isReadOnly) return;
    if (tags.includes(tag)) {
      onTagsChange(tags.filter((t) => t !== tag));
    } else {
      onTagsChange([...tags, tag]);
    }
  };

  const handleAddCustomTag = () => {
    const trimmed = customTagInput.trim();
    if (!trimmed || isReadOnly) return;
    if (!tags.includes(trimmed)) {
      onTagsChange([...tags, trimmed]);
    }
    setCustomTagInput('');
  };

  return (
    <MultistepForm
      steps={WIZARD_STEPS}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      onNext={() => setCurrentStep((prev) => Math.min(WIZARD_STEPS.length - 1, prev + 1))}
      onPrev={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
      onSubmit={onSubmit}
      isStepValid={isStepValid}
      allowJumpToAnyStep={isEditMode}
      submitLabel={isEditMode ? 'Сохранить изменения' : 'Создать задачу'}
      readOnly={isReadOnly}
    >
      {/* STEP 1: Тип и параметры задачи (Аккордеон) */}
      {currentStep === 0 && (() => {
        const selectedPriorityMeta =
          PRIORITY_CARDS.find((opt) => opt.value === priority) || PRIORITY_CARDS[1];

        return (
          <Accordion type="multiple" defaultValue={['task-details']} className="space-y-2.5">
            <AccordionItem value="task-type">
              <AccordionTrigger
                badge={
                  <span className="rounded-md border border-blue-200/80 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-[#0358A1] dark:border-blue-800/60 dark:bg-blue-950/60 dark:text-sky-300">
                    {TASK_TYPE_LABELS[taskType]?.label || taskType}
                  </span>
                }
                subtitle="Нажмите, чтобы выбрать другой вид работ или направление ЭПБ"
              >
                Вид работ / тип задачи <span className="text-rose-500">*</span>
              </AccordionTrigger>
              <AccordionContent>
                <RadioGroup
                  value={taskType}
                  onValueChange={(value) => {
                    if (!isReadOnly) onTaskTypeChange(value as TaskType);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  {Object.entries(TASK_TYPE_LABELS).map(([key, meta], index) => {
                    const isSelected = taskType === key;
                    return (
                      <motion.label
                        key={key}
                        htmlFor={`wizard-type-${key}`}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0, transition: { delay: 0.015 * index } }}
                        className={cn(
                          'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors text-xs sm:text-[13px]',
                          isSelected
                            ? 'border-primary bg-primary/5 text-foreground font-medium'
                            : 'border-border hover:bg-accent/50 text-foreground',
                          isReadOnly && 'opacity-75 cursor-default'
                        )}
                      >
                        <RadioGroupItem
                          value={key}
                          id={`wizard-type-${key}`}
                          disabled={isReadOnly}
                        />
                        <span className="leading-snug">{meta.label}</span>
                      </motion.label>
                    );
                  })}
                </RadioGroup>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="task-details">
              <AccordionTrigger
                badge={
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DFE6ED] bg-white px-2 py-0.5 text-[11px] font-medium text-[#345064] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <span
                      className={cn('h-2 w-2 rounded-full shrink-0', selectedPriorityMeta.dotClass)}
                    />
                    <span>{selectedPriorityMeta.label} приоритет</span>
                  </span>
                }
                subtitle={title.trim() || 'Укажите название задачи и приоритет выполнения'}
              >
                Название и параметры задачи <span className="text-rose-500">*</span>
              </AccordionTrigger>
              <AccordionContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="wizard-task-title">
                    Название задачи <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="wizard-task-title"
                    disabled={isReadOnly}
                    value={title}
                    onChange={(e) => onTitleChange(e.target.value)}
                    placeholder="Например: Провести экспертизу ПБ резервуарного парка..."
                    className="rounded-xl"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Приоритет выполнения</Label>
                  <RadioGroup
                    value={priority}
                    onValueChange={(value) => {
                      if (!isReadOnly) onPriorityChange(value as TaskPriority);
                    }}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                  >
                    {PRIORITY_CARDS.map((opt) => {
                      const isSelected = priority === opt.value;
                      return (
                        <label
                          key={opt.value}
                          htmlFor={`wizard-priority-${opt.value}`}
                          className={cn(
                            'flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition-colors',
                            isSelected
                              ? 'border-primary bg-primary/5'
                              : 'border-border hover:bg-accent/40',
                            isReadOnly && 'opacity-75 cursor-default'
                          )}
                        >
                          <RadioGroupItem
                            value={opt.value}
                            id={`wizard-priority-${opt.value}`}
                            disabled={isReadOnly}
                            className="mt-0.5"
                          />
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <span className={cn('w-2 h-2 rounded-full shrink-0', opt.dotClass)} />
                              <span>{opt.label}</span>
                            </div>
                            <p className="text-[11px] text-muted-foreground leading-snug">
                              {opt.hint}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </RadioGroup>
                </div>

                {isEditMode && (
                  <div className="space-y-2">
                    <Label htmlFor="wizard-task-status">Текущий статус</Label>
                    {status === 'cancelled' ? (
                      <div className="h-10 px-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 flex items-center gap-2 text-sm font-medium">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
                        <span>Отменена</span>
                      </div>
                    ) : (
                      <Select
                        disabled={isReadOnly}
                        value={status}
                        onValueChange={(value) => onStatusChange(value as TaskStatus)}
                      >
                        <SelectTrigger id="wizard-task-status" className="rounded-xl">
                          <SelectValue placeholder="Выберите статус" />
                        </SelectTrigger>
                        <SelectContent>
                          {TASK_WORKFLOW_STATUSES.map((st) => (
                            <SelectItem key={st} value={st}>
                              {TASK_STATUS_META[st].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        );
      })()}

      {/* STEP 2: Заказчик, ОПО и Номенклатура */}
      {currentStep === 1 && (
        <div className="space-y-4">
          <motion.div variants={multistepFadeInUp} className="space-y-2">
            <Label htmlFor="wizard-org-select">
              Организация (заказчик) <span className="text-rose-500">*</span>
            </Label>
            <Select
              disabled={isReadOnly}
              value={organizationId || '__none__'}
              onValueChange={(val) => onOrganizationChange(val === '__none__' ? '' : val)}
            >
              <SelectTrigger id="wizard-org-select" className="rounded-xl">
                <div className="flex items-center gap-2 truncate">
                  <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Выберите организацию..." />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">Выберите организацию...</SelectItem>
                {organizations.map((org) => (
                  <SelectItem key={org.id} value={org.id}>
                    {org.name} (ИНН: {org.inn})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedOrg && (
              <div className="rounded-xl border border-border/80 bg-muted/35 px-3 py-2 text-xs text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                <span>ИНН: <strong className="text-foreground">{selectedOrg.inn}</strong></span>
                {selectedOrg.kpp && <span>КПП: <strong className="text-foreground">{selectedOrg.kpp}</strong></span>}
                {selectedOrg.legalAddress && (
                  <span className="truncate max-w-full">{selectedOrg.legalAddress}</span>
                )}
              </div>
            )}
          </motion.div>

          {showOpoSection && (
            <motion.div
              variants={multistepFadeInUp}
              className="p-3.5 rounded-2xl border border-border bg-muted/25 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-primary" />
                  <Label className="text-xs font-semibold">
                    Привязка к ОПО
                  </Label>
                </div>
                {clientOpos.length === 0 && (
                  <span className="text-[11px] text-amber-600 dark:text-amber-400">
                    У выбранной организации нет ОПО в реестре
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="wizard-opo-select" className="text-xs text-muted-foreground">
                    Из реестра организации
                  </Label>
                  <Select
                    disabled={isReadOnly || clientOpos.length === 0}
                    value={selectedOpoId || '__none__'}
                    onValueChange={(val) => onSelectedOpoIdChange(val === '__none__' ? '' : val)}
                  >
                    <SelectTrigger id="wizard-opo-select" className="rounded-xl h-9 text-xs">
                      <SelectValue placeholder="— Без привязки к ОПО —" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— Без привязки к ОПО из реестра —</SelectItem>
                      {clientOpos.map((opo) => (
                        <SelectItem key={opo.id} value={opo.id}>
                          [{opo.hazardClass} кл.] {opo.name} ({opo.regNumber || 'б/н'})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wizard-opo-manual" className="text-xs text-muted-foreground">
                    Или укажите вручную
                  </Label>
                  <Input
                    id="wizard-opo-manual"
                    disabled={isReadOnly}
                    value={manualOpoText}
                    onChange={(e) => onManualOpoTextChange(e.target.value)}
                    placeholder="Объект или рег. номер ОПО..."
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>
            </motion.div>
          )}

          <motion.div variants={multistepFadeInUp} className="space-y-3 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="wizard-project-select">Проект / комплекс работ</Label>
              <Select
                disabled={isReadOnly}
                value={projectId || '__none__'}
                onValueChange={(val) => onProjectChange(val === '__none__' ? '' : val)}
              >
                <SelectTrigger id="wizard-project-select" className="rounded-xl">
                  <div className="flex items-center gap-2 truncate">
                    <FolderKanban className="w-4 h-4 text-sky-500 shrink-0" />
                    <SelectValue placeholder="Без привязки к проекту" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Без привязки к проекту</SelectItem>
                  {orgProjects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.number} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wizard-nomenclature-select">Позиция номенклатуры дел</Label>
              <Select
                disabled={isReadOnly}
                value={nomenclatureId || '__none__'}
                onValueChange={(val) => {
                  const nextId = val === '__none__' ? '' : val;
                  const found = nomenclatureItems.find((n) => n.id === nextId);
                  onNomenclatureChange(nextId, found?.index || '');
                }}
              >
                <SelectTrigger id="wizard-nomenclature-select" className="rounded-xl">
                  <div className="flex items-center gap-2 truncate">
                    <Hash className="w-4 h-4 text-indigo-500 shrink-0" />
                    <SelectValue placeholder="Без привязки к номенклатуре" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Без привязки к номенклатуре</SelectItem>
                  {activeNomenclature.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      {n.index} — {n.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-8 space-y-1.5">
                <Label htmlFor="wizard-exp-number">
                  Регистрационный номер документа / дела
                </Label>
                <Input
                  id="wizard-exp-number"
                  disabled={isReadOnly}
                  value={expertiseNumber}
                  onChange={(e) => onExpertiseNumberChange(e.target.value)}
                  placeholder="Напр.: ЭПБ-03-01-012/2026"
                  className="font-mono text-xs h-9 rounded-xl"
                />
              </div>
              {!isReadOnly && (
                <div className="sm:col-span-4">
                  <PearlButton
                    type="button"
                    variant="amber"
                    size="sm"
                    fullWidth
                    onClick={onAutoNumber}
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    className="h-9"
                  >
                    Присвоить номер
                  </PearlButton>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* STEP 3: Команда, сроки и теги */}
      {currentStep === 2 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <motion.div variants={multistepFadeInUp} className="space-y-2">
              <Label htmlFor="wizard-assignee-select">
                Ответственный исполнитель <span className="text-rose-500">*</span>
              </Label>
              <Select
                disabled={isReadOnly}
                value={assigneeId}
                onValueChange={(val) => {
                  onAssigneeChange(val);
                  onAssigneeIdsChange(Array.from(new Set([val, ...assigneeIds])));
                }}
              >
                <SelectTrigger id="wizard-assignee-select" className="rounded-xl">
                  <div className="flex items-center gap-2 truncate">
                    <UserIcon className="w-4 h-4 text-muted-foreground shrink-0" />
                    <SelectValue placeholder="Выберите ответственного" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </motion.div>

            <motion.div variants={multistepFadeInUp} className="space-y-2">
              <Label htmlFor="wizard-deadline-input">Срок выполнения</Label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="wizard-deadline-input"
                  type="date"
                  disabled={isReadOnly}
                  value={deadline}
                  onChange={(e) => onDeadlineChange(e.target.value)}
                  className="pl-9 rounded-xl"
                />
              </div>
              {!isReadOnly && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {[
                    { label: '+7 дн.', days: 7 },
                    { label: '+14 дн.', days: 14 },
                    { label: '+30 дн.', days: 30 },
                  ].map((preset) => (
                    <button
                      key={preset.days}
                      type="button"
                      onClick={() => onDeadlineChange(addDaysIso(preset.days))}
                      className="text-[11px] px-2 py-0.5 rounded-md border border-border bg-muted/40 hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          </div>

          <motion.div variants={multistepFadeInUp} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-primary" />
              <Label>Соисполнители задачи</Label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {users.map((u) => {
                const isLead = u.id === assigneeId;
                const isChecked = isLead || assigneeIds.includes(u.id);
                return (
                  <label
                    key={u.id}
                    htmlFor={`wizard-member-${u.id}`}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl border px-3 py-2 cursor-pointer transition-colors text-xs',
                      isChecked
                        ? 'border-primary/60 bg-primary/5'
                        : 'border-border hover:bg-accent/40',
                      (isReadOnly || isLead) && 'cursor-default'
                    )}
                  >
                    <Checkbox
                      id={`wizard-member-${u.id}`}
                      checked={isChecked}
                      disabled={isReadOnly || isLead}
                      onCheckedChange={() => toggleCoExecutor(u.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{u.fullName}</div>
                      {u.specialization && (
                        <div className="text-[11px] text-muted-foreground truncate">
                          {u.specialization}
                        </div>
                      )}
                    </div>
                    {isLead && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-primary shrink-0">
                        Лид
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </motion.div>

          <motion.div variants={multistepFadeInUp} className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Tag className="w-4 h-4 text-primary" />
              <Label>Теги и метки</Label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TAGS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                      active
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background hover:bg-accent text-foreground'
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
              {tags
                .filter((t) => !QUICK_TAGS.includes(t))
                .map((customTag) => (
                  <span
                    key={customTag}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-primary bg-primary/10 text-primary text-xs font-medium"
                  >
                    <span>{customTag}</span>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => toggleTag(customTag)}
                        className="hover:text-rose-600 cursor-pointer"
                        aria-label={`Удалить тег ${customTag}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
            </div>
            {!isReadOnly && (
              <div className="flex gap-2 pt-1 max-w-xs">
                <Input
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Свой тег..."
                  className="h-8 text-xs rounded-lg"
                />
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  disabled={!customTagInput.trim()}
                  onClick={handleAddCustomTag}
                  icon={<Plus className="w-3 h-3" />}
                  className="h-8"
                >
                  Добавить
                </PearlButton>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* STEP 4: Чек-лист и этапы */}
      {currentStep === 3 && (
        <div className="space-y-4">
          {isExpertise && (
            <motion.div
              variants={multistepFadeInUp}
              className="p-3.5 rounded-2xl border border-border bg-muted/25 space-y-2.5"
            >
              <Label className="text-xs font-semibold">
                Этап жизненного цикла ЭПБ
              </Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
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
                      onClick={() => onExpertiseStatusChange(stageKey)}
                      className={cn(
                        'p-2.5 rounded-xl border text-left transition-colors cursor-pointer',
                        isCurrent
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-card hover:bg-accent/50 text-foreground'
                      )}
                    >
                      <div className="text-[10px] uppercase font-bold opacity-80">
                        Этап {index + 1}
                      </div>
                      <div className="text-xs font-semibold mt-0.5">{info.shortLabel}</div>
                    </button>
                  );
                })}
              </div>
              {expertiseStatus === 'planned' && (
                <div className="max-w-xs pt-1 space-y-1">
                  <Label htmlFor="wizard-planned-visit" className="text-xs">
                    Планируемая дата выезда эксперта
                  </Label>
                  <Input
                    id="wizard-planned-visit"
                    type="date"
                    disabled={isReadOnly}
                    value={plannedVisitDate}
                    onChange={(e) => onPlannedVisitDateChange(e.target.value)}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              )}
            </motion.div>
          )}

          <TaskChecklistsManager
            checklists={checklists}
            items={checklist}
            taskType={taskType}
            users={users}
            isReadOnly={isReadOnly}
            compact
            onAddChecklist={onAddChecklistGroup}
            onRenameChecklist={onRenameChecklistGroup}
            onDeleteChecklist={onDeleteChecklistGroup}
            onAddItem={onAddChecklistStep}
            onToggleItem={onToggleChecklistStep}
            onUpdateItem={onUpdateChecklistStep}
            onDeleteItem={onDeleteChecklistStep}
            onReorderItem={onReorderChecklistStep}
            onToggleAllItems={onToggleAllChecklist}
            onAppendTemplate={onAppendTemplateSteps}
            onClearCompleted={onClearCompletedSteps}
          />
        </div>
      )}

      {/* STEP 5: Описание, файлы и сводка */}
      {currentStep === 4 && (
        <div className="space-y-4">
          <motion.div variants={multistepFadeInUp} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="wizard-description">Дополнительное описание</Label>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {description.length} / 1000
              </span>
            </div>
            <Textarea
              id="wizard-description"
              rows={3}
              maxLength={1000}
              disabled={isReadOnly}
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="Примечания, комментарии, ссылки на технические документы..."
              className="rounded-xl resize-none"
            />
          </motion.div>

          <motion.div variants={multistepFadeInUp} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-primary" />
                <Label>Документы и вложения ({attachments.length})</Label>
              </div>
              <PearlButton
                type="button"
                variant="secondary"
                size="xs"
                onClick={onOpenDocxModal}
                icon={<FileText className="w-3.5 h-3.5" />}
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
                onFilesSelected={(files) => onFilesSelected(files)}
                upload={taskUploadItem}
                onCancelUpload={onCancelUpload}
                title="Перетащите файлы сюда или нажмите для выбора"
                description="До 50 МБ • PDF, DOC/DOCX, XLS/XLSX, PNG"
              />
            )}

            {attachmentError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{attachmentError}</p>
            )}

            {attachments.length > 0 && (
              <div className="rounded-xl border border-border divide-y divide-border overflow-hidden">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 bg-card text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-primary shrink-0" />
                      <span className="truncate font-medium">{att.name}</span>
                      <span className="text-muted-foreground shrink-0">
                        ({formatFileSize(att.size)})
                      </span>
                    </div>
                    {!isReadOnly && (
                      <button
                        type="button"
                        onClick={() => onRemoveAttachment(att.id)}
                        className="p-1 rounded-md text-muted-foreground hover:text-rose-600 cursor-pointer"
                        title="Удалить файл"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.div>

          {/* Compact Summary Card before save */}
          <motion.div
            variants={multistepFadeInUp}
            className="rounded-2xl border border-border bg-muted/30 p-3.5 space-y-2 text-xs"
          >
            <div className="font-semibold text-foreground">
              Сводка карточки задачи
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-muted-foreground">
              <div>
                Тип: <strong className="text-foreground">{TASK_TYPE_LABELS[taskType]?.label}</strong>
              </div>
              <div>
                Заказчик: <strong className="text-foreground">{selectedOrg?.name || 'Не выбран'}</strong>
              </div>
              <div className="sm:col-span-2 truncate">
                Название: <strong className="text-foreground">{title.trim() || '—'}</strong>
              </div>
              {selectedProject && (
                <div className="sm:col-span-2 truncate">
                  Проект:{' '}
                  <strong className="text-foreground">
                    {selectedProject.number} — {selectedProject.name}
                  </strong>
                </div>
              )}
              {showOpoSection && (selectedOpo || manualOpoText.trim()) && (
                <div className="sm:col-span-2 truncate">
                  ОПО:{' '}
                  <strong className="text-foreground">
                    {selectedOpo ? `${selectedOpo.name} (${selectedOpo.regNumber || 'б/н'})` : manualOpoText}
                  </strong>
                </div>
              )}
              <div>
                Ответственный: <strong className="text-foreground">{leadUser?.fullName || '—'}</strong>
              </div>
              <div>
                Срок:{' '}
                <strong className="text-foreground">
                  {deadline ? new Date(deadline).toLocaleDateString('ru-RU') : 'Не указан'}
                </strong>
              </div>
              <div>
                Чек-листы:{' '}
                <strong className="text-foreground">
                  {checklists.length} шт. • {checklist.filter((i) => i.isChecked).length} /{' '}
                  {checklist.length} п.
                </strong>
              </div>
              <div>
                Вложений: <strong className="text-foreground">{attachments.length}</strong>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </MultistepForm>
  );
};
