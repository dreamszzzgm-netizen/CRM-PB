import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  Expertise,
  HazardClass,
  HazardObject,
  Organization,
  ZepbRegistryRecord,
} from '../../types';
import {
  downloadSampleOpoExtractXLS,
  fetchOpoFromRegistryApi,
  FetchOpoRegistryApiResult,
  getStoredRtnOpoExtract,
  lookupOpoInRegistry,
  mergeStoredRtnOpoExtract,
  OpoRegistryRecord,
  parseOpoRegistryWorkbook,
} from '../../lib/opo-registry-lookup';
import { PearlButton } from '../ui/pearl-button';
import { TableSkeleton } from '../ui/table-skeleton';

interface OpoRegistryLookupModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRegNumber?: string;
  organization: Organization;
  hazardObjects: HazardObject[];
  zepbRegistry: ZepbRegistryRecord[];
  expertises: Expertise[];
  onApplyRecord: (data: {
    regNumber: string;
    name: string;
    address: string;
    hazardClass: HazardClass;
  }) => void;
  onNotify?: (title: string, type?: 'success' | 'error' | 'info') => void;
}

export const OpoRegistryLookupModal: React.FC<OpoRegistryLookupModalProps> = ({
  isOpen,
  onClose,
  initialRegNumber = '',
  organization,
  hazardObjects,
  zepbRegistry,
  expertises,
  onApplyRecord,
  onNotify,
}) => {
  const [regQuery, setRegQuery] = useState(initialRegNumber);
  const [uploadedExtract, setUploadedExtract] = useState<OpoRegistryRecord[]>([]);
  const [uploadError, setUploadError] = useState('');
  const [isApiLoading, setIsApiLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [apiResult, setApiResult] = useState<FetchOpoRegistryApiResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setRegQuery(initialRegNumber);
      setUploadedExtract(getStoredRtnOpoExtract());
      setUploadError('');
      setIsApiLoading(false);
      setApiError('');
      setApiResult(null);
    }
  }, [isOpen, initialRegNumber]);

  const lookupResult = useMemo(
    () =>
      lookupOpoInRegistry({
        regNumber: regQuery,
        organization,
        hazardObjects,
        zepbRegistry,
        expertises,
        uploadedExtract,
      }),
    [regQuery, organization, hazardObjects, zepbRegistry, expertises, uploadedExtract]
  );

  if (!isOpen) return null;

  const handleExtractFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'xlsx' && ext !== 'xls') {
      setUploadError('Поддерживаются только файлы Excel (.xlsx, .xls).');
      return;
    }

    try {
      setUploadError('');
      const buffer = await file.arrayBuffer();
      const parsed = parseOpoRegistryWorkbook(buffer);
      const merged = mergeStoredRtnOpoExtract(parsed);
      setUploadedExtract(merged);
      if (!regQuery.trim() && parsed.length === 1) {
        setRegQuery(parsed[0].regNumber);
      }
      onNotify?.(`Загружено записей из выписки ОПО: ${parsed.length}`, 'success');
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Не удалось прочитать файл выписки ОПО.';
      setUploadError(msg);
    }
  };

  const handleSelectCandidate = (rec: OpoRegistryRecord) => {
    onApplyRecord({
      regNumber: rec.regNumber || lookupResult.meta.normalized,
      name: rec.name,
      address: rec.address || '',
      hazardClass: rec.hazardClass,
    });
    onClose();
  };

  const handleRequestApiLookup = async () => {
    if (!regQuery.trim() || isApiLoading) return;
    setIsApiLoading(true);
    setApiError('');
    setApiResult(null);
    try {
      const res = await fetchOpoFromRegistryApi({
        regNumber: regQuery,
        organization,
        hazardObjects,
        zepbRegistry,
        expertises,
        uploadedExtract,
      });
      setApiResult(res);
      if (res.record) {
        onNotify?.(res.message, 'success');
      } else {
        onNotify?.(res.message, 'info');
      }
    } catch {
      const message = 'Ошибка при запросе к реестру ОПО';
      setApiError(message);
      onNotify?.(message, 'error');
    } finally {
      setIsApiLoading(false);
    }
  };

  const handleApplyNormalizedCodeOnly = () => {
    if (!lookupResult.meta.normalized) return;
    onApplyRecord({
      regNumber: lookupResult.meta.normalized,
      name: '',
      address: lookupResult.meta.departmentName
        ? ''
        : organization.actualAddress || organization.legalAddress || '',
      hazardClass: 'III',
    });
    onClose();
  };

  const { meta, exactMatches, relatedSuggestions } = lookupResult;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-[#0358A1] dark:text-sky-400 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Загрузить ОПО из реестра Ростехнадзора
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Поиск по номеру ОПО в базе CRM, выписке реестра ОПО (.xlsx/.xls) и реестре ЗЭПБ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
            aria-label="Закрыть поиск по реестру"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30 space-y-4">
          {/* Search Input & Format Decoder */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Регистрационный номер ОПО в реестре РТН
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={regQuery}
                  onChange={(e) => {
                    setRegQuery(e.target.value);
                    setApiError('');
                    setApiResult(null);
                  }}
                  placeholder="Например, А01-12490-0001"
                  className="w-full pl-9 pr-3.5 py-2 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </div>
              <PearlButton
                variant="primary"
                size="sm"
                disabled={!regQuery.trim() || isApiLoading}
                onClick={() => void handleRequestApiLookup()}
                icon={
                  isApiLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Database className="w-3.5 h-3.5" />
                  )
                }
              >
                {isApiLoading ? 'Запрос...' : 'Запросить по API'}
              </PearlButton>
              {regQuery && (
                <PearlButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setRegQuery('');
                    setApiError('');
                    setApiResult(null);
                  }}
                >
                  Очистить
                </PearlButton>
              )}
            </div>

            {regQuery.trim() && (
              <div className="text-xs flex items-start gap-2 pt-0.5">
                {meta.isValid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="text-slate-600 dark:text-slate-300 space-y-0.5">
                      <div>
                        Нормализованный номер:{' '}
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {meta.normalized}
                        </span>{' '}
                        <span className="text-slate-400">
                          (ТУ: {meta.departmentCode} · Дело № {meta.registryCaseNumber} · Объект №{' '}
                          {meta.objectIndex})
                        </span>
                      </div>
                      {meta.departmentName && (
                        <div className="text-[11px] text-[#0358A1] dark:text-sky-400 font-medium">
                          {meta.departmentName}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <span className="text-slate-500 dark:text-slate-400">
                      Стандартный формат номера ОПО по регламенту РТН: <code className="font-mono">А01-12490-0001</code> (код ТУ + 5 цифр дела + 4 цифры объекта).
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {isApiLoading && (
            <TableSkeleton
              rows={4}
              columns={3}
              title="Запрашиваем реестр ОПО…"
              description="Сверяем номер с выпиской и базой CRM."
            />
          )}

          {!isApiLoading && apiError && (
            <TableSkeleton
              status="error"
              rows={3}
              columns={3}
              title="Реестр ОПО недоступен"
              errorMessage={apiError}
              onRetry={() => void handleRequestApiLookup()}
            />
          )}

          {/* Excel Extract Import Block */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Выписка из реестра ОПО Ростехнадзора (.xlsx / .xls)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {uploadedExtract.length > 0
                    ? `В локальном кэше выписок загружено объектов: ${uploadedExtract.length}`
                    : 'Загрузите файл выгрузки ОПО — данные сохранятся для автозаполнения по рег. номеру'}
                </div>
                {uploadError && (
                  <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                    {uploadError}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleExtractFileChange}
                className="hidden"
              />
              <PearlButton
                variant="secondary"
                size="xs"
                onClick={downloadSampleOpoExtractXLS}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                Образец
              </PearlButton>
              <PearlButton
                variant="secondary"
                size="xs"
                onClick={() => fileInputRef.current?.click()}
                icon={<Upload className="w-3.5 h-3.5" />}
              >
                Загрузить файл
              </PearlButton>
            </div>
          </div>

          {/* Exact Matches */}
          {exactMatches.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Точные совпадения по номеру ({exactMatches.length})
              </h4>
              <div className="space-y-2">
                {exactMatches.map((rec, idx) => (
                  <div
                    key={`${rec.source}-${rec.regNumber}-${idx}`}
                    className="p-3.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-xl flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono tabular-nums text-xs font-bold text-[#0358A1] dark:text-sky-400">
                          {rec.regNumber}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          · {rec.hazardClass} класс опасности
                        </span>
                        <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                          · {rec.sourceLabel}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rec.name}
                      </div>
                      {(rec.address || rec.departmentName || rec.note) && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                          {rec.address && <div>Адрес: {rec.address}</div>}
                          {rec.departmentName && <div>ТУ РТН: {rec.departmentName}</div>}
                          {rec.note && <div>{rec.note}</div>}
                        </div>
                      )}
                    </div>

                    <PearlButton
                      variant="primary"
                      size="xs"
                      onClick={() => handleSelectCandidate(rec)}
                      className="shrink-0"
                    >
                      Заполнить данные
                    </PearlButton>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* API Lookup Response */}
          {apiResult?.record && apiResult.mode !== 'crm_extract' && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#0358A1] dark:text-sky-400">
                Ответ API реестра ОПО
              </h4>
              <div className="p-3.5 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-800 rounded-xl flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono tabular-nums text-xs font-bold text-[#0358A1] dark:text-sky-400">
                      {apiResult.record.regNumber}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      · {apiResult.record.hazardClass} класс опасности
                    </span>
                    <span className="text-[11px] font-medium text-blue-700 dark:text-sky-300">
                      · {apiResult.record.sourceLabel}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {apiResult.record.name}
                  </div>
                  {(apiResult.record.address ||
                    apiResult.record.departmentName ||
                    apiResult.record.note) && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                      {apiResult.record.address && <div>Адрес: {apiResult.record.address}</div>}
                      {apiResult.record.departmentName && (
                        <div>ТУ РТН: {apiResult.record.departmentName}</div>
                      )}
                      {apiResult.record.note && <div>{apiResult.record.note}</div>}
                    </div>
                  )}
                </div>

                <PearlButton
                  variant="primary"
                  size="xs"
                  onClick={() => handleSelectCandidate(apiResult.record!)}
                  className="shrink-0"
                >
                  Заполнить форму ОПО
                </PearlButton>
              </div>
            </div>
          )}

          {/* No Exact Match Fallback */}
          {regQuery.trim() &&
            exactMatches.length === 0 &&
            !apiResult?.record &&
            !isApiLoading &&
            !apiError && (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Объект с номером <code className="font-mono">{meta.normalized}</code> не найден в загруженных выписках и базе CRM
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Нажмите «Запросить по API» для автозаполнения по коду Ростехнадзора, загрузите файл выписки (.xlsx/.xls) или подставьте нормализованный номер вручную.
                </div>
              </div>
              {meta.normalized && (
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {meta.isValid && (
                    <PearlButton
                      variant="primary"
                      size="xs"
                      disabled={isApiLoading}
                      onClick={() => void handleRequestApiLookup()}
                      icon={
                        isApiLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Database className="w-3.5 h-3.5" />
                        )
                      }
                    >
                      Загрузить по API
                    </PearlButton>
                  )}
                  <PearlButton
                    variant="secondary"
                    size="xs"
                    onClick={handleApplyNormalizedCodeOnly}
                  >
                    Подставить номер
                  </PearlButton>
                </div>
              )}
            </div>
          )}

          {/* Related Suggestions */}
          {relatedSuggestions.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Доступные записи из реестров ({relatedSuggestions.length})
              </h4>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                {relatedSuggestions.map((rec, idx) => (
                  <div
                    key={`${rec.source}-${rec.regNumber}-${idx}`}
                    className="p-3 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap text-xs">
                        {rec.regNumber && (
                          <span className="font-mono tabular-nums font-semibold text-[#0358A1] dark:text-sky-400">
                            {rec.regNumber}
                          </span>
                        )}
                        <span className="text-slate-500 dark:text-slate-400">
                          {rec.hazardClass} кл. · {rec.sourceLabel}
                        </span>
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rec.name}
                      </div>
                      {rec.address && (
                        <div className="text-xs text-slate-400 truncate">{rec.address}</div>
                      )}
                    </div>

                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => handleSelectCandidate(rec)}
                      className="shrink-0"
                    >
                      Выбрать
                    </PearlButton>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end">
          <PearlButton variant="secondary" size="sm" onClick={onClose}>
            Закрыть
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
