import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileText, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildExpertisePayload,
  defaultExpertiseEndDate,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
import {
  computeNextExpertiseConclusionNumber,
  pickNomenclatureForExpertise,
} from '../../lib/nomenclature-pick';
import type { ExpertiseStatusVerdict, ExpertiseType } from '../../types';
import { PearlButton } from '../ui/pearl-button';

interface ExpertiseDialogProps {
  isOpen: boolean;
  onClose: () => void;
  defaultOrganizationId?: string;
}

const today = () => new Date().toISOString().slice(0, 10);

export const ExpertiseDialog: React.FC<ExpertiseDialogProps> = ({
  isOpen,
  onClose,
  defaultOrganizationId = '',
}) => {
  const {
    organizations,
    hazardObjects,
    expertises,
    tasks,
    currentUser,
    createOrUpdateExp,
    nomenclatureItems,
    issueNomenclatureNumber,
  } = useApp();

  const [organizationId, setOrganizationId] = useState('');
  const [hazardObjectId, setHazardObjectId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ExpertiseType | ''>('');
  const [date, setDate] = useState(today);
  const [endDate, setEndDate] = useState(() =>
    defaultExpertiseEndDate(today())
  );
  const [endDateTouched, setEndDateTouched] = useState(false);
  const [expertName, setExpertName] = useState('');
  const [status, setStatus] =
    useState<ExpertiseStatusVerdict>('in_progress');
  const [conclusionNumber, setConclusionNumber] = useState('');
  const [nomenclatureId, setNomenclatureId] = useState('');
  const [isConclusionManual, setIsConclusionManual] = useState(false);
  const [isNomenclatureManual, setIsNomenclatureManual] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const initDate = today();
    setOrganizationId(defaultOrganizationId);
    setHazardObjectId('');
    setName('');
    setType('');
    setDate(initDate);
    setEndDate(defaultExpertiseEndDate(initDate));
    setEndDateTouched(false);
    setExpertName(currentUser.fullName || '');
    setStatus('in_progress');
    setConclusionNumber('');
    setNomenclatureId('');
    setIsConclusionManual(false);
    setIsNomenclatureManual(false);
    setError('');
    // Значения инициализируются при открытии диалога, а не при каждом изменении контекста
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultOrganizationId]);

  const activeNomenclature = useMemo(
    () => nomenclatureItems.filter((item) => item.status === 'active'),
    [nomenclatureItems]
  );

  const existingNumbers = useMemo(() => {
    const nums: string[] = [];
    expertises.forEach((e) => {
      if (e.conclusionNumber) nums.push(e.conclusionNumber);
    });
    tasks.forEach((t) => {
      if (t.expertiseNumber) nums.push(t.expertiseNumber);
    });
    return nums;
  }, [expertises, tasks]);

  const canCreate = currentUser.role !== 'viewer';
  if (!isOpen || !canCreate) return null;

  const opoOptions = hazardObjects.filter(
    (opo) => opo.organizationId === organizationId
  );
  const orgOptions = organizations.filter((org) => !org.archived);
  const maxEndDate = defaultExpertiseEndDate(date);

  const applyAutoConclusionNumber = (
    nextType: ExpertiseType | '',
    nextDate: string,
    nextNomId: string,
    manualNom: boolean
  ) => {
    if (!nextType) {
      setConclusionNumber('');
      if (!manualNom) {
        setNomenclatureId('');
      }
      return;
    }

    const computed = computeNextExpertiseConclusionNumber({
      expertiseType: nextType,
      date: nextDate,
      nomenclatureItems: activeNomenclature,
      selectedNomenclatureId: manualNom ? nextNomId : undefined,
      existingNumbers,
    });

    setConclusionNumber(computed?.number || '');
    if (!manualNom) {
      setNomenclatureId(computed?.nomenclatureItem?.id || '');
    }
  };

  const handleTypeChange = (nextType: ExpertiseType | '') => {
    setType(nextType);
    setError('');
    if (!isConclusionManual) {
      applyAutoConclusionNumber(nextType, date, nomenclatureId, isNomenclatureManual);
    }
  };

  const handleDateChange = (next: string) => {
    setDate(next);
    if (!endDateTouched) setEndDate(defaultExpertiseEndDate(next));
    if (!isConclusionManual && type) {
      applyAutoConclusionNumber(type, next, nomenclatureId, isNomenclatureManual);
    }
  };

  const handleNomenclatureSelect = (nextNomId: string) => {
    const manualNom = Boolean(nextNomId);
    setNomenclatureId(nextNomId);
    setIsNomenclatureManual(manualNom);
    if (!isConclusionManual && type) {
      applyAutoConclusionNumber(type, date, nextNomId, manualNom);
    }
  };

  const handleIssueNumber = () => {
    if (!type) {
      setError('Сначала выберите тип экспертизы — номер присвоится автоматически');
      return;
    }
    setIsConclusionManual(false);
    applyAutoConclusionNumber(type, date, nomenclatureId, isNomenclatureManual);
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = {
      organizationId,
      hazardObjectId: hazardObjectId || undefined,
      name,
      type,
      date,
      endDate,
      expertName,
      status,
      conclusionNumber,
    };

    const validation = validateExpertiseDraft(draft, currentUser.fullName);
    if (!validation.ok) {
      setError(validation.errors.join(' '));
      return;
    }

    let finalConclusionNumber = conclusionNumber.trim();
    let finalNomenclatureId = nomenclatureId || undefined;
    let finalNomenclatureIndex: string | undefined = activeNomenclature.find(
      (n) => n.id === finalNomenclatureId
    )?.index;

    if (!isConclusionManual && type) {
      const target =
        (isNomenclatureManual
          ? activeNomenclature.find((item) => item.id === nomenclatureId)
          : undefined) || pickNomenclatureForExpertise(activeNomenclature, type);

      if (target) {
        try {
          const issued = issueNomenclatureNumber(target.id, {
            expertiseType: type,
            date,
          });
          finalConclusionNumber = issued.number;
          finalNomenclatureId = issued.item.id;
          finalNomenclatureIndex = issued.item.index;
        } catch (err) {
          setError(
            err instanceof Error ? err.message : 'Не удалось присвоить номер'
          );
          return;
        }
      }
    }

    const payload = buildExpertisePayload(
      { ...draft, conclusionNumber: finalConclusionNumber },
      currentUser.fullName
    );
    if (!payload) {
      setError('Проверьте данные экспертизы');
      return;
    }

    createOrUpdateExp({
      ...payload,
      nomenclatureId: finalNomenclatureId,
      nomenclatureIndex: finalNomenclatureIndex,
    });
    onClose();
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">
                Создать экспертизу
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Новая экспертиза появится в списке экспертиз CRM
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className={labelClass} htmlFor="expertise-organization">
              Организация *
            </label>
            <select
              id="expertise-organization"
              required
              value={organizationId}
              onChange={(e) => {
                setOrganizationId(e.target.value);
                setHazardObjectId('');
              }}
              className={inputClass}
            >
              <option value="">— Выберите организацию —</option>
              {orgOptions.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name} (ИНН: {org.inn})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelClass} htmlFor="expertise-name">
              Наименование экспертизы *
            </label>
            <input
              id="expertise-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ЭПБ парового котла ДКВР-10/13"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="expertise-type">
                Тип экспертизы *
              </label>
              <select
                id="expertise-type"
                required
                value={type}
                onChange={(e) =>
                  handleTypeChange(e.target.value as ExpertiseType | '')
                }
                className={inputClass}
              >
                <option value="">— Выберите тип экспертизы —</option>
                {EXPERTISE_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="expertise-opo">
                ОПО объекта
              </label>
              <select
                id="expertise-opo"
                value={hazardObjectId}
                onChange={(e) => setHazardObjectId(e.target.value)}
                disabled={!organizationId}
                className={`${inputClass} disabled:opacity-60`}
              >
                <option value="">Не привязан к ОПО</option>
                {opoOptions.map((opo) => (
                  <option key={opo.id} value={opo.id}>
                    {opo.name} ({opo.regNumber || 'б/н'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className={labelClass} htmlFor="expertise-date">
                Дата заключения *
              </label>
              <input
                id="expertise-date"
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="expertise-end-date">
                Действует до *
              </label>
              <input
                id="expertise-end-date"
                type="date"
                required
                value={endDate}
                min={date || undefined}
                max={maxEndDate || undefined}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setEndDateTouched(true);
                }}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="expertise-status">
                Статус
              </label>
              <select
                id="expertise-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as ExpertiseStatusVerdict)
                }
                className={inputClass}
              >
                {EXPERTISE_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="expertise-expert">
                Эксперт *
              </label>
              <input
                id="expertise-expert"
                type="text"
                required
                value={expertName}
                onChange={(e) => setExpertName(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label
                className={labelClass}
                htmlFor="expertise-conclusion-number"
              >
                Номер заключения (номенклатура)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="expertise-conclusion-number"
                  type="text"
                  value={conclusionNumber}
                  onChange={(e) => {
                    setConclusionNumber(e.target.value);
                    setIsConclusionManual(true);
                  }}
                  placeholder={
                    type
                      ? '1/01-ЗС-2026'
                      : 'Выберите тип экспертизы для автономера'
                  }
                  className={`${inputClass} font-mono flex-1 min-w-0`}
                />
                <PearlButton
                  type="button"
                  variant="amber"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  onClick={handleIssueNumber}
                  title={
                    type
                      ? 'Присвоить автономер по номенклатуре дел'
                      : 'Сначала выберите тип экспертизы'
                  }
                  disabled={!type}
                >
                  Номер
                </PearlButton>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {!type
                  ? 'Номер не присваивается, пока не выбран тип экспертизы.'
                  : !isConclusionManual
                  ? `Автономер (${type}): №/ММ-${type}-ГГГГ — код подставлен автоматически.`
                  : 'Введено вручную. Нажмите «Номер», чтобы вернуть автонумерацию.'}
              </p>
              <select
                id="expertise-nomenclature"
                aria-label="Дело номенклатуры"
                value={nomenclatureId}
                onChange={(e) => handleNomenclatureSelect(e.target.value)}
                className="mt-1.5 w-full px-2 py-1 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Дело номенклатуры: подобрать автоматически</option>
                {activeNomenclature.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.index} — {item.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Регистрационный номер РТН и дата регистрации не присваиваются
            автоматически. Номер заключения вида «1/01-ЗС-2026» формируется
            автоматически после выбора типа экспертизы.
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <PearlButton variant="secondary" onClick={onClose}>
              Отмена
            </PearlButton>
            <PearlButton type="submit" variant="primary">
              Создать экспертизу
            </PearlButton>
          </div>
        </form>
      </div>
    </div>
  );
};
