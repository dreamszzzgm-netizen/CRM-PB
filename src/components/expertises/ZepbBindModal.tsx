import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { ZepbRegistryRecord } from '../../types';
import { formatZepbDate } from '../../lib/zepb-import';
import { Link2, Unlink, Search, X, CheckCircle2, Building2, Award } from 'lucide-react';

interface ZepbBindModalProps {
  record: ZepbRegistryRecord | null;
  onClose: () => void;
}

export const ZepbBindModal: React.FC<ZepbBindModalProps> = ({ record, onClose }) => {
  const { expertises, organizations, linkZepbToExpertise, currentUser } = useApp();
  const [search, setSearch] = useState('');
  const [selectedExpId, setSelectedExpId] = useState<string>(record?.linkedExpertiseId || '');

  const canEdit = currentUser.role !== 'viewer';

  const sortedExpertises = useMemo(() => {
    if (!record) return [];
    const q = search.trim().toLowerCase();
    const innOrg = record.applicantInnOrg.trim();
    const innIp = record.applicantInnIp.trim();

    return expertises
      .map((exp) => {
        const org = organizations.find((o) => o.id === exp.organizationId);
        const orgInn = (org?.inn || exp.applicantInn || '').trim();
        const matchesInn =
          Boolean(orgInn) && (orgInn === innOrg || orgInn === innIp);
        const matchesConclusion =
          Boolean(record.conclusionNumber) &&
          Boolean(exp.conclusionNumber) &&
          exp.conclusionNumber?.trim().toLowerCase() === record.conclusionNumber.trim().toLowerCase();
        const matchesReg =
          Boolean(record.regNumber) &&
          Boolean(exp.regNumber) &&
          exp.regNumber?.trim().toLowerCase() === record.regNumber.trim().toLowerCase();

        const score = (matchesReg ? 4 : 0) + (matchesConclusion ? 3 : 0) + (matchesInn ? 2 : 0);
        return { exp, org, matchesInn, matchesConclusion, matchesReg, score };
      })
      .filter(({ exp, org }) => {
        if (!q) return true;
        return `${exp.name} ${exp.conclusionNumber || ''} ${exp.regNumber || ''} ${org?.name || ''} ${org?.inn || ''} ${exp.expertName}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.score - a.score);
  }, [expertises, organizations, record, search]);

  if (!record) return null;

  const currentSelectionId = selectedExpId || record.linkedExpertiseId || '';

  const handleConfirm = () => {
    if (!canEdit || !currentSelectionId) return;
    linkZepbToExpertise(record.id, currentSelectionId);
    onClose();
  };

  const handleUnlink = () => {
    if (!canEdit) return;
    linkZepbToExpertise(record.id, null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-label="Ручная привязка записи реестра ЗЭПБ к экспертизе"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Ручная привязка записи ЗЭПБ к экспертизе
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Привязка связывает запись выписки с карточкой ЭПБ без изменения её статуса и полей
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Record summary */}
        <div className="px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100">
              Рег. №: {record.regNumber}
            </span>
            {record.erulNumber && (
              <span className="font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                ЕРУЛ: {record.erulNumber}
              </span>
            )}
            {record.conclusionNumber && (
              <span className="font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                Закл. №: {record.conclusionNumber}
              </span>
            )}
            <span className="text-slate-500 ml-auto">
              Срок до: <strong>{formatZepbDate(record.termUntil)}</strong>
            </span>
          </div>
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {record.zepbName || record.expertiseObject || '—'}
          </div>
          <div className="text-slate-500 flex flex-wrap items-center gap-3">
            <span>Заявитель: <strong>{record.applicant || '—'}</strong></span>
            {(record.applicantInnOrg || record.applicantInnIp) && (
              <span className="font-mono">
                ИНН: {record.applicantInnOrg || record.applicantInnIp}
              </span>
            )}
          </div>
        </div>

        {/* Search & list */}
        <div className="p-5 flex-1 overflow-y-auto space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск экспертизы по номеру заключения, названию, организации, ИНН..."
              className="w-full pl-8 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
          </div>

          {sortedExpertises.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 border border-slate-200 dark:border-slate-800 rounded-xl">
              Экспертизы ПБ не найдены
            </div>
          ) : (
            <div className="space-y-2">
              {sortedExpertises.map(({ exp, org, matchesInn, matchesConclusion, matchesReg }) => {
                const isSelected = currentSelectionId === exp.id;
                return (
                  <button
                    key={exp.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setSelectedExpId(exp.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                            <Award className="w-3 h-3 text-blue-600" />
                            {exp.conclusionNumber || 'б/н'}
                          </span>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                            {exp.type}
                          </span>
                          {(matchesReg || matchesConclusion || matchesInn) && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                              {matchesReg
                                ? 'Совпадает рег. номер'
                                : matchesConclusion
                                ? 'Совпадает № заключения'
                                : 'Совпадает ИНН заявителя'}
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {exp.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3" />
                            {org?.name || exp.applicantName || '—'}
                            {org?.inn ? ` (ИНН: ${org.inn})` : ''}
                          </span>
                          <span>•</span>
                          <span>Рег. РТН: {exp.regNumber || 'не присвоен'}</span>
                          <span>•</span>
                          <span>Эксперт: {exp.expertName}</span>
                        </div>
                      </div>

                      <div
                        className={`w-4 h-4 rounded-full border shrink-0 mt-1 flex items-center justify-center ${
                          isSelected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2">
          <div>
            {record.linkedExpertiseId && canEdit && (
              <button
                type="button"
                onClick={handleUnlink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Снять привязку</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer"
            >
              Отмена
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={!currentSelectionId}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg shadow-xs cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Привязать к экспертизе</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
