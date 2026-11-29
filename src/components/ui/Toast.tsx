import { CheckCircle2, Info, AlertTriangle, X, RotateCcw } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'info' | 'warning';
  action?: ToastAction;
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 pointer-events-none">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-cyan-400 shrink-0" />
          );

        return (
          <div
            key={t.id}
            className="glass-panel pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-200/80 dark:border-white/15 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 shadow-xl"
          >
            {icon}
            <span className="text-xs sm:text-sm">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  onDismiss(t.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-orange-500/15 px-2.5 py-1 text-xs font-bold text-orange-600 dark:text-orange-300 hover:bg-orange-500/25 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="关闭通知"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
