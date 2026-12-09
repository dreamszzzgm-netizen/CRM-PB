import React, { useMemo, useState } from 'react';
import {
  AuditLog,
  CalendarEventItem,
  DocumentItem,
  Expertise,
  HazardObject,
  ORG_CONTACT_TYPE_LABELS,
  OrgContact,
  OrgContactType,
  Organization,
  Task,
} from '../../types';
import {
  buildOrgCalendarEntries,
  buildOrgContracts,
  buildOrgHistoryTimeline,
} from '../../lib/org-hub';
import { PearlButton } from '../ui/pearl-button';
import {
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Plus,
  ExternalLink,
  FileSignature,
  FileText,
  Download,
  History,
  Phone,
  Mail,
  Edit2,
  Trash2,
  Users,
  CheckSquare,
  ShieldCheck,
} from 'lucide-react';

interface OrgContactsTabProps {
  org: Organization;
  orgContactsList: OrgContact[];
  canEditContacts: boolean;
  onSaveContact: (input: {
    id?: string;
    organizationId: string;
    fullName: string;
    position?: string;
    phone?: string;
    email?: string;
    contactType: OrgContactType;
    isPrimary: boolean;
  }) => void;
  onDeleteContact: (id: string) => void;
  onComposeEmail?: () => void;
}

export const OrgContactsTab: React.FC<OrgContactsTabProps> = ({
  org,
  orgContactsList,
  canEditContacts,
  onSaveContact,
  onDeleteContact,
  onComposeEmail,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [position, setPosition] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [contactType, setContactType] = useState<OrgContactType>('other');
  const [isPrimary, setIsPrimary] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setFullName('');
    setPosition('');
    setPhone('');
    setEmail('');
    setContactType('other');
    setIsPrimary(false);
  };

  const handleStartEdit = (contact: OrgContact) => {
    setEditingId(contact.id);
    setFullName(contact.fullName);
    setPosition(contact.position || '');
    setPhone(contact.phone || '');
    setEmail(contact.email || '');
    setContactType(contact.contactType);
    setIsPrimary(contact.isPrimary);
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    onSaveContact({
      id: editingId || undefined,
      organizationId: org.id,
      fullName: fullName.trim(),
      position: position.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      contactType,
      isPrimary,
    });
    setIsFormOpen(false);
    resetForm();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
            Контакты организации ({orgContactsList.length})
          </h3>
          <p className="text-xs text-slate-500">
            Официальные реквизиты связи и список ответственных лиц по промышленной безопасности
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onComposeEmail && (
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={onComposeEmail}
              icon={<Mail className="w-3.5 h-3.5 text-[#0358A1]" />}
            >
              Написать письмо
            </PearlButton>
          )}
          {canEditContacts && !isFormOpen && (
            <PearlButton
              variant="primary"
              size="xs"
              onClick={() => {
                resetForm();
                setIsFormOpen(true);
              }}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Добавить контакт
            </PearlButton>
          )}
        </div>
      </div>

      {/* Main organization phone/email card */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Основной телефон
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {org.phone ? (
              <a href={`tel:${org.phone}`} className="text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                <span>{org.phone}</span>
              </a>
            ) : (
              <span className="text-slate-400 font-normal">Не указан</span>
            )}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Общий e-mail
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {org.email ? (
              <a
                href={`mailto:${org.email}`}
                className="text-[#0358A1] dark:text-sky-400 hover:underline inline-flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{org.email}</span>
              </a>
            ) : (
              <span className="text-slate-400 font-normal">Не указан</span>
            )}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Основное контактное лицо (карточка)
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {org.contactPerson || <span className="text-slate-400 font-normal">Не указано</span>}
          </div>
        </div>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 bg-white dark:bg-slate-900 border border-[#0358A1]/40 dark:border-blue-800 rounded-xl space-y-3 shadow-sm"
        >
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            {editingId ? 'Редактирование контакта' : 'Новое контактное лицо'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                ФИО *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Иванов Иван Иванович"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Категория контакта
              </label>
              <select
                value={contactType}
                onChange={(e) => setContactType(e.target.value as OrgContactType)}
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              >
                {Object.entries(ORG_CONTACT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Должность
              </label>
              <input
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="Главный инженер / Специалист ПБ"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Телефон
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 (999) 000-00-00"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@company.ru"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPrimary}
                  onChange={(e) => setIsPrimary(e.target.checked)}
                  className="w-4 h-4 rounded border-[#DFE6ED] text-[#0358A1] focus:ring-[#0358A1]"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Основной контакт
                </span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={() => {
                setIsFormOpen(false);
                resetForm();
              }}
            >
              Отмена
            </PearlButton>
            <PearlButton type="submit" variant="primary" size="xs">
              Сохранить контакт
            </PearlButton>
          </div>
        </form>
      )}

      {orgContactsList.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl text-slate-400 text-sm">
          <Users className="w-7 h-7 mx-auto mb-2 opacity-40" />
          Дополнительные контактные лица не добавлены
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {orgContactsList.map((contact) => (
            <div
              key={contact.id}
              className="p-3.5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl flex items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {contact.fullName}
                  </span>
                  <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-300 font-medium">
                    {ORG_CONTACT_TYPE_LABELS[contact.contactType]}
                  </span>
                  {contact.isPrimary && (
                    <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold">
                      Основной
                    </span>
                  )}
                </div>
                {contact.position && (
                  <div className="text-xs text-slate-500">{contact.position}</div>
                )}
                <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-3 flex-wrap pt-0.5">
                  {contact.phone && (
                    <a
                      href={`tel:${contact.phone}`}
                      className="inline-flex items-center gap-1 hover:text-[#0358A1] tabular-nums"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{contact.phone}</span>
                    </a>
                  )}
                  {contact.email && (
                    <a
                      href={`mailto:${contact.email}`}
                      className="inline-flex items-center gap-1 hover:text-[#0358A1]"
                    >
                      <Mail className="w-3 h-3" />
                      <span>{contact.email}</span>
                    </a>
                  )}
                </div>
              </div>
              {canEditContacts && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleStartEdit(contact)}
                    className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-[#0358A1]"
                    title="Редактировать"
                  >
                    <Edit2 className="w-3.5 h-3.5 relative z-10" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteContact(contact.id)}
                    className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                    title="Удалить контакт"
                  >
                    <Trash2 className="w-3.5 h-3.5 relative z-10" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface OrgCalendarTabProps {
  org: Organization;
  calendarEvents: CalendarEventItem[];
  tasks: Task[];
  documents: DocumentItem[];
  expertises: Expertise[];
  isReadOnly: boolean;
  onCreateCalendarEvent: (ev: {
    title: string;
    date: string;
    time?: string;
    description?: string;
    organizationId: string;
  }) => void;
  onOpenCalendarSection: () => void;
  onOpenTask: (taskId: string) => void;
}

export const OrgCalendarTab: React.FC<OrgCalendarTabProps> = ({
  org,
  calendarEvents,
  tasks,
  documents,
  expertises,
  isReadOnly,
  onCreateCalendarEvent,
  onOpenCalendarSection,
  onOpenTask,
}) => {
  const [isAddingEvent, setIsAddingEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().split('T')[0]);
  const [eventTime, setEventTime] = useState('');
  const [eventDescription, setEventDescription] = useState('');

  const entries = useMemo(
    () =>
      buildOrgCalendarEntries({
        orgId: org.id,
        calendarEvents,
        tasks,
        documents,
        expertises,
      }),
    [org.id, calendarEvents, tasks, documents, expertises]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim() || !eventDate) return;
    onCreateCalendarEvent({
      title: eventTitle.trim(),
      date: eventDate,
      time: eventTime.trim() || undefined,
      description: eventDescription.trim() || undefined,
      organizationId: org.id,
    });
    setIsAddingEvent(false);
    setEventTitle('');
    setEventTime('');
    setEventDescription('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
            Календарь и контрольные сроки ({entries.length})
          </h3>
          <p className="text-xs text-slate-500">
            Выезды, события, дедлайны задач и сроки действия документов и ЭПБ по «{org.name}»
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PearlButton
            variant="secondary"
            size="xs"
            onClick={onOpenCalendarSection}
            icon={<ExternalLink className="w-3.5 h-3.5" />}
          >
            Общий календарь
          </PearlButton>
          {!isReadOnly && !org.archived && !isAddingEvent && (
            <PearlButton
              variant="primary"
              size="xs"
              onClick={() => setIsAddingEvent(true)}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Добавить событие
            </PearlButton>
          )}
        </div>
      </div>

      {isAddingEvent && (
        <form
          onSubmit={handleCreate}
          className="p-4 bg-white dark:bg-slate-900 border border-[#0358A1]/40 dark:border-blue-800 rounded-xl space-y-3 shadow-sm"
        >
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            Новое событие календаря для организации
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Название события *
              </label>
              <input
                type="text"
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Выезд на ОПО / Совещание с заказчиком"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Дата *
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Время
                </label>
                <input
                  type="time"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Комментарий
            </label>
            <input
              type="text"
              value={eventDescription}
              onChange={(e) => setEventDescription(e.target.value)}
              placeholder="Адрес площадки, повестка или контактное лицо"
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0358A1]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <PearlButton variant="secondary" size="xs" onClick={() => setIsAddingEvent(false)}>
              Отмена
            </PearlButton>
            <PearlButton type="submit" variant="primary" size="xs">
              Сохранить событие
            </PearlButton>
          </div>
        </form>
      )}

      {entries.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl text-slate-400 text-sm">
          <Calendar className="w-7 h-7 mx-auto mb-2 opacity-40" />
          Запланированных событий и контрольных сроков по организации пока нет
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((item) => {
            const badgeStyle =
              item.urgency === 'overdue'
                ? 'border border-rose-200 bg-rose-50/90 text-[#BA2138] dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300'
                : item.urgency === 'soon'
                ? 'border border-amber-200 bg-amber-50/90 text-[#965510] dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300'
                : item.urgency === 'done'
                ? 'border border-emerald-200 bg-emerald-50/90 text-[#0E7354] dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300'
                : item.urgency === 'past'
                ? 'border border-[#DFE6ED] bg-[#F5F7FA] text-[#345064] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                : 'border border-[#0358A1]/25 bg-[#E8EFF3] text-[#0358A1] dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-sky-300';

            const sourceIcon =
              item.source === 'task' ? (
                <CheckSquare className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />
              ) : item.source === 'document' ? (
                <FileText className="w-4 h-4 text-[#965510] dark:text-amber-400" />
              ) : item.source === 'expertise' ? (
                <ShieldCheck className="w-4 h-4 text-[#0E7354] dark:text-emerald-400" />
              ) : (
                <Calendar className="w-4 h-4 text-[#0358A1] dark:text-sky-400" />
              );

            return (
              <div
                key={item.id}
                onClick={item.source === 'task' ? () => onOpenTask(item.sourceId) : undefined}
                className={`p-3.5 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl flex items-center justify-between gap-3 ${
                  item.source === 'task'
                    ? 'hover:border-[#0358A1]/50 cursor-pointer'
                    : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#F5F7FA] dark:bg-slate-800 shrink-0 mt-0.5">
                    {sourceIcon}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2.5 flex-wrap mt-0.5">
                      <span className="font-medium tabular-nums text-slate-700 dark:text-slate-300">
                        {new Date(item.date).toLocaleDateString('ru-RU')}
                        {item.time ? ` в ${item.time}` : ''}
                      </span>
                      {item.subtitle && (
                        <>
                          <span>•</span>
                          <span className="truncate max-w-[320px]">{item.subtitle}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${badgeStyle}`}
                >
                  {item.urgency === 'overdue' && <AlertTriangle className="w-3 h-3" />}
                  {item.urgency === 'soon' && <Clock className="w-3 h-3" />}
                  {item.urgency === 'done' && <CheckCircle2 className="w-3 h-3" />}
                  <span>{item.statusLabel}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface OrgContractsTabProps {
  org: Organization;
  tasks: Task[];
  documents: DocumentItem[];
  isReadOnly: boolean;
  onOpenTask: (taskId: string) => void;
  onCreateContractTask: () => void;
  onAddContractDoc: () => void;
}

export const OrgContractsTab: React.FC<OrgContractsTabProps> = ({
  org,
  tasks,
  documents,
  isReadOnly,
  onOpenTask,
  onCreateContractTask,
  onAddContractDoc,
}) => {
  const contracts = useMemo(
    () => buildOrgContracts({ orgId: org.id, tasks, documents }),
    [org.id, tasks, documents]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
            Договоры организации ({contracts.length})
          </h3>
          <p className="text-xs text-slate-500">
            Договоры на ЭПБ, сопровождение ПАСФ и договорные задачи по «{org.name}»
          </p>
        </div>
        {!isReadOnly && !org.archived && (
          <div className="flex items-center gap-2">
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={onAddContractDoc}
              icon={<FileText className="w-3.5 h-3.5" />}
            >
              Прикрепить договор
            </PearlButton>
            <PearlButton
              variant="primary"
              size="xs"
              onClick={onCreateContractTask}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Задача по договору
            </PearlButton>
          </div>
        )}
      </div>

      {contracts.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl text-slate-400 text-sm">
          <FileSignature className="w-7 h-7 mx-auto mb-2 opacity-40" />
          Договоры по данной организации пока не зарегистрированы
        </div>
      ) : (
        <div className="space-y-2.5">
          {contracts.map((item) => (
            <div
              key={item.id}
              className="p-4 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl flex items-center justify-between gap-3"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-[#E8EFF3] dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 shrink-0 mt-0.5">
                  <FileSignature className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {item.title}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        item.isOverdue
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      }`}
                    >
                      {item.statusLabel}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex items-center gap-2.5 flex-wrap mt-1">
                    {item.subtitle && <span className="truncate max-w-[340px]">{item.subtitle}</span>}
                    {item.date && (
                      <span>
                        От: {new Date(item.date).toLocaleDateString('ru-RU')}
                      </span>
                    )}
                    {item.endDate && (
                      <span className="tabular-nums">
                        · Срок до: {new Date(item.endDate).toLocaleDateString('ru-RU')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {item.kind === 'task' && item.taskId && (
                  <PearlButton
                    variant="secondary"
                    size="xs"
                    onClick={() => onOpenTask(item.taskId!)}
                  >
                    Открыть →
                  </PearlButton>
                )}
                {item.kind === 'document' && item.fileDataUrl && (
                  <a
                    href={item.fileDataUrl}
                    download={item.fileName || 'contract'}
                    className="pearl-btn pearl-btn-secondary h-7 px-2.5 text-xs gap-1 rounded-lg inline-flex items-center"
                  >
                    <Download className="w-3.5 h-3.5 relative z-10" />
                    <span className="relative z-10">Скачать</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

interface OrgHistoryTabProps {
  org: Organization;
  auditLogs: AuditLog[];
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  documents: DocumentItem[];
  tasks: Task[];
  orgContacts: OrgContact[];
  calendarEvents: CalendarEventItem[];
}

const ENTITY_TYPE_LABELS: Record<string, string> = {
  organization: 'Организация',
  opo: 'ОПО',
  expertise: 'Экспертиза ПБ',
  document: 'Документ',
  task: 'Задача',
  org_contact: 'Контакт',
  calendar_event: 'Календарь',
  email: 'Почта',
};

export const OrgHistoryTab: React.FC<OrgHistoryTabProps> = ({
  org,
  auditLogs,
  hazardObjects,
  expertises,
  documents,
  tasks,
  orgContacts,
  calendarEvents,
}) => {
  const timeline = useMemo(
    () =>
      buildOrgHistoryTimeline({
        org,
        auditLogs,
        hazardObjects,
        expertises,
        documents,
        tasks,
        orgContacts,
        calendarEvents,
      }),
    [org, auditLogs, hazardObjects, expertises, documents, tasks, orgContacts, calendarEvents]
  );

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
          История работы с организацией ({timeline.length})
        </h3>
        <p className="text-xs text-slate-500">
          Хронология изменений реквизитов, ОПО, экспертиз ПБ, документов, задач и писем по «{org.name}»
        </p>
      </div>

      {timeline.length === 0 ? (
        <div className="p-8 text-center bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl text-slate-400 text-sm">
          <History className="w-7 h-7 mx-auto mb-2 opacity-40" />
          Записи об изменениях пока отсутствуют
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl divide-y divide-[#DFE6ED]/70 dark:divide-slate-800">
          {timeline.map((entry) => (
            <div key={entry.id} className="px-4 py-3 flex items-start justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300">
                    {ENTITY_TYPE_LABELS[entry.entityType] || entry.entityType}
                  </span>
                  <span className="text-xs text-slate-500">
                    {entry.username}
                  </span>
                </div>
                <div className="text-sm text-slate-900 dark:text-slate-100">
                  {entry.details}
                </div>
              </div>
              <div className="text-xs text-slate-400 tabular-nums shrink-0 whitespace-nowrap">
                {new Date(entry.createdAt).toLocaleString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
