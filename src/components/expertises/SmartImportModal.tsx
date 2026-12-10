import { TableScrollArea } from '@/components/ui/table-scroll-area';
import { TableSkeleton } from '@/components/ui/table-skeleton';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ZEPB_COLUMNS,
  ZEPB_EXTRA_COLUMNS,
  ZepbParseResult,
  parseZepbWorkbook,
  downloadSyntheticZepbSampleXLS,
  formatZepbDate,
} from '../../lib/zepb-import';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Upload,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertTriangle,
  Download,
  History,
  RefreshCw,
  Info,
} from 'lucide-react';

interface SmartImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SmartImportModal: React.FC<SmartImportModalProps> = ({ isOpen, onClose }) => {
  const { zepbRegistry, importReports, importZepbRecords, currentUser, users } = useApp();

  const [activeMode, setActiveMode] = useState<'upload' | 'history'>('upload');
  const [fileName, setFileName] = useState('');
  const [parseResult, setParseResult] = useState<ZepbParseResult | null>(null);
  const [parseError, setParseError] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | 'new' | 'update' | 'duplicates' | 'error'>('all');

  if (!isOpen) return null;

  const canImport = currentUser.role !== 'viewer';

  const resetState = () => {
    setFileName('');
    setParseResult(null);
    setParseError('');
    setIsParsing(false);
    setIsDragging(false);
    setStatusFilter('all');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleFile = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'xlsx' && ext !== 'xls') {
      setParseError('Поддерживаются только файлы Excel (.xlsx, .xls) формата выписки реестра ЗЭПБ.');
      setParseResult(null);
      setIsParsing(false);
      return;
    }

    setIsParsing(true);
    try {
      setParseError('');
      setFileName(file.name);
      // Даём браузеру отрисовать skeleton до синхронного XLSX.read внутри parseZepbWorkbook.
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const buffer = await file.arrayBuffer();
      const parsed = parseZepbWorkbook(buffer, zepbRegistry);
      setParseResult(parsed);
    } catch (err: any) {
      setParseError(err?.message || 'Ошибка чтения файла Excel.');
      setParseResult(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleApplyImport = () => {
    if (!parseResult || !canImport) return;
    importZepbRecords(parseResult.rows, fileName || 'выписка_ЭПБ.xlsx');
    handleClose();
  };

  const filteredPreviewRows = (parseResult?.rows || []).filter((row) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'duplicates') {
      return row.status === 'duplicate_existing' || row.status === 'duplicate_in_file';
    }
    return row.status === statusFilter;
  });

  const applicableCount = parseResult
    ? parseResult.counts.new + parseResult.counts.update
    : 0;

  const activePreviewColumns = [
    ...ZEPB_COLUMNS,
    ...ZEPB_EXTRA_COLUMNS.filter((col) =>
      (parseResult?.rows || []).some((row) => Boolean(row.data[col.key]))
    ),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-6xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-label="Smart Import реестра ЗЭПБ"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/80 text-blue-600 dark:text-blue-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Smart Import — выгрузка реестра ЗЭПБ (XLSX, колонки A–O)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Лист «Реестр» • Записи сохраняются в отдельный список без создания или перезаписи экспертиз CRM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setActiveMode('upload')}
                className={`pearl-btn h-7 px-2.5 rounded-lg text-xs ${
                  activeMode === 'upload' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <span className="relative z-10">Импорт файла</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('history')}
                className={`pearl-btn h-7 px-2.5 rounded-lg text-xs gap-1.5 ${
                  activeMode === 'history' ? 'pearl-btn-primary' : 'pearl-btn-secondary'
                }`}
              >
                <History className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Журнал ({importReports.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {activeMode === 'upload' ? (
            <>
              {!canImport && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    В роли Наблюдатель (viewer) доступен только просмотр. Для импорта переключитесь на Администратора или Оператора.
                  </span>
                </div>
              )}

              {/* Info banner */}
              <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 text-blue-900 dark:text-blue-200">
                  <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Формат выписки «выписка ЭПБ.xlsx»</div>
                    <div className="text-blue-700/80 dark:text-blue-300/80 mt-0.5">
                      Лист «Реестр» • Строка 1 — заголовок, строка 3 — шапка (15 колонок A–O), данные со строки 4. Дедупликация по «Рег. номер», ИНН с ведущими нулями сохраняются как текст.
                    </div>
                  </div>
                </div>

                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={downloadSyntheticZepbSampleXLS}
                  icon={<Download className="w-3.5 h-3.5 text-blue-600" />}
                >
                  Синтетический образец XLSX
                </PearlButton>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFile(file);
                }}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-blue-400'
                }`}
              >
                <label className="cursor-pointer flex flex-col items-center gap-2">
                  <div className="p-3 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {fileName ? (
                      <span>
                        Выбран файл: <span className="text-blue-600 dark:text-blue-400">{fileName}</span>
                      </span>
                    ) : (
                      <>
                        Перетащите файл «выписка ЭПБ.xlsx» сюда или{' '}
                        <span className="text-blue-600 dark:text-blue-400 underline">
                          выберите на компьютере
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Поддерживаются файлы .xlsx и .xls (15 колонок A–O)
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFile(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {isParsing && (
                <TableSkeleton
                  rows={6}
                  columns={8}
                  title={`Читаем «${fileName || 'файл'}»…`}
                  description="Разбираем лист Excel и сверяем строки с реестром ЗЭПБ."
                />
              )}

              {!isParsing && parseError && (
                <TableSkeleton
                  status="error"
                  rows={3}
                  columns={8}
                  title="Не удалось прочитать файл"
                  errorMessage={parseError}
                />
              )}

              {/* Parse Result & Preview */}
              {!isParsing && parseResult && (
                <div className="space-y-4">
                  {parseResult.warnings.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                      {parseResult.warnings.map((w, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Summary metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setStatusFilter('all')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        statusFilter === 'all'
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="text-[11px] opacity-70">Всего строк</div>
                      <div className="text-lg font-bold mt-0.5">{parseResult.counts.total}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('new')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        statusFilter === 'new'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      }`}
                    >
                      <div className="text-[11px] opacity-80">Новых</div>
                      <div className="text-lg font-bold mt-0.5">{parseResult.counts.new}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('update')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        statusFilter === 'update'
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200'
                      }`}
                    >
                      <div className="text-[11px] opacity-80">Обновлений</div>
                      <div className="text-lg font-bold mt-0.5">{parseResult.counts.update}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('duplicates')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        statusFilter === 'duplicates'
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      <div className="text-[11px] opacity-80">Дубликатов</div>
                      <div className="text-lg font-bold mt-0.5">{parseResult.counts.duplicates}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('error')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        statusFilter === 'error'
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      <div className="text-[11px] opacity-80">Ошибок</div>
                      <div className="text-lg font-bold mt-0.5">{parseResult.counts.errors}</div>
                    </button>
                  </div>

                  {/* Preview table of all 15 columns A-O */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Предпросмотр данных (лист «{parseResult.sheetName}», шапка: стр. {parseResult.headerRowNumber})
                      </span>
                      <span className="text-slate-400">
                        Показано {filteredPreviewRows.length} из {parseResult.rows.length}
                      </span>
                    </div>
                    <TableScrollArea className="overflow-x-auto max-h-[340px]" title="Таблица прокручивается по горизонтали">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500 sticky top-0 z-10">
                          <tr>
                            <th className="py-2 px-2.5 whitespace-nowrap">Стр.</th>
                            <th className="py-2 px-2.5 whitespace-nowrap">Статус импорта</th>
                            {activePreviewColumns.map((col) => (
                              <th key={col.key} className="py-2 px-2.5 whitespace-nowrap">
                                <span className="text-slate-400 mr-1">{col.colLetter}:</span>
                                {col.header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredPreviewRows.map((row) => (
                            <tr
                              key={`${row.rowIndex}-${row.data.regNumber}`}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                            >
                              <td className="py-2 px-2.5 font-mono text-slate-400 whitespace-nowrap">
                                {row.rowIndex}
                              </td>
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                {row.status === 'new' && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold">
                                    Новая
                                  </span>
                                )}
                                {row.status === 'update' && (
                                  <span
                                    title={row.reason}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 font-semibold"
                                  >
                                    Обновление
                                  </span>
                                )}
                                {(row.status === 'duplicate_existing' ||
                                  row.status === 'duplicate_in_file') && (
                                  <span
                                    title={row.reason}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold"
                                  >
                                    Дубликат
                                  </span>
                                )}
                                {row.status === 'error' && (
                                  <span
                                    title={row.reason}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold"
                                  >
                                    Ошибка
                                  </span>
                                )}
                              </td>
                              {activePreviewColumns.map((col) => {
                                const raw = row.data[col.key];
                                const display = col.isDate ? formatZepbDate(raw) : raw || '—';
                                return (
                                  <td
                                    key={col.key}
                                    className={`py-2 px-2.5 max-w-[220px] truncate ${
                                      col.isInn || col.key === 'regNumber' || col.key === 'erulNumber' || col.key === 'conclusionNumber' || col.key === 'tempNumber'
                                        ? 'font-mono'
                                        : ''
                                    }`}
                                    title={display}
                                  >
                                    {display}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </TableScrollArea>
                  </div>
                </div>
              )}
            </>
          ) : (
            /* Import History */
            <div className="space-y-3">
              {importReports.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl">
                  Загрузки реестра ЗЭПБ ещё не выполнялись
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-4">Дата и время</th>
                        <th className="py-2.5 px-4">Файл</th>
                        <th className="py-2.5 px-4">Пользователь</th>
                        <th className="py-2.5 px-4 text-center">Добавлено</th>
                        <th className="py-2.5 px-4 text-center">Обновлено</th>
                        <th className="py-2.5 px-4 text-center">Дубликаты</th>
                        <th className="py-2.5 px-4 text-center">Ошибки</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {importReports.map((rep) => {
                        const usr = users.find((u) => u.id === rep.userId);
                        return (
                          <tr key={rep.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                              {new Date(rep.createdAt).toLocaleString('ru-RU')}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                              {rep.fileName}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                              {usr?.fullName || rep.userId}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-emerald-600">
                              {rep.added}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-blue-600">
                              {rep.updated}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-amber-600">
                              {rep.duplicates}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-rose-600">
                              {rep.errors}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            {parseResult
              ? `К импорту готово записей: ${applicableCount} (новых: ${parseResult.counts.new}, обновлений: ${parseResult.counts.update})`
              : 'Выберите файл Excel выгрузки реестра ЗЭПБ для предпросмотра'}
          </div>
          <div className="flex items-center gap-2">
            {parseResult && activeMode === 'upload' && (
              <PearlButton
                variant="ghost"
                size="sm"
                onClick={resetState}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Сбросить
              </PearlButton>
            )}
            <PearlButton variant="secondary" size="sm" onClick={handleClose}>
              Закрыть
            </PearlButton>
            {activeMode === 'upload' && parseResult && canImport && (
              <PearlButton
                variant="primary"
                size="sm"
                disabled={applicableCount === 0}
                onClick={handleApplyImport}
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                Импортировать в реестр ЗЭПБ ({applicableCount})
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
