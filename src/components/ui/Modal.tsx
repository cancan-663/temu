import { AlertTriangle, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  isDirty?: boolean;
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  isDirty = false,
  children,
}: ModalProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmDiscard(false);
    }
  }, [open]);

  const requestClose = useCallback(() => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    setConfirmDiscard(false);
    onClose();
  }, [isDirty, confirmDiscard, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, requestClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/60 dark:bg-slate-950/75 backdrop-blur-sm transition-opacity"
        onClick={requestClose}
      />
      <div
        className={`glass-modal relative z-10 w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 dark:border-white/10 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={requestClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="关闭"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {confirmDiscard && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/12 px-6 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              当前表单存在未保存修改，确定放弃并关闭吗？（再次按 Esc 确认）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="rounded-lg border border-slate-300 dark:border-white/15 bg-white/80 dark:bg-white/10 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-100 hover:bg-white cursor-pointer"
              >
                继续编辑
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="rounded-lg bg-rose-500 px-2.5 py-1 font-semibold text-white hover:bg-rose-600 cursor-pointer"
              >
                放弃更改
              </button>
            </div>
          </div>
        )}

        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
