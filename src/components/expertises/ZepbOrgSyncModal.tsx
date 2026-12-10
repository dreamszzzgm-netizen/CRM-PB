import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { OrgType, ZepbRegistryRecord } from '../../types';
import {
  buildZepbOrganizationDrafts,
  evaluateZepbOrganizationDrafts,
  normalizeInnInput,
  type EvaluatedZepbOrgDraft,
  type ZepbOrgDraft,
} from '../../lib/zepb-org-sync';
import { PearlButton } from '@/components/ui/pearl-button';

interface ZepbOrgSyncModalProps {
  isOpen: boolean;
  records: ZepbRegistryRecord[];
  onClose: () => void;
  onOpenOrganization?: (organizationId: string) => void;
  zIndexClass?: string;
}

const STATUS_BADGE: Record<
  EvaluatedZepbOrgDraft['status'],
  { label: string; cls: string }
> = {
  ready: {
    label: 'К добавлению',
    cls: 'bg-emerald-50 text-[#0E7354] border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
  },
  exists: {
    label: 'Уже в базе',
    cls: 'bg-slate-100 text-[#345064] border-[#DFE6ED] dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  needs_inn: {
    label: 'Требуется ИНН',
    cls: 'bg-amber-50 text-[#965510] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  },
  invalid_inn: {
    label: 'Неверный ИНН',
    cls: 'bg-rose-50 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
  },
  missing_name: {
    label: 'Нет названия',
    cls: 'bg-rose-50 text-[#BA2138] border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
  },
  duplicate_in_selection: {
    label: 'Дубликат в списке',
    cls: 'bg-amber-50 text-[#965510] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  },
};

export const ZepbOrgSyncModal: React.FC<ZepbOrgSyncModalProps> = ({
  isOpen,
  records,
  onClose,
  onOpenOrganization,
  zIndexClass = 'z-[75]',
}) => {
  const { organizations, createOrganizationsFromZepb, currentUser } = useApp();
  const { containerRef } = useDialogA11y<HTMLDivElement>({ isOpen, onClose });

  const [drafts, setDrafts] = useState<ZepbOrgDraft[]>([]);
  const canEdit = currentUser.role !== 'viewer';

  const recordIdsKey = useMemo(
    () => records.map((r) => r.id).join('|'),
    [records]
  );

  useEffect(() => {
    if (!isOpen) return;
    setDrafts(buildZepbOrganizationDrafts(records, organizations));
    // Инициализируем черновики на открытие окна / смену выбранных записей
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, recordIdsKey]);

  const evaluated = useMemo(
    () => evaluateZepbOrganizationDrafts(drafts, organizations),
    [drafts, organizations]
  );

  if (!isOpen) return null;

  const readyToCreate = evaluated.filter(
    (item) => item.selected && item.status === 'ready'
  );
  const existsCount = evaluated.filter((item) => item.status === 'exists').length;
  const attentionCount = evaluated.filter(
    (item) =>
      item.status === 'needs_inn' ||
      item.status === 'invalid_inn' ||
      item.status === 'missing_name' ||
      item.status === 'duplicate_in_selection'
  ).length;

  const updateDraft = (
    candidateKey: string,
    patch: Partial<Pick<ZepbOrgDraft, 'name' | 'inn' | 'orgType' | 'selected'>>,
    autoSelectOnValid = false
  ) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.candidateKey !== candidateKey) return item;
        const next: ZepbOrgDraft = { ...item, ...patch };
        if (autoSelectOnValid && patch.selected === undefined) {
          const expectedLen = next.orgType === 'individual_entrepreneur' ? 12 : 10;
          const normInn = normalizeInnInput(next.inn);
          if (
            next.name.trim() &&
            new RegExp(`^\\d{${expectedLen}}$`).test(normInn)
          ) {
            next.selected = true;
          }
        }
        return next;
      })
    );
  };

  const handleConfirm = () => {
    if (!canEdit || readyToCreate.length === 0) return;
    createOrganizationsFromZepb(
      readyToCreate.map((item) => ({
        name: item.name,
        inn: item.inn,
        orgType: item.orgType,
      }))
    );
    onClose();
  };

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in`}
      onClick={onClose}
    >
      <div
        ref={containerRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Заполнение базы организаций из импортированных ЗЭПБ"
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 focus:outline-none"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/60 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#E8EFF3] dark:bg-sky-950/70 text-[#0358A1] dark:text-sky-400 shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#15324B] dark:text-slate-100">
                Заполнение базы организаций из реестра ЗЭПБ
              </h3>
              <p className="text-xs text-[#345064] dark:text-slate-400">
                Проверьте наименование, тип и ИНН перед добавлением карточек организаций (ОПО не создаются)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="px-6 py-3 border-b border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center gap-2 text-xs shrink-0">
          <span className="px-2.5 py-1 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-200 font-medium tabular-nums border border-[#DFE6ED] dark:border-slate-700">
            Уникальных заявителей: <strong>{evaluated.length}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-[#0E7354] dark:text-emerald-300 font-medium tabular-nums border border-emerald-200 dark:border-emerald-800/70">
            Будет добавлено: <strong>{readyToCreate.length}</strong>
          </span>
          {existsCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#345064] dark:text-slate-300 font-medium tabular-nums border border-[#DFE6ED] dark:border-slate-700">
              Уже в базе: <strong>{existsCount}</strong>
            </span>
          )}
          {attentionCount > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-[#965510] dark:text-amber-300 font-medium tabular-nums border border-amber-200 dark:border-amber-800/70">
              Требуют проверки ИНН: <strong>{attentionCount}</strong>
            </span>
          )}
        </div>

        {/* Candidates list */}
        <div className="p-5 flex-1 overflow-y-auto space-y-3 bg-[#F5F7FA]/40 dark:bg-slate-950/30">
          {!canEdit && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                В роли Наблюдатель (viewer) добавление организаций недоступно.
              </span>
            </div>
          )}

          {evaluated.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#345064] dark:text-slate-400 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl">
              Не выбрано ни одной импортированной записи ЗЭПБ.
            </div>
          ) : (
            evaluated.map((item) => {
              const badge = STATUS_BADGE[item.status];
              const isExisting = item.status === 'exists';
              const canToggle = canEdit && !isExisting && item.status !== 'missing_name';
              const regPreview = item.sourceRecords
                .slice(0, 3)
                .map((r) => r.regNumber || r.conclusionNumber || 'б/н')
                .join(', ');
              const extraCount = item.sourceRecords.length - 3;

              return (
                <div
                  key={item.candidateKey}
                  className={`rounded-xl border p-4 transition-colors space-y-3 ${
                    item.selected && item.status === 'ready'
                      ? 'bg-white dark:bg-slate-900 border-[#0358A1]/45 dark:border-sky-700/70 shadow-xs'
                      : isExisting
                      ? 'bg-slate-50/80 dark:bg-slate-900/50 border-[#DFE6ED] dark:border-slate-800 opacity-90'
                      : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-800'
                  }`}
                >
                  {/* Row header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={item.selected}
                        disabled={!canToggle}
                        onChange={(e) =>
                          updateDraft(item.candidateKey, {
                            selected: e.target.checked,
                          })
                        }
                        aria-label={`Выбрать организацию «${item.name || 'без названия'}»`}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-[#0358A1] focus:ring-[#0358A1] disabled:opacity-40 cursor-pointer"
                      />
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border font-semibold ${badge.cls}`}
                      >
                        {item.status === 'ready' ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : item.status === 'exists' ? (
                          <Building2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        )}
                        <span>{badge.label}</span>
                      </span>
                      <span className="text-[11px] text-[#345064] dark:text-slate-400 truncate">
                        Записей ЗЭПБ: {item.sourceRecords.length} ({regPreview}
                        {extraCount > 0 ? ` + ещё ${extraCount}` : ''})
                      </span>
                    </label>

                    {item.existingOrg && onOpenOrganization && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenOrganization(item.existingOrg!.id);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        <span>Открыть в базе: {item.existingOrg.name}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </button>
                    )}
                  </div>

                  {/* Editable fields for verification */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                        Наименование организации / ИП
                      </label>
                      <input
                        type="text"
                        value={item.name}
                        disabled={!canEdit || isExisting}
                        onChange={(e) =>
                          updateDraft(
                            item.candidateKey,
                            { name: e.target.value },
                            true
                          )
                        }
                        placeholder="Полное наименование заявителя"
                        className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-xs text-[#15324B] dark:text-slate-100 disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1]"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                        Тип контрагента
                      </label>
                      <select
                        value={item.orgType}
                        disabled={!canEdit || isExisting}
                        onChange={(e) =>
                          updateDraft(
                            item.candidateKey,
                            { orgType: e.target.value as OrgType },
                            true
                          )
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-xs text-[#15324B] dark:text-slate-100 disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 focus:border-[#0358A1] cursor-pointer"
                      >
                        <option value="legal_entity">ЮЛ (10 цифр)</option>
                        <option value="individual_entrepreneur">ИП (12 цифр)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                        ИНН (ведущие нули сохраняются)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={item.inn}
                        disabled={!canEdit || isExisting}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 12);
                          const nextType: OrgType =
                            raw.length === 12
                              ? 'individual_entrepreneur'
                              : raw.length === 10
                              ? 'legal_entity'
                              : item.orgType;
                          updateDraft(
                            item.candidateKey,
                            { inn: raw, orgType: nextType },
                            true
                          );
                        }}
                        placeholder={
                          item.orgType === 'individual_entrepreneur'
                            ? '12 цифр'
                            : '10 цифр'
                        }
                        className={`w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 border text-xs font-mono tabular-nums text-[#15324B] dark:text-slate-100 disabled:opacity-65 focus:outline-none focus:ring-2 focus:ring-[#0358A1]/30 ${
                          item.status === 'invalid_inn' || item.status === 'needs_inn'
                            ? 'border-amber-400 dark:border-amber-600'
                            : 'border-[#DFE6ED] dark:border-slate-700'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Validation / Match Hint */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span
                      className={
                        item.status === 'ready'
                          ? 'text-[#0E7354] dark:text-emerald-400'
                          : item.status === 'exists'
                          ? 'text-[#345064] dark:text-slate-400'
                          : item.status === 'invalid_inn' || item.status === 'missing_name'
                          ? 'text-[#BA2138] dark:text-rose-400'
                          : 'text-[#965510] dark:text-amber-300'
                      }
                    >
                      {item.statusMessage}
                    </span>

                    {!isExisting && item.nameMatchedOrg && (
                      <span className="text-[#345064] dark:text-slate-300 inline-flex items-center gap-1.5">
                        <span>
                          В базе есть по названию: «{item.nameMatchedOrg.name}» (ИНН:{' '}
                          <span className="font-mono">{item.nameMatchedOrg.inn || 'нет'}</span>)
                        </span>
                        {item.nameMatchedOrg.inn && canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft(item.candidateKey, {
                                inn: item.nameMatchedOrg!.inn,
                                orgType:
                                  item.nameMatchedOrg!.orgType === 'individual_entrepreneur'
                                    ? 'individual_entrepreneur'
                                    : 'legal_entity',
                              })
                            }
                            className="text-[#0358A1] dark:text-sky-400 hover:underline font-medium cursor-pointer"
                          >
                            Сверить ИНН
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#345064] dark:text-slate-400">
            Новые организации будут созданы в базе без автоматического создания ОПО.
          </div>
          <div className="flex items-center gap-2">
            <PearlButton variant="secondary" size="sm" onClick={onClose}>
              Отмена
            </PearlButton>
            {canEdit && (
              <PearlButton
                variant="primary"
                size="sm"
                disabled={readyToCreate.length === 0}
                onClick={handleConfirm}
                icon={<UserPlus className="w-3.5 h-3.5" />}
              >
                Добавить в базу ({readyToCreate.length})
              </PearlButton>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
