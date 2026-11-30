import React, { useEffect, useState } from 'react';
import { AlertCircle, FileText, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  buildExpertisePayload,
  EXPERTISE_STATUS_OPTIONS,
  EXPERTISE_TYPE_OPTIONS,
  validateExpertiseDraft,
} from '../../lib/expertise-draft';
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
  const { organizations, hazardObjects, currentUser, createOrUpdateExp } =
    useApp();

  const [organizationId, setOrganizationId] = useState('');
  const [hazardObjectId, setHazardObjectId] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ExpertiseType>('ТУ');
  const [date, setDate] = useState(today);
  const [term, setTerm] = useState(5);
  const [expertName, setExpertName] = useState('');
  const [status, setStatus] =
    useState<ExpertiseStatusVerdict>('in_progress');
  const [conclusionNumber, setConclusionNumber] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setOrganizationId(defaultOrganizationId);
    setHazardObjectId('');
    setName('');
    setType('ТУ');
    setDate(today());
    setTerm(5);
    setExpertName(currentUser.fullName || '');
    setStatus('in_progress');
    setConclusionNumber('');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const draft = {
      organizationId,
      hazardObjectId: hazardObjectId || undefined,
      name,
      type,
      date,
      term,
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
                onChange={(e) => setDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="expertise-term">
                Срок, лет *
              </label>
              <input
                id="expertise-term"
                type="number"
                required
                min={1}
                max={5}
                value={term}
                onChange={(e) => setTerm(Number(e.target.value))}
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
              <input
                id="expertise-conclusion-number"
                type="text"
                value={conclusionNumber}
                onChange={(e) => setConclusionNumber(e.target.value)}
                placeholder="Заполните, если номер известен"
                className={inputClass}
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            Регистрационные номер и дата не присваиваются автоматически. Укажите
            их отдельно после внесения сведений в реестр.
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
