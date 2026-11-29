import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Building2,
  AlertTriangle,
  Award,
  CheckSquare,
  Shield,
} from 'lucide-react';

interface CalendarEvent {
  id: string;
  type: 'deadline' | 'visit' | 'doc_expiry' | 'exp_expiry';
  title: string;
  dateStr: string; // YYYY-MM-DD
  organizationName?: string;
  priority?: string;
  rawItem: any;
}

export const CalendarView: React.FC = () => {
  const { tasks, organizations, documents, expertises, setSelectedTaskId, setIsNewTaskOpen, setSelectedOrgId } = useApp();

  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Generate all calendar events
  const events = useMemo(() => {
    const list: CalendarEvent[] = [];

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
          rawItem: t,
        });
      }

      // 2. Planned Visits
      if (t.plannedVisitDate) {
        const org = organizations.find((o) => o.id === t.organizationId);
        list.push({
          id: `vst-${t.id}`,
          type: 'visit',
          title: `Выезд на ОПО: ${t.title}`,
          dateStr: t.plannedVisitDate,
          organizationName: org?.name,
          rawItem: t,
        });
      }
    });

    // 3. Document Expirations
    documents.forEach((d) => {
      if (d.endDate) {
        const org = organizations.find((o) => o.id === d.organizationId);
        list.push({
          id: `doc-${d.id}`,
          type: 'doc_expiry',
          title: `Истекает: ${d.docType}`,
          dateStr: d.endDate,
          organizationName: org?.name,
          rawItem: d,
        });
      }
    });

    // 4. Expertise Expirations
    expertises.forEach((e) => {
      if (e.endDate) {
        const org = organizations.find((o) => o.id === e.organizationId);
        list.push({
          id: `exp-${e.id}`,
          type: 'exp_expiry',
          title: `Истекает ЭПБ: ${e.name}`,
          dateStr: e.endDate,
          organizationName: org?.name,
          rawItem: e,
        });
      }
    });

    return list;
  }, [tasks, organizations, documents, expertises]);

  // Filter events
  const filteredEvents = useMemo(() => {
    if (filterType === 'all') return events;
    return events.filter((e) => e.type === filterType);
  }, [events, filterType]);

  // Calendar math
  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  
  // Russian Monday start (0=Sun -> 6, 1=Mon -> 0, etc.)
  const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = lastDayOfMonth.getDate();

  const prevMonth = () => setCurrentDate(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentDate(new Date(year, month + 1, 1));
  const goToday = () => setCurrentDate(new Date());

  const monthNames = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  const weekDayNames = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

  // Day click
  const handleDayClick = (dayStr: string) => {
    setSelectedDay(selectedDay === dayStr ? null : dayStr);
  };

  const selectedDayEvents = selectedDay
    ? filteredEvents.filter((e) => e.dateStr === selectedDay)
    : [];

  return (
    <div className="space-y-5 max-w-[1440px] mx-auto">
      {/* Page Header & Month Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100 capitalize">
            {monthNames[month]} {year}
          </h1>
          <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
            График выездов на ОПО, дедлайнов задач и контрольных сроков по 116-ФЗ.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 overflow-x-auto text-xs">
          {[
            { id: 'all', label: 'Все события' },
            { id: 'visit', label: 'Выезды на ОПО' },
            { id: 'deadline', label: 'Дедлайны задач' },
            { id: 'doc_expiry', label: 'Сроки документов' },
            { id: 'exp_expiry', label: 'Сроки ЭПБ' },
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
          Событий в графике: <strong className="font-semibold text-[#15324B] dark:text-slate-200">{filteredEvents.length}</strong>
        </span>
      </div>

      {/* Main Calendar Grid */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
        
        {/* Day of Week Headers */}
        <div className="grid grid-cols-7 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA] dark:bg-slate-800/80 text-center py-2.5 text-[12px] font-semibold uppercase text-[#345064] dark:text-slate-400">
          {weekDayNames.map((d, i) => (
            <div key={d} className={i >= 5 ? 'text-[#D9364F]' : ''}>
              {d}
            </div>
          ))}
        </div>

        {/* Days Matrix */}
        <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[#DFE6ED] dark:divide-slate-800/80">
          
          {/* Empty prefix cells for previous month */}
          {Array.from({ length: startDayOfWeek }).map((_, idx) => (
            <div key={`empty-${idx}`} className="p-2 min-h-[90px] bg-slate-50/30 dark:bg-slate-950/20 text-slate-300 dark:text-slate-700 select-none" />
          ))}

          {/* Days of Current Month */}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const dayEvents = filteredEvents.filter((e) => e.dateStr === dateStr);
            const isToday = new Date().toISOString().split('T')[0] === dateStr;
            const isSelected = selectedDay === dateStr;

            return (
              <div
                key={dateStr}
                onClick={() => handleDayClick(dateStr)}
                className={`p-2 min-h-[105px] transition-colors cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-blue-500 ring-inset'
                    : isToday
                    ? 'bg-amber-50/30 dark:bg-amber-950/10'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-semibold w-5 h-5 rounded-full flex items-center justify-center ${
                      isToday
                        ? 'bg-blue-600 text-white'
                        : isSelected
                        ? 'bg-blue-200 text-blue-900 font-bold'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {dayNum}
                  </span>

                  {dayEvents.length > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {dayEvents.length}
                    </span>
                  )}
                </div>

                {/* Event Snippets */}
                <div className="space-y-1 mt-1.5 flex-1">
                  {dayEvents.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded truncate border leading-tight ${
                        ev.type === 'visit'
                          ? 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800'
                          : ev.type === 'deadline'
                          ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                          : ev.type === 'doc_expiry'
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                      }`}
                    >
                      {ev.title}
                    </div>
                  ))}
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
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <div>
              <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                Повестка на {new Date(selectedDay).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}
              </h3>
              <p className="text-xs text-slate-400">
                Событий: {selectedDayEvents.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="pearl-btn pearl-btn-secondary h-7 px-2.5 rounded-lg text-xs"
            >
              <span className="relative z-10">Скрыть</span>
            </button>
          </div>

          {selectedDayEvents.length === 0 ? (
            <div className="text-center py-6 text-slate-400 text-xs">
              На этот день контрольных событий не запланировано
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  onClick={() => {
                    if (ev.type === 'deadline' || ev.type === 'visit') {
                      setSelectedTaskId(ev.rawItem.id);
                      setIsNewTaskOpen(true);
                    } else if (ev.rawItem.organizationId) {
                      setSelectedOrgId(ev.rawItem.organizationId);
                    }
                  }}
                  className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-400 bg-slate-50/70 dark:bg-slate-800/60 cursor-pointer transition-all space-y-1 group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                      {ev.title}
                    </span>
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                        ev.type === 'visit'
                          ? 'bg-purple-100 text-purple-700'
                          : ev.type === 'deadline'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {ev.type === 'visit' ? 'Выезд' : ev.type === 'deadline' ? 'Дедлайн' : 'Истечение'}
                    </span>
                  </div>

                  {ev.organizationName && (
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <Building2 className="w-3 h-3 text-slate-400" />
                      <span>{ev.organizationName}</span>
                    </div>
                  )}

                  <div className="text-[10px] text-blue-600 font-medium pt-0.5">
                    Перейти к карточке →
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
