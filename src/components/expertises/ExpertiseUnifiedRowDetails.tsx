import React from 'react';
import { Building2, ExternalLink, Trash2, Unlink } from 'lucide-react';
import type { ExpertiseUnifiedRow } from '../../lib/expertise-unified';
import { getExpertiseTypeLabel } from '../../lib/expertise-draft';
import { formatZepbDate, isZepbUnlimitedDate } from '../../lib/zepb-import';
import { ZepbRecordFieldsGrid } from './ZepbRecordFieldsGrid';

interface ExpertiseUnifiedRowDetailsProps {
  row: ExpertiseUnifiedRow;
  canEdit: boolean;
  onUnlinkRecord: (recordId: string) => void;
  onDeleteRecord: (recordId: string) => void;
  onOpenOrganization: (organizationId: string) => void;
}

const Field: React.FC<{ label: string; value: string; mono?: boolean }> = ({
  label,
  value,
  mono,
}) => (
  <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
    <div className="text-[10px] text-slate-400 font-semibold">{label}</div>
    <div
      className={`mt-1 text-slate-800 dark:text-slate-100 break-words ${
        mono ? 'font-mono font-semibold' : ''
      }`}
    >
      {value || '—'}
    </div>
  </div>
);

const formatTerm = (value: string): string =>
  isZepbUnlimitedDate(value) ? 'Бессрочно' : formatZepbDate(value);

export const ExpertiseUnifiedRowDetails: React.FC<ExpertiseUnifiedRowDetailsProps> = ({
  row,
  canEdit,
  onUnlinkRecord,
  onDeleteRecord,
  onOpenOrganization,
}) => {
  const expertise = row.expertise;

  return (
    <div className="space-y-4">
      {expertise && (
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            Экспертиза CRM
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <Field label="Наименование" value={expertise.name} />
            <Field label="Тип" value={getExpertiseTypeLabel(expertise.type)} />
            <Field label="Статус" value={row.status.label} />
            <Field label="Эксперт" value={expertise.expertName} />
            <Field label="Дата заключения" value={formatZepbDate(expertise.date)} />
            <Field label="Срок" value={`${expertise.term} л.`} />
            <Field label="Действует до" value={formatZepbDate(expertise.endDate)} />
            <Field label="№ заключения" value={expertise.conclusionNumber || ''} mono />
            <Field label="Рег. №" value={expertise.regNumber || ''} mono />
            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[10px] text-slate-400 font-semibold">Организация</div>
              <div className="mt-1">
                {row.organization ? (
                  <button
                    type="button"
                    onClick={() => onOpenOrganization(row.organization!.id)}
                    className="inline-flex items-center gap-1 text-blue-600 hover:underline font-medium text-left cursor-pointer"
                  >
                    <Building2 className="w-3 h-3 shrink-0" />
                    <span className="break-words">{row.organization.name}</span>
                    <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-60" />
                  </button>
                ) : (
                  <span className="text-slate-500">—</span>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {row.registryRecords.length > 0 && (
        <section>
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            Записи реестра ЗЭПБ ({row.registryRecords.length})
          </div>
          <div className="space-y-2">
            {row.registryRecords.map((record) => (
              <div
                key={record.id}
                className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
                      {record.regNumber || '—'}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                      {record.exclusionDate
                        ? record.registryStatus || 'Исключено'
                        : record.registryStatus || 'В реестре'}
                    </span>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      {record.linkedExpertiseId && (
                        <button
                          type="button"
                          onClick={() => onUnlinkRecord(record.id)}
                          className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px]"
                          title="Отвязать запись от экспертизы"
                        >
                          <Unlink className="w-3 h-3 relative z-10" />
                          <span className="relative z-10">Отвязать</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(record.id)}
                        className="pearl-btn pearl-btn-secondary h-7 px-2 rounded-md text-[11px] text-rose-600"
                        title="Удалить запись из реестра"
                      >
                        <Trash2 className="w-3 h-3 relative z-10" />
                        <span className="relative z-10">Удалить</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-[11px]">
                  <Field label="Дата регистрации" value={formatZepbDate(record.regDate)} />
                  <Field label="№ заключения" value={record.conclusionNumber} mono />
                  <Field label="Дата подписания" value={formatZepbDate(record.signingDate)} />
                  <Field label="Срок до" value={formatTerm(record.termUntil)} />
                  <Field label="Номер ЕРУЛ" value={record.erulNumber} mono />
                  <Field label="Временный №" value={record.tempNumber || ''} mono />
                  <Field label="Дата исключения" value={formatZepbDate(record.exclusionDate)} />
                  <Field label="ИНН заявителя" value={record.applicantInnOrg || record.applicantInnIp} mono />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {row.source === 'imported' && row.primaryRegistryRecord && (
        <section>
          <ZepbRecordFieldsGrid record={row.primaryRegistryRecord} />
        </section>
      )}
    </div>
  );
};

export default ExpertiseUnifiedRowDetails;
