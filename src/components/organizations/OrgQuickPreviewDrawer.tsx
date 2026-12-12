import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { OrgDetailSubTab } from '../../context/AppContext';
import {
  getOrgType,
  ORG_CONTACT_TYPE_LABELS,
  ORG_TYPE_SHORT_LABELS,
  type Organization,
} from '../../types';
import type { OrgMetaItem } from './OrganizationsView';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  AlertTriangle,
  Archive,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit2,
  ExternalLink,
  FileCheck2,
  FileText,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

interface OrgQuickPreviewDrawerProps {
  org: Organization | null;
  meta: OrgMetaItem | undefined;
  isReadOnly: boolean;
  canPrev: boolean;
  canNext: boolean;
  positionLabel?: string;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onOpenFullCard: (orgId: string, subTab?: OrgDetailSubTab) => void;
  onEditOrg: (org: Organization) => void;
  onComposeEmail: (orgId: string) => void;
}

export const OrgQuickPreviewDrawer: React.FC<OrgQuickPreviewDrawerProps> = ({
  org,
  meta,
  isReadOnly,
  canPrev,
  canNext,
  positionLabel,
  onPrev,
  onNext,
  onClose,
  onOpenFullCard,
  onEditOrg,
  onComposeEmail,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    setCopiedField(null);
  }, [org?.id]);

  useEffect(() => {
    if (!org) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Do not close preview drawer if a blocking modal dialog is currently open above it
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      event.preventDefault();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [org, onClose]);

  if (!org || typeof document === 'undefined') return null;

  const orgOpos = meta?.opos || [];
  const orgDocs = meta?.docs || [];
  const orgExps = meta?.exps || [];
  const orgContacts = meta?.contacts || [];
  const docEval = meta?.docEval || {
    status: 'ok' as const,
    expiredCount: 0,
    expiringCount: 0,
    expiredItems: [],
    expiringItems: [],
  };
  const orgType = getOrgType(org);
  const primaryContact = orgContacts.find((c) => c.isPrimary) || orgContacts[0];
  const displayPhone = primaryContact?.phone || org.phone;
  const displayEmail = primaryContact?.email || org.email;
  const addressText = org.legalAddress || org.actualAddress || org.address || org.homeAddress;

  const copyValue = (key: string, value?: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedField(key);
    window.setTimeout(() => {
      setCopiedField((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  return createPortal(
    <aside
      aria-label={`Быстрый просмотр: ${org.shortName || org.name}`}
      className="fixed inset-y-0 right-0 z-40 w-full max-w-md bg-white dark:bg-slate-900 border-l border-[#DFE6ED] dark:border-slate-800 shadow-2xl flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0358A1] dark:text-sky-400">
              Быстрый просмотр
            </span>
            <span className="text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300">
              {ORG_TYPE_SHORT_LABELS[orgType]}
            </span>
            {org.archived && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-[#965510] dark:text-amber-300">
                <Archive className="w-3 h-3" />
                Архив
              </span>
            )}
          </div>
          <h2 className="text-[15.5px] font-semibold text-[#15324B] dark:text-slate-100 leading-snug line-clamp-2">
            {org.name}
          </h2>
          {org.shortName && org.shortName !== org.name && (
            <p className="text-[12px] text-[#345064] dark:text-slate-400 truncate">
              {org.shortName}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <div className="inline-flex items-center rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800">
            <button
              type="button"
              disabled={!canPrev}
              onClick={onPrev}
              aria-label="Предыдущая организация"
              title="Предыдущая организация"
              className="h-8 w-8 inline-flex items-center justify-center text-[#345064] dark:text-slate-300 hover:bg-[#F5F7FA] dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-l-lg cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            {positionLabel && (
              <span className="px-1.5 text-[11px] font-medium tabular-nums text-[#345064] dark:text-slate-400 border-x border-[#DFE6ED] dark:border-slate-700">
                {positionLabel}
              </span>
            )}
            <button
              type="button"
              disabled={!canNext}
              onClick={onNext}
              aria-label="Следующая организация"
              title="Следующая организация"
              className="h-8 w-8 inline-flex items-center justify-center text-[#345064] dark:text-slate-300 hover:bg-[#F5F7FA] dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-r-lg cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть панель быстрого просмотра"
            title="Закрыть (Escape)"
            className="h-8 w-8 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#345064] dark:text-slate-300 hover:text-[#15324B] dark:hover:text-white hover:bg-[#F5F7FA] dark:hover:bg-slate-700 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Document & Expertise Status */}
        <div
          className={`rounded-lg border p-3 ${
            docEval.status === 'expired'
              ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/60'
              : docEval.status === 'expiring'
              ? 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900/60'
              : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            {docEval.status === 'expired' ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#BA2138] dark:text-rose-400">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Просрочено документов/ЭПБ: {docEval.expiredCount}</span>
              </span>
            ) : docEval.status === 'expiring' ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#965510] dark:text-amber-400">
                <Clock className="w-4 h-4 shrink-0" />
                <span>Истекает в ближайшие 60 дней: {docEval.expiringCount}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0E7354] dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Документы и ЭПБ в норме</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => onOpenFullCard(org.id, 'documents')}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer shrink-0"
            >
              Документы ({orgDocs.length})
            </button>
          </div>
          {(docEval.expiredItems.length > 0 || docEval.expiringItems.length > 0) && (
            <ul className="mt-2 space-y-1 text-[12px]">
              {docEval.expiredItems.slice(0, 2).map((item, idx) => (
                <li
                  key={`exp-${idx}`}
                  className="flex items-center justify-between gap-2 text-[#BA2138] dark:text-rose-300"
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 tabular-nums">
                    истёк {new Date(item.endDate).toLocaleDateString('ru-RU')}
                  </span>
                </li>
              ))}
              {docEval.expiringItems.slice(0, 2).map((item, idx) => (
                <li
                  key={`soon-${idx}`}
                  className="flex items-center justify-between gap-2 text-[#965510] dark:text-amber-300"
                >
                  <span className="truncate">{item.label}</span>
                  <span className="shrink-0 tabular-nums">
                    до {new Date(item.endDate).toLocaleDateString('ru-RU')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Requisites */}
        <section className="rounded-lg border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
            <Building2 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
            <span>Реквизиты</span>
          </div>

          <dl className="space-y-1.5 text-[13px]">
            {[
              { key: 'inn', label: 'ИНН', value: org.inn },
              { key: 'kpp', label: 'КПП', value: org.kpp },
              {
                key: 'ogrn',
                label: orgType === 'individual_entrepreneur' ? 'ОГРНИП' : 'ОГРН',
                value: orgType === 'individual_entrepreneur' ? org.ogrnip : org.ogrn,
              },
            ]
              .filter((row) => Boolean(row.value))
              .map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-2">
                  <dt className="text-[#345064] dark:text-slate-400">{row.label}</dt>
                  <dd className="flex items-center gap-1.5 tabular-nums font-medium text-[#15324B] dark:text-slate-100">
                    <span>{row.value}</span>
                    <button
                      type="button"
                      onClick={() => copyValue(row.key, row.value)}
                      aria-label={`Скопировать ${row.label}`}
                      title={`Скопировать ${row.label}`}
                      className="h-7 w-7 rounded hover:bg-[#F5F7FA] dark:hover:bg-slate-800 inline-flex items-center justify-center text-[#345064] dark:text-slate-400 cursor-pointer"
                    >
                      {copiedField === row.key ? (
                        <Check className="w-3.5 h-3.5 text-[#0E7354]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              ))}
          </dl>

          {addressText && (
            <div className="pt-2 border-t border-[#DFE6ED]/70 dark:border-slate-800 flex items-start gap-1.5 text-[12.5px] text-[#345064] dark:text-slate-400">
              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#345064]/80" />
              <span>{addressText}</span>
            </div>
          )}
        </section>

        {/* Contacts */}
        <section className="rounded-lg border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
              Основной контакт
            </span>
            <button
              type="button"
              onClick={() => onOpenFullCard(org.id, 'contacts')}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Все контакты ({orgContacts.length})
            </button>
          </div>

          <div className="space-y-1 text-[13px]">
            {(primaryContact?.fullName || org.contactPerson || org.director) && (
              <div className="font-medium text-[#15324B] dark:text-slate-100">
                {primaryContact?.fullName || org.contactPerson || org.director}
                {primaryContact && (
                  <span className="ml-1.5 text-[11.5px] font-normal text-[#345064] dark:text-slate-400">
                    ({primaryContact.position || ORG_CONTACT_TYPE_LABELS[primaryContact.contactType]})
                  </span>
                )}
              </div>
            )}
            {displayPhone && (
              <a
                href={`tel:${displayPhone}`}
                className="flex items-center gap-1.5 text-[12.5px] text-[#0358A1] dark:text-sky-400 hover:underline tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{displayPhone}</span>
              </a>
            )}
            {displayEmail && (
              <a
                href={`mailto:${displayEmail}`}
                className="flex items-center gap-1.5 text-[12.5px] text-[#0358A1] dark:text-sky-400 hover:underline truncate"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{displayEmail}</span>
              </a>
            )}
            {!primaryContact && !org.contactPerson && !org.director && !displayPhone && !displayEmail && (
              <p className="text-[12.5px] text-[#345064] dark:text-slate-400">
                Контактные данные не заполнены
              </p>
            )}
          </div>
        </section>

        {/* OPO & Expertises Summary */}
        <section className="rounded-lg border border-[#DFE6ED] dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
              <ShieldAlert className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
              <span>Объекты ОПО ({orgOpos.length})</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenFullCard(org.id, 'opos')}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Открыть ОПО
            </button>
          </div>

          {orgOpos.length === 0 ? (
            <p className="text-[12.5px] text-[#345064] dark:text-slate-400">
              Опасные производственные объекты не добавлены.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {orgOpos.slice(0, 4).map((opo) => (
                <li
                  key={opo.id}
                  className="flex items-center justify-between gap-2 text-[12.5px] py-1 border-b border-[#DFE6ED]/60 dark:border-slate-800 last:border-b-0"
                >
                  <span className="truncate text-[#15324B] dark:text-slate-200">{opo.name}</span>
                  <span className="shrink-0 text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-slate-300 tabular-nums">
                    {opo.hazardClass} кл.{opo.regNumber ? ` · ${opo.regNumber}` : ''}
                  </span>
                </li>
              ))}
              {orgOpos.length > 4 && (
                <li className="text-[11.5px] text-[#345064] dark:text-slate-400">
                  И ещё {orgOpos.length - 4} в полной карточке
                </li>
              )}
            </ul>
          )}

          <div className="pt-2 border-t border-[#DFE6ED]/70 dark:border-slate-800 flex items-center justify-between text-[12.5px]">
            <span className="inline-flex items-center gap-1.5 text-[#345064] dark:text-slate-300">
              <FileCheck2 className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-400" />
              <span>Экспертиз ПБ в CRM: {orgExps.length}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenFullCard(org.id, 'expertises')}
              className="text-[12px] font-medium text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
            >
              Перейти
            </button>
          </div>
        </section>
      </div>

      {/* Footer Actions */}
      <div className="p-3.5 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/80 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          {!isReadOnly && !org.archived && (
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={() => onEditOrg(org)}
              icon={<Edit2 className="w-3.5 h-3.5" />}
            >
              Редактировать
            </PearlButton>
          )}
          <PearlButton
            variant="secondary"
            size="xs"
            onClick={() => onComposeEmail(org.id)}
            icon={<Mail className="w-3.5 h-3.5" />}
          >
            Письмо
          </PearlButton>
        </div>

        <PearlButton
          variant="primary"
          size="xs"
          onClick={() => onOpenFullCard(org.id, 'overview')}
          icon={<ExternalLink className="w-3.5 h-3.5" />}
        >
          Полная карточка
        </PearlButton>
      </div>
    </aside>,
    document.body
  );
};
