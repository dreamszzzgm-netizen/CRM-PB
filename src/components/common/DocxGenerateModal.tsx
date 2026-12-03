import React, { useMemo, useState } from 'react';
import {
  X,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  Expertise,
  ExpertiseParticipant,
  HazardObject,
  NomenclatureItem,
  Organization,
  Task,
  TaskType,
} from '../../types';
import {
  buildDocxPlaceholderContext,
  generateDocxBlob,
  renderPreviewText,
  triggerBlobDownload,
  validateDocxPlaceholders,
} from '../../lib/docx-engine';
import { recordDocxGenerationAudit } from '../../lib/storage';
import { PearlButton } from '../ui/pearl-button';

interface DocxGenerateModalProps {
  scope: 'expertise' | 'task';
  taskType?: TaskType;
  org?: Organization;
  opo?: HazardObject;
  expertise?: Expertise;
  task?: Task;
  nomenclature?: NomenclatureItem;
  participants?: ExpertiseParticipant[];
  assigneeName?: string;
  authorName?: string;
  onClose: () => void;
}

export const DocxGenerateModal: React.FC<DocxGenerateModalProps> = ({
  scope,
  taskType,
  org,
  opo,
  expertise,
  task,
  nomenclature,
  participants,
  assigneeName,
  authorName,
  onClose,
}) => {
  const {
    docxTemplates,
    hazardObjects,
    nomenclatureItems,
    currentUser,
    addToast,
  } = useApp();

  const [showAllTemplates, setShowAllTemplates] = useState(false);

  const availableTemplates = useMemo(() => {
    const byScope = docxTemplates.filter(
      (t) => t.scope === 'both' || t.scope === scope
    );
    if (showAllTemplates || !taskType) {
      return byScope.length > 0 ? byScope : docxTemplates;
    }
    const matched = byScope.filter((t) => t.taskTypes.includes(taskType));
    return matched.length > 0 ? matched : byScope;
  }, [docxTemplates, scope, taskType, showAllTemplates]);

  const [selectedTplId, setSelectedTplId] = useState<string>(
    () => availableTemplates[0]?.id || ''
  );

  const orgOpos = useMemo(
    () => (org ? hazardObjects.filter((o) => o.organizationId === org.id) : []),
    [hazardObjects, org]
  );

  const [selectedOpoId, setSelectedOpoId] = useState<string>(
    () => opo?.id || expertise?.hazardObjectId || orgOpos[0]?.id || ''
  );

  const [selectedNomId, setSelectedNomId] = useState<string>(
    () =>
      nomenclature?.id ||
      expertise?.nomenclatureId ||
      task?.nomenclatureId ||
      nomenclatureItems.find((n) => n.status === 'active' && (!taskType || n.taskType === taskType))?.id ||
      ''
  );

  const [isGenerating, setIsGenerating] = useState(false);

  const selectedTemplate = useMemo(
    () =>
      availableTemplates.find((t) => t.id === selectedTplId) ||
      docxTemplates.find((t) => t.id === selectedTplId) ||
      availableTemplates[0],
    [availableTemplates, docxTemplates, selectedTplId]
  );

  const activeOpo = useMemo(
    () => hazardObjects.find((o) => o.id === selectedOpoId) || opo,
    [hazardObjects, selectedOpoId, opo]
  );

  const activeNomenclature = useMemo(
    () => nomenclatureItems.find((n) => n.id === selectedNomId) || nomenclature,
    [nomenclatureItems, selectedNomId, nomenclature]
  );

  const context = useMemo(
    () =>
      buildDocxPlaceholderContext({
        org,
        opo: activeOpo,
        expertise,
        task,
        nomenclature: activeNomenclature,
        participants,
        assigneeName,
        authorName,
        currentUserName: currentUser.fullName,
      }),
    [
      org,
      activeOpo,
      expertise,
      task,
      activeNomenclature,
      participants,
      assigneeName,
      authorName,
      currentUser.fullName,
    ]
  );

  const validation = useMemo(() => {
    if (!selectedTemplate) {
      return { isValid: false, resolved: [], missing: [] };
    }
    return validateDocxPlaceholders(selectedTemplate.placeholders, context);
  }, [selectedTemplate, context]);

  const previewText = useMemo(() => {
    if (!selectedTemplate) return '';
    return renderPreviewText(selectedTemplate, context);
  }, [selectedTemplate, context]);

  const handleGenerate = async () => {
    if (!selectedTemplate) return;
    if (!validation.isValid) {
      addToast({
        type: 'error',
        title: 'Не заполнены обязательные поля шаблона',
        message: `Отсутствуют значения для: ${validation.missing.map((m) => m.label).join(', ')}`,
      });
      return;
    }

    setIsGenerating(true);
    try {
      const blob = await generateDocxBlob(selectedTemplate, context);
      const baseCode =
        (task?.expertiseNumber || expertise?.conclusionNumber || org?.inn || 'document')
          .replace(/[^\wа-яА-ЯёЁ.-]+/g, '_');
      const safeTpl = selectedTemplate.name
        .slice(0, 28)
        .replace(/[^\wа-яА-ЯёЁ.-]+/g, '_');
      const fileName = `${safeTpl}_${baseCode}.docx`;
      triggerBlobDownload(blob, fileName);

      recordDocxGenerationAudit(
        selectedTemplate.name,
        task?.title || expertise?.name || org?.name || 'Документ',
        task?.id || expertise?.id || org?.id || 'unknown'
      );

      addToast({
        type: 'success',
        title: 'Документ DOCX сформирован',
        message: fileName,
      });
      onClose();
    } catch (err: any) {
      addToast({
        type: 'error',
        title: 'Ошибка формирования DOCX',
        message: err?.message || 'Не удалось собрать файл документа',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Генерация документа DOCX по шаблону
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {scope === 'expertise'
                  ? `Экспертиза: ${expertise?.name || 'Новая'} (${org?.name || 'Организация'})`
                  : `Задача: ${task?.title || 'Новая'} (${org?.name || 'Организация'})`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Selectors */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Шаблон документа
                </label>
                <label className="inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAllTemplates}
                    onChange={(e) => setShowAllTemplates(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Все шаблоны
                </label>
              </div>
              <select
                value={selectedTemplate?.id || ''}
                onChange={(e) => setSelectedTplId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {availableTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                ОПО для подстановки
              </label>
              <select
                value={selectedOpoId}
                onChange={(e) => setSelectedOpoId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">Не выбрано</option>
                {orgOpos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.regNumber || 'б/н'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Позиция номенклатуры
              </label>
              <select
                value={selectedNomId}
                onChange={(e) => setSelectedNomId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">Не выбрана</option>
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

          {/* Validation Summary */}
          {selectedTemplate && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2.5 bg-slate-50/50 dark:bg-slate-800/20">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    Проверка заполненности плейсхолдеров
                  </span>
                  {validation.isValid ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[11px] font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Готово к генерации
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 text-[11px] font-semibold">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Не заполнено: {validation.missing.length}
                    </span>
                  )}
                </div>

                {validation.missing.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-1">
                    <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      Заполните отсутствующие данные перед формированием документа:
                    </div>
                    {validation.missing.map((m) => (
                      <div key={m.key} className="text-[11px] text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span>
                          • <strong>{m.source}:</strong> {m.label}
                        </span>
                        <code className="text-[10px] opacity-80">{`{{${m.key}}}`}</code>
                      </div>
                    ))}
                  </div>
                )}

                <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                  {validation.resolved.map((r) => (
                    <div
                      key={r.key}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/70 text-[11px] flex items-start justify-between gap-2"
                    >
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">
                        {r.label}:
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-right break-words">
                        {r.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-col bg-white dark:bg-slate-950">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 mb-2">
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  Предпросмотр сформированного документа
                </div>
                <pre className="flex-1 text-[11px] leading-relaxed font-sans whitespace-pre-wrap text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 max-h-72 overflow-y-auto">
                  {previewText}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 flex items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Будет создан реальный файл Microsoft Word (.docx) и зафиксирована запись в журнале аудита.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <PearlButton variant="secondary" size="sm" onClick={onClose}>
              Закрыть
            </PearlButton>
            <PearlButton
              variant="primary"
              size="sm"
              disabled={!selectedTemplate || !validation.isValid || isGenerating}
              icon={<Download className="w-4 h-4" />}
              onClick={handleGenerate}
            >
              {isGenerating ? 'Формирование...' : 'Сформировать и скачать DOCX'}
            </PearlButton>
          </div>
        </div>
      </div>
    </div>
  );
};
