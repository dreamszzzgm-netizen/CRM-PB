import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  PenLine,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { findOpoAutoFillByFullName } from '../../lib/reference-dictionaries';
import {
  HazardClass,
  HazardObject,
  OpoCharacterizingCompositionRow,
  OpoCharacterizingInfo,
  Organization,
  getOrgType,
} from '../../types';
import {
  IP_APPLICANT_LABELS,
  OPO_CLASSIFICATION_OPTIONS,
  OPO_HAZARD_CLASS_OPTIONS,
  OPO_LICENSE_OPTIONS,
  OPO_PROCESS_OPTIONS,
  createInitialOpoCharacterizingInfo,
  exportOpoCharacterizingPdf,
  formatRuDateDisplay,
  generateOpoCharacterizingDocxBlob,
  getMissingCharacterizingFields,
  importAssetsIntoCompositionRows,
  opoCharacterizingFileName,
} from '../../lib/opo-characterizing';
import { triggerBlobDownload } from '../../lib/docx-engine';
import { DictionaryComboInput } from '../common/DictionaryComboInput';
import { PearlButton } from '../ui/pearl-button';

interface OpoCharacterizingModalProps {
  isOpen: boolean;
  onClose: () => void;
  opo: HazardObject | null;
  org?: Organization;
  isReadOnly: boolean;
  onSaveOpo: (
    opo: Partial<HazardObject> & { organizationId: string; name: string }
  ) => HazardObject;
  onNotify: (title: string, type?: 'success' | 'info' | 'error') => void;
}

type SectionKey =
  | 's1'
  | 's2'
  | 's3'
  | 's4'
  | 's5'
  | 's6'
  | 's7'
  | 's8'
  | 's9';

export const OpoCharacterizingModal: React.FC<OpoCharacterizingModalProps> = ({
  isOpen,
  onClose,
  opo,
  org,
  isReadOnly,
  onSaveOpo,
  onNotify,
}) => {
  const { referenceDictionaries, addReferenceDictionaryItem } = useApp();
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [info, setInfo] = useState<OpoCharacterizingInfo | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [autoFilledFromFullName, setAutoFilledFromFullName] = useState<string | null>(null);
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    s1: true,
    s2: true,
    s3: false,
    s4: false,
    s5: false,
    s6: true,
    s7: false,
    s8: true,
    s9: true,
  });

  useEffect(() => {
    if (isOpen && opo) {
      const initial = createInitialOpoCharacterizingInfo(opo, org);
      const matched = findOpoAutoFillByFullName(
        referenceDictionaries,
        initial.fullName
      );
      let nextInfo = initial;
      let prefilled = false;
      if (matched) {
        const nextTypical =
          !initial.typicalName.trim() && matched.typicalName
            ? matched.typicalName
            : initial.typicalName;
        const nextCode =
          !initial.industryCode.trim() && matched.industryCode
            ? matched.industryCode
            : initial.industryCode;
        if (
          nextTypical !== initial.typicalName ||
          nextCode !== initial.industryCode
        ) {
          nextInfo = {
            ...initial,
            typicalName: nextTypical,
            industryCode: nextCode,
          };
          prefilled = true;
        }
      }
      setInfo(nextInfo);
      setMode('edit');
      setIsDirty(prefilled);
      setAutoFilledFromFullName(prefilled && matched ? matched.fullName : null);
    }
  }, [isOpen, opo?.id]);

  const orgType = org ? getOrgType(org) : 'legal_entity';

  const missingFields = useMemo(() => {
    if (!info) return [];
    return getMissingCharacterizingFields(info, orgType);
  }, [info, orgType]);

  if (!isOpen || !opo || !info) return null;

  const updateInfo = (updater: (prev: OpoCharacterizingInfo) => OpoCharacterizingInfo) => {
    setInfo((prev) => (prev ? updater(prev) : prev));
    setIsDirty(true);
  };

  const handleFullNameChange = (nextFullName: string) => {
    const matched = findOpoAutoFillByFullName(referenceDictionaries, nextFullName);
    updateInfo((prev) => {
      if (!matched) {
        return { ...prev, fullName: nextFullName };
      }
      return {
        ...prev,
        fullName: nextFullName,
        typicalName: matched.typicalName || prev.typicalName,
        industryCode: matched.industryCode || prev.industryCode,
      };
    });
    if (matched && (matched.typicalName || matched.industryCode)) {
      setAutoFilledFromFullName(matched.fullName);
    } else {
      setAutoFilledFromFullName(null);
    }
  };

  const toggleSection = (key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const persistDraft = (silent = false) => {
    if (isReadOnly) return;
    const savedInfo: OpoCharacterizingInfo = {
      ...info,
      updatedAt: new Date().toISOString(),
    };
    onSaveOpo({
      ...opo,
      hazardClass: savedInfo.hazardClass,
      characterizingInfo: savedInfo,
    });
    setInfo(savedInfo);
    setIsDirty(false);
    if (!silent) {
      onNotify('Сведения об ОПО сохранены', 'success');
    }
  };

  const handleImportAssets = () => {
    const imported = importAssetsIntoCompositionRows(opo);
    if (imported.length === 0) {
      onNotify('В карточке ОПО пока нет технических устройств и зданий для импорта', 'info');
      return;
    }
    updateInfo((prev) => ({
      ...prev,
      compositionRows: imported,
    }));
    setOpenSections((prev) => ({ ...prev, s6: true }));
    onNotify(`Подтянуто записей из карточки ОПО: ${imported.length}`, 'success');
  };

  const handleAddCompositionRow = () => {
    const newRow: OpoCharacterizingCompositionRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      siteName: opo.name || '',
      hazardBrief: '',
      substanceAndDevices: '',
      characteristicsAndYears: '',
      processCodes: '',
    };
    updateInfo((prev) => ({
      ...prev,
      compositionRows: [...prev.compositionRows, newRow],
    }));
  };

  const handleUpdateCompositionRow = (
    rowId: string,
    field: keyof Omit<OpoCharacterizingCompositionRow, 'id'>,
    value: string
  ) => {
    updateInfo((prev) => ({
      ...prev,
      compositionRows: prev.compositionRows.map((row) =>
        row.id === rowId ? { ...row, [field]: value } : row
      ),
    }));
  };

  const handleDeleteCompositionRow = (rowId: string) => {
    updateInfo((prev) => ({
      ...prev,
      compositionRows: prev.compositionRows.filter((row) => row.id !== rowId),
    }));
  };

  const handleExportDocx = async () => {
    try {
      setIsExportingDocx(true);
      if (!isReadOnly && isDirty) {
        persistDraft(true);
      }
      const blob = await generateOpoCharacterizingDocxBlob(info, opo, org);
      triggerBlobDownload(blob, opoCharacterizingFileName(opo, 'docx'));
      onNotify('Файл DOCX «Сведения, характеризующие ОПО» сформирован', 'success');
    } catch (err) {
      console.error('Ошибка экспорта Сведений ОПО в DOCX:', err);
      onNotify('Не удалось сформировать DOCX-документ', 'error');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleExportPdf = () => {
    try {
      if (!isReadOnly && isDirty) {
        persistDraft(true);
      }
      const ok = exportOpoCharacterizingPdf(info, opo, org);
      if (ok) {
        onNotify('Файл PDF «Сведения, характеризующие ОПО» сформирован', 'success');
      } else {
        onNotify('Не удалось сформировать PDF-документ', 'error');
      }
    } catch (err) {
      console.error('Ошибка экспорта Сведений ОПО в PDF:', err);
      onNotify('Ошибка при формировании PDF-файла', 'error');
    }
  };

  const selectedProcessesCount = Object.values(info.processes).filter(Boolean).length;
  const selectedClassificationsCount = Object.values(info.classification).filter(Boolean).length;
  const selectedLicensesCount = Object.values(info.licenses).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <FileText className="w-4 h-4 text-[#0358A1] shrink-0" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base truncate">
                Сведения, характеризующие ОПО
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {orgType === 'individual_entrepreneur' ? 'ИП' : 'Юридическое лицо'}
              </span>
            </div>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              {opo.name} {opo.regNumber ? `• ${opo.regNumber}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200/70 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setMode('edit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>Заполнение</span>
                {missingFields.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                    {missingFields.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'preview'
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-400 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Предпросмотр</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
              aria-label="Закрыть окно"
            >
              <X className="w-4 h-4 relative z-10" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F5F7FA] dark:bg-slate-950/60">
          {mode === 'edit' ? (
            <div className="space-y-3.5 max-w-4xl mx-auto">
              {/* Missing fields summary */}
              {missingFields.length > 0 ? (
                <div className="p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 text-xs text-amber-900 dark:text-amber-200">
                    <div className="font-semibold">
                      Не заполнены ключевые поля ({missingFields.length}):
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {missingFields.map((m) => (
                        <span
                          key={m.fieldKey}
                          className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800 text-[11px]"
                        >
                          {m.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-200">
                  <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">
                    Все основные поля заполнены — можно перейти в «Предпросмотр» или экспортировать в DOCX / PDF.
                  </span>
                </div>
              )}

              {/* Section 1. ОПО */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s1')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    1. ОПО (основные идентификационные сведения)
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s1 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s1 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                          1.1. Полное наименование ОПО *
                        </label>
                        {autoFilledFromFullName && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0358A1] dark:text-sky-300">
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>п. 1.2 и 1.3 заполнены автоматически</span>
                          </span>
                        )}
                      </div>
                      <DictionaryComboInput
                        disabled={isReadOnly}
                        readOnly={isReadOnly}
                        value={info.fullName}
                        onChange={handleFullNameChange}
                        options={referenceDictionaries.opoFullNames}
                        dictionaryLabel="Полное наименование ОПО"
                        onSaveToDictionary={(val) =>
                          addReferenceDictionaryItem('opoFullNames', val, {
                            typicalName: info.typicalName,
                            industryCode: info.industryCode,
                          })
                        }
                        savePromptText={
                          info.typicalName.trim() || info.industryCode.trim()
                            ? 'Сохранить в справочник (со связкой 1.2–1.3)'
                            : 'Сохранить в справочник'
                        }
                        placeholder="Выберите из справочника или введите полное наименование ОПО..."
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          1.2. Типовое наименование (именной код объекта) по ПП РФ от 03.09.2025 № 1363
                        </label>
                        <DictionaryComboInput
                          disabled={isReadOnly}
                          readOnly={isReadOnly}
                          value={info.typicalName}
                          onChange={(val) => {
                            setAutoFilledFromFullName(null);
                            updateInfo((p) => ({ ...p, typicalName: val }));
                          }}
                          options={referenceDictionaries.opoTypicalNames}
                          dictionaryLabel="Типовое наименование"
                          onSaveToDictionary={(val) =>
                            addReferenceDictionaryItem('opoTypicalNames', val)
                          }
                          placeholder="Например: Сеть газопотребления (...)"
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          1.3. Цифровое обозначение раздела (подраздела) отраслевой принадлежности
                        </label>
                        <DictionaryComboInput
                          disabled={isReadOnly}
                          readOnly={isReadOnly}
                          value={info.industryCode}
                          onChange={(val) => {
                            setAutoFilledFromFullName(null);
                            updateInfo((p) => ({ ...p, industryCode: val }));
                          }}
                          options={referenceDictionaries.opoSectionCodes}
                          dictionaryLabel="КОД раздела"
                          onSaveToDictionary={(val) =>
                            addReferenceDictionaryItem('opoSectionCodes', val)
                          }
                          placeholder="Например: XI. Опасные производственные объекты..."
                          className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        1.4. Место нахождения (адрес) ОПО
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={info.address}
                        onChange={(e) => updateInfo((p) => ({ ...p, address: e.target.value }))}
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          1.5. Код ОКТМО места нахождения ОПО
                        </label>
                        <DictionaryComboInput
                          disabled={isReadOnly}
                          readOnly={isReadOnly}
                          value={info.oktmo}
                          onChange={(val) => updateInfo((p) => ({ ...p, oktmo: val }))}
                          options={referenceDictionaries.oktmoCodes}
                          dictionaryLabel="КОД ОКТМО"
                          onSaveToDictionary={(val) =>
                            addReferenceDictionaryItem('oktmoCodes', val)
                          }
                          placeholder="Например: 45301000"
                          className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          1.6. Дата ввода объекта в эксплуатацию (при наличии сведений)
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={info.commissioningDate}
                          onChange={(e) =>
                            updateInfo((p) => ({ ...p, commissioningDate: e.target.value }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        1.7. Собственник(и) ОПО (если заявитель владеет ОПО на ином законном основании)
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            1.7.1. Полное наименование ЮЛ, ОПФ или ФИО ИП / физ. лица
                          </label>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={info.ownerName}
                            onChange={(e) => updateInfo((p) => ({ ...p, ownerName: e.target.value }))}
                            placeholder="Заполняется, если заявитель не собственник"
                            className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            1.7.2. ИНН собственника
                          </label>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={info.ownerInn}
                            onChange={(e) => updateInfo((p) => ({ ...p, ownerInn: e.target.value }))}
                            className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Section 2. Процессы (работы) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s2')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      2. Процессы (работы), осуществляемые на ОПО (приложение 1 к 116-ФЗ)
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      ({selectedProcessesCount})
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s2 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s2 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    {OPO_PROCESS_OPTIONS.map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs text-slate-700 dark:text-slate-300"
                      >
                        <input
                          type="checkbox"
                          disabled={isReadOnly}
                          checked={info.processes[opt.key]}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              processes: { ...p.processes, [opt.key]: e.target.checked },
                            }))
                          }
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 3. Класс опасности */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s3')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      3. Класс опасности ОПО и его числовое обозначение
                    </span>
                    <span className="text-xs font-semibold text-[#0358A1] dark:text-sky-400">
                      ({info.hazardClass} класс)
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s3 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s3 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {OPO_HAZARD_CLASS_OPTIONS.map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex items-center gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs ${
                          info.hazardClass === opt.value
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 text-slate-900 dark:text-white font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="opo_hazard_class"
                          disabled={isReadOnly}
                          checked={info.hazardClass === opt.value}
                          onChange={() =>
                            updateInfo((p) => ({ ...p, hazardClass: opt.value as HazardClass }))
                          }
                          className="w-4 h-4 text-blue-600 focus:ring-blue-500"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 4. Классификация ОПО */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s4')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      4. Классификация ОПО (приложение 2 к 116-ФЗ)
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      ({selectedClassificationsCount})
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s4 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s4 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {OPO_CLASSIFICATION_OPTIONS.map((opt, idx) => (
                      <React.Fragment key={opt.key}>
                        {idx === 10 && (
                          <div className="pt-2 pb-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            4.11. Наличие факторов, предусмотренных пунктом 11 приложения 2 к Федеральному закону № 116-ФЗ:
                          </div>
                        )}
                        <label
                          className={`flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs text-slate-700 dark:text-slate-300 ${
                            opt.indent ? 'ml-5' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={info.classification[opt.key]}
                            onChange={(e) =>
                              updateInfo((p) => ({
                                ...p,
                                classification: {
                                  ...p.classification,
                                  [opt.key]: e.target.checked,
                                },
                              }))
                            }
                            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                          />
                          <span>{opt.label}</span>
                        </label>
                      </React.Fragment>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 5. Лицензируемые виды деятельности */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s5')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      5. Виды деятельности, требующие лицензии
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      ({selectedLicensesCount})
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s5 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s5 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {OPO_LICENSE_OPTIONS.map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer text-xs text-slate-700 dark:text-slate-300"
                      >
                        <input
                          type="checkbox"
                          disabled={isReadOnly}
                          checked={info.licenses[opt.key]}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              licenses: { ...p.licenses, [opt.key]: e.target.checked },
                            }))
                          }
                          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 shrink-0"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 6. Сведения о составе ОПО */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => toggleSection('s6')}
                    className="flex items-center gap-2 text-left cursor-pointer"
                  >
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      6. Сведения о составе ОПО
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      ({info.compositionRows.length})
                    </span>
                  </button>
                  <div className="flex items-center gap-2">
                    {!isReadOnly && (
                      <>
                        <PearlButton
                          variant="secondary"
                          size="xs"
                          onClick={handleImportAssets}
                          icon={<Database className="w-3.5 h-3.5 text-[#0358A1]" />}
                        >
                          Подтянуть из ТУ и ЗС
                        </PearlButton>
                        <PearlButton
                          variant="primary"
                          size="xs"
                          onClick={handleAddCompositionRow}
                          icon={<Plus className="w-3.5 h-3.5" />}
                        >
                          Добавить строку
                        </PearlButton>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSection('s6')}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label="Свернуть раздел 6"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${
                          openSections.s6 ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>
                {openSections.s6 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    {info.compositionRows.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-800/40 rounded-lg">
                        Строки состава ОПО пока не добавлены. Нажмите «Подтянуть из ТУ и ЗС» или «Добавить строку».
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {info.compositionRows.map((row, idx) => (
                          <div
                            key={row.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                Позиция № {idx + 1}
                              </span>
                              {!isReadOnly && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCompositionRow(row.id)}
                                  className="text-slate-400 hover:text-rose-600 p-1 rounded cursor-pointer"
                                  title="Удалить строку"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                  2. Цех, площадка, участок, здание, сооружение
                                </label>
                                <DictionaryComboInput
                                  disabled={isReadOnly}
                                  readOnly={isReadOnly}
                                  value={row.siteName}
                                  onChange={(val) =>
                                    handleUpdateCompositionRow(row.id, 'siteName', val)
                                  }
                                  options={referenceDictionaries.siteNames}
                                  dictionaryLabel="Цех / площадка / участок"
                                  onSaveToDictionary={(val) =>
                                    addReferenceDictionaryItem('siteNames', val)
                                  }
                                  placeholder="Выберите или введите наименование площадки..."
                                  className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                  3. Краткая характеристика опасности (прил. 1 к 116-ФЗ)
                                </label>
                                <input
                                  type="text"
                                  disabled={isReadOnly}
                                  value={row.hazardBrief}
                                  onChange={(e) =>
                                    handleUpdateCompositionRow(row.id, 'hazardBrief', e.target.value)
                                  }
                                  className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                  4. Опасное вещество; марка, модель, рег./зав./инв. № ТУ
                                </label>
                                <textarea
                                  rows={2}
                                  disabled={isReadOnly}
                                  value={row.substanceAndDevices}
                                  onChange={(e) =>
                                    handleUpdateCompositionRow(
                                      row.id,
                                      'substanceAndDevices',
                                      e.target.value
                                    )
                                  }
                                  className="w-full p-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                  5. Характеристики ТУ / ОВ, годы изготовления и ввода
                                </label>
                                <textarea
                                  rows={2}
                                  disabled={isReadOnly}
                                  value={row.characteristicsAndYears}
                                  onChange={(e) =>
                                    handleUpdateCompositionRow(
                                      row.id,
                                      'characteristicsAndYears',
                                      e.target.value
                                    )
                                  }
                                  className="w-full p-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                            <div className="max-w-xs">
                              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                                6. Коды процессов (работ): 2.1, 2.2, 2.3, 2.4, 2.5, 2.6
                              </label>
                              <input
                                type="text"
                                disabled={isReadOnly}
                                value={row.processCodes}
                                onChange={(e) =>
                                  handleUpdateCompositionRow(row.id, 'processCodes', e.target.value)
                                }
                                placeholder="Например: 2.2 а, 2.3"
                                className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Суммарное количество опасного вещества по видам (в тоннах) на ОПО (табл. 1 и 2 прил. 2 к 116-ФЗ)
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={info.totalHazardousSubstances}
                        onChange={(e) =>
                          updateInfo((p) => ({ ...p, totalHazardousSubstances: e.target.value }))
                        }
                        placeholder="Например: Природный газ — 1,45 т (или не имеется)"
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Section 7 */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s7')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    7. Опасные вещества на расстоянии менее 500 м на других ОПО
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s7 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s7 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1.5">
                      Количество опасных веществ на ОПО (в тоннах), находящихся на расстоянии менее 500 метров на других ОПО заявителя или иной организации по видам (при наличии)
                    </label>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={info.nearbyHazardousSubstances}
                      onChange={(e) =>
                        updateInfo((p) => ({ ...p, nearbyHazardousSubstances: e.target.value }))
                      }
                      placeholder="Укажите виды и массу в тоннах либо оставьте пустым (нет)"
                      className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              {/* Section 8. Заявитель (conditional ЮЛ / ИП) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s8')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                      8. Заявитель
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#0358A1] dark:bg-blue-950/60 dark:text-sky-300">
                      {orgType === 'individual_entrepreneur'
                        ? IP_APPLICANT_LABELS.heading
                        : '8.1 Юридическое лицо'}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s8 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s8 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    {orgType === 'individual_entrepreneur' ? (
                      <>
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                          {IP_APPLICANT_LABELS.heading}
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {IP_APPLICANT_LABELS.fullName} *
                          </label>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={info.applicant.ipFullName}
                            onChange={(e) =>
                              updateInfo((p) => ({
                                ...p,
                                applicant: { ...p.applicant, ipFullName: e.target.value },
                              }))
                            }
                            className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              {IP_APPLICANT_LABELS.inn} *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.ipInn}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, ipInn: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              {IP_APPLICANT_LABELS.ogrnip} *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.ipOgrnip}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, ipOgrnip: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            {IP_APPLICANT_LABELS.passportAddress} *
                          </label>
                          <textarea
                            rows={2}
                            disabled={isReadOnly}
                            value={info.applicant.ipPassportAddress}
                            onChange={(e) =>
                              updateInfo((p) => ({
                                ...p,
                                applicant: { ...p.applicant, ipPassportAddress: e.target.value },
                              }))
                            }
                            className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              {IP_APPLICANT_LABELS.signature}
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.ipSignature}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, ipSignature: e.target.value },
                                }))
                              }
                              placeholder="Оставить пустым для подписи от руки"
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              {IP_APPLICANT_LABELS.signDate}
                            </label>
                            <input
                              type="date"
                              disabled={isReadOnly}
                              value={info.applicant.ipSignDate}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, ipSignDate: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.1 Полное наименование юридического лица *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.orgFullName}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, orgFullName: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.2 Сокращенное наименование юридического лица (при наличии)
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.orgShortName}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, orgShortName: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.3 ИНН *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.orgInn}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, orgInn: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.4 ОГРН *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.orgOgrn}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, orgOgrn: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.5 Должность руководителя *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.directorPosition}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, directorPosition: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.6 ФИО руководителя юридического лица *
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.directorFullName}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, directorFullName: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            8.1.7 Адрес места нахождения юридического лица (с почтовым индексом) *
                          </label>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={info.applicant.orgAddress}
                            onChange={(e) =>
                              updateInfo((p) => ({
                                ...p,
                                applicant: { ...p.applicant, orgAddress: e.target.value },
                              }))
                            }
                            className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.8 Подпись руководителя юридического лица
                            </label>
                            <input
                              type="text"
                              disabled={isReadOnly}
                              value={info.applicant.directorSignature}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, directorSignature: e.target.value },
                                }))
                              }
                              placeholder="Оставить пустым для подписи от руки"
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                              8.1.9 Дата подписания
                            </label>
                            <input
                              type="date"
                              disabled={isReadOnly}
                              value={info.applicant.signDate}
                              onChange={(e) =>
                                updateInfo((p) => ({
                                  ...p,
                                  applicant: { ...p.applicant, signDate: e.target.value },
                                }))
                              }
                              className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Section 9. Реквизиты ОПО и территориального органа РТН */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('s9')}
                  className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                >
                  <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    9. Реквизиты ОПО, регистрирующего органа РТН и подпись достоверности
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openSections.s9 ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openSections.s9 && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.1. Регистрационный номер
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.rtnDetails.regNumber}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, regNumber: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.2. Временный номер (системный)
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.rtnDetails.tempNumber}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, tempNumber: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.3. Дата регистрации
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={info.rtnDetails.regDate}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, regDate: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.4. Дата внесения изменений
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={info.rtnDetails.changeDate}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, changeDate: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        9.5. Полное наименование регистрирующего органа
                      </label>
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={info.rtnDetails.registeringBody}
                        onChange={(e) =>
                          updateInfo((p) => ({
                            ...p,
                            rtnDetails: { ...p.rtnDetails, registeringBody: e.target.value },
                          }))
                        }
                        className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.6. Должность уполномоченного лица
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.rtnDetails.authorizedPosition}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, authorizedPosition: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.7. ФИО уполномоченного лица
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.rtnDetails.authorizedFullName}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, authorizedFullName: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.8. Подпись уполномоченного лица
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.rtnDetails.authorizedSignature}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, authorizedSignature: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          9.10. Дата подписания уполномоченным лицом
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={info.rtnDetails.authorizedSignDate}
                          onChange={(e) =>
                            updateInfo((p) => ({
                              ...p,
                              rtnDetails: { ...p.rtnDetails, authorizedSignDate: e.target.value },
                            }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Подписант блока «Сведения, характеризующие ОПО, достоверны» (должность, ФИО)
                        </label>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          value={info.reliabilitySigner}
                          onChange={(e) =>
                            updateInfo((p) => ({ ...p, reliabilitySigner: e.target.value }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Дата подтверждения
                        </label>
                        <input
                          type="date"
                          disabled={isReadOnly}
                          value={info.reliabilityDate}
                          onChange={(e) =>
                            updateInfo((p) => ({ ...p, reliabilityDate: e.target.value }))
                          }
                          className="w-full h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* PREVIEW MODE */
            <div className="max-w-[820px] mx-auto bg-white text-slate-900 border border-slate-300 shadow-lg rounded-md p-6 sm:p-10 font-serif text-[12px] leading-snug space-y-4">
              <h2 className="text-center font-bold text-[15px]">
                Сведения, характеризующие опасный производственный объект
              </h2>

              {/* 1. ОПО */}
              <div>
                <div className="font-bold text-[13px] mb-1">1. ОПО</div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 p-1.5 w-[64%]">
                        1.1. Полное наименование ОПО
                      </td>
                      <td className="border border-slate-900 p-1.5 font-medium">
                        {info.fullName || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.2. Типовое наименование (именной код объекта) в соответствии с приложением № 1 к Правилам регистрации объектов в государственном реестре опасных производственных объектов, утвержденным постановлением Правительства Российской Федерации от 3 сентября 2025 г. № 1363
                      </td>
                      <td className="border border-slate-900 p-1.5">{info.typicalName || '—'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.3. Цифровое обозначение раздела (подраздела) отраслевой принадлежности (вида деятельности), присвоенное объекту при идентификации ОПО заявителем
                      </td>
                      <td className="border border-slate-900 p-1.5">{info.industryCode || '—'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">1.4. Место нахождения (адрес) ОПО</td>
                      <td className="border border-slate-900 p-1.5">{info.address || '—'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.5. Код общероссийского классификатора территорий муниципальных образований – места нахождения ОПО (ОКТМО)
                      </td>
                      <td className="border border-slate-900 p-1.5">{info.oktmo || '—'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.6. Дата ввода объекта в эксплуатацию (при наличии сведений)
                      </td>
                      <td className="border border-slate-900 p-1.5">
                        {formatRuDateDisplay(info.commissioningDate) || '—'}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td colSpan={2} className="border border-slate-900 p-1.5 font-semibold">
                        1.7. Собственник(и) ОПО (в случае, если заявитель владеет ОПО на ином законном основании)
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.7.1. Полное наименование юридического лица, организационно-правовая форма или фамилия, имя, отчество (при наличии) индивидуального предпринимателя и физического лица
                      </td>
                      <td className="border border-slate-900 p-1.5">{info.ownerName || '—'}</td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5">
                        1.7.2. Идентификационный номер налогоплательщика (ИНН)
                      </td>
                      <td className="border border-slate-900 p-1.5">{info.ownerInn || '—'}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 2. Процессы */}
              <div>
                <div className="font-bold text-[13px] mb-1">
                  2. Процессы (работы), которые осуществляются (выполняются) на ОПО{' '}
                  <span className="font-normal italic">
                    (указанные в приложении 1 к Федеральному закону № 116-ФЗ)
                  </span>
                </div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    <tr>
                      <td className="border border-slate-900 p-1.5 w-[88%]">
                        {OPO_PROCESS_OPTIONS[0].label}
                      </td>
                      <td className="border border-slate-900 p-1.5 text-center font-bold">
                        {info.processes.p21 ? '☑' : '☐'}
                      </td>
                    </tr>
                    <tr className="bg-slate-50">
                      <td colSpan={2} className="border border-slate-900 p-1.5">
                        2.2. Использование оборудования, работающего под избыточным давлением более 0,07 МПа
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5 pl-5">
                        а) пара, газа (в газообразном, сжиженном состоянии)
                      </td>
                      <td className="border border-slate-900 p-1.5 text-center font-bold">
                        {info.processes.p22a ? '☑' : '☐'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5 pl-5">
                        б) воды при температуре нагрева более 115 градусов Цельсия
                      </td>
                      <td className="border border-slate-900 p-1.5 text-center font-bold">
                        {info.processes.p22b ? '☑' : '☐'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-900 p-1.5 pl-5">
                        в) иных жидкостей при температуре, превышающей температуру их кипения при избыточном давлении 0,07 МПа
                      </td>
                      <td className="border border-slate-900 p-1.5 text-center font-bold">
                        {info.processes.p22v ? '☑' : '☐'}
                      </td>
                    </tr>
                    {OPO_PROCESS_OPTIONS.slice(4).map((opt) => (
                      <tr key={opt.key}>
                        <td className="border border-slate-900 p-1.5">{opt.label}</td>
                        <td className="border border-slate-900 p-1.5 text-center font-bold">
                          {info.processes[opt.key] ? '☑' : '☐'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 3. Класс опасности */}
              <div>
                <div className="font-bold text-[13px] mb-1">
                  3. Класс опасности ОПО и его числовое обозначение
                </div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    {OPO_HAZARD_CLASS_OPTIONS.map((opt) => (
                      <tr key={opt.value}>
                        <td className="border border-slate-900 p-1.5 w-[88%]">{opt.label}</td>
                        <td className="border border-slate-900 p-1.5 text-center font-bold">
                          {info.hazardClass === opt.value ? '☑' : '☐'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 4. Классификация */}
              <div>
                <div className="font-bold text-[13px] mb-1">4. Классификация ОПО:</div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    {OPO_CLASSIFICATION_OPTIONS.map((opt, idx) => (
                      <React.Fragment key={opt.key}>
                        {idx === 10 && (
                          <tr className="bg-slate-50">
                            <td colSpan={2} className="border border-slate-900 p-1.5">
                              4.11. Наличие факторов, предусмотренных пунктом 11 приложения 2 к Федеральному закону № 116-ФЗ
                            </td>
                          </tr>
                        )}
                        <tr>
                          <td
                            className={`border border-slate-900 p-1.5 w-[88%] ${
                              opt.indent ? 'pl-5' : ''
                            }`}
                          >
                            {opt.label}
                          </td>
                          <td className="border border-slate-900 p-1.5 text-center font-bold">
                            {info.classification[opt.key] ? '☑' : '☐'}
                          </td>
                        </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 5. Лицензии */}
              <div>
                <div className="font-bold text-[13px] mb-1">
                  5. Виды деятельности, на осуществление которых требуется получение лицензии для эксплуатации ОПО
                </div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    {OPO_LICENSE_OPTIONS.map((opt) => (
                      <tr key={opt.key}>
                        <td className="border border-slate-900 p-1.5 w-[88%]">{opt.label}</td>
                        <td className="border border-slate-900 p-1.5 text-center font-bold">
                          {info.licenses[opt.key] ? '☑' : '☐'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* 6. Сведения о составе ОПО */}
              <div>
                <div className="font-bold text-[13px] mb-1">6. Сведения о составе ОПО</div>
                <table className="w-full border-collapse border border-slate-900 text-[10.5px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-900 p-1.5 text-center w-[5%]">№ п/п</th>
                      <th className="border border-slate-900 p-1.5 text-center w-[19%]">
                        Наименование предприятия, цеха, площадки, участка, здания, сооружения
                      </th>
                      <th className="border border-slate-900 p-1.5 text-center w-[16%]">
                        Краткая характеристика опасности (прил. 1 к 116-ФЗ)
                      </th>
                      <th className="border border-slate-900 p-1.5 text-center w-[23%]">
                        Опасное вещество; наименование, тип, марка, модель, рег., зав./инв. № ТУ
                      </th>
                      <th className="border border-slate-900 p-1.5 text-center w-[27%]">
                        Проектные характеристики ТУ / ОВ, год изготовления и ввода ТУ, ЗС
                      </th>
                      <th className="border border-slate-900 p-1.5 text-center w-[10%]">
                        Коды процессов (2.1–2.6)
                      </th>
                    </tr>
                    <tr>
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <th key={n} className="border border-slate-900 p-1 text-center font-bold">
                          {n}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(info.compositionRows.length > 0
                      ? info.compositionRows
                      : [
                          {
                            id: 'empty',
                            siteName: '—',
                            hazardBrief: '',
                            substanceAndDevices: '',
                            characteristicsAndYears: '',
                            processCodes: '',
                          },
                        ]
                    ).map((row, idx) => (
                      <tr key={row.id}>
                        <td className="border border-slate-900 p-1.5 text-center">{idx + 1}</td>
                        <td className="border border-slate-900 p-1.5 whitespace-pre-wrap">
                          {row.siteName}
                        </td>
                        <td className="border border-slate-900 p-1.5 whitespace-pre-wrap">
                          {row.hazardBrief}
                        </td>
                        <td className="border border-slate-900 p-1.5 whitespace-pre-wrap">
                          {row.substanceAndDevices}
                        </td>
                        <td className="border border-slate-900 p-1.5 whitespace-pre-wrap">
                          {row.characteristicsAndYears}
                        </td>
                        <td className="border border-slate-900 p-1.5 text-center">
                          {row.processCodes}
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td colSpan={6} className="border border-slate-900 p-1.5">
                        Суммарное количество опасного вещества по видам (в тоннах) на ОПО в соответствии с таблицами 1 и 2 приложения 2 к Федеральному закону № 116-ФЗ:{' '}
                        <strong>{info.totalHazardousSubstances || '—'}</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 7 */}
              <div>
                <span className="font-semibold">
                  7. Количество опасных веществ на ОПО (в тоннах), находящихся на расстоянии менее 500 метров на других ОПО заявителя или иной организации по видам в соответствии с таблицами 1 и 2 приложения 2 к Федеральному закону № 116-ФЗ (при наличии):{' '}
                </span>
                <span className="underline">{info.nearbyHazardousSubstances.trim() || 'нет'}</span>
              </div>

              {/* 8. Заявитель */}
              <div>
                <div className="font-bold text-[13px] mb-1">8. Заявитель</div>
                {orgType === 'individual_entrepreneur' ? (
                  <table className="w-full border-collapse border border-slate-900">
                    <tbody>
                      <tr className="bg-slate-50 font-bold">
                        <td className="border border-slate-900 p-1.5 w-[62%]">
                          {IP_APPLICANT_LABELS.heading}
                        </td>
                        <td className="border border-slate-900 p-1.5" />
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">
                          {IP_APPLICANT_LABELS.fullName}
                        </td>
                        <td className="border border-slate-900 p-1.5">
                          {info.applicant.ipFullName || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">{IP_APPLICANT_LABELS.inn}</td>
                        <td className="border border-slate-900 p-1.5 font-mono">
                          {info.applicant.ipInn || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">
                          {IP_APPLICANT_LABELS.ogrnip}
                        </td>
                        <td className="border border-slate-900 p-1.5 font-mono">
                          {info.applicant.ipOgrnip || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">
                          {IP_APPLICANT_LABELS.passportAddress}
                        </td>
                        <td className="border border-slate-900 p-1.5">
                          {info.applicant.ipPassportAddress || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">
                          {IP_APPLICANT_LABELS.signature}
                        </td>
                        <td className="border border-slate-900 p-1.5">
                          {info.applicant.ipSignature || ''}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-900 p-1.5">
                          {IP_APPLICANT_LABELS.signDate}
                        </td>
                        <td className="border border-slate-900 p-1.5">
                          {formatRuDateDisplay(info.applicant.ipSignDate) || '—'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full border-collapse border border-slate-900">
                    <tbody>
                      <tr className="bg-slate-50 font-bold">
                        <td className="border border-slate-900 p-1.5 w-[10%]">8.1</td>
                        <td className="border border-slate-900 p-1.5 w-[52%]">Юридическое лицо</td>
                        <td className="border border-slate-900 p-1.5" />
                      </tr>
                      {[
                        ['8.1.1', 'Полное наименование юридического лица', info.applicant.orgFullName],
                        [
                          '8.1.2',
                          'Сокращенное наименование юридического лица (при наличии)',
                          info.applicant.orgShortName,
                        ],
                        [
                          '8.1.3',
                          'Идентификационный номер налогоплательщика (ИНН)',
                          info.applicant.orgInn,
                        ],
                        [
                          '8.1.4',
                          'Основной государственный регистрационный номер (ОГРН)',
                          info.applicant.orgOgrn,
                        ],
                        ['8.1.5', 'Должность руководителя', info.applicant.directorPosition],
                        [
                          '8.1.6',
                          'Фамилия, имя и отчество (при наличии) руководителя юридического лица',
                          info.applicant.directorFullName,
                        ],
                        [
                          '8.1.7',
                          'Адрес места нахождения юридического лица с указанием административно-территориальной единицы, населенного пункта, улицы, номера дома (корпуса, строения), соответствующего ему почтового индекса',
                          info.applicant.orgAddress,
                        ],
                        [
                          '8.1.8',
                          'Подпись руководителя юридического лица',
                          info.applicant.directorSignature,
                        ],
                        ['8.1.9', 'Дата подписания', formatRuDateDisplay(info.applicant.signDate)],
                      ].map(([code, label, val]) => (
                        <tr key={code}>
                          <td className="border border-slate-900 p-1.5">{code}</td>
                          <td className="border border-slate-900 p-1.5">{label}</td>
                          <td className="border border-slate-900 p-1.5">{val || (code === '8.1.8' ? '' : '—')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="text-right text-[11px] mt-1.5">Место печати (при наличии)</div>
              </div>

              {/* 9. Реквизиты ОПО и РТН */}
              <div>
                <div className="font-bold text-[13px] mb-1">
                  9. Реквизиты ОПО и территориального органа Ростехнадзора
                </div>
                <table className="w-full border-collapse border border-slate-900">
                  <tbody>
                    {[
                      ['9.1. Регистрационный номер', info.rtnDetails.regNumber],
                      ['9.2. Временный номер (системный)', info.rtnDetails.tempNumber],
                      ['9.3. Дата регистрации', formatRuDateDisplay(info.rtnDetails.regDate)],
                      ['9.4. Дата внесения изменений', formatRuDateDisplay(info.rtnDetails.changeDate)],
                      ['9.5. Полное наименование регистрирующего органа', info.rtnDetails.registeringBody],
                      ['9.6. Должность уполномоченного лица', info.rtnDetails.authorizedPosition],
                      [
                        '9.7. Фамилия, имя, отчество (при наличии) уполномоченного лица',
                        info.rtnDetails.authorizedFullName,
                      ],
                      ['9.8. Подпись уполномоченного лица', info.rtnDetails.authorizedSignature],
                      [
                        '9.10. Дата подписания уполномоченным лицом',
                        formatRuDateDisplay(info.rtnDetails.authorizedSignDate),
                      ],
                    ].map(([label, val]) => (
                      <tr key={label}>
                        <td className="border border-slate-900 p-1.5 w-[56%]">{label}</td>
                        <td className="border border-slate-900 p-1.5">{val}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="text-right text-[11px] mt-1.5">Место печати (при наличии)</div>
              </div>

              {/* Reliability signature */}
              <div className="pt-3 space-y-3">
                <div className="font-bold">Сведения, характеризующие ОПО, достоверны.</div>
                <div className="flex items-end justify-between gap-4 flex-wrap">
                  <div className="text-center min-w-[240px]">
                    <div className="border-b border-slate-900 px-2 pb-0.5 min-h-[18px]">
                      {info.reliabilitySigner}
                    </div>
                    <div className="text-[10px] text-slate-600">
                      должность, фамилия, имя, отчество (при наличии)
                    </div>
                  </div>
                  <div className="text-center min-w-[120px]">
                    <div className="border-b border-slate-900 px-2 pb-0.5 min-h-[18px]" />
                    <div className="text-[10px] text-slate-600">(подпись)</div>
                  </div>
                  <div className="text-right space-y-1">
                    <div>
                      {info.reliabilityDate
                        ? formatRuDateDisplay(info.reliabilityDate)
                        : '«____» ____________ 20____ г.'}
                    </div>
                    <div className="text-[11px]">Место печати (при наличии)</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-slate-500">
            {isDirty
              ? 'Есть несохранённые изменения (автоматически сохранятся при экспорте)'
              : 'Данные синхронизированы с карточкой ОПО'}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {!isReadOnly && (
              <PearlButton
                variant="secondary"
                size="sm"
                onClick={() => persistDraft(false)}
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить
              </PearlButton>
            )}
            <PearlButton
              variant="secondary"
              size="sm"
              onClick={handleExportPdf}
              icon={<Download className="w-3.5 h-3.5 text-rose-600" />}
            >
              Экспорт PDF
            </PearlButton>
            <PearlButton
              variant="primary"
              size="sm"
              disabled={isExportingDocx}
              onClick={() => void handleExportDocx()}
              icon={<FileSpreadsheet className="w-3.5 h-3.5" />}
            >
              {isExportingDocx ? 'Формирование...' : 'Экспорт DOCX'}
            </PearlButton>
          </div>
        </div>
      </div>
    </div>
  );
};
