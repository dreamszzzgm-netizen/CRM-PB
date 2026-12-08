import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Уведомления"
      aria-live="polite"
      aria-relevant="additions text"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        let bg = 'bg-slate-900 border-slate-700 text-white';
        let icon = <Info className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />;

        if (toast.type === 'success') {
          bg = 'bg-slate-900 border-emerald-500/40 text-white';
          icon = <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />;
        } else if (toast.type === 'error') {
          bg = 'bg-slate-900 border-rose-500/40 text-white';
          icon = <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" aria-hidden="true" />;
        } else if (toast.type === 'warning') {
          bg = 'bg-slate-900 border-amber-500/40 text-white';
          icon = <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />;
        }

        const isUrgent = toast.type === 'error' || toast.type === 'warning';

        return (
          <div
            key={toast.id}
            id={`toast-item-${toast.id}`}
            role={isUrgent ? 'alert' : 'status'}
            aria-atomic="true"
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-xl backdrop-blur-md transition-all duration-200 animate-in fade-in slide-in-from-bottom-2 ${bg}`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold tracking-tight">{toast.title}</div>
              {toast.message && (
                <div className="text-xs text-slate-300 mt-0.5 leading-relaxed break-words">{toast.message}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors"
              aria-label={`Закрыть уведомление: ${toast.title}`}
              title="Закрыть"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
