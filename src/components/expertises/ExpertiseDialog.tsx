import React, { useEffect, useState } from 'react';
import { AlertCircle, FileText, Sparkles, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildExpertisePayload,
  defaultExpertiseEndDate,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
import { pickNomenclatureForExpertise } from '../../lib/nomenclature-pick';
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
    currentUser,
    createOrUpdateExp,
    nomenclatureItems,
    issueNomenclatureNumber,
  } = useApp();

  const [organizationId, setOrganizationId] = useState('');
  const [hazardObjectId, setHazardObjectId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ExpertiseType>('ТУ');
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
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setOrganizationId(defaultOrganizationId);
    setHazardObjectId('');
    setName('');
    setType('ТУ');
    setDate(today());
    setEndDate(defaultExpertiseEndDate(today()));
    setEndDateTouched(false);
    setExpertName(currentUser.fullName || '');
    setStatus('in_progress');
    setConclusionNumber('');
    setNomenclatureId('');
    setError('');
    // Значения инициализируются при открытии диалога, а не при каждом изменении контекста
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, defaultOrganizationId]);

  const canCreate = currentUser.role !== 'viewer';
  if (!isOpen || !canCreate) return null;

  const opoOptions = hazardObjects.filter(
    (opo) => opo.organizationId === organizationId
  );
  const orgOptions = organizations.filter((org) => !org.archived);
  const activeNomenclature = nomenclatureItems.filter(
    (item) => item.status === 'active'
  );
  const maxEndDate = defaultExpertiseEndDate(date);

  const handleDateChange = (next: string) => {
    setDate(next);
    if (!endDateTouched) setEndDate(defaultExpertiseEndDate(next));
  };

  const handleIssueNumber = () => {
    const selected = activeNomenclature.find(
      (item) => item.id === nomenclatureId
    );
    const target =
      selected || pickNomenclatureForExpertise(activeNomenclature, type);

    if (!target) {
      setError('Нет активной позиции номенклатуры для выдачи номера');
      return;
    }

    try {
      const result = issueNomenclatureNumber(target.id);
      setNomenclatureId(result.item.id);
      setConclusionNumber(result.number);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось присвоить номер'
      );
    }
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

    const payload = buildExpertisePayload(draft, currentUser.fullName);
    if (!payload) {
      setError('Проверьте данные экспертизы');
      return;
    }

    createOrUpdateExp(payload);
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
                Тип объекта
              </label>
              <select
                id="expertise-type"
                value={type}
                onChange={(e) => setType(e.target.value as ExpertiseType)}
                className={inputClass}
              >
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
                Номер заключения (необязательно)
              </label>
              <div className="flex gap-1.5">
                <input
                  id="expertise-conclusion-number"
                  type="text"
                  value={conclusionNumber}
                  onChange={(e) => setConclusionNumber(e.target.value)}
                  placeholder="Введите или присвойте номер"
                  className={`${inputClass} flex-1 min-w-0`}
                />
                <PearlButton
                  variant="amber"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5" />}
                  onClick={handleIssueNumber}
                  title="Присвоить номер по номенклатуре дел"
                  disabled={activeNomenclature.length === 0}
                >
                  Номер
                </PearlButton>
              </div>
              <select
                id="expertise-nomenclature"
                aria-label="Дело номенклатуры"
                value={nomenclatureId}
                onChange={(e) => setNomenclatureId(e.target.value)}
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
            автоматически. Номер заключения можно взять из номенклатуры дел —
            счётчик выбранной позиции увеличится.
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
