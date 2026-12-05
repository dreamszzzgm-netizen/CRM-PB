import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { CALENDAR_EVENT_TYPE_LABELS, CalendarEventItem, TaskType } from '../../types';
import { TASK_TYPE_LABELS } from '../../lib/checklist-templates';
import { getCalendarColorOption } from '../../lib/calendar-colors';
import { PearlButton } from '@/components/ui/pearl-button';
import { TearOffCalendar, type CalendarNotes } from '@/components/ui/tear-off-calendar';
import MagicCalendar, { type CalendarEffect, type CalendarMoment } from '@/components/ui/magic-calendar';
import { CalendarEventModal } from './CalendarEventModal';
import { TaskTypeColorsModal } from './TaskTypeColorsModal';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Building2,
  AlertTriangle,
  Award,
  MapPin,
  Pin,
  LayoutGrid,
  Calendar as CalendarIcon,
  CalendarDays,
  Volume2,
  VolumeX,
  Plus,
  Link2,
  CalendarCheck,
  Pencil,
  Palette,
  FolderKanban,
} from 'lucide-react';

interface CalendarEvent {
  id: string;
  type: 'custom' | 'deadline' | 'visit' | 'doc_expiry' | 'exp_expiry' | 'project';
  title: string;
  dateStr: string; // YYYY-MM-DD
  time?: string;
  subLabel?: string;
  organizationName?: string;
  priority?: string;
  taskType?: TaskType;
  linkedTaskId?: string;
  linkedTaskTitle?: string;
  rawItem: any;
}

const CALENDAR_NOTES_KEY = 'pb_calendar_notes_v1';

const toLocalDateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const parseLocalDateKey = (dateStr: string): Date => {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date(dateStr);
  return new Date(y, m - 1, d);
};

const formatDateRu = (dateStr: string, options: Intl.DateTimeFormatOptions): string =>
  parseLocalDateKey(dateStr).toLocaleDateString('ru-RU', options);

const loadStoredNotes = (): CalendarNotes => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CALENDAR_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const CalendarView: React.FC = () => {
  const {
    tasks,
    organizations,
    documents,
    expertises,
    projects,
    calendarEvents,
    calendarTaskColors,
    currentUser,
    setSelectedTaskId,
    setIsNewTaskOpen,
    setSelectedOrgId,
    openProjectDetail,
    setActiveTab,
  } = useApp();

  const [viewMode, setViewMode] = useState<'tear_off' | 'grid' | 'magic'>('tear_off');
  const [magicSound, setMagicSound] = useState(true);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(() => toLocalDateKey(new Date()));
  const [filterType, setFilterType] = useState<string>('all');
  const [notes, setNotes] = useState<CalendarNotes>(() => loadStoredNotes());

  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEventItem | null>(null);
  const [isColorsModalOpen, setIsColorsModalOpen] = useState(false);

  const isReadOnly = currentUser.role === 'viewer';

  useEffect(() => {
    try {
      window.localStorage.setItem(CALENDAR_NOTES_KEY, JSON.stringify(notes));
    } catch {
      // ignore storage quota errors
    }
  }, [notes]);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const todayStr = toLocalDateKey(new Date());

  // Generate all calendar events (user-created + CRM derived events)
  const events = useMemo(() => {
    const list: CalendarEvent[] = [];

    // 0. User-created Calendar Events (can be linked to existing tasks)
    calendarEvents.forEach((ce) => {
      const linkedTask = ce.taskId ? tasks.find((t) => t.id === ce.taskId) : undefined;
      const orgId = ce.organizationId || linkedTask?.organizationId;
      const org = orgId ? organizations.find((o) => o.id === orgId) : undefined;
      list.push({
        id: `ce-${ce.id}`,
        type: 'custom',
        title: ce.title,
        dateStr: ce.date,
        time: ce.time,
        subLabel: CALENDAR_EVENT_TYPE_LABELS[ce.eventType] || 'Событие',
        organizationName: org?.shortName || org?.name,
        taskType: linkedTask?.taskType,
        linkedTaskId: ce.taskId,
        linkedTaskTitle: linkedTask?.title,
        rawItem: ce,
      });
    });

    // 1. Task Deadlines
    tasks.forEach((t) => {
      if (t.deadline) {
        const dStr = t.deadline.split('T')[0];
        const org = organizations.find((o) => o.id === t.organizationId);
        list.push({
          id: `dl-${t.id}`,
          type: 'deadline',
          title: `Дедлайн: ${t.title}`,
          dateStr: dStr,
          organizationName: org?.name,
          priority: t.priority,
          taskType: t.taskType,
          rawItem: t,
        });
      }

      // 2. Planned Visits
      if (t.plannedVisitDate) {
        const dStr = t.plannedVisitDate.split('T')[0];
        const org = organizations.find((o) => o.id === t.organizationId);
        list.push({
          id: `vst-${t.id}`,
          type: 'visit',
          title: `Выезд на ОПО: ${t.title}`,
          dateStr: dStr,
          organizationName: org?.name,
          taskType: t.taskType,
          rawItem: t,
        });
      }
    });

    // 3. Document Expirations
    documents.forEach((d) => {
      if (d.endDate) {
        const dStr = d.endDate.split('T')[0];
        const org = organizations.find((o) => o.id === d.organizationId);
        list.push({
          id: `doc-${d.id}`,
          type: 'doc_expiry',
          title: `Истекает: ${d.docType}`,
          dateStr: dStr,
          organizationName: org?.name,
          rawItem: d,
        });
      }
    });

    // 4. Expertise Expirations
    expertises.forEach((e) => {
      if (e.endDate) {
        const dStr = e.endDate.split('T')[0];
        const org = organizations.find((o) => o.id === e.organizationId);
        list.push({
          id: `exp-${e.id}`,
          type: 'exp_expiry',
          title: `Истекает ЭПБ: ${e.name}`,
          dateStr: dStr,
          organizationName: org?.name,
          rawItem: e,
        });
      }
    });

    // 5. Project milestones (start / planned end)
    projects.forEach((project) => {
      if (project.status === 'cancelled') return;
      const org = organizations.find((o) => o.id === project.organizationId);
      const startKey = (project.startDate || '').split('T')[0];
      if (startKey) {
        list.push({
          id: `prj-start-${project.id}`,
          type: 'project',
          title: `Старт проекта: ${project.name}`,
          dateStr: startKey,
          subLabel: `Проект ${project.number} · старт`,
          organizationName: org?.name,
          rawItem: project,
        });
      }
      const endKey = (project.plannedEndDate || '').split('T')[0];
      if (endKey) {
        list.push({
          id: `prj-end-${project.id}`,
          type: 'project',
          title: `Завершение проекта: ${project.name}`,
          dateStr: endKey,
          subLabel: `Проект ${project.number} · плановое завершение`,
          organizationName: org?.name,
          rawItem: project,
        });
      }
    });

    return list;
  }, [calendarEvents, tasks, organizations, documents, expertises, projects]);

  // Filter events
  const filteredEvents = useMemo(() => {
    if (filterType === 'all') return events;
    return events.filter((e) => e.type === filterType);
  }, [events, filterType]);

  const getEventColorStyle = useCallback(
    (ev: CalendarEvent) => {
      if (ev.taskType) {
        const opt = getCalendarColorOption(calendarTaskColors[ev.taskType]);
        return {
          chipClass: opt.chipClass,
          badgeClass: opt.badgeClass,
          dotClass: opt.dotClass,
          dotHex: opt.dotHex,
        };
      }
      if (ev.type === 'custom') {
        return {
          chipClass:
            'bg-sky-50 text-[#0358A1] border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
          badgeClass: 'bg-sky-100 text-[#0358A1] dark:bg-sky-950/60 dark:text-sky-300',
          dotClass: 'bg-[#0358A1]',
          dotHex: '#0358A1',
        };
      }
      if (ev.type === 'project') {
        return {
          chipClass:
            'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
          badgeClass: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
          dotClass: 'bg-indigo-600',
          dotHex: '#4F46E5',
        };
      }
      if (ev.type === 'doc_expiry') {
        return {
          chipClass:
            'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
          badgeClass: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
          dotClass: 'bg-rose-600',
          dotHex: '#E11D48',
        };
      }
      return {
        chipClass:
          'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
        badgeClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
        dotClass: 'bg-emerald-600',
        dotHex: '#059669',
      };
    },
    [calendarTaskColors]
  );

  // Map dateStr -> event count and color-coded dot hexes for TearOffCalendar day markers
  const { eventCounts, eventDots } = useMemo(() => {
    const counts: Record<string, number> = {};
    const dots: Record<string, string[]> = {};
    filteredEvents.forEach((ev) => {
      counts[ev.dateStr] = (counts[ev.dateStr] || 0) + 1;
      const hex = getEventColorStyle(ev).dotHex;
      if (!dots[ev.dateStr]) dots[ev.dateStr] = [];
      if (dots[ev.dateStr].length < 4) {
        dots[ev.dateStr].push(hex);
      }
    });
    return { eventCounts: counts, eventDots: dots };
  }, [filteredEvents, getEventColorStyle]);

  // Map CRM events to MagicCalendar moments
  const magicMoments = useMemo<CalendarMoment[]>(() => {
    const effectByType: Record<CalendarEvent['type'], CalendarEffect> = {
      custom: 'confetti',
      visit: 'kites',
      deadline: 'glitter',
      doc_expiry: 'bonfire',
      exp_expiry: 'fireworks',
      project: 'kites',
    };
    return filteredEvents
      .map((ev) => {
        const [yStr, mStr, dStr] = ev.dateStr.split('-');
        const yNum = Number(yStr);
        const mNum = Number(mStr);
        const dNum = Number(dStr);
        if (!yNum || !mNum || !dNum) return null;
        return {
          year: yNum,
          month: mNum,
          day: dNum,
          title: ev.title,
          effect: effectByType[ev.type] || 'confetti',
          color: getEventColorStyle(ev).dotHex,
        } satisfies CalendarMoment;
      })
      .filter((item): item is CalendarMoment => item !== null);
  }, [filteredEvents, getEventColorStyle]);

  // Task types currently appearing in events (for compact legend display)
  const visibleTaskTypes = useMemo(() => {
    const present = new Set<TaskType>();
    events.forEach((ev) => {
      if (ev.taskType) present.add(ev.taskType);
    });
    const allTypes = Object.keys(TASK_TYPE_LABELS) as TaskType[];
    return present.size > 0 ? allTypes.filter((t) => present.has(t)) : allTypes.slice(0, 5);
  }, [events]);

  // Events in current displayed month
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const monthEvents = useMemo(
    () =>
      filteredEvents
        .filter((e) => e.dateStr.startsWith(monthPrefix))
        .sort((a, b) => a.dateStr.localeCompare(b.dateStr)),
    [filteredEvents, monthPrefix]
  );

  // Calendar math for optional classic month grid
  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = lastDayOfMonth.getDate();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => {
    const now = new Date();
    setCurrentDate(now);
    setSelectedDay(toLocalDateKey(now));
  };

  const monthNames = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  const weekDayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  const handleDayClick = (dayStr: string) => {
    setSelectedDay(selectedDay === dayStr ? null : dayStr);
  };

  const handleTearOffSelectDay = useCallback((dateKey: string) => {
    setSelectedDay(dateKey);
  }, []);

  const handleTearOffMonthChange = useCallback((nextMonthDate: Date) => {
    setCurrentDate(nextMonthDate);
  }, []);

  const openNewEventModal = (dateStr?: string | null) => {
    if (isReadOnly) return;
    setEditingEvent(null);
    if (dateStr) setSelectedDay(dateStr);
    setIsEventModalOpen(true);
  };

  const handleEventClick = (ev: CalendarEvent) => {
    if (ev.type === 'custom') {
      setEditingEvent(ev.rawItem as CalendarEventItem);
      setIsEventModalOpen(true);
    } else if (ev.type === 'deadline' || ev.type === 'visit') {
      setSelectedTaskId(ev.rawItem.id);
      setIsNewTaskOpen(true);
    } else if (ev.type === 'project') {
      setActiveTab('projects');
      openProjectDetail(ev.rawItem.id);
    } else if (ev.rawItem.organizationId) {
      setSelectedOrgId(ev.rawItem.organizationId);
    }
  };

  const handleOpenLinkedTask = (e: React.MouseEvent, taskId: string) => {
    e.stopPropagation();
    setSelectedTaskId(taskId);
    setIsNewTaskOpen(true);
  };

  const handlePinEventToNote = (e: React.MouseEvent, ev: CalendarEvent) => {
    e.stopPropagation();
    const snippet = ev.title.slice(0, 84);
    const color =
      ev.type === 'visit'
        ? 'mint'
        : ev.type === 'deadline' || ev.type === 'custom'
        ? 'sky'
        : ev.type === 'doc_expiry'
        ? 'pink'
        : 'yellow';
    setNotes((prev) => ({
      ...prev,
      [ev.dateStr]: { text: snippet, color },
    }));
  };

  const selectedDayEvents = selectedDay
    ? filteredEvents.filter((e) => e.dateStr === selectedDay)
    : [];

  const getEventBadgeStyle = (ev: CalendarEvent) => {
    const colorStyle = getEventColorStyle(ev);
    switch (ev.type) {
      case 'custom':
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: ev.subLabel || 'Событие',
          Icon: CalendarCheck,
        };
      case 'visit':
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: 'Выезд',
          Icon: MapPin,
        };
      case 'deadline':
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: 'Дедлайн',
          Icon: Clock,
        };
      case 'doc_expiry':
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: 'Документ',
          Icon: AlertTriangle,
        };
      case 'project':
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: 'Проект',
          Icon: FolderKanban,
        };
      case 'exp_expiry':
      default:
        return {
          badge: colorStyle.badgeClass,
          dotClass: colorStyle.dotClass,
          label: 'Срок ЭПБ',
          Icon: Award,
        };
    }
  };

  return (
    <div className="space-y-5 max-w-[1680px] mx-auto">
      {/* Page Header & View Mode Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
            {viewMode === 'grid' ? `${monthNames[month]} ${year}` : 'Календарь'}
          </h1>
          <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
            График выездов на ОПО, дедлайнов задач, пользовательских событий и контрольных сроков по 116-ФЗ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PearlButton
            variant="secondary"
            size="sm"
            icon={<Palette className="w-3.5 h-3.5" />}
            onClick={() => setIsColorsModalOpen(true)}
          >
            Цвета задач
          </PearlButton>

          {!isReadOnly && (
            <PearlButton
              variant="primary"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => openNewEventModal(selectedDay)}
            >
              Новое событие
            </PearlButton>
          )}

          <div className="flex flex-wrap items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('tear_off')}
              className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'tear_off'
                  ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                  : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Отрывной календарь
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                  : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Сетка месяца
            </button>
            <button
              type="button"
              onClick={() => setViewMode('magic')}
              className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                viewMode === 'magic'
                  ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                  : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Календарь событий
            </button>
          </div>

          {viewMode === 'grid' && (
            <>
              <PearlButton variant="secondary" size="sm" onClick={goToday}>
                Сегодня
              </PearlButton>
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 rounded-lg p-1 border border-[#DFE6ED] dark:border-slate-700">
                <button
                  type="button"
                  onClick={prevMonth}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Предыдущий месяц"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextMonth}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#345064] hover:text-[#15324B] hover:bg-[#F5F7FA] dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Следующий месяц"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 overflow-x-auto text-xs">
          {[
            { id: 'all', label: 'Все события' },
            { id: 'custom', label: 'События' },
            { id: 'visit', label: 'Выезды на ОПО' },
            { id: 'deadline', label: 'Дедлайны задач' },
            { id: 'doc_expiry', label: 'Сроки документов' },
            { id: 'exp_expiry', label: 'Сроки ЭПБ' },
            { id: 'project', label: 'Проекты' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`h-7 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                filterType === f.id
                  ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                  : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-[12px] text-[#345064] dark:text-slate-400 tabular-nums px-1">
          В месяце ({monthNames[month]}): <strong className="font-semibold text-[#15324B] dark:text-slate-200">{monthEvents.length}</strong> · Всего: <strong className="font-semibold text-[#15324B] dark:text-slate-200">{filteredEvents.length}</strong>
        </span>
      </div>

      {/* Task-Type Color Legend Strip */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
            Цвета типов задач:
          </span>
          {visibleTaskTypes.map((tType) => {
            const colorOpt = getCalendarColorOption(calendarTaskColors[tType]);
            const label = TASK_TYPE_LABELS[tType]?.label || tType;
            return (
              <button
                key={tType}
                type="button"
                onClick={() => setIsColorsModalOpen(true)}
                title={`Изменить цвет для «${label}»`}
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded border transition-opacity hover:opacity-85 cursor-pointer ${colorOpt.chipClass}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${colorOpt.dotClass}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsColorsModalOpen(true)}
          className="text-[11.5px] font-medium text-[#0358A1] dark:text-sky-300 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Palette className="w-3 h-3" />
          Настроить палитру
        </button>
      </div>

      {viewMode === 'tear_off' || viewMode === 'magic' ? (
        <div
          className={`grid grid-cols-1 gap-5 items-start ${
            viewMode === 'tear_off'
              ? 'min-[1380px]:grid-cols-[minmax(0,880px)_minmax(320px,1fr)]'
              : 'lg:grid-cols-[minmax(320px,420px)_minmax(0,1fr)]'
          }`}
        >
          {viewMode === 'tear_off' ? (
            /* Interactive Tear-Off Calendar Pad */
            <div className="w-full overflow-hidden">
              <TearOffCalendar
                defaultMonth={currentDate}
                locale="ru-RU"
                weekStartsOn={1}
                accent="#0358A1"
                notes={notes}
                onNotesChange={setNotes}
                eventCounts={eventCounts}
                eventDots={eventDots}
                onSelectDay={handleTearOffSelectDay}
                onMonthChange={handleTearOffMonthChange}
              />
            </div>
          ) : (
            /* Third Calendar Mode: Interactive Events & Moments Calendar */
            <div className="w-full flex flex-col items-center lg:items-start gap-3">
              <MagicCalendar
                locale="ru"
                weekStart={1}
                birthday={null}
                defaultMonth={currentDate}
                defaultSelectedDate={selectedDay}
                moments={magicMoments}
                sound={magicSound}
                volume={0.45}
                onSelectDay={handleTearOffSelectDay}
                onMonthChange={handleTearOffMonthChange}
                className="max-w-[420px]"
              />
              <div className="w-full max-w-[420px] flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 text-xs text-[#345064] dark:text-slate-400">
                <span>Анимации праздников и событий CRM</span>
                <button
                  type="button"
                  onClick={() => setMagicSound((v) => !v)}
                  className="inline-flex items-center gap-1.5 font-medium text-[#0358A1] dark:text-sky-300 hover:underline cursor-pointer"
                >
                  {magicSound ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      Звук вкл.
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5" />
                      Без звука
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Synced CRM Control Events Panel */}
          <aside className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-4 space-y-4">
            <div className="border-b border-[#DFE6ED] dark:border-slate-800 pb-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#15324B] dark:text-slate-100">
                  {selectedDay
                    ? `События на ${formatDateRu(selectedDay, { day: 'numeric', month: 'long', year: 'numeric' })}`
                    : 'События выбранного дня'}
                </h2>
                <div className="flex items-center gap-1.5">
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => openNewEventModal(selectedDay)}
                      className="h-6 px-2 rounded-md bg-[#E8EFF3] hover:bg-[#DCE7EE] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#0358A1] dark:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                      title="Создать событие на выбранный день"
                    >
                      <Plus className="w-3 h-3" />
                      Добавить
                    </button>
                  )}
                  <span className="text-xs font-semibold tabular-nums px-2 py-0.5 rounded-full bg-[#E8EFF3] dark:bg-slate-800 text-[#0358A1] dark:text-sky-300">
                    {selectedDayEvents.length}
                  </span>
                </div>
              </div>
              <p className="text-[11.5px] text-[#345064] dark:text-slate-400 mt-1">
                Нажмите на число в календаре для заметки-стикера или добавьте событие с привязкой к задаче.
              </p>
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/60 dark:bg-slate-950/30 py-6 px-4 text-center space-y-2">
                <p className="text-xs text-[#345064] dark:text-slate-400">
                  На выбранную дату событий не запланировано
                </p>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={() => openNewEventModal(selectedDay)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0358A1] dark:text-sky-300 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Создать событие на этот день
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                {selectedDayEvents.map((ev) => {
                  const meta = getEventBadgeStyle(ev);
                  const EvIcon = meta.Icon;
                  return (
                    <div
                      key={ev.id}
                      onClick={() => handleEventClick(ev)}
                      className="p-3 rounded-lg border border-[#DFE6ED] dark:border-slate-800 hover:border-[#0358A1] dark:hover:border-sky-500 bg-[#F5F7FA]/70 dark:bg-slate-800/60 cursor-pointer transition-colors space-y-1.5 group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex items-start gap-2">
                          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${meta.dotClass}`} />
                          <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100 group-hover:text-[#0358A1] dark:group-hover:text-sky-300 transition-colors leading-snug block">
                            {ev.time ? `${ev.time} · ` : ''}{ev.title}
                          </span>
                        </div>
                        <span className={`shrink-0 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded font-semibold ${meta.badge}`}>
                          <EvIcon className="w-2.5 h-2.5" />
                          {meta.label}
                        </span>
                      </div>

                      {ev.taskType && (
                        <div className="text-[11px] text-[#345064] dark:text-slate-400 pl-4">
                          Тип задачи: <span className="font-medium text-[#15324B] dark:text-slate-200">{TASK_TYPE_LABELS[ev.taskType]?.label}</span>
                        </div>
                      )}

                      {ev.organizationName && (
                        <div className="text-[11.5px] text-[#345064] dark:text-slate-400 flex items-center gap-1.5">
                          <Building2 className="w-3 h-3 shrink-0 opacity-70" />
                          <span className="truncate">{ev.organizationName}</span>
                        </div>
                      )}

                      {ev.type === 'custom' && ev.linkedTaskId && (
                        <div className="flex items-center justify-between gap-2 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 px-2 py-1">
                          <div className="min-w-0 flex items-center gap-1.5 text-[11px] text-[#15324B] dark:text-slate-200">
                            <Link2 className="w-3 h-3 shrink-0 text-[#0358A1] dark:text-sky-400" />
                            <span className="truncate">
                              {ev.linkedTaskTitle || 'Связанная задача'}
                            </span>
                          </div>
                          {ev.linkedTaskTitle && (
                            <button
                              type="button"
                              onClick={(e) => handleOpenLinkedTask(e, ev.linkedTaskId!)}
                              className="shrink-0 text-[10.5px] font-semibold text-[#0358A1] dark:text-sky-300 hover:underline cursor-pointer"
                            >
                              Задача →
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-[11px] text-[#0358A1] dark:text-sky-400 font-medium inline-flex items-center gap-1">
                          {ev.type === 'custom' ? (
                            <>
                              <Pencil className="w-2.5 h-2.5" />
                              {isReadOnly ? 'Подробнее' : 'Редактировать'}
                            </>
                          ) : (
                            'Открыть карточку →'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handlePinEventToNote(e, ev)}
                          title="Закрепить на стикер дня"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#345064] hover:text-[#0358A1] dark:text-slate-400 dark:hover:text-sky-300 px-1.5 py-0.5 rounded hover:bg-white dark:hover:bg-slate-900 transition-colors cursor-pointer"
                        >
                          <Pin className="w-3 h-3" />
                          На стикер
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Upcoming / Month CRM Events Summary */}
            <div className="border-t border-[#DFE6ED] dark:border-slate-800 pt-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#345064] dark:text-slate-400">
                  График на {monthNames[month]} {year}
                </h3>
                <span className="text-[11px] text-[#345064] dark:text-slate-400 tabular-nums">
                  {monthEvents.length}
                </span>
              </div>

              {monthEvents.length === 0 ? (
                <p className="text-xs text-[#345064]/80 dark:text-slate-500 py-2">
                  В этом месяце нет событий по выбранному фильтру.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                  {monthEvents.map((ev) => {
                    const meta = getEventBadgeStyle(ev);
                    const isActiveDay = ev.dateStr === selectedDay;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => handleEventClick(ev)}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          isActiveDay
                            ? 'bg-[#E8EFF3]/70 dark:bg-slate-800 border-[#0358A1]/40 dark:border-sky-500/40'
                            : 'bg-white dark:bg-slate-900 border-[#DFE6ED] dark:border-slate-800 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="min-w-0 flex items-start gap-2">
                          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${meta.dotClass}`} />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#15324B] dark:text-slate-100 truncate">
                              {ev.time ? `${ev.time} · ` : ''}{ev.title}
                            </div>
                            {(ev.linkedTaskTitle || ev.organizationName) && (
                              <div className="text-[11px] text-[#345064] dark:text-slate-400 truncate flex items-center gap-1">
                                {ev.linkedTaskTitle && (
                                  <Link2 className="w-2.5 h-2.5 shrink-0 text-[#0358A1] dark:text-sky-400" />
                                )}
                                <span className="truncate">
                                  {ev.linkedTaskTitle ? `${ev.linkedTaskTitle}` : ev.organizationName}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-[11px] font-semibold tabular-nums text-[#15324B] dark:text-slate-200">
                            {formatDateRu(ev.dateStr, { day: '2-digit', month: '2-digit' })}
                          </div>
                          <span className={`inline-block text-[9.5px] px-1.5 py-0.2 rounded font-semibold ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : (
        <>
          {/* Classic Month Grid View */}
          <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
            {/* Day of Week Headers */}
            <div className="grid grid-cols-7 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/80 text-center py-2.5 text-[12px] font-semibold uppercase text-[#345064] dark:text-slate-400">
              {weekDayNames.map((d, i) => (
                <div key={d} className={i >= 5 ? 'text-[#BA2138]' : ''}>
                  {d}
                </div>
              ))}
            </div>

            {/* Days Matrix */}
            <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#DFE6ED] dark:divide-slate-800/80">
              {Array.from({ length: startDayOfWeek }).map((_, idx) => (
                <div key={`empty-${idx}`} className="p-2 min-h-[90px] bg-slate-50/30 dark:bg-slate-950/20 text-slate-300 dark:text-slate-700 select-none" />
              ))}

              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const dayNum = idx + 1;
                const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const dayEvents = filteredEvents.filter((e) => e.dateStr === dateStr);
                const dayNote = notes[dateStr];
                const isToday = todayStr === dateStr;
                const isSelected = selectedDay === dateStr;

                return (
                  <div
                    key={dateStr}
                    onClick={() => handleDayClick(dateStr)}
                    className={`p-2 min-h-[105px] transition-colors cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-[#0358A1] ring-inset'
                        : isToday
                        ? 'bg-amber-50/30 dark:bg-amber-950/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-semibold tabular-nums w-5 h-5 rounded-full flex items-center justify-center ${
                          isToday
                            ? 'bg-[#0358A1] text-white'
                            : isSelected
                            ? 'bg-blue-200 text-blue-900 font-bold'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {dayNum}
                      </span>

                      <div className="flex items-center gap-1">
                        {dayNote && (
                          <span
                            title={dayNote.text || 'Заметка'}
                            className="inline-flex items-center px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200 text-[9.5px] font-medium max-w-[80px] truncate"
                          >
                            {dayNote.text || 'Заметка'}
                          </span>
                        )}
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-bold tabular-nums px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 mt-1.5 flex-1">
                      {dayEvents.slice(0, 3).map((ev) => {
                        const colorStyle = getEventColorStyle(ev);
                        return (
                          <div
                            key={ev.id}
                            title={
                              ev.taskType
                                ? `${ev.title} (${TASK_TYPE_LABELS[ev.taskType]?.label || ev.taskType})`
                                : ev.title
                            }
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border leading-tight flex items-center gap-1 min-w-0 ${colorStyle.chipClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${colorStyle.dotClass}`} />
                            <span className="truncate">
                              {ev.time ? `${ev.time} ` : ''}{ev.title}
                            </span>
                          </div>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <div className="text-[9px] text-slate-400 font-medium pl-1">
                          + еще {dayEvents.length - 3}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Selected Day Agenda Drawer */}
          {selectedDay && (
            <div className="p-4 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <div>
                  <h3 className="font-semibold text-sm text-[#15324B] dark:text-slate-100">
                    Повестка на {formatDateRu(selectedDay, { day: 'numeric', month: 'long', year: 'numeric' })}
                  </h3>
                  <p className="text-xs text-[#345064] dark:text-slate-400">
                    Событий: {selectedDayEvents.length}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!isReadOnly && (
                    <PearlButton
                      variant="primary"
                      size="xs"
                      icon={<Plus className="w-3 h-3" />}
                      onClick={() => openNewEventModal(selectedDay)}
                    >
                      Новое событие
                    </PearlButton>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-lg text-xs"
                  >
                    <span className="relative z-10">Скрыть</span>
                  </button>
                </div>
              </div>

              {selectedDayEvents.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  На этот день контрольных событий не запланировано
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {selectedDayEvents.map((ev) => {
                    const meta = getEventBadgeStyle(ev);
                    return (
                      <div
                        key={ev.id}
                        onClick={() => handleEventClick(ev)}
                        className="p-3 rounded-lg border border-[#DFE6ED] dark:border-slate-800 hover:border-[#0358A1] bg-[#F5F7FA]/70 dark:bg-slate-800/60 cursor-pointer transition-all space-y-1.5 group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                            <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100 group-hover:text-[#0358A1] transition-colors truncate">
                              {ev.time ? `${ev.time} · ` : ''}{ev.title}
                            </span>
                          </div>
                          <span className={`text-[9.5px] px-1.5 py-0.5 rounded font-semibold uppercase shrink-0 ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </div>

                        {ev.taskType && (
                          <div className="text-[11px] text-[#345064] dark:text-slate-400 pl-4">
                            Тип задачи: <span className="font-medium text-[#15324B] dark:text-slate-200">{TASK_TYPE_LABELS[ev.taskType]?.label}</span>
                          </div>
                        )}

                        {ev.organizationName && (
                          <div className="text-xs text-[#345064] dark:text-slate-400 flex items-center gap-1.5">
                            <Building2 className="w-3 h-3 opacity-70" />
                            <span>{ev.organizationName}</span>
                          </div>
                        )}

                        {ev.type === 'custom' && ev.linkedTaskId && (
                          <div className="flex items-center justify-between gap-2 rounded-md bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 px-2 py-1">
                            <span className="text-[11px] text-[#15324B] dark:text-slate-200 flex items-center gap-1.5 truncate">
                              <Link2 className="w-3 h-3 text-[#0358A1] shrink-0" />
                              <span className="truncate">{ev.linkedTaskTitle || 'Связанная задача'}</span>
                            </span>
                            {ev.linkedTaskTitle && (
                              <button
                                type="button"
                                onClick={(e) => handleOpenLinkedTask(e, ev.linkedTaskId!)}
                                className="text-[10.5px] font-semibold text-[#0358A1] hover:underline shrink-0 cursor-pointer"
                              >
                                Задача →
                              </button>
                            )}
                          </div>
                        )}

                        <div className="text-[10.5px] text-[#0358A1] font-medium pt-0.5">
                          {ev.type === 'custom'
                            ? isReadOnly
                              ? 'Просмотреть событие →'
                              : 'Редактировать событие →'
                            : 'Перейти к карточке →'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Calendar Event Creation / Task Linking Modal */}
      <CalendarEventModal
        isOpen={isEventModalOpen}
        onClose={() => {
          setIsEventModalOpen(false);
          setEditingEvent(null);
        }}
        initialDate={selectedDay}
        eventToEdit={editingEvent}
      />

      {/* Task Type Color Configuration Modal */}
      <TaskTypeColorsModal
        isOpen={isColorsModalOpen}
        onClose={() => setIsColorsModalOpen(false)}
      />
    </div>
  );
};
