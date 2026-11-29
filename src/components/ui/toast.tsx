import * as React from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
}

const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastMessage[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = React.useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  const value = React.useMemo(() => ({ showToast }), [showToast]);

  const toastPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-live="polite"
            aria-atomic="true"
            className="pointer-events-none fixed right-4 bottom-20 left-4 z-[100] flex flex-col items-end gap-2 md:bottom-6 md:left-auto md:w-96"
          >
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={cn(
                  'bg-card text-card-foreground pointer-events-auto flex w-full items-start gap-3 rounded-xl border p-4 shadow-xl',
                  toast.variant === 'success' && 'border-emerald-300 dark:border-emerald-800',
                  toast.variant === 'error' && 'border-destructive/70',
                )}
              >
                {toast.variant === 'success' && (
                  <CheckCircle2
                    className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                {toast.variant === 'error' && (
                  <XCircle className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden="true" />
                )}
                {toast.variant === 'info' && (
                  <Info className="text-primary mt-0.5 size-5 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{toast.title}</p>
                  {toast.description ? (
                    <p className="text-muted-foreground mt-0.5 text-sm">{toast.description}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(toast.id)}
                  className="text-muted-foreground hover:text-foreground inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md"
                  aria-label="Dismiss"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>,
          document.body,
        )
      : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toastPortal}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
