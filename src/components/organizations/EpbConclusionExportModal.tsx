import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Download,
  FileCheck2,
  FileText,
  Landmark,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { ToastMessage } from '../../context/AppContext';
import { triggerBlobDownload } from '../../lib/docx-engine';
import {
  epbConclusionFileName,
  EpbConclusionExpertInput,
  generateEpbConclusionDocxBlob,
  getTitleTypeSubtitle,
  mergeExpertsWithParticipants,
} from '../../lib/epb-conclusion-docx';
import {
  getExpertOrgEmployees,
  getExpertOrgProfile,
  recordDocxGenerationAudit,
  saveExpertOrgProfile,
} from '../../lib/storage';
import type {
  ExpertiseParticipant,
  ExpertiseType,
  ExpertOrgEmployee,
  ExpertOrgProfile,
  HazardObject,
  Organization,
} from '../../types';
import { PearlButton } from '../ui/pearl-button';

export interface EpbConclusionDraftInput {
  expertiseId?: string;
  name: string;
  type: ExpertiseType;
  conclusionNumber?: string;
  date?: string;
  regNumber?: string;
  expertNames: string[];
  participants: ExpertiseParticipant[];
  opo?: HazardObject;
  customerOrg: Organization;
  orderNumber?: string;
  orderDate?: string;
  objectSerialNumber?: string;
  objectUsageMode?: 'planned' | 'operating';
}

interface EpbConclusionExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  draft: EpbConclusionDraftInput;
  onAddToast: (toast: Omit<ToastMessage, 'id'>) => void;
  onApplyDraftUpdates?: (updates: {
    orderNumber?: string;
    orderDate?: string;
    objectSerialNumber?: string;
    objectUsageMode?: 'planned' | 'operating';
    participants: ExpertiseParticipant[];
  }) => void;
}

export const EpbConclusionExportModal: React.FC<
  EpbConclusionExportModalProps
> = ({ isOpen, onClose, draft, onAddToast, onApplyDraftUpdates }) => {
  const [activeTab, setActiveTab] = useState<'title' | 'org' | 'experts'>(
    'title'
  );
  const [expertOrg, setExpertOrg] = useState<ExpertOrgProfile>(() =>
    getExpertOrgProfile()
  );
  const [objectUsageMode, setObjectUsageMode] = useState<'planned' | 'operating'>(
    draft.objectUsageMode || 'planned'
  );
  const [objectSerialNumber, setObjectSerialNumber] = useState(
    draft.objectSerialNumber || ''
  );
  const [conclusionNumber, setConclusionNumber] = useState(
    draft.conclusionNumber || ''
  );
  const [conclusionDate, setConclusionDate] = useState(draft.date || '');
  const [regNumber, setRegNumber] = useState(draft.regNumber || '');
  const [orderNumber, setOrderNumber] = useState(draft.orderNumber || '');
  const [orderDate, setOrderDate] = useState(draft.orderDate || '');
  const [experts, setExperts] = useState<EpbConclusionExpertInput[]>(() =>
    mergeExpertsWithParticipants(draft.expertNames, draft.participants)
  );
  const [staffEmployees, setStaffEmployees] = useState<ExpertOrgEmployee[]>(() =>
    getExpertOrgEmployees().filter((e) => e.isActive)
  );
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setExpertOrg(getExpertOrgProfile());
    setObjectUsageMode(draft.objectUsageMode || 'planned');
    setObjectSerialNumber(draft.objectSerialNumber || '');
    setConclusionNumber(draft.conclusionNumber || '');
    setConclusionDate(draft.date || '');
    setRegNumber(draft.regNumber || '');
    setOrderNumber(draft.orderNumber || '');
    setOrderDate(draft.orderDate || '');
    setExperts(
      mergeExpertsWithParticipants(draft.expertNames, draft.participants)
    );
    setStaffEmployees(getExpertOrgEmployees().filter((e) => e.isActive));
    setActiveTab('title');
  }, [isOpen, draft]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const subtitlePreview = useMemo(
    () => getTitleTypeSubtitle(draft.type, objectUsageMode),
    [draft.type, objectUsageMode]
  );

  const objectPreview = useMemo(() => {
    const base = draft.name.trim() || 'Наименование объекта';
    return objectSerialNumber.trim()
      ? `${base}, зав. № ${objectSerialNumber.trim()}`
      : base;
  }, [draft.name, objectSerialNumber]);

  if (!isOpen) return null;

  const updateExpertOrg = (key: keyof ExpertOrgProfile, value: string) => {
    setExpertOrg((prev) => ({ ...prev, [key]: value }));
  };

  const updateExpertRow = (
    idx: number,
    key: keyof EpbConclusionExpertInput,
    value: string
  ) => {
    setExperts((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [key]: value } : item))
    );
  };

  const syncParticipantsBack = () => {
    if (!onApplyDraftUpdates) return;
    const updatedParticipants: ExpertiseParticipant[] = experts
      .filter((e) => e.fullName.trim())
      .map((e, idx) => {
        const existing = draft.participants.find(
          (p) => p.fullName.trim().toLowerCase() === e.fullName.trim().toLowerCase()
        );
        return {
          id: existing?.id || `part-${Date.now()}-${idx}`,
          fullName: e.fullName.trim(),
          role: e.role.trim() || 'Эксперт по ПБ',
          certificateType: e.certificateType?.trim() || undefined,
          certificateNumber: e.certificateNumber?.trim() || undefined,
          attestationArea: e.attestationArea?.trim() || undefined,
          category: e.category?.trim() || undefined,
          issuedAt: e.issuedAt?.trim() || undefined,
          validUntil: e.validUntil?.trim() || undefined,
        };
      });

    onApplyDraftUpdates({
      orderNumber: orderNumber.trim() || undefined,
      orderDate: orderDate.trim() || undefined,
      objectSerialNumber: objectSerialNumber.trim() || undefined,
      objectUsageMode,
      participants: updatedParticipants,
    });
  };

  const handleExportDocx = async () => {
    setIsExporting(true);
    try {
      const savedProfile = saveExpertOrgProfile(expertOrg);
      syncParticipantsBack();

      const blob = await generateEpbConclusionDocxBlob({
        expertOrg: savedProfile,
        customerOrg: draft.customerOrg,
        opo: draft.opo,
        conclusionNumber,
        expertiseName: draft.name,
        expertiseType: draft.type,
        objectSerialNumber,
        objectUsageMode,
        date: conclusionDate,
        regNumber,
        orderNumber,
        orderDate,
        experts,
      });

      const fileName = epbConclusionFileName(conclusionNumber, draft.name);
      triggerBlobDownload(blob, fileName);

      recordDocxGenerationAudit(
        'Заключение ЭПБ (титульный лист и сведения)',
        draft.name || draft.customerOrg.name,
        draft.expertiseId || draft.customerOrg.id
      );

      onAddToast({
        type: 'success',
        title: 'Заключение ЭПБ экспортировано в DOCX',
        message: fileName,
      });
      onClose();
    } catch (err) {
      onAddToast({
        type: 'error',
        title: 'Ошибка формирования DOCX',
        message:
          err instanceof Error ? err.message : 'Не удалось создать документ',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const inputClass =
    'w-full px-3 py-1.5 rounded-xl border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#15324B] dark:text-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0358A1]/40 focus:border-[#0358A1]';
  const labelClass =
    'block text-[10.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400 mb-1';

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Сформировать заключение ЭПБ (DOCX)"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-400 shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base text-[#15324B] dark:text-slate-100 truncate">
                Сформировать заключение ЭПБ (DOCX)
              </h3>
              <p className="text-xs text-[#345064] dark:text-slate-400 truncate">
                Заполнение типового шаблона (титульный лист, п. 1.2, 1.3, 2, 3) и экспорт в Word
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
            aria-label="Закрыть окно"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 pt-3 border-b border-[#DFE6ED] dark:border-slate-800 flex items-center gap-5 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('title')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'title'
                ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Титульный лист и объект</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('org')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'org'
                ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Экспертная организация и ЛНК (п. 1.2)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('experts')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
              activeTab === 'experts'
                ? 'border-[#0358A1] text-[#0358A1] dark:border-sky-400 dark:text-sky-400'
                : 'border-transparent text-[#345064] dark:text-slate-400 hover:text-[#15324B]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Эксперты и приказ (п. 1.3)</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300 tabular-nums">
              {experts.filter((e) => e.fullName.trim()).length}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {activeTab === 'title' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelClass} htmlFor="epb-doc-number">
                    Номер заключения
                  </label>
                  <input
                    id="epb-doc-number"
                    type="text"
                    value={conclusionNumber}
                    onChange={(e) => setConclusionNumber(e.target.value)}
                    placeholder="777"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="epb-doc-date">
                    Дата утверждения / заключения
                  </label>
                  <input
                    id="epb-doc-date"
                    type="date"
                    value={conclusionDate}
                    onChange={(e) => setConclusionDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="epb-doc-regnum">
                    Рег. № РТН (ячейки титульника)
                  </label>
                  <input
                    id="epb-doc-regnum"
                    type="text"
                    value={regNumber}
                    onChange={(e) => setRegNumber(e.target.value)}
                    placeholder="77-ТУ-04918-2026"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="epb-doc-serial">
                    Заводской № (доп. к наименованию объекта)
                  </label>
                  <input
                    id="epb-doc-serial"
                    type="text"
                    value={objectSerialNumber}
                    onChange={(e) => setObjectSerialNumber(e.target.value)}
                    placeholder="Напр. TEST-SN-001"
                    className={inputClass}
                  />
                </div>
                {draft.type === 'ТУ' && (
                  <div>
                    <label className={labelClass} htmlFor="epb-doc-usage">
                      Статус применения ТУ
                    </label>
                    <select
                      id="epb-doc-usage"
                      value={objectUsageMode}
                      onChange={(e) =>
                        setObjectUsageMode(
                          e.target.value as 'planned' | 'operating'
                        )
                      }
                      className={inputClass}
                    >
                      <option value="planned">
                        Планируемое к применению на ОПО
                      </option>
                      <option value="operating">Применяемое на ОПО</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Live preview of filled document sections */}
              <div className="p-4 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/50 border border-[#DFE6ED] dark:border-slate-700 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#15324B] dark:text-slate-100">
                    Предпросмотр подставленных данных (Титул и п. 2, 3)
                  </span>
                  <span className="text-[11px] text-[#345064] dark:text-slate-400">
                    Формат: A4, Times New Roman
                  </span>
                </div>

                <div className="p-3.5 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 space-y-2">
                  <div className="text-center space-y-1 pb-2 border-b border-[#DFE6ED] dark:border-slate-800">
                    <div className="font-bold text-[#15324B] dark:text-slate-100">
                      ЗАКЛЮЧЕНИЕ
                      {conclusionNumber.trim()
                        ? ` № ${conclusionNumber.trim()}`
                        : ' № ___'}
                    </div>
                    <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300">
                      ЭКСПЕРТИЗЫ ПРОМЫШЛЕННОЙ БЕЗОПАСНОСТИ
                    </div>
                    <div className="text-[11px] font-semibold text-[#345064] dark:text-slate-300">
                      {subtitlePreview}
                    </div>
                    <div className="pt-1 font-bold text-[#0358A1] dark:text-sky-400">
                      {objectPreview}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-1 text-[11.5px]">
                    <div>
                      <span className="text-slate-400">Наименование ОПО: </span>
                      <span className="font-medium text-[#15324B] dark:text-slate-200">
                        {draft.opo?.name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Рег. № ОПО: </span>
                      <span className="font-mono font-medium text-[#15324B] dark:text-slate-200">
                        {draft.opo?.regNumber || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Класс опасности: </span>
                      <span className="font-medium text-[#15324B] dark:text-slate-200">
                        {draft.opo?.hazardClass || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Заказчик (п. 3): </span>
                      <span className="font-medium text-[#15324B] dark:text-slate-200">
                        {draft.customerOrg.name}
                        {draft.customerOrg.legalForm
                          ? ` (${draft.customerOrg.legalForm})`
                          : ''}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Адрес ОПО: </span>
                      <span className="font-medium text-[#15324B] dark:text-slate-200">
                        {draft.opo?.address || '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'org' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 text-xs text-[#15324B] dark:text-sky-200 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0358A1] dark:text-sky-400 shrink-0" />
                  <span>
                    Реквизиты вашей экспертной организации и ЛНК сохраняются в браузере и подставляются во все последующие заключения.
                  </span>
                </div>
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    saveExpertOrgProfile(expertOrg);
                    onAddToast({
                      type: 'success',
                      title: 'Реквизиты экспертной организации сохранены',
                    });
                  }}
                >
                  Сохранить реквизиты
                </PearlButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Полное наименование экспертной организации
                  </label>
                  <input
                    type="text"
                    value={expertOrg.fullName}
                    onChange={(e) => updateExpertOrg('fullName', e.target.value)}
                    placeholder="Общество с ограниченной ответственностью «...»"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Краткое наименование</label>
                  <input
                    type="text"
                    value={expertOrg.shortName}
                    onChange={(e) =>
                      updateExpertOrg('shortName', e.target.value)
                    }
                    placeholder="ООО «...»"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Город (внизу титульника)</label>
                  <input
                    type="text"
                    value={expertOrg.city}
                    onChange={(e) => updateExpertOrg('city', e.target.value)}
                    placeholder="Санкт-Петербург"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Юридический адрес</label>
                  <input
                    type="text"
                    value={expertOrg.legalAddress}
                    onChange={(e) =>
                      updateExpertOrg('legalAddress', e.target.value)
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Почтовый адрес</label>
                  <input
                    type="text"
                    value={expertOrg.postalAddress}
                    onChange={(e) =>
                      updateExpertOrg('postalAddress', e.target.value)
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className={labelClass}>ИНН</label>
                  <input
                    type="text"
                    value={expertOrg.inn}
                    onChange={(e) => updateExpertOrg('inn', e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>КПП</label>
                  <input
                    type="text"
                    value={expertOrg.kpp}
                    onChange={(e) => updateExpertOrg('kpp', e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Телефон</label>
                  <input
                    type="text"
                    value={expertOrg.phone}
                    onChange={(e) => updateExpertOrg('phone', e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>E-mail</label>
                  <input
                    type="text"
                    value={expertOrg.email}
                    onChange={(e) => updateExpertOrg('email', e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Должность руководителя</label>
                  <input
                    type="text"
                    value={expertOrg.directorPosition}
                    onChange={(e) =>
                      updateExpertOrg('directorPosition', e.target.value)
                    }
                    placeholder="Генеральный директор"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>ФИО руководителя</label>
                  <input
                    type="text"
                    value={expertOrg.directorName}
                    onChange={(e) =>
                      updateExpertOrg('directorName', e.target.value)
                    }
                    placeholder="Фамилия Имя Отчество"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* License & LNK */}
              <div className="p-3.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/40 border border-[#DFE6ED] dark:border-slate-700 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#15324B] dark:text-slate-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0358A1]" />
                  <span>Лицензия ЭПБ и Сведения о ЛНК (п. 1.2)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className={labelClass}>№ лицензии ЭПБ</label>
                    <input
                      type="text"
                      value={expertOrg.licenseNumber}
                      onChange={(e) =>
                        updateExpertOrg('licenseNumber', e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Дата выдачи</label>
                    <input
                      type="date"
                      value={expertOrg.licenseDate}
                      onChange={(e) =>
                        updateExpertOrg('licenseDate', e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Временный номер</label>
                    <input
                      type="text"
                      value={expertOrg.licenseTempNumber}
                      onChange={(e) =>
                        updateExpertOrg('licenseTempNumber', e.target.value)
                      }
                      placeholder="ДЭ-00-..."
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Срок действия</label>
                    <input
                      type="text"
                      value={expertOrg.licenseTerm}
                      onChange={(e) =>
                        updateExpertOrg('licenseTerm', e.target.value)
                      }
                      placeholder="бессрочно"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className={labelClass}>
                      Свидетельство об аттестации ЛНК №
                    </label>
                    <input
                      type="text"
                      value={expertOrg.lnkCertNumber}
                      onChange={(e) =>
                        updateExpertOrg('lnkCertNumber', e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Дата регистрации ЛНК</label>
                    <input
                      type="date"
                      value={expertOrg.lnkRegDate}
                      onChange={(e) =>
                        updateExpertOrg('lnkRegDate', e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      Свидетельство действительно до
                    </label>
                    <input
                      type="date"
                      value={expertOrg.lnkValidUntil}
                      onChange={(e) =>
                        updateExpertOrg('lnkValidUntil', e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'experts' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/40 border border-[#DFE6ED] dark:border-slate-700">
                <div>
                  <label className={labelClass} htmlFor="epb-order-num">
                    Приказ № (п. 1.3)
                  </label>
                  <input
                    id="epb-order-num"
                    type="text"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                    placeholder="Напр. 14-ЭПБ"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="epb-order-date">
                    Дата приказа
                  </label>
                  <input
                    id="epb-order-date"
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="space-y-3">
                {experts.map((expItem, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#15324B] dark:text-slate-100">
                        Эксперт #{idx + 1}
                      </span>
                      {staffEmployees.length > 0 && (
                        <select
                          defaultValue=""
                          aria-label={`Заполнить эксперта #${idx + 1} из штата`}
                          onChange={(e) => {
                            const emp = staffEmployees.find((item) => item.id === e.target.value);
                            if (!emp) return;
                            setExperts((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      fullName: emp.fullName,
                                      certificateNumber: emp.attestationNumber || item.certificateNumber,
                                      attestationArea: emp.attestationArea || item.attestationArea,
                                      category: emp.expertCategory || item.category,
                                      issuedAt: emp.attestationIssuedAt || item.issuedAt,
                                      validUntil: emp.attestationValidUntil || item.validUntil,
                                    }
                                  : item
                              )
                            );
                            e.target.value = '';
                          }}
                          className="h-7 px-2 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-[#15324B] dark:text-slate-200"
                        >
                          <option value="">Заполнить из штата...</option>
                          {staffEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.fullName} ({emp.position})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass}>Ф.И.О.</label>
                        <input
                          type="text"
                          value={expItem.fullName}
                          onChange={(e) =>
                            updateExpertRow(idx, 'fullName', e.target.value)
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>
                          Полномочия в рамках экспертизы
                        </label>
                        <input
                          type="text"
                          value={expItem.role}
                          onChange={(e) =>
                            updateExpertRow(idx, 'role', e.target.value)
                          }
                          placeholder="Ответственный эксперт / Эксперт"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>
                          Удостоверение (номер)
                        </label>
                        <input
                          type="text"
                          value={expItem.certificateNumber || ''}
                          onChange={(e) =>
                            updateExpertRow(
                              idx,
                              'certificateNumber',
                              e.target.value
                            )
                          }
                          placeholder="№ квалификационного удостоверения"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Область аттестации</label>
                        <input
                          type="text"
                          value={expItem.attestationArea || ''}
                          onChange={(e) =>
                            updateExpertRow(
                              idx,
                              'attestationArea',
                              e.target.value
                            )
                          }
                          placeholder="Напр. Э11 ТУ"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Категория</label>
                        <input
                          type="text"
                          value={expItem.category || ''}
                          onChange={(e) =>
                            updateExpertRow(idx, 'category', e.target.value)
                          }
                          placeholder="Напр. Первая / Высшая"
                          className={inputClass}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Выдано</label>
                          <input
                            type="date"
                            value={expItem.issuedAt || ''}
                            onChange={(e) =>
                              updateExpertRow(idx, 'issuedAt', e.target.value)
                            }
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Срок действия</label>
                          <input
                            type="date"
                            value={expItem.validUntil || ''}
                            onChange={(e) =>
                              updateExpertRow(
                                idx,
                                'validUntil',
                                e.target.value
                              )
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <span className="text-[11px] text-[#345064] dark:text-slate-400">
            Будет сформирован файл Word (.docx) по макету титульного листа и разделов 1.2, 1.3, 2, 3.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <PearlButton variant="secondary" size="sm" onClick={onClose}>
              Закрыть
            </PearlButton>
            <PearlButton
              type="button"
              variant="primary"
              size="sm"
              disabled={isExporting}
              icon={<Download className="w-4 h-4" />}
              onClick={handleExportDocx}
            >
              {isExporting ? 'Формирование...' : 'Скачать заключение (.docx)'}
            </PearlButton>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
