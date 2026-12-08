import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useMemo, useRef, useState } from 'react';
import {
  FolderKanban,
  FileCode2,
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  History,
  Upload,
  Trash2,
  X,
  Search,
  Hash,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DocxTemplate,
  DocxTemplateScope,
  NomenclatureItem,
  TaskType,
} from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import {
  DOCX_PLACEHOLDER_CATALOG,
  extractPlaceholdersFromDocxArrayBuffer,
  extractPlaceholdersFromText,
} from '../../lib/docx-engine';
import {
  computeNextExpertiseConclusionNumber,
  extractExpertiseTypeFromDocType,
  formatExpertiseConclusionNumber,
} from '../../lib/nomenclature-pick';
import { PearlButton } from '../ui/pearl-button';
import { FileDropZone } from '../ui/file-drop-zone';

type SubTab = 'nomenclature' | 'templates';

const ALL_TASK_TYPES = Object.keys(TASK_TYPE_LABELS) as TaskType[];

const PLACEHOLDER_SOURCES = Array.from(
  new Set(DOCX_PLACEHOLDER_CATALOG.map((p) => p.source))
);

interface NomenclatureViewProps {
  embedded?: boolean;
  forcedTab?: SubTab;
}

export const NomenclatureView: React.FC<NomenclatureViewProps> = ({
  embedded = false,
  forcedTab,
}) => {
  const {
    nomenclatureItems,
    docxTemplates,
    expertises,
    tasks,
    currentUser,
    createOrUpdateNomenclature,
    toggleArchiveNomenclature,
    createOrUpdateDocxTemplate,
    deleteDocxTemplate,
    addToast,
  } = useApp();

  const isAdmin = currentUser.role === 'admin';
  const [subTab, setSubTab] = useState<SubTab>('nomenclature');
  const activeSubTab: SubTab = forcedTab ?? subTab;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');

  // Nomenclature modal state
  const [editingNom, setEditingNom] = useState<NomenclatureItem | undefined>(undefined);
  const [isNomModalOpen, setIsNomModalOpen] = useState(false);
  const [historyNom, setHistoryNom] = useState<NomenclatureItem | null>(null);

  const [nomIndex, setNomIndex] = useState('');
  const [nomTitle, setNomTitle] = useState('');
  const [nomDocType, setNomDocType] = useState('');
  const [nomTaskType, setNomTaskType] = useState<TaskType | ''>('expertiza_pb');
  const [nomPrefix, setNomPrefix] = useState('ЭПБ');
  const [nomNextSeq, setNomNextSeq] = useState(1);
  const [nomRetention, setNomRetention] = useState('Постоянно');
  const [nomNote, setNomNote] = useState('');

  // Template modal state
  const [editingTpl, setEditingTpl] = useState<DocxTemplate | undefined>(undefined);
  const [isTplModalOpen, setIsTplModalOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDescription, setTplDescription] = useState('');
  const [tplScope, setTplScope] = useState<DocxTemplateScope>('both');
  const [tplTaskTypes, setTplTaskTypes] = useState<TaskType[]>(['expertiza_pb']);
  const [tplFileName, setTplFileName] = useState('');
  const [tplFileDataUrl, setTplFileDataUrl] = useState<string | undefined>(undefined);
  const [tplBody, setTplBody] = useState('');
  const [tplExtractedPlaceholders, setTplExtractedPlaceholders] = useState<string[]>([]);
  const docxReaderRef = useRef<FileReader | null>(null);
  const [docxUploadState, setDocxUploadState] = useState<{
    fileName: string;
    fileSize: number;
    progress: number;
    status: 'uploading' | 'complete' | 'error';
  } | null>(null);

  const filteredNom = useMemo(() => {
    const q = search.trim().toLowerCase();
    return nomenclatureItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return `${item.index} ${item.title} ${item.docType} ${item.prefix}`.toLowerCase().includes(q);
    });
  }, [nomenclatureItems, search, statusFilter]);

  const filteredTpls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docxTemplates.filter((t) => {
      if (!q) return true;
      return `${t.name} ${t.description || ''} ${t.fileName || ''}`.toLowerCase().includes(q);
    });
  }, [docxTemplates, search]);

  const openNomModal = (item?: NomenclatureItem) => {
    setEditingNom(item);
    setNomIndex(item?.index || '');
    setNomTitle(item?.title || '');
    setNomDocType(item?.docType || '');
    setNomTaskType(item?.taskType || '');
    setNomPrefix(item?.prefix || 'ЭПБ');
    setNomNextSeq(item?.nextSequence || 1);
    setNomRetention(item?.retentionPeriod || '5 лет');
    setNomNote(item?.note || '');
    setIsNomModalOpen(true);
  };

  const handleSaveNom = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      createOrUpdateNomenclature({
        id: editingNom?.id,
        index: nomIndex,
        title: nomTitle,
        docType: nomDocType,
        taskType: nomTaskType ? (nomTaskType as TaskType) : undefined,
        prefix: nomPrefix,
        nextSequence: nomNextSeq,
        retentionPeriod: nomRetention,
        note: nomNote,
      });
      setIsNomModalOpen(false);
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка сохранения позиции', message: err.message });
    }
  };

  const openTplModal = (tpl?: DocxTemplate) => {
    setEditingTpl(tpl);
    setTplName(tpl?.name || '');
    setTplDescription(tpl?.description || '');
    setTplScope(tpl?.scope || 'both');
    setTplTaskTypes(tpl?.taskTypes?.length ? tpl.taskTypes : ['expertiza_pb']);
    setTplFileName(tpl?.fileName || '');
    setTplFileDataUrl(tpl?.fileDataUrl);
    setTplBody(
      tpl?.bodyTemplate ||
        [
          'НАИМЕНОВАНИЕ ДОКУМЕНТА',
          'Номер дела: {{task.number}} (индекс {{nomenclature.index}})',
          'Дата: {{system.date}}',
          '',
          'Организация: {{org.name}} (ИНН {{org.inn}})',
          'ОПО: {{opo.name}} ({{opo.regNumber}})',
        ].join('\n')
    );
    setTplExtractedPlaceholders(tpl?.placeholders || []);
    setDocxUploadState(null);
    setIsTplModalOpen(true);
  };

  const processDocxTemplateFile = async (file: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.docx')) {
      addToast({
        type: 'error',
        title: 'Требуется файл .docx',
        message: 'Выберите шаблон в формате Microsoft Word (.docx)',
      });
      return;
    }

    setDocxUploadState({
      fileName: file.name,
      fileSize: file.size,
      progress: 15,
      status: 'uploading',
    });

    try {
      const arrayBuffer = await file.arrayBuffer();
      setDocxUploadState((prev) => (prev ? { ...prev, progress: 55 } : prev));
      const detected = await extractPlaceholdersFromDocxArrayBuffer(arrayBuffer);
      const reader = new FileReader();
      docxReaderRef.current = reader;

      reader.onprogress = (ev) => {
        if (ev.lengthComputable && ev.total > 0) {
          const pct = Math.min(95, Math.max(60, Math.round((ev.loaded / ev.total) * 100)));
          setDocxUploadState((prev) => (prev ? { ...prev, progress: pct } : prev));
        }
      };

      reader.onload = () => {
        docxReaderRef.current = null;
        setTplFileName(file.name);
        setTplFileDataUrl(String(reader.result || ''));
        setTplExtractedPlaceholders(detected);
        setDocxUploadState({
          fileName: file.name,
          fileSize: file.size,
          progress: 100,
          status: 'complete',
        });
        addToast({
          type: 'success',
          title: 'Файл DOCX загружен',
          message:
            detected.length > 0
              ? `Обнаружено плейсхолдеров: ${detected.length}`
              : 'Файл загружен (плейсхолдеры {{...}} не найдены в XML)',
        });
      };

      reader.onabort = () => {
        docxReaderRef.current = null;
        setDocxUploadState(null);
      };

      reader.onerror = () => {
        docxReaderRef.current = null;
        setDocxUploadState({
          fileName: file.name,
          fileSize: file.size,
          progress: 0,
          status: 'error',
        });
      };

      reader.readAsDataURL(file);
    } catch (err: any) {
      setDocxUploadState({
        fileName: file.name,
        fileSize: file.size,
        progress: 0,
        status: 'error',
      });
      addToast({
        type: 'error',
        title: 'Ошибка чтения DOCX',
        message: err?.message || 'Проверьте корректность архива .docx',
      });
    }
  };

  const handleCancelDocxUpload = () => {
    if (docxReaderRef.current && docxReaderRef.current.readyState === FileReader.LOADING) {
      docxReaderRef.current.abort();
    } else {
      setDocxUploadState(null);
    }
  };

  const livePlaceholders = useMemo(() => {
    const fromText = extractPlaceholdersFromText(tplBody);
    return Array.from(new Set([...tplExtractedPlaceholders, ...fromText]));
  }, [tplBody, tplExtractedPlaceholders]);

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) {
      addToast({
        type: 'error',
        title: 'Укажите название и текст/структуру шаблона',
      });
      return;
    }
    try {
      createOrUpdateDocxTemplate({
        id: editingTpl?.id,
        name: tplName,
        description: tplDescription,
        scope: tplScope,
        taskTypes: tplTaskTypes,
        fileName: tplFileName || `${tplName.trim().slice(0, 32)}.docx`,
        fileDataUrl: tplFileDataUrl,
        bodyTemplate: tplBody,
        placeholders: livePlaceholders,
      });
      setIsTplModalOpen(false);
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка сохранения шаблона', message: err.message });
    }
  };

  const toggleTplTaskType = (tt: TaskType) => {
    setTplTaskTypes((prev) =>
      prev.includes(tt) ? prev.filter((x) => x !== tt) : [...prev, tt]
    );
  };

  const insertPlaceholderChip = (key: string) => {
    setTplBody((prev) => `${prev}${prev.endsWith('\n') || !prev ? '' : ' '}{{${key}}}`);
  };

  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const existingConclusionNumbers = useMemo(
    () => [
      ...expertises.map((e) => e.conclusionNumber || '').filter(Boolean),
      ...tasks.map((t) => t.expertiseNumber || '').filter(Boolean),
    ],
    [expertises, tasks]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div
        className={
          embedded
            ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3'
            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3'
        }
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            {activeSubTab === 'templates' ? (
              <FileCode2 className="w-4 h-4" />
            ) : (
              <FolderKanban className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className={embedded ? 'text-sm font-bold text-slate-900 dark:text-slate-100' : 'text-lg font-bold text-slate-900 dark:text-slate-100'}>
              {forcedTab === 'nomenclature'
                ? 'Номенклатура дел и документов'
                : forcedTab === 'templates'
                ? 'Шаблоны и генерация документов DOCX'
                : 'Номенклатура дел и генерация документов DOCX'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {forcedTab === 'nomenclature'
                ? 'Уникальная индексация дел, сроки хранения, архивирование и сквозная авто-нумерация документов'
                : forcedTab === 'templates'
                ? 'Загрузка файлов .docx, настройка плейсхолдеров из 7 источников CRM и предпросмотр шаблонов'
                : 'Уникальная индексация дел, автоматическая сквозная нумерация и настройка шаблонов .docx по данным CRM'}
            </p>
          </div>
        </div>

        {!forcedTab && (
          <div className="flex items-center gap-2">
            <PearlButton
              variant={activeSubTab === 'nomenclature' ? 'primary' : 'secondary'}
              size="sm"
              icon={<Hash className="w-4 h-4" />}
              onClick={() => setSubTab('nomenclature')}
            >
              Номенклатура дел ({nomenclatureItems.length})
            </PearlButton>
            <PearlButton
              variant={activeSubTab === 'templates' ? 'primary' : 'secondary'}
              size="sm"
              icon={<FileCode2 className="w-4 h-4" />}
              onClick={() => setSubTab('templates')}
            >
              Шаблоны DOCX ({docxTemplates.length})
            </PearlButton>
          </div>
        )}
      </div>

      {/* Filter & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                activeSubTab === 'nomenclature'
                  ? 'Поиск по индексу, наименованию, префиксу...'
                  : 'Поиск шаблона DOCX...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 text-slate-900 dark:text-slate-100"
            />
          </div>

          {activeSubTab === 'nomenclature' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'active' | 'archived' | 'all')}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              <option value="active">Действующие дела</option>
              <option value="archived">Архивные дела</option>
              <option value="all">Все дела</option>
            </select>
          )}
        </div>

        {isAdmin ? (
          activeSubTab === 'nomenclature' ? (
            <PearlButton
              variant="primary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => openNomModal()}
            >
              Добавить позицию номенклатуры
            </PearlButton>
          ) : (
            <PearlButton
              variant="primary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => openTplModal()}
            >
              Добавить шаблон DOCX
            </PearlButton>
          )
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Управление позициями и шаблонами доступно Администратору
          </span>
        )}
      </div>

      {/* TAB 1: NOMENCLATURE TABLE */}
      {activeSubTab === 'nomenclature' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
          <TableScrollArea className="overflow-x-auto" title="Таблица прокручивается по горизонтали">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Индекс дела</th>
                  <th className="py-3 px-3">Наименование и вид документа</th>
                  <th className="py-3 px-3">Тип задачи</th>
                  <th className="py-3 px-3">Формат следующего номера</th>
                  <th className="py-3 px-3">Срок хранения</th>
                  <th className="py-3 px-3">Использовано</th>
                  <th className="py-3 px-3">Статус</th>
                  <th className="py-3 px-4 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredNom.map((item) => {
                  const epbTypeCode =
                    item.taskType === 'expertiza_pb'
                      ? extractExpertiseTypeFromDocType(item.docType)
                      : null;
                  const computedEpb = epbTypeCode
                    ? computeNextExpertiseConclusionNumber({
                        expertiseType: epbTypeCode,
                        nomenclatureItems,
                        selectedNomenclatureId: item.id,
                        existingNumbers: existingConclusionNumbers,
                        now,
                      })
                    : null;
                  const previewNum = computedEpb
                    ? computedEpb.number
                    : `${item.prefix}-${item.index}-${String(item.nextSequence).padStart(3, '0')}/${year}`;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
                        {item.index}
                      </td>
                      <td className="py-3 px-3 max-w-sm">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500">{item.docType}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {item.taskType ? TASK_TYPE_LABELS[item.taskType]?.label || item.taskType : 'Универсальное'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <code className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold">
                          {previewNum}
                        </code>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {item.retentionPeriod}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200">
                        {item.usedCount} раз
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {item.status === 'active' ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 text-[11px] font-semibold">
                            Действует
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 text-[11px] font-semibold">
                            В архиве
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <PearlButton
                            variant="secondary"
                            size="xs"
                            icon={<History className="w-3.5 h-3.5" />}
                            onClick={() => setHistoryNom(item)}
                          >
                            История
                          </PearlButton>
                          {isAdmin && (
                            <>
                              <PearlButton
                                variant="secondary"
                                size="xs"
                                icon={<Edit3 className="w-3.5 h-3.5" />}
                                onClick={() => openNomModal(item)}
                              >
                                Изменить
                              </PearlButton>
                              <PearlButton
                                variant={item.status === 'active' ? 'amber' : 'emerald'}
                                size="xs"
                                icon={
                                  item.status === 'active' ? (
                                    <Archive className="w-3.5 h-3.5" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  )
                                }
                                onClick={() =>
                                  toggleArchiveNomenclature(item.id, item.status === 'active')
                                }
                              >
                                {item.status === 'active' ? 'В архив' : 'Восстановить'}
                              </PearlButton>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScrollArea>
        </div>
      )}

      {/* TAB 2: DOCX TEMPLATES GRID */}
      {activeSubTab === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTpls.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                        {tpl.scope === 'expertise'
                          ? 'Экспертиза ПБ'
                          : tpl.scope === 'task'
                          ? 'Задача CRM'
                          : 'Экспертиза и Задача'}
                      </span>
                      {tpl.fileDataUrl && (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          Загружен .docx
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {tpl.name}
                    </h3>
                  </div>
                </div>
                {tpl.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{tpl.description}</p>
                )}

                <div className="flex flex-wrap gap-1 pt-1">
                  {tpl.taskTypes.slice(0, 5).map((tt) => (
                    <span
                      key={tt}
                      className="px-2 py-0.5 text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    >
                      {TASK_TYPE_LABELS[tt]?.label || tt}
                    </span>
                  ))}
                  {tpl.taskTypes.length > 5 && (
                    <span className="px-2 py-0.5 text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      +{tpl.taskTypes.length - 5}
                    </span>
                  )}
                </div>

                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Плейсхолдеры ({tpl.placeholders.length}):
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {tpl.placeholders.slice(0, 10).map((ph) => (
                      <code
                        key={ph}
                        className="px-1.5 py-0.5 text-[10px] rounded bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60"
                      >
                        {`{{${ph}}}`}
                      </code>
                    ))}
                    {tpl.placeholders.length > 10 && (
                      <span className="text-[10px] text-slate-400 self-center">
                        +{tpl.placeholders.length - 10} ещё
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>Файл: {tpl.fileName || 'встроенный OOXML'}</span>
                {isAdmin && (
                  <div className="flex items-center gap-1.5">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                      onClick={() => openTplModal(tpl)}
                    >
                      Редактировать
                    </PearlButton>
                    <PearlButton
                      variant="danger"
                      size="xs"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => deleteDocxTemplate(tpl.id)}
                    >
                      Удалить
                    </PearlButton>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: Create / Edit Nomenclature */}
      {isNomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingNom ? 'Редактирование позиции номенклатуры' : 'Новая позиция номенклатуры дел'}
              </h2>
              <button
                type="button"
                onClick={() => setIsNomModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNom} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Индекс дела (уникальный) *
                  </label>
                  <input
                    type="text"
                    value={nomIndex}
                    onChange={(e) => setNomIndex(e.target.value)}
                    placeholder="Напр.: 03-01"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Префикс нумерации *
                  </label>
                  <input
                    type="text"
                    value={nomPrefix}
                    onChange={(e) => setNomPrefix(e.target.value.toUpperCase())}
                    placeholder="ЭПБ / ПМЛА / ДОГ"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Наименование дела *
                </label>
                <input
                  type="text"
                  value={nomTitle}
                  onChange={(e) => setNomTitle(e.target.value)}
                  placeholder="Заключения ЭПБ технических устройств"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Вид документа *
                  </label>
                  <input
                    type="text"
                    value={nomDocType}
                    onChange={(e) => setNomDocType(e.target.value)}
                    placeholder="Заключение ЭПБ"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Связь с типом задачи
                  </label>
                  <select
                    value={nomTaskType}
                    onChange={(e) => setNomTaskType(e.target.value as TaskType | '')}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Без привязки (универсальное)</option>
                    {ALL_TASK_TYPES.map((tt) => (
                      <option key={tt} value={tt}>
                        {TASK_TYPE_LABELS[tt].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Следующий порядковый номер
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={nomNextSeq}
                    onChange={(e) => setNomNextSeq(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Срок хранения
                  </label>
                  <input
                    type="text"
                    value={nomRetention}
                    onChange={(e) => setNomRetention(e.target.value)}
                    placeholder="Постоянно / 5 лет / 10 лет"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2">
                <span className="text-slate-500">Пример формируемого номера:</span>
                <code className="font-bold text-indigo-700 dark:text-indigo-300">
                  {nomTaskType === 'expertiza_pb'
                    ? formatExpertiseConclusionNumber(
                        nomNextSeq,
                        extractExpertiseTypeFromDocType(nomDocType) || 'ЗС',
                        month,
                        year
                      )
                    : `${nomPrefix || 'ПРЕФ'}-${nomIndex || '00-00'}-${String(nomNextSeq).padStart(3, '0')}/${year}`}
                </code>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Примечание
                </label>
                <textarea
                  rows={2}
                  value={nomNote}
                  onChange={(e) => setNomNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <PearlButton variant="secondary" size="sm" onClick={() => setIsNomModalOpen(false)}>
                  Отмена
                </PearlButton>
                <PearlButton type="submit" variant="primary" size="sm">
                  Сохранить позицию
                </PearlButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Nomenclature History */}
      {historyNom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  История изменений: {historyNom.index}
                </h3>
                <p className="text-[11px] text-slate-500">{historyNom.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryNom(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2">
              {historyNom.history.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs"
                >
                  <div className="font-semibold text-slate-800 dark:text-slate-100">{h.details}</div>
                  <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                    <span>{h.userName}</span>
                    <span className="font-mono">{new Date(h.timestamp).toLocaleString('ru-RU')}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Create / Edit DOCX Template */}
      {isTplModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingTpl ? 'Редактирование шаблона DOCX' : 'Новый шаблон документа DOCX'}
              </h2>
              <button
                type="button"
                onClick={() => setIsTplModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Название шаблона *
                  </label>
                  <input
                    type="text"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Напр.: Заключение ЭПБ — Титульный лист"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Область применения
                  </label>
                  <select
                    value={tplScope}
                    onChange={(e) => setTplScope(e.target.value as DocxTemplateScope)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="expertise">Экспертиза ПБ</option>
                    <option value="task">Задачи CRM</option>
                    <option value="both">Экспертиза и Задачи</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Краткое описание шаблона
                </label>
                <input
                  type="text"
                  value={tplDescription}
                  onChange={(e) => setTplDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Типы задач, для которых доступен шаблон
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_TASK_TYPES.map((tt) => {
                    const active = tplTaskTypes.includes(tt);
                    return (
                      <button
                        key={tt}
                        type="button"
                        onClick={() => toggleTplTaskType(tt)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {TASK_TYPE_LABELS[tt].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Upload real .docx file via drag-and-drop */}
              <FileDropZone
                accept=".docx"
                allowedMimeTypes={[
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                ]}
                maxSizeBytes={15 * 1024 * 1024}
                onFilesSelected={(selected) => {
                  if (selected[0]) processDocxTemplateFile(selected[0]);
                }}
                onReject={(_, reason) =>
                  addToast({
                    type: 'error',
                    title: 'Ошибка валидации шаблона',
                    message: reason,
                  })
                }
                upload={
                  docxUploadState
                    ? {
                        ...docxUploadState,
                        icon: <FileCode2 className="h-8 w-8 text-indigo-500" />,
                      }
                    : null
                }
                onCancelUpload={handleCancelDocxUpload}
                title="Перетащите файл шаблона .docx сюда или нажмите для выбора"
                description={
                  tplFileName
                    ? `Привязан файл: ${tplFileName} ${tplFileDataUrl ? '(бинарный .docx)' : '(OOXML-конструктор)'}`
                    : 'При загрузке .docx система автоматически извлечёт метки вида {{org.name}} и подставит значения прямо внутрь вашего Word-файла.'
                }
                dropzoneClassName="border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20"
                headerActions={
                  tplFileDataUrl ? (
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setTplFileDataUrl(undefined);
                        setTplExtractedPlaceholders([]);
                        setDocxUploadState(null);
                      }}
                    >
                      Убрать .docx
                    </PearlButton>
                  ) : undefined
                }
              />

              {/* Placeholder chips across all 7 sources */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Вставить плейсхолдер из источников данных CRM:
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {PLACEHOLDER_SOURCES.map((src) => (
                    <div key={src} className="flex flex-wrap items-center gap-1">
                      <span className="text-[10px] font-bold uppercase text-slate-500 w-36 shrink-0">
                        {src}:
                      </span>
                      {DOCX_PLACEHOLDER_CATALOG.filter((p) => p.source === src).map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => insertPlaceholderChip(p.key)}
                          className="px-1.5 py-0.5 text-[10px] rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-400 text-blue-700 dark:text-blue-300"
                          title={p.label}
                        >
                          {`{{${p.key}}}`}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Содержимое / структура текста шаблона (для предпросмотра и генерации OOXML) *
                </label>
                <textarea
                  rows={8}
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  className="w-full px-3 py-2 font-mono text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  required
                />
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Обнаружено плейсхолдеров: <strong>{livePlaceholders.length}</strong>
                </span>
                {livePlaceholders.length === 0 && (
                  <span className="text-amber-600 inline-flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Добавьте хотя бы один плейсхолдер {`{{...}}`}
                  </span>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <PearlButton variant="secondary" size="sm" onClick={() => setIsTplModalOpen(false)}>
                  Отмена
                </PearlButton>
                <PearlButton type="submit" variant="primary" size="sm">
                  Сохранить шаблон DOCX
                </PearlButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
