import React, { useCallback, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { IntakeEntityType } from '../../types';
import {
  applyConfirmedIntake,
  buildIntakeReviewItems,
  computeFileSha256,
  detectBatchContradictions,
  detectDocumentFormat,
  extractDocxPlainText,
  extractSpreadsheetPlainText,
  hasEntityPayloadData,
  matchRecognizedAgainstCrm,
  validateFieldFormat,
  type DetectedFormatInfo,
  type FieldDecision,
  type IntakeFieldReviewItem,
  type IntakeMatchReport,
  type RecognizedDocumentPayload,
} from '../../lib/document-intake';
import { PearlButton } from '../ui/pearl-button';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Building2,
  Check,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileUp,
  History,
  Image as ImageIcon,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';

interface QueueItem {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  format: DetectedFormatInfo;
  sha256: string;
  base64Data: string;
  fileDataUrl?: string;
  extractedText?: string;
  status: 'pending' | 'processing' | 'ready' | 'error' | 'saved';
  errorMessage?: string;
  recognized?: RecognizedDocumentPayload;
  warnings?: string[];
  truncated?: boolean;
  selectedOrgId?: string | null;
  selectedOpoId?: string | null;
  selectedExpertiseId?: string | null;
  selectedTaskId?: string;
  selectedProjectId?: string;
  saveFlags: {
    organization: boolean;
    hazardObject: boolean;
    expertise: boolean;
    document: boolean;
    technicalDeviceIndexes: number[];
  };
  reviewItems: IntakeFieldReviewItem[];
  savedSummary?: string;
}

type ReviewEntityFilter = 'all' | IntakeEntityType;

const ENTITY_LABELS: Record<IntakeEntityType, string> = {
  organization: 'Организация',
  hazard_object: 'ОПО',
  expertise: 'Экспертиза ПБ',
  document: 'Документ',
};

const ACCEPT_INTAKE_FILES =
  '.pdf,.docx,.xlsx,.xls,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,image/jpeg,image/png,image/webp';

function fileToBase64(file: File): Promise<{ base64: string; dataUrl?: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Не удалось прочитать файл'));
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      const base64 = commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result;
      const dataUrl = file.size <= 3 * 1024 * 1024 ? reader.result : undefined;
      resolve({ base64, dataUrl });
    };
    reader.onerror = () => reject(new Error('Ошибка чтения файла браузером'));
    reader.readAsDataURL(file);
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
}

export const DocumentIntakeView: React.FC = () => {
  const {
    currentUser,
    organizations,
    hazardObjects,
    expertises,
    documents,
    tasks,
    projects,
    intakeHistory,
    createOrUpdateOrg,
    createOrUpdateOpo,
    createOrUpdateExp,
    createOrUpdateDoc,
    recordIntakeAudit,
    addToast,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';
  const [viewTab, setViewTab] = useState<'workspace' | 'history'>('workspace');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [entityFilter, setEntityFilter] = useState<ReviewEntityFilter>('all');
  const [showIntegrationModal, setShowIntegrationModal] = useState<'zip' | 'api' | null>(null);

  const crmSnapshot = useMemo(
    () => ({
      organizations,
      hazardObjects,
      expertises,
      documents,
    }),
    [organizations, hazardObjects, expertises, documents]
  );

  const activeItem = useMemo(
    () => queue.find((q) => q.id === activeId) || queue[0] || null,
    [queue, activeId]
  );

  const activeMatchReport: IntakeMatchReport | null = useMemo(() => {
    if (!activeItem?.recognized) return null;
    return matchRecognizedAgainstCrm(activeItem.recognized, activeItem.sha256, crmSnapshot, {
      selectedOrgId: activeItem.selectedOrgId,
      selectedOpoId: activeItem.selectedOpoId,
      selectedExpertiseId: activeItem.selectedExpertiseId,
    });
  }, [activeItem, crmSnapshot]);

  const batchContradictions = useMemo(() => {
    const ready = queue
      .filter((q): q is QueueItem & { recognized: RecognizedDocumentPayload } => Boolean(q.recognized))
      .map((q) => ({
        id: q.id,
        fileName: q.fileName,
        recognized: q.recognized,
      }));
    return detectBatchContradictions(ready);
  }, [queue]);

  const recognizeQueueItem = useCallback(
    async (item: QueueItem) => {
      if (item.format.isArchiveStage2) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'error',
                  errorMessage:
                    'Пакетная распаковка ZIP-архивов запланирована на последующий этап. Загрузите файлы PDF, DOCX, XLSX, XLS, JPG или PNG напрямую.',
                }
              : q
          )
        );
        return;
      }

      if (!item.format.isSupported) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'error',
                  errorMessage: `Формат «.${item.format.extension || '?'}» не поддерживается.`,
                }
              : q
          )
        );
        return;
      }

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id ? { ...q, status: 'processing', errorMessage: undefined } : q
        )
      );

      try {
        const res = await fetch('/api/intake/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: item.fileName,
            mimeType: item.format.mimeType,
            base64Data: item.base64Data,
            extractedText: item.extractedText,
          }),
        });

        const data = (await res.json()) as {
          recognized?: RecognizedDocumentPayload;
          warnings?: string[];
          truncated?: boolean;
          error?: string;
        };

        if (!res.ok || !data.recognized) {
          throw new Error(data.error || `Ошибка сервера (${res.status})`);
        }

        const recognized = data.recognized;
        const matchReport = matchRecognizedAgainstCrm(recognized, item.sha256, crmSnapshot);
        const reviewItems = buildIntakeReviewItems(recognized, matchReport);

        const hasOrg = hasEntityPayloadData(recognized.organization) || Boolean(matchReport.organization.matched);
        const hasOpo =
          hasEntityPayloadData(recognized.hazardObject) ||
          Boolean(matchReport.hazardObject.matched) ||
          Boolean(recognized.technicalDevices?.length) ||
          Boolean(recognized.opoCharacterizing);
        const hasExp = hasEntityPayloadData(recognized.expertise) || Boolean(matchReport.expertise.matched);

        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? {
                  ...q,
                  status: 'ready',
                  recognized,
                  warnings: Array.isArray(data.warnings) ? data.warnings : undefined,
                  truncated: Boolean(data.truncated),
                  selectedOrgId: matchReport.organization.matched?.id,
                  selectedOpoId: matchReport.hazardObject.matched?.id,
                  selectedExpertiseId: matchReport.expertise.matched?.id,
                  saveFlags: {
                    organization: hasOrg,
                    hazardObject: hasOpo,
                    expertise: hasExp,
                    document: !matchReport.documentDuplicate,
                    technicalDeviceIndexes: (recognized.technicalDevices || []).map(
                      (_, index) => index
                    ),
                  },
                  reviewItems,
                }
              : q
          )
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Сбой распознавания документа';
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id ? { ...q, status: 'error', errorMessage: msg } : q
          )
        );
      }
    },
    [crmSnapshot]
  );

  const handleFilesSelected = useCallback(
    async (files: FileList | File[]) => {
      if (isReadOnly) {
        addToast({
          type: 'warning',
          title: 'Режим просмотра',
          message: 'Пользователь с ролью «Наблюдатель» не может загружать и сохранять документы.',
        });
        return;
      }

      const fileArr = Array.from(files);
      if (fileArr.length === 0) return;

      const createdItems: QueueItem[] = [];

      for (const file of fileArr) {
        const format = detectDocumentFormat(file.name, file.type);
        const buffer = await file.arrayBuffer();
        const sha256 = await computeFileSha256(buffer);
        const { base64, dataUrl } = await fileToBase64(file);

        let extractedText: string | undefined;
        if (format.extension === 'docx') {
          try {
            extractedText = await extractDocxPlainText(buffer);
          } catch {
            // Server fallback handles zip extraction or returns readable error
          }
        } else if (format.extension === 'xlsx' || format.extension === 'xls') {
          try {
            extractedText = extractSpreadsheetPlainText(buffer);
          } catch {
            // Server fallback handles workbook extraction
          }
        }

        const item: QueueItem = {
          id: `intake-q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileSize: file.size,
          fileType: format.mimeType,
          format,
          sha256,
          base64Data: base64,
          fileDataUrl: dataUrl,
          extractedText,
          status: 'pending',
          saveFlags: {
            organization: false,
            hazardObject: false,
            expertise: false,
            document: true,
            technicalDeviceIndexes: [],
          },
          reviewItems: [],
        };
        createdItems.push(item);
      }

      setQueue((prev) => [...createdItems, ...prev]);
      if (createdItems[0]) {
        setActiveId(createdItems[0].id);
      }

      // Recognize sequentially to avoid overwhelming API rate limits
      for (const item of createdItems) {
        await recognizeQueueItem(item);
      }
    },
    [addToast, isReadOnly, recognizeQueueItem]
  );

  const rebuildReviewForItem = (
    itemId: string,
    patch: Partial<Pick<QueueItem, 'selectedOrgId' | 'selectedOpoId' | 'selectedExpertiseId'>>
  ) => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== itemId || !q.recognized) return q;
        const nextOrgId = patch.selectedOrgId !== undefined ? patch.selectedOrgId : q.selectedOrgId;
        const nextOpoId = patch.selectedOpoId !== undefined ? patch.selectedOpoId : q.selectedOpoId;
        const nextExpId =
          patch.selectedExpertiseId !== undefined ? patch.selectedExpertiseId : q.selectedExpertiseId;

        const matchReport = matchRecognizedAgainstCrm(q.recognized, q.sha256, crmSnapshot, {
          selectedOrgId: nextOrgId,
          selectedOpoId: nextOpoId,
          selectedExpertiseId: nextExpId,
        });
        const reviewItems = buildIntakeReviewItems(q.recognized, matchReport);
        return {
          ...q,
          ...patch,
          reviewItems,
        };
      })
    );
  };

  const updateReviewField = (
    itemId: string,
    reviewId: string,
    patch: { finalValue?: string; decision?: FieldDecision }
  ) => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== itemId) return q;
        return {
          ...q,
          reviewItems: q.reviewItems.map((rf) => {
            if (rf.id !== reviewId) return rf;
            const nextFinal = patch.finalValue !== undefined ? patch.finalValue : rf.finalValue;
            const nextDecision = patch.decision ?? rf.decision;
            const l1 = validateFieldFormat(rf.entityType, rf.fieldKey, nextFinal, rf.required);
            return {
              ...rf,
              finalValue: nextFinal,
              decision: nextDecision,
              level1Status: nextFinal ? l1.status : rf.level1Status,
              level1Message: nextFinal ? l1.message : rf.level1Message,
            };
          }),
        };
      })
    );
  };

  const handleApplyBatchDecision = (itemId: string, mode: 'empty_only' | 'reject_all') => {
    setQueue((prev) =>
      prev.map((q) => {
        if (q.id !== itemId) return q;
        return {
          ...q,
          reviewItems: q.reviewItems.map((rf) => {
            if (mode === 'reject_all') {
              return { ...rf, decision: 'rejected', finalValue: rf.currentValue };
            }
            // empty_only: accept only non-error fields that don't overwrite CRM data
            if (rf.conflictStatus === 'conflict_with_crm' || rf.conflictStatus === 'empty') {
              return { ...rf, decision: 'rejected', finalValue: rf.currentValue };
            }
            if (rf.level1Status === 'error') {
              return { ...rf, decision: 'rejected' };
            }
            return {
              ...rf,
              decision: 'accepted',
              finalValue: rf.recognizedValue || rf.currentValue,
            };
          }),
        };
      })
    );
  };

  const handleConfirmSave = (item: QueueItem) => {
    if (isReadOnly || !item.recognized || !activeMatchReport) return;

    const result = applyConfirmedIntake(
      {
        fileName: item.fileName,
        fileFormat: item.format.formatLabel,
        fileSize: item.fileSize,
        fileType: item.fileType,
        fileSha256: item.sha256,
        fileDataUrl: item.fileDataUrl,
        detectedDocKind: item.recognized.detectedDocKind,
        reviewItems: item.reviewItems,
        matchedOrg: activeMatchReport.organization.matched,
        matchedOpo: activeMatchReport.hazardObject.matched,
        matchedExpertise: activeMatchReport.expertise.matched,
        technicalDevices: item.recognized.technicalDevices,
        opoCharacterizing: item.recognized.opoCharacterizing,
        matchedTechnicalDevicesByIndex: Object.fromEntries(
          activeMatchReport.technicalDeviceMatches.map((entry) => [
            entry.technicalDeviceIndex,
            entry.match.matched,
          ])
        ),
        saveFlags: item.saveFlags,
        targetTaskId: item.selectedTaskId || undefined,
        targetProjectId: item.selectedProjectId || undefined,
        currentUserId: currentUser.id,
        currentUserName: currentUser.fullName,
        existingDuplicateDocument: activeMatchReport.documentDuplicate,
      },
      {
        saveOrganization: createOrUpdateOrg,
        saveHazardObject: createOrUpdateOpo,
        saveExpertise: createOrUpdateExp,
        saveDocument: createOrUpdateDoc,
        saveIntakeRecord: recordIntakeAudit,
      }
    );

    const summaryParts = [
      result.savedOrganization ? `Организация: ${result.savedOrganization.name}` : null,
      result.savedHazardObject ? `ОПО: ${result.savedHazardObject.name}` : null,
      result.savedExpertise ? `ЭПБ: ${result.savedExpertise.name}` : null,
      result.savedTechnicalDevices && result.savedTechnicalDevices.length > 0
        ? `Технические устройства: ${result.savedTechnicalDevices.length}`
        : null,
      result.savedDocument ? `Архив: ${result.savedDocument.fileName}` : null,
    ].filter(Boolean);

    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? {
              ...q,
              status: 'saved',
              savedSummary: summaryParts.join(' · ') || 'Подтверждение зафиксировано в журнале',
            }
          : q
      )
    );

    addToast({
      type: 'success',
      title: 'Сведения подтверждены и сохранены в CRM',
      message: summaryParts.join(' · ') || item.fileName,
    });
  };

  const filteredReviewItems = useMemo(() => {
    if (!activeItem) return [];
    const nonEmpty = activeItem.reviewItems.filter(
      (r) => Boolean(r.recognizedValue) || Boolean(r.currentValue) || r.required
    );
    if (entityFilter === 'all') return nonEmpty;
    return nonEmpty.filter((r) => r.entityType === entityFilter);
  }, [activeItem, entityFilter]);

  const activeStats = useMemo(() => {
    if (!activeItem) return { errors: 0, conflicts: 0, accepted: 0 };
    return {
      errors: activeItem.reviewItems.filter((r) => r.level1Status === 'error' && r.decision !== 'rejected').length,
      conflicts: activeItem.reviewItems.filter((r) => r.conflictStatus === 'conflict_with_crm').length,
      accepted: activeItem.reviewItems.filter((r) => r.decision !== 'rejected' && Boolean(r.finalValue)).length,
    };
  }, [activeItem]);

  return (
    <div className="max-w-[1680px] mx-auto space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-9 h-9 rounded-lg bg-[#E8EFF3] dark:bg-sky-950/60 text-[#0358A1] dark:text-sky-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#15324B] dark:text-slate-100">
                  Интеллектуальная загрузка и распознавание документов
                </h1>
                <p className="text-[13px] text-[#345064] dark:text-slate-400">
                  Автоматическое извлечение реквизитов организаций, ОПО, ЭПБ и технических устройств с 3-уровневой проверкой и защитой от дублей.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setViewTab('workspace')}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                viewTab === 'workspace'
                  ? 'bg-[#0358A1] text-white'
                  : 'bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <FileUp className="w-4 h-4" />
              <span>Обработка и сверка</span>
              {queue.length > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] rounded-full bg-white/20 tabular-nums">
                  {queue.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setViewTab('history')}
              className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                viewTab === 'history'
                  ? 'bg-[#0358A1] text-white'
                  : 'bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Журнал правок и загрузок</span>
              {intakeHistory.length > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] rounded-full bg-slate-900/10 dark:bg-white/10 tabular-nums">
                  {intakeHistory.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Supported Formats & Roadmap Connectors */}
        <div className="mt-4 pt-3.5 border-t border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-[#345064] dark:text-slate-400">Поддерживаемые источники:</span>
            {['PDF', 'DOCX', 'XLSX', 'XLS', 'JPG', 'PNG', 'Сканы'].map((fmt) => (
              <span
                key={fmt}
                className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold"
              >
                {fmt}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowIntegrationModal('zip')}
              className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-[#345064] dark:text-slate-300 hover:border-[#0358A1] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-[#0358A1]" />
              <span>ZIP-архивы (этап 2)</span>
            </button>
            <button
              type="button"
              onClick={() => setShowIntegrationModal('api')}
              className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-[#345064] dark:text-slate-300 hover:border-[#0358A1] transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 text-[#0358A1]" />
              <span>Внешние ИС через API</span>
            </button>
          </div>
        </div>
      </div>

      {viewTab === 'workspace' ? (
        <div className="space-y-5">
          {isReadOnly && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-[13px] text-amber-800 dark:text-amber-300">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Роль «Наблюдатель» работает только в режиме чтения. Загрузка и сохранение распознанных сведений недоступны.
              </span>
            </div>
          )}

          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isReadOnly) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (!isReadOnly && e.dataTransfer.files?.length) {
                void handleFilesSelected(e.dataTransfer.files);
              }
            }}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors bg-white dark:bg-slate-900 ${
              isDragging
                ? 'border-[#0358A1] bg-[#E8EFF3]/70 dark:bg-sky-950/30'
                : 'border-[#DFE6ED] dark:border-slate-700 hover:border-[#0358A1]/70'
            } ${isReadOnly ? 'opacity-60 pointer-events-none' : ''}`}
          >
            <label className="cursor-pointer flex flex-col items-center gap-2.5">
              <div className="w-11 h-11 rounded-xl bg-[#E8EFF3] dark:bg-sky-950/60 text-[#0358A1] dark:text-sky-400 flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                Перетащите один или несколько файлов сюда или{' '}
                <span className="text-[#0358A1] dark:text-sky-400 underline">выберите на устройстве</span>
              </div>
              <div className="text-xs text-[#345064] dark:text-slate-400 max-w-2xl">
                Поддерживаются PDF, DOCX, XLSX, XLS, JPG, PNG и сканы документов (до 20 МБ на файл). Для каждого файла вычисляется SHA-256 и выполняется проверка по 3 уровням достоверности.
              </div>
              <input
                type="file"
                multiple
                accept={ACCEPT_INTAKE_FILES}
                disabled={isReadOnly}
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFilesSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {/* Batch Contradictions Alert */}
          {batchContradictions.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Выявлены противоречия между документами в пакете ({batchContradictions.length})</span>
              </div>
              <div className="space-y-2">
                {batchContradictions.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-800/70 text-xs space-y-1"
                  >
                    <div className="font-semibold text-[#15324B] dark:text-slate-100">
                      {c.identifier} · {c.fieldLabel}
                    </div>
                    <div className="flex flex-wrap gap-3 text-[#345064] dark:text-slate-300">
                      {c.values.map((v) => (
                        <span key={`${c.id}-${v.fileId}`} className="inline-flex items-center gap-1">
                          <span className="font-medium text-slate-500">{v.fileName}:</span>
                          <code className="px-1.5 py-0.5 rounded bg-amber-100/70 dark:bg-amber-900/50 font-mono">
                            {v.value}
                          </code>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Queue + Review Split */}
          {queue.length > 0 && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* Left Queue List */}
              <div className="xl:col-span-4 space-y-3">
                <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
                  <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[#15324B] dark:text-slate-100">
                      Очередь документов ({queue.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQueue([]);
                        setActiveId(null);
                      }}
                      className="text-xs text-[#345064] hover:text-[#BA2138] cursor-pointer"
                    >
                      Очистить список
                    </button>
                  </div>

                  <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800 max-h-[640px] overflow-y-auto">
                    {queue.map((item) => {
                      const isSelected = activeItem?.id === item.id;
                      const dup = documents.some((d) => d.fileSha256 && d.fileSha256 === item.sha256);

                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setActiveId(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setActiveId(item.id);
                          }}
                          className={`p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                            isSelected
                              ? 'bg-[#E8EFF3]/80 dark:bg-sky-950/30 border-l-4 border-l-[#0358A1]'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              {item.format.isScanOrImage ? (
                                <ImageIcon className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                              ) : item.format.extension === 'xlsx' || item.format.extension === 'xls' ? (
                                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              ) : (
                                <FileText className="w-4 h-4 text-[#0358A1] shrink-0 mt-0.5" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[#15324B] dark:text-slate-100 truncate">
                                  {item.fileName}
                                </div>
                                <div className="text-xs text-[#345064] dark:text-slate-400 flex items-center gap-2 flex-wrap">
                                  <span>{item.format.formatLabel}</span>
                                  <span>·</span>
                                  <span>{formatBytes(item.fileSize)}</span>
                                  <span>·</span>
                                  <span className="font-mono" title={`SHA-256: ${item.sha256}`}>
                                    #{item.sha256.slice(0, 8)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setQueue((prev) => prev.filter((q) => q.id !== item.id));
                              }}
                              className="p-1 text-slate-400 hover:text-[#BA2138] rounded cursor-pointer shrink-0"
                              aria-label="Удалить из очереди"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            {item.status === 'processing' && (
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0358A1] dark:text-sky-400">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Распознавание и сверка…
                              </span>
                            )}
                            {item.status === 'ready' && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7354] dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {item.recognized?.detectedDocKind || 'Распознан · ждёт проверки'}
                              </span>
                            )}
                            {item.status === 'saved' && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                                <Check className="w-3.5 h-3.5" />
                                Сохранено в CRM
                              </span>
                            )}
                            {item.status === 'error' && (
                              <div className="w-full space-y-1">
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#BA2138] dark:text-rose-400">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  {item.errorMessage || 'Ошибка распознавания'}
                                </span>
                                {item.format.isSupported && (
                                  <div>
                                    <PearlButton
                                      variant="secondary"
                                      size="xs"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void recognizeQueueItem(item);
                                      }}
                                      icon={<RefreshCw className="w-3 h-3" />}
                                    >
                                      Повторить
                                    </PearlButton>
                                  </div>
                                )}
                              </div>
                            )}
                            {dup && item.status !== 'saved' && (
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                Дубликат SHA-256
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right Verification & Confirmation Panel */}
              <div className="xl:col-span-8 space-y-4">
                {activeItem && activeItem.status === 'processing' && (
                  <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-[#0358A1] animate-spin mx-auto" />
                    <div className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                      Выполняется распознавание «{activeItem.fileName}»…
                    </div>
                    <p className="text-xs text-[#345064] dark:text-slate-400">
                      Извлекаем реквизиты, проверяем ИНН/ОГРН/даты и ищем совпадения в CRM.
                    </p>
                  </div>
                )}

                {activeItem && activeItem.status === 'error' && (
                  <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl p-6 space-y-3">
                    <div className="flex items-start gap-3">
                      <XCircle className="w-5 h-5 text-[#BA2138] shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-[#15324B] dark:text-slate-100">
                          Не удалось обработать «{activeItem.fileName}»
                        </div>
                        <p className="text-[13px] text-[#BA2138] dark:text-rose-300">
                          {activeItem.errorMessage}
                        </p>
                      </div>
                    </div>
                    {activeItem.format.isSupported && (
                      <PearlButton
                        variant="primary"
                        size="sm"
                        onClick={() => void recognizeQueueItem(activeItem)}
                        icon={<RefreshCw className="w-3.5 h-3.5" />}
                      >
                        Повторить распознавание
                      </PearlButton>
                    )}
                  </div>
                )}

                {activeItem && activeItem.recognized && activeMatchReport && (
                  <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
                    {/* Summary & SHA-256 Deduplication Alert */}
                    <div className="p-4 border-b border-[#DFE6ED] dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-900/50">
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-[#0358A1] text-white text-xs font-bold">
                              {activeItem.recognized.detectedDocKind}
                            </span>
                            <span className="font-bold text-sm text-[#15324B] dark:text-slate-100">
                              {activeItem.fileName}
                            </span>
                            {activeItem.recognized.isScanOrImage && (
                              <span className="text-xs px-2 py-0.5 rounded bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300 font-semibold">
                                Скан / Изображение
                              </span>
                            )}
                          </div>
                          {activeItem.recognized.summary && (
                            <p className="text-xs text-[#345064] dark:text-slate-400">
                              {activeItem.recognized.summary}
                            </p>
                          )}
                        </div>
                        <div className="text-right text-[11px] font-mono text-[#345064] dark:text-slate-400">
                          <div>SHA-256: {activeItem.sha256.slice(0, 16)}…</div>
                        </div>
                      </div>

                      {activeMatchReport.documentDuplicate && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold">Обнаружен точный дубликат файла по SHA-256: </span>
                            документ «{activeMatchReport.documentDuplicate.fileName}» (от{' '}
                            {activeMatchReport.documentDuplicate.date}) уже есть в архиве CRM. Повторная запись в архив отключена по умолчанию.
                          </div>
                        </div>
                      )}

                      {activeMatchReport.expertiseOrgMismatchWarning && (
                        <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
                          <AlertCircle className="w-4 h-4 text-[#BA2138] shrink-0 mt-0.5" />
                          <span className="font-semibold">{activeMatchReport.expertiseOrgMismatchWarning}</span>
                        </div>
                      )}

                      {((activeItem.warnings && activeItem.warnings.length > 0) || activeItem.truncated) && (
                        <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          <div className="space-y-1">
                            <span className="font-bold">Ограничения и предупреждения распознавания:</span>
                            <ul className="list-disc pl-4 space-y-0.5">
                              {activeItem.warnings && activeItem.warnings.length > 0 ? (
                                activeItem.warnings.map((w, idx) => <li key={idx}>{w}</li>)
                              ) : (
                                <li>Документ обработан частично из-за ограничений объёма.</li>
                              )}
                            </ul>
                          </div>
                        </div>
                      )}

                      {/* Level 2: Entity Matching & Target Selectors */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {/* Organization Linker */}
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-xs font-bold text-[#15324B] dark:text-slate-100 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={activeItem.saveFlags.organization}
                                onChange={(e) =>
                                  setQueue((prev) =>
                                    prev.map((q) =>
                                      q.id === activeItem.id
                                        ? { ...q, saveFlags: { ...q.saveFlags, organization: e.target.checked } }
                                        : q
                                    )
                                  )
                                }
                                className="rounded border-slate-300"
                              />
                              <Building2 className="w-3.5 h-3.5 text-[#0358A1]" />
                              Сохранить / обновить организацию
                            </label>
                            <span
                              className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                                activeMatchReport.organization.matched
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                  : activeMatchReport.organization.candidates.length > 0
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                              }`}
                            >
                              {activeMatchReport.organization.matched
                                ? 'Найдена по ИНН'
                                : activeMatchReport.organization.candidates.length > 0
                                ? `Кандидаты: ${activeMatchReport.organization.candidates.length}`
                                : 'Новая'}
                            </span>
                          </div>
                          <select
                            value={activeItem.selectedOrgId ?? ''}
                            onChange={(e) =>
                              rebuildReviewForItem(activeItem.id, {
                                selectedOrgId: e.target.value ? e.target.value : null,
                                selectedOpoId: null,
                              })
                            }
                            aria-label="Целевая организация в CRM"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
                          >
                            <option value="">+ Создать новую организацию</option>
                            {organizations.map((org) => (
                              <option key={org.id} value={org.id}>
                                {org.name} (ИНН: {org.inn})
                                {activeMatchReport.organization.candidates.some((c) => c.id === org.id)
                                  ? ' ★ возможное совпадение'
                                  : ''}
                              </option>
                            ))}
                          </select>
                          <div className="text-[11px] text-[#345064] dark:text-slate-400">
                            {activeMatchReport.organization.reason}
                          </div>
                        </div>

                        {/* OPO Linker */}
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-xs font-bold text-[#15324B] dark:text-slate-100 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={activeItem.saveFlags.hazardObject}
                                onChange={(e) =>
                                  setQueue((prev) =>
                                    prev.map((q) =>
                                      q.id === activeItem.id
                                        ? { ...q, saveFlags: { ...q.saveFlags, hazardObject: e.target.checked } }
                                        : q
                                    )
                                  )
                                }
                                className="rounded border-slate-300"
                              />
                              <ShieldAlert className="w-3.5 h-3.5 text-[#0358A1]" />
                              Сохранить / обновить ОПО
                            </label>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300">
                              {activeMatchReport.hazardObject.matched ? 'Найден в CRM' : 'Новый / выбор'}
                            </span>
                          </div>
                          <select
                            value={activeItem.selectedOpoId ?? ''}
                            onChange={(e) =>
                              rebuildReviewForItem(activeItem.id, {
                                selectedOpoId: e.target.value ? e.target.value : null,
                              })
                            }
                            aria-label="Целевой ОПО в CRM"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
                          >
                            <option value="">+ Создать новый ОПО</option>
                            {hazardObjects
                              .filter(
                                (o) =>
                                  !activeMatchReport.organization.matched ||
                                  o.organizationId === activeMatchReport.organization.matched.id
                              )
                              .map((opo) => (
                                <option key={opo.id} value={opo.id}>
                                  {opo.name} ({opo.regNumber || 'б/н'}, {opo.hazardClass} кл.)
                                </option>
                              ))}
                          </select>
                          <div className="text-[11px] text-[#345064] dark:text-slate-400">
                            {activeMatchReport.hazardObject.reason}
                          </div>
                        </div>

                        {/* Technical devices extracted from OPO composition */}
                        {activeItem.recognized.technicalDevices &&
                          activeItem.recognized.technicalDevices.length > 0 && (
                            <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2">
                              <div className="flex items-center gap-2 text-xs font-bold text-[#15324B] dark:text-slate-100">
                                <Cpu className="w-3.5 h-3.5 text-[#0358A1]" />
                                <span>
                                  Технические устройства (
                                  {activeItem.recognized.technicalDevices.length})
                                </span>
                              </div>
                              <div className="space-y-1.5">
                                {activeItem.recognized.technicalDevices.map((device, index) => {
                                  const checked =
                                    activeItem.saveFlags.technicalDeviceIndexes.includes(index);
                                  const deviceMatch =
                                    activeMatchReport.technicalDeviceMatches.find(
                                      (entry) => entry.technicalDeviceIndex === index
                                    )?.match;
                                  return (
                                    <label
                                      key={`${device.name.value}-${index}`}
                                      className="flex items-start gap-2 px-2.5 py-1.5 rounded-lg border border-[#DFE6ED] dark:border-slate-700 text-xs cursor-pointer bg-slate-50 dark:bg-slate-800/60"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) =>
                                          setQueue((prev) =>
                                            prev.map((q) => {
                                              if (q.id !== activeItem.id) return q;
                                              const current =
                                                q.saveFlags.technicalDeviceIndexes || [];
                                              const next = e.target.checked
                                                ? Array.from(new Set([...current, index]))
                                                : current.filter((value) => value !== index);
                                              return {
                                                ...q,
                                                saveFlags: {
                                                  ...q.saveFlags,
                                                  technicalDeviceIndexes: next,
                                                },
                                              };
                                            })
                                          )
                                        }
                                        className="mt-0.5 rounded border-slate-300"
                                      />
                                      <span className="min-w-0">
                                        <span className="font-semibold text-[#15324B] dark:text-slate-100">
                                          {device.name.value || `Устройство #${index + 1}`}
                                        </span>
                                        {device.numberValue.value && (
                                          <span className="ml-2 font-mono text-[#345064] dark:text-slate-400">
                                            № {device.numberValue.value}
                                          </span>
                                        )}
                                        <span className="ml-2 text-[11px] text-[#345064] dark:text-slate-400">
                                          {deviceMatch?.matched
                                            ? 'будет обновлено'
                                            : 'будет добавлено'}
                                        </span>
                                      </span>
                                    </label>
                                  );
                                })}
                              </div>
                              {activeItem.recognized.opoCharacterizing && (
                                <div className="text-[11px] text-[#345064] dark:text-slate-400">
                                  Сведения, характеризующие ОПО: состав —{' '}
                                  {activeItem.recognized.opoCharacterizing.compositionRows.length} строк,
                                  процессов отмечено:{' '}
                                  {
                                    Object.values(
                                      activeItem.recognized.opoCharacterizing.processes
                                    ).filter(Boolean).length
                                  }
                                </div>
                              )}
                            </div>
                          )}

                        {/* Expertise Linker */}
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-xs font-bold text-[#15324B] dark:text-slate-100 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={activeItem.saveFlags.expertise}
                                onChange={(e) =>
                                  setQueue((prev) =>
                                    prev.map((q) =>
                                      q.id === activeItem.id
                                        ? { ...q, saveFlags: { ...q.saveFlags, expertise: e.target.checked } }
                                        : q
                                    )
                                  )
                                }
                                className="rounded border-slate-300"
                              />
                              <FileCheck2 className="w-3.5 h-3.5 text-[#0358A1]" />
                              Сохранить / обновить ЭПБ
                            </label>
                            <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300">
                              {activeMatchReport.expertise.matched ? 'Найдена в CRM' : 'Новая / выбор'}
                            </span>
                          </div>
                          <select
                            value={activeItem.selectedExpertiseId ?? ''}
                            onChange={(e) =>
                              rebuildReviewForItem(activeItem.id, {
                                selectedExpertiseId: e.target.value ? e.target.value : null,
                              })
                            }
                            aria-label="Целевая экспертиза в CRM"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
                          >
                            <option value="">+ Создать новую запись ЭПБ</option>
                            {expertises
                              .filter(
                                (e) =>
                                  !activeMatchReport.organization.matched ||
                                  e.organizationId === activeMatchReport.organization.matched.id
                              )
                              .map((exp) => (
                                <option key={exp.id} value={exp.id}>
                                  {exp.conclusionNumber || exp.regNumber || 'б/н'} — {exp.name}
                                </option>
                              ))}
                          </select>
                          <div className="text-[11px] text-[#345064] dark:text-slate-400">
                            {activeMatchReport.expertise.reason}
                          </div>
                        </div>

                        {/* Archive Document + Task/Project */}
                        <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 space-y-2">
                          <label className="flex items-center gap-2 text-xs font-bold text-[#15324B] dark:text-slate-100 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeItem.saveFlags.document}
                              disabled={Boolean(activeMatchReport.documentDuplicate)}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.id === activeItem.id
                                      ? { ...q, saveFlags: { ...q.saveFlags, document: e.target.checked } }
                                      : q
                                  )
                                )
                              }
                              className="rounded border-slate-300"
                            />
                            <Archive className="w-3.5 h-3.5 text-[#0358A1]" />
                            Поместить файл в архив CRM
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={activeItem.selectedTaskId || ''}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.id === activeItem.id ? { ...q, selectedTaskId: e.target.value } : q
                                  )
                                )
                              }
                              aria-label="Привязать к задаче"
                              className="px-2 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
                            >
                              <option value="">Без задачи</option>
                              {tasks.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={activeItem.selectedProjectId || ''}
                              onChange={(e) =>
                                setQueue((prev) =>
                                  prev.map((q) =>
                                    q.id === activeItem.id ? { ...q, selectedProjectId: e.target.value } : q
                                  )
                                )
                              }
                              aria-label="Привязать к проекту"
                              className="px-2 py-1.5 text-xs rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100"
                            >
                              <option value="">Без проекта</option>
                              {projects.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.number} · {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          {activeMatchReport.documentVersionCandidates.length > 0 && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-300">
                              Найдены похожие документы в CRM ({activeMatchReport.documentVersionCandidates.length}) — проверьте номер версии.
                            </div>
                          )}
                        </div>
                      </div>

                    </div>

                    {/* Level 3: Field Review Filter Bar */}
                    <div className="px-4 py-3 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(
                          [
                            ['all', 'Все поля'],
                            ['organization', 'Организация'],
                            ['hazard_object', 'ОПО'],
                            ['expertise', 'ЭПБ'],
                            ['document', 'Документ'],
                          ] as [ReviewEntityFilter, string][]
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setEntityFilter(key)}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                              entityFilter === key
                                ? 'bg-[#0358A1] text-white'
                                : 'bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-3 text-xs">
                        {activeStats.conflicts > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#965510] dark:text-amber-300">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Расхождений с CRM: {activeStats.conflicts}
                          </span>
                        )}
                        {activeStats.errors > 0 && (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#BA2138] dark:text-rose-400">
                            <AlertCircle className="w-3.5 h-3.5" />
                            Ошибок формата: {activeStats.errors}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Side-by-Side 3-Level Verification Table */}
                    <div className="overflow-x-auto table-scroll">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#DFE6ED] dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold text-[#345064] dark:text-slate-300">
                            <th className="py-2.5 px-3 w-44">Поле</th>
                            <th className="py-2.5 px-3 min-w-[200px]">Источник в документе</th>
                            <th className="py-2.5 px-3 min-w-[190px]">Распознано (формат)</th>
                            <th className="py-2.5 px-3 min-w-[160px]">Текущее в CRM</th>
                            <th className="py-2.5 px-3 min-w-[250px]">Подтверждение и правка</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DFE6ED] dark:divide-slate-800 text-xs">
                          {filteredReviewItems.map((rf) => {
                            const isConflict = rf.conflictStatus === 'conflict_with_crm';
                            return (
                              <tr
                                key={rf.id}
                                className={
                                  isConflict
                                    ? 'bg-amber-50/50 dark:bg-amber-950/20'
                                    : rf.decision === 'rejected'
                                    ? 'opacity-70'
                                    : ''
                                }
                              >
                                <td className="py-2.5 px-3 align-top">
                                  <div className="font-semibold text-[#15324B] dark:text-slate-100">
                                    {rf.fieldLabel}
                                    {rf.required && <span className="text-[#BA2138] ml-0.5">*</span>}
                                  </div>
                                  <div className="text-[11px] text-[#345064] dark:text-slate-400">
                                    {ENTITY_LABELS[rf.entityType]}
                                  </div>
                                </td>

                                <td className="py-2.5 px-3 align-top text-[#345064] dark:text-slate-400">
                                  {rf.sourceExcerpt ? (
                                    <blockquote className="pl-2 border-l-2 border-[#DFE6ED] dark:border-slate-700 italic text-xs leading-snug">
                                      «{rf.sourceExcerpt}»
                                    </blockquote>
                                  ) : (
                                    <span className="text-slate-400">Фрагмент не выделен</span>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 align-top space-y-1">
                                  <div className="font-mono text-[#15324B] dark:text-slate-100 break-words">
                                    {rf.recognizedValue || '—'}
                                  </div>
                                  {rf.recognizedValue && (
                                    <div
                                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                        rf.level1Status === 'valid'
                                          ? 'text-[#0E7354] dark:text-emerald-400'
                                          : rf.level1Status === 'warning'
                                          ? 'text-[#965510] dark:text-amber-300'
                                          : 'text-[#BA2138] dark:text-rose-400'
                                      }`}
                                    >
                                      {rf.level1Status === 'valid' ? (
                                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                                      ) : rf.level1Status === 'warning' ? (
                                        <AlertTriangle className="w-3 h-3 shrink-0" />
                                      ) : (
                                        <AlertCircle className="w-3 h-3 shrink-0" />
                                      )}
                                      <span>{rf.level1Message}</span>
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 align-top space-y-1">
                                  <div className="font-mono text-[#345064] dark:text-slate-300 break-words">
                                    {rf.currentValue || '—'}
                                  </div>
                                  {isConflict && (
                                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[11px] font-semibold">
                                      <AlertTriangle className="w-3 h-3" />
                                      Отличается от CRM
                                    </span>
                                  )}
                                  {rf.conflictStatus === 'matches_crm' && (
                                    <span className="inline-flex items-center gap-1 text-[11px] text-[#0E7354] dark:text-emerald-400 font-medium">
                                      <Check className="w-3 h-3" />
                                      Совпадает
                                    </span>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 align-top space-y-1.5">
                                  <input
                                    type="text"
                                    value={rf.finalValue}
                                    disabled={activeItem.status === 'saved' || isReadOnly}
                                    onChange={(e) =>
                                      updateReviewField(activeItem.id, rf.id, {
                                        finalValue: e.target.value,
                                        decision: 'edited',
                                      })
                                    }
                                    placeholder={rf.currentValue || 'Значение…'}
                                    className="w-full px-2.5 py-1 text-xs rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:ring-1 focus:ring-[#0358A1] focus:outline-none"
                                  />
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <button
                                      type="button"
                                      disabled={activeItem.status === 'saved' || isReadOnly}
                                      onClick={() =>
                                        updateReviewField(activeItem.id, rf.id, {
                                          finalValue: rf.recognizedValue || rf.finalValue,
                                          decision: 'accepted',
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                                        rf.decision === 'accepted' || rf.decision === 'edited'
                                          ? 'bg-[#0E7354] text-white'
                                          : 'bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:bg-emerald-100'
                                      }`}
                                    >
                                      {rf.decision === 'edited' ? 'Исправлено' : 'Принять новое'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={activeItem.status === 'saved' || isReadOnly}
                                      onClick={() =>
                                        updateReviewField(activeItem.id, rf.id, {
                                          finalValue: rf.currentValue,
                                          decision: 'rejected',
                                        })
                                      }
                                      className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                                        rf.decision === 'rejected'
                                          ? 'bg-slate-700 text-white dark:bg-slate-600'
                                          : 'bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:bg-slate-200'
                                      }`}
                                    >
                                      {rf.currentValue ? 'Оставить CRM' : 'Отклонить'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Confirmation Footer */}
                    <div className="px-4 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          disabled={activeItem.status === 'saved' || isReadOnly}
                          onClick={() => handleApplyBatchDecision(activeItem.id, 'empty_only')}
                        >
                          Заполнить только пустые поля
                        </PearlButton>
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          disabled={activeItem.status === 'saved' || isReadOnly}
                          onClick={() => handleApplyBatchDecision(activeItem.id, 'reject_all')}
                        >
                          Отклонить все
                        </PearlButton>
                      </div>

                      {activeItem.status === 'saved' ? (
                        <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0E7354] dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{activeItem.savedSummary}</span>
                        </div>
                      ) : (
                        <PearlButton
                          variant="emerald"
                          size="sm"
                          disabled={isReadOnly || activeStats.accepted === 0 && !activeItem.saveFlags.document}
                          onClick={() => handleConfirmSave(activeItem)}
                          icon={<Check className="w-4 h-4" />}
                        >
                          Подтвердить и сохранить в CRM
                        </PearlButton>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* History Tab */
        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800">
            <h2 className="text-sm font-bold text-[#15324B] dark:text-slate-100">
              История распознаваний, подтверждений и исправлений ({intakeHistory.length})
            </h2>
          </div>

          {intakeHistory.length === 0 ? (
            <div className="p-10 text-center text-[13px] text-[#345064] dark:text-slate-400">
              Подтверждённых загрузок документов пока нет.
            </div>
          ) : (
            <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800">
              {intakeHistory.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-400 text-xs font-bold">
                        {rec.detectedDocKind}
                      </span>
                      <span className="font-semibold text-[13px] text-[#15324B] dark:text-slate-100">
                        {rec.fileName}
                      </span>
                      <span className="font-mono text-xs text-[#345064] dark:text-slate-400">
                        SHA-256: {rec.fileSha256.slice(0, 14)}…
                      </span>
                    </div>
                    <div className="text-xs text-[#345064] dark:text-slate-400">
                      {rec.confirmedByName} · {new Date(rec.confirmedAt).toLocaleString('ru-RU')}
                    </div>
                  </div>

                  {rec.corrections.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="text-[#345064] dark:text-slate-400 border-b border-[#DFE6ED] dark:border-slate-800">
                            <th className="py-1.5 pr-3">Поле</th>
                            <th className="py-1.5 pr-3">Распознано</th>
                            <th className="py-1.5 pr-3">Было в CRM</th>
                            <th className="py-1.5 pr-3">Итоговое значение</th>
                            <th className="py-1.5">Решение</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {rec.corrections.map((c, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 pr-3 font-medium text-[#15324B] dark:text-slate-200">
                                {c.fieldLabel}
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-[#345064] dark:text-slate-400">
                                {c.recognizedValue || '—'}
                              </td>
                              <td className="py-1.5 pr-3 font-mono text-[#345064] dark:text-slate-400">
                                {c.previousCrmValue || '—'}
                              </td>
                              <td className="py-1.5 pr-3 font-mono font-semibold text-[#15324B] dark:text-slate-100">
                                {c.finalValue || '—'}
                              </td>
                              <td className="py-1.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                                    c.decision === 'accepted'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                                      : c.decision === 'edited'
                                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                                  }`}
                                >
                                  {c.decision === 'accepted'
                                    ? 'Подтверждено'
                                    : c.decision === 'edited'
                                    ? 'Исправлено'
                                    : 'Отклонено'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Roadmap / Connector Info Modal */}
      {showIntegrationModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setShowIntegrationModal(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl max-w-lg w-full p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Info className="w-5 h-5 text-[#0358A1] shrink-0" />
                <h3 className="text-base font-bold text-[#15324B] dark:text-slate-100">
                  {showIntegrationModal === 'zip'
                    ? 'Пакетная загрузка ZIP-архивов (этап 2)'
                    : 'Интеграция с внешними ИС через API'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIntegrationModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Закрыть"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[13px] text-[#345064] dark:text-slate-300 leading-relaxed">
              {showIntegrationModal === 'zip'
                ? 'Прямая обработка архивов с автоматической распаковкой вложенных PDF, DOCX, XLSX и сканов предусмотрена следующим этапом развития модуля. Сейчас вы можете выделить и перетащить сразу несколько отдельных файлов в окно загрузки.'
                : 'Серверный шлюз распознавания (/api/intake/recognize) подготовлен для подключения внешних коннекторов: выписок ЕГРЮЛ/ЕГРИП, реестров Ростехнадзора (ОПО и ЗЭПБ) и ЭДО с единым контуром 3-уровневой проверки и сверки дублей.'}
            </p>
            <div className="flex justify-end">
              <PearlButton variant="primary" size="sm" onClick={() => setShowIntegrationModal(null)}>
                Понятно
              </PearlButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
