'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cx, uid } from '@/lib/utils';
import { CheckIcon, InfoIcon, XIcon } from './Icons';

type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  message: string;
  kind: ToastKind;
}

interface ToastApi {
  push: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast debe usarse dentro de <ToastProvider>');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const remove = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      const id = uid('toast');
      setToasts((current) => [...current.slice(-3), { id, message, kind }]);
      window.setTimeout(() => remove(id), 4400);
    },
    [remove],
  );

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      {mounted
        ? createPortal(
            <div className="toasts" role="status" aria-live="polite">
              {toasts.map((toast) => (
                <div key={toast.id} className={cx('toast', `toast--${toast.kind}`)}>
                  <span className="toast__icon">
                    {toast.kind === 'error' ? (
                      <XIcon size={18} />
                    ) : toast.kind === 'info' ? (
                      <InfoIcon size={18} />
                    ) : (
                      <CheckIcon size={18} />
                    )}
                  </span>
                  <span className="toast__text">{toast.message}</span>
                  <button
                    type="button"
                    className="toast__close"
                    aria-label="Cerrar aviso"
                    onClick={() => remove(toast.id)}
                  >
                    <XIcon size={14} />
                  </button>
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </ToastContext.Provider>
  );
}
