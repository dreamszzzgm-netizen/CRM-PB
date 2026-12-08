import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, MessageSquare, AtSign } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatCommentTimestamp } from '../../lib/task-comments';

interface NotificationsBellProps {
  surface?: 'light' | 'dark';
}

export const NotificationsBell: React.FC<NotificationsBellProps> = ({ surface = 'light' }) => {
  const {
    userNotifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    setActiveTab,
    setSelectedTaskId,
  } = useApp();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => {
      const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
      );
      (firstFocusable ?? panelRef.current)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  // После закрытия панели фокус возвращается на колокольчик, а не теряется в body.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const buttonClasses =
    surface === 'dark'
      ? 'relative inline-flex h-8 items-center justify-center rounded-md px-2 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer'
      : 'relative inline-flex h-8 items-center justify-center rounded-md border border-[#DFE6ED] bg-white px-2 text-[#345064] hover:bg-[#F5F7FA] hover:text-[#15324B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors cursor-pointer';

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="notifications-panel"
        aria-label={
          unreadNotificationsCount > 0
            ? `Уведомления: непрочитанных ${unreadNotificationsCount}`
            : 'Уведомления'
        }
        title="Уведомления"
        className={buttonClasses}
      >
        <Bell className="h-4 w-4 shrink-0" />
        {unreadNotificationsCount > 0 && (
          <span className="ml-1 rounded bg-[#BA2138] px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums text-white">
            {unreadNotificationsCount}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          id="notifications-panel"
          role="dialog"
          aria-label="Уведомления пользователя"
          tabIndex={-1}
          className="absolute right-0 top-full z-50 mt-2 w-80 sm:w-96 overflow-hidden rounded-xl border border-[#DFE6ED] bg-white shadow-xl shadow-[#15324B]/15 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60 whitespace-normal focus:outline-none"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#DFE6ED] px-3.5 py-2.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                Уведомления
              </span>
              {unreadNotificationsCount > 0 && (
                <span className="text-[11px] font-medium tabular-nums text-[#0358A1] dark:text-sky-400">
                  Новых: {unreadNotificationsCount}
                </span>
              )}
            </div>

            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#0358A1] hover:bg-[#E8EFF3] dark:text-sky-400 dark:hover:bg-slate-800"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Прочитать все</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#DFE6ED]/70 dark:divide-slate-800">
            {userNotifications.length === 0 ? (
              <div className="px-4 py-7 text-center text-xs text-[#345064]/75 dark:text-slate-400">
                Уведомлений по задачам и упоминаниям пока нет.
              </div>
            ) : (
              userNotifications.map((notif) => (
                <button
                  key={notif.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(notif.id);
                    setOpen(false);
                    setActiveTab('tasks');
                    setSelectedTaskId(notif.taskId);
                  }}
                  className={`flex w-full cursor-pointer items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-slate-800/70 ${
                    !notif.isRead ? 'bg-[#E8EFF3]/55 dark:bg-sky-950/30' : ''
                  }`}
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white border border-[#DFE6ED] text-[#0358A1] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300">
                    {notif.type === 'task_mention' ? (
                      <AtSign className="h-3.5 w-3.5" />
                    ) : (
                      <MessageSquare className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-[#15324B] dark:text-slate-100">
                        {notif.title}
                      </span>
                      {!notif.isRead && (
                        <span className="shrink-0 text-[10px] font-semibold text-[#0358A1] dark:text-sky-400">
                          Новое
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#345064] dark:text-slate-300 break-words">
                      {notif.message}
                    </p>
                    <div className="mt-1 text-[10.5px] tabular-nums text-[#345064]/75 dark:text-slate-400">
                      {formatCommentTimestamp(notif.createdAt)}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
