"use client";

import { CircleAlert, CircleCheck, Info, X } from "lucide-react";

import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
  /** Optional single inline action (for example Undo on a removed row). */
  action?: ToastAction;
}

interface ToastProps {
  toast: ToastMessage;
  onDismiss: () => void;
}

const TONE_ICON: Record<ToastTone, typeof CircleCheck> = {
  success: CircleCheck,
  error: CircleAlert,
  info: Info,
};

const TONE_ICON_CLASSES: Record<ToastTone, string> = {
  success: "text-brand-strong",
  error: "text-expense-strong",
  info: "text-info",
};

/** Floating confirmation / error message announced to assistive technology. */
export function Toast({ toast, onDismiss }: ToastProps) {
  const Icon = TONE_ICON[toast.tone];
  const isError = toast.tone === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      className="pointer-events-auto flex w-full animate-toast-in items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-popover motion-reduce:animate-none"
    >
      <Icon
        className={cn("mt-0.5 size-5 shrink-0", TONE_ICON_CLASSES[toast.tone])}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-[13px] leading-snug text-ink-secondary">{toast.description}</p>
        ) : null}
      </div>
      {toast.action ? (
        <button
          type="button"
          onClick={() => {
            toast.action?.onClick();
            onDismiss();
          }}
          className="focus-ring -my-1 inline-flex h-11 shrink-0 items-center rounded-control px-2.5 text-sm font-semibold text-brand-strong transition-colors duration-150 hover:bg-brand-soft sm:h-8"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="focus-ring -mr-1 -mt-1 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors hover:bg-subtle-strong hover:text-ink sm:size-8"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
