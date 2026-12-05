import {
  AuditLog,
  CalendarEventItem,
  DocumentItem,
  Expertise,
  HazardObject,
  OrgContact,
  Organization,
  Task,
  UserRole,
} from '../types';

export const canExportEpbConclusion = (role: UserRole): boolean =>
  role !== 'viewer';

export interface OrgDeleteImpact {
  oposCount: number;
  expertisesCount: number;
  documentsCount: number;
  tasksCount: number;
  contactsCount: number;
  hasLinkedData: boolean;
  summaryText: string;
}

export function computeOrgDeleteImpact(params: {
  orgId: string;
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  documents: DocumentItem[];
  tasks: Task[];
  orgContacts: OrgContact[];
}): OrgDeleteImpact {
  const { orgId, hazardObjects, expertises, documents, tasks, orgContacts } = params;
  const oposCount = hazardObjects.filter((o) => o.organizationId === orgId).length;
  const expertisesCount = expertises.filter((e) => e.organizationId === orgId).length;
  const documentsCount = documents.filter((d) => d.organizationId === orgId).length;
  const tasksCount = tasks.filter((t) => t.organizationId === orgId).length;
  const contactsCount = orgContacts.filter(
    (c) => c.organizationId === orgId && !c.deletedAt
  ).length;

  const parts: string[] = [];
  if (oposCount > 0) parts.push(`ОПО: ${oposCount}`);
  if (expertisesCount > 0) parts.push(`Экспертизы ПБ: ${expertisesCount}`);
  if (documentsCount > 0) parts.push(`Документы: ${documentsCount}`);
  if (tasksCount > 0) parts.push(`Связанные задачи: ${tasksCount}`);
  if (contactsCount > 0) parts.push(`Контакты: ${contactsCount}`);

  const summaryText =
    parts.length > 0
      ? `Будут безвозвратно удалены сама карточка организации и связанные ОПО, документы и экспертизы (${parts.join(' · ')}). Если нужно сохранить историю и данные, используйте «Архивировать».`
      : 'Карточка организации не содержит связанных ОПО, документов и экспертиз. Если нужно сохранить запись в истории, используйте «Архивировать».';

  return {
    oposCount,
    expertisesCount,
    documentsCount,
    tasksCount,
    contactsCount,
    hasLinkedData: parts.length > 0,
    summaryText,
  };
}

export type OrgCalendarSource = 'event' | 'task' | 'document' | 'expertise';
export type OrgCalendarUrgency = 'overdue' | 'soon' | 'upcoming' | 'done' | 'past';

export interface OrgCalendarEntry {
  id: string;
  source: OrgCalendarSource;
  date: string;
  time?: string;
  title: string;
  subtitle?: string;
  statusLabel: string;
  urgency: OrgCalendarUrgency;
  sourceId: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDateOnlyKey(raw?: string): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().split('T')[0];
}

function classifyDateUrgency(
  dateKey: string,
  nowDateKey: string,
  isCompleted = false
): OrgCalendarUrgency {
  if (isCompleted) return 'done';
  if (dateKey < nowDateKey) return 'overdue';
  const diffDays = Math.round(
    (new Date(`${dateKey}T00:00:00Z`).getTime() -
      new Date(`${nowDateKey}T00:00:00Z`).getTime()) /
      DAY_MS
  );
  if (diffDays <= 30) return 'soon';
  return 'upcoming';
}

export function buildOrgCalendarEntries(params: {
  orgId: string;
  calendarEvents: CalendarEventItem[];
  tasks: Task[];
  documents: DocumentItem[];
  expertises: Expertise[];
  now?: Date;
}): OrgCalendarEntry[] {
  const { orgId, calendarEvents, tasks, documents, expertises, now = new Date() } = params;
  const nowKey = now.toISOString().split('T')[0];

  const orgTasks = tasks.filter((t) => t.organizationId === orgId);
  const orgTaskIds = new Set(orgTasks.map((t) => t.id));
  const entries: OrgCalendarEntry[] = [];

  for (const ev of calendarEvents) {
    if (ev.organizationId !== orgId && !(ev.taskId && orgTaskIds.has(ev.taskId))) {
      continue;
    }
    const dateKey = toDateOnlyKey(ev.date);
    if (!dateKey) continue;
    const isPast = dateKey < nowKey;
    entries.push({
      id: `cal-${ev.id}`,
      source: 'event',
      date: dateKey,
      time: ev.time || undefined,
      title: ev.title,
      subtitle: ev.description || undefined,
      statusLabel: isPast ? 'Прошло' : 'Событие календаря',
      urgency: isPast ? 'past' : classifyDateUrgency(dateKey, nowKey, false),
      sourceId: ev.id,
    });
  }

  for (const t of orgTasks) {
    const dateKey = toDateOnlyKey(t.deadline);
    if (!dateKey) continue;
    const isCompleted = t.status === 'done' || t.status === 'cancelled';
    const urgency = classifyDateUrgency(dateKey, nowKey, isCompleted);
    entries.push({
      id: `task-${t.id}`,
      source: 'task',
      date: dateKey,
      title: t.title,
      subtitle: t.expertiseNumber ? `№ ${t.expertiseNumber}` : undefined,
      statusLabel: isCompleted
        ? t.status === 'cancelled'
          ? 'Отменена'
          : 'Выполнена'
        : urgency === 'overdue'
        ? 'Просрочен дедлайн'
        : urgency === 'soon'
        ? 'Скоро дедлайн'
        : 'Срок по задаче',
      urgency,
      sourceId: t.id,
    });
  }

  for (const d of documents) {
    if (d.organizationId !== orgId) continue;
    const dateKey = toDateOnlyKey(d.endDate);
    if (!dateKey) continue;
    const urgency = classifyDateUrgency(dateKey, nowKey, false);
    entries.push({
      id: `doc-${d.id}`,
      source: 'document',
      date: dateKey,
      title: `Срок действия: ${d.docType}`,
      subtitle: d.fileName,
      statusLabel:
        urgency === 'overdue'
          ? 'Документ просрочен'
          : urgency === 'soon'
          ? 'Истекает в течение 30 дн.'
          : 'Плановое окончание срока',
      urgency,
      sourceId: d.id,
    });
  }

  for (const ex of expertises) {
    if (ex.organizationId !== orgId) continue;
    const dateKey = toDateOnlyKey(ex.endDate);
    if (!dateKey) continue;
    const urgency = classifyDateUrgency(dateKey, nowKey, false);
    entries.push({
      id: `exp-${ex.id}`,
      source: 'expertise',
      date: dateKey,
      title: `Срок заключения ЭПБ: ${ex.name}`,
      subtitle: ex.regNumber || ex.conclusionNumber || undefined,
      statusLabel:
        urgency === 'overdue'
          ? 'Срок ЭПБ истёк'
          : urgency === 'soon'
          ? 'Истекает срок ЭПБ'
          : 'Контрольный срок ЭПБ',
      urgency,
      sourceId: ex.id,
    });
  }

  // Sort active upcoming/overdue items ascending, past/done items afterwards descending
  return entries.sort((a, b) => {
    const aPastOrDone = a.urgency === 'past' || a.urgency === 'done';
    const bPastOrDone = b.urgency === 'past' || b.urgency === 'done';
    if (aPastOrDone !== bPastOrDone) return aPastOrDone ? 1 : -1;
    if (!aPastOrDone) {
      return a.date.localeCompare(b.date);
    }
    return b.date.localeCompare(a.date);
  });
}

export interface OrgContractItem {
  id: string;
  kind: 'task' | 'document';
  title: string;
  subtitle?: string;
  date?: string;
  endDate?: string;
  statusLabel: string;
  isOverdue?: boolean;
  taskId?: string;
  documentId?: string;
  fileDataUrl?: string;
  fileName?: string;
}

export function buildOrgContracts(params: {
  orgId: string;
  tasks: Task[];
  documents: DocumentItem[];
  now?: Date;
}): OrgContractItem[] {
  const { orgId, tasks, documents, now = new Date() } = params;
  const nowKey = now.toISOString().split('T')[0];
  const items: OrgContractItem[] = [];

  for (const t of tasks) {
    if (t.organizationId !== orgId) continue;
    if (t.taskType !== 'dogovor') continue;
    const deadlineKey = toDateOnlyKey(t.deadline);
    const isClosed = t.status === 'done' || t.status === 'cancelled';
    const isOverdue = Boolean(!isClosed && deadlineKey && deadlineKey < nowKey);
    items.push({
      id: `contract-task-${t.id}`,
      kind: 'task',
      title: t.title,
      subtitle: t.description || undefined,
      date: toDateOnlyKey(t.createdAt) || undefined,
      endDate: deadlineKey || undefined,
      statusLabel:
        t.status === 'done'
          ? 'Выполнен'
          : t.status === 'cancelled'
          ? 'Отменён'
          : isOverdue
          ? 'Просрочен'
          : 'В работе (задача-договор)',
      isOverdue,
      taskId: t.id,
    });
  }

  for (const d of documents) {
    if (d.organizationId !== orgId) continue;
    const lowerType = d.docType.toLowerCase();
    const lowerFile = d.fileName.toLowerCase();
    if (!lowerType.includes('договор') && !lowerFile.includes('договор')) continue;
    const endKey = toDateOnlyKey(d.endDate);
    const isOverdue = Boolean(endKey && endKey < nowKey);
    items.push({
      id: `contract-doc-${d.id}`,
      kind: 'document',
      title: d.docType,
      subtitle: d.fileName,
      date: toDateOnlyKey(d.date) || undefined,
      endDate: endKey || undefined,
      statusLabel: isOverdue ? 'Срок истёк' : 'Действующий документ',
      isOverdue,
      documentId: d.id,
      fileDataUrl: d.fileDataUrl,
      fileName: d.fileName,
    });
  }

  return items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}

export interface OrgHistoryEntry {
  id: string;
  createdAt: string;
  action: string;
  entityType: string;
  details: string;
  username: string;
  isMilestone?: boolean;
}

export function buildOrgHistoryTimeline(params: {
  org: Organization;
  auditLogs: AuditLog[];
  hazardObjects: HazardObject[];
  expertises: Expertise[];
  documents: DocumentItem[];
  tasks: Task[];
  orgContacts: OrgContact[];
  calendarEvents: CalendarEventItem[];
}): OrgHistoryEntry[] {
  const {
    org,
    auditLogs,
    hazardObjects,
    expertises,
    documents,
    tasks,
    orgContacts,
    calendarEvents,
  } = params;

  const relatedIds = new Set<string>([org.id]);
  for (const o of hazardObjects) {
    if (o.organizationId === org.id) relatedIds.add(o.id);
  }
  for (const e of expertises) {
    if (e.organizationId === org.id) relatedIds.add(e.id);
  }
  for (const d of documents) {
    if (d.organizationId === org.id) relatedIds.add(d.id);
  }
  const orgTaskIds = new Set<string>();
  for (const t of tasks) {
    if (t.organizationId === org.id) {
      relatedIds.add(t.id);
      orgTaskIds.add(t.id);
    }
  }
  for (const c of orgContacts) {
    if (c.organizationId === org.id) relatedIds.add(c.id);
  }
  for (const ev of calendarEvents) {
    if (ev.organizationId === org.id || (ev.taskId && orgTaskIds.has(ev.taskId))) {
      relatedIds.add(ev.id);
    }
  }

  const normalizedOrgName = org.name.trim().toLowerCase();
  const entries: OrgHistoryEntry[] = auditLogs
    .filter(
      (log) =>
        relatedIds.has(log.entityId) ||
        (normalizedOrgName.length > 3 &&
          log.details.toLowerCase().includes(normalizedOrgName))
    )
    .map((log) => ({
      id: log.id,
      createdAt: log.createdAt,
      action: log.action,
      entityType: log.entityType,
      details: log.details,
      username: log.username || 'system',
    }));

  const createdTs = org.createdAt || org.addedDate;
  if (createdTs && !entries.some((e) => e.entityType === 'organization' && e.action === 'created')) {
    entries.push({
      id: `milestone-created-${org.id}`,
      createdAt: createdTs,
      action: 'created',
      entityType: 'organization',
      details: `Организация «${org.name}» добавлена в реестр CRM`,
      username: 'Система',
      isMilestone: true,
    });
  }

  return entries.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
