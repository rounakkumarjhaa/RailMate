import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

const ToastContext = createContext({
  showToast: () => {},
  dismissToast: () => {},
});

const STYLES = {
  success: {
    icon: CheckCircle2,
    classes: 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100',
    iconColor: 'text-emerald-400',
  },
  error: {
    icon: XCircle,
    classes: 'bg-rose-950/90 border-rose-500/40 text-rose-100',
    iconColor: 'text-rose-400',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'bg-amber-950/90 border-amber-500/40 text-amber-100',
    iconColor: 'text-amber-400',
  },
  info: {
    icon: Info,
    classes: 'bg-slate-900/95 border-slate-700 text-slate-100',
    iconColor: 'text-sky-400',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', durationMs = 3800) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      if (durationMs > 0) {
        setTimeout(() => dismissToast(id), durationMs);
      }
      return id;
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-20 right-4 sm:right-6 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((toast) => {
          const style = STYLES[toast.type] || STYLES.info;
          const Icon = style.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto flex items-start gap-2.5 p-3.5 rounded-2xl border backdrop-blur-xl shadow-2xl animate-fade-up text-xs font-medium ${style.classes}`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${style.iconColor}`} />
              <span className="flex-1 leading-relaxed">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="p-0.5 rounded-lg opacity-70 hover:opacity-100 transition-opacity"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
