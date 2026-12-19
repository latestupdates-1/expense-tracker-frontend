"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  Toast,
  type ToastAction,
  type ToastMessage,
  type ToastTone,
} from "@/components/ui/toast";

interface NotifyOptions {
  description?: string;
  tone?: ToastTone;
  /** Optional inline action (for example Undo). Clicking it also dismisses. */
  action?: ToastAction;
  /** Overrides the default auto-dismiss delay (for example 5000ms for Undo). */
  durationMs?: number;
}

interface ToastContextValue {
  notify: (title: string, options?: NotifyOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_DURATION_MS = 4500;
const MAX_VISIBLE_TOASTS = 3;

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used inside <ToastProvider>.");
  }
  return context;
}

/**
 * App-level toast host. Lives in the shell so both dashboard actions and the
 * sidebar profile menu can surface feedback. On mobile the stack sits above
 * the floating Add Transaction button so it never covers the action.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const notify = useCallback(
    (title: string, options?: NotifyOptions) => {
      const id = nextId.current++;
      const toast: ToastMessage = {
        id,
        title,
        description: options?.description,
        tone: options?.tone ?? "success",
        action: options?.action,
      };
      setToasts((current) => [...current.slice(-(MAX_VISIBLE_TOASTS - 1)), toast]);
      const timer = setTimeout(
        () => dismiss(id),
        options?.durationMs ?? TOAST_DURATION_MS,
      );
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const activeTimers = timers.current;
    return () => {
      activeTimers.forEach((timer) => clearTimeout(timer));
      activeTimers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-stretch gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:w-full md:max-w-sm"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
