"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
}

interface ToastApi {
  show: (message: string) => void;
  /** Shows a message with a button, such as "Undo". */
  notify: (item: { message: string; actionLabel?: string; onAction?: () => void | Promise<void> }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.filter((t) => t.id !== id));
  }, []);

  const notify: ToastApi["notify"] = useCallback(
    ({ message, actionLabel, onAction }) => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-2), { id, message, actionLabel, onAction }]);
      window.setTimeout(() => dismiss(id), actionLabel ? 6000 : 3500);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({ show: (message) => notify({ message }), notify }),
    [notify],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className="pointer-events-auto flex animate-[toast-in_180ms_ease-out] items-center gap-3 rounded-lg bg-ink px-4 py-3 text-sm text-paper shadow-lg"
          >
            <span>{t.message}</span>
            {t.onAction && t.actionLabel && (
              <button
                type="button"
                className="rounded-md px-2 py-1 font-semibold text-paper underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                onClick={async () => {
                  dismiss(t.id);
                  await t.onAction?.();
                }}
              >
                {t.actionLabel}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(t.id)}
              className="rounded p-1 opacity-60 hover:opacity-100 focus-visible:outline-2 focus-visible:outline-accent"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
