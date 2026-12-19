"use client";

import { Trash2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  tone?: "danger" | "default";
  /** Optional summary/details shown between the header and the actions. */
  children?: ReactNode;
  error?: string | null;
  errorTitle?: string;
  pending?: boolean;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Compact confirmation dialog (bottom sheet below `sm`, centered from `sm`).
 * Defaults focus to Cancel so a stray Enter never confirms, blocks closing
 * while the action is pending, and keeps inline errors inside the dialog.
 */
export function ConfirmDialog({
  title,
  description,
  icon: Icon = Trash2,
  tone = "danger",
  children,
  error = null,
  errorTitle = "Something went wrong",
  pending = false,
  confirmLabel,
  pendingLabel,
  cancelLabel = "Cancel",
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const formId = useId();
  const titleId = `${formId}-title`;
  const descriptionId = `${formId}-description`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();
    cancelButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  function requestCancel() {
    if (pending) return;
    onCancel();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    onConfirm();
  }

  const isDanger = tone === "danger";

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={pending || undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestCancel();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) requestCancel();
      }}
      className={cn(
        "fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[90dvh] flex-col overflow-hidden rounded-t-card rounded-b-none border-x border-t border-line bg-surface p-0 text-ink shadow-dialog",
        "open:flex animate-sheet-in backdrop:animate-fade-in backdrop:bg-overlay",
        "sm:inset-0 sm:m-auto sm:max-h-[min(85vh,560px)] sm:w-[min(400px,calc(100vw-2rem))] sm:max-w-none sm:rounded-card sm:border sm:animate-dialog-in",
        "motion-reduce:animate-none",
      )}
    >
      <div
        aria-hidden="true"
        className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong sm:hidden"
      />

      <form
        noValidate
        onSubmit={handleSubmit}
        className="flex min-h-0 flex-auto flex-col"
      >
        <header className="flex shrink-0 items-start justify-between gap-3 px-5 pt-3 sm:px-6 sm:pt-5">
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full",
                isDanger
                  ? "bg-expense-soft text-expense-strong"
                  : "bg-subtle-strong text-ink-secondary",
              )}
            >
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-base font-semibold leading-6 tracking-tight text-ink sm:text-[17px]"
              >
                {title}
              </h2>
              {description ? (
                <p
                  id={descriptionId}
                  className="mt-1 text-[13px] leading-relaxed text-ink-secondary"
                >
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={requestCancel}
            disabled={pending}
            aria-label="Close"
            className="focus-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 sm:size-8"
          >
            <X className="size-[18px]" aria-hidden="true" />
          </button>
        </header>

        <div className="flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto px-5 py-4 sm:px-6">
          {children}
          {error ? (
            <FormAlert tone="error" title={errorTitle} description={error} />
          ) : null}
        </div>

        <div className="grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:flex sm:justify-end sm:px-6 sm:pb-4">
          <Button
            ref={cancelButtonRef}
            variant="secondary"
            onClick={requestCancel}
            disabled={pending}
            className="h-11 w-full sm:h-10 sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <button
            type="submit"
            disabled={pending}
            className={cn(
              "focus-ring inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-medium transition-colors duration-150 sm:h-10 sm:w-auto sm:min-w-[112px]",
              pending
                ? "cursor-not-allowed bg-line text-ink-secondary"
                : isDanger
                  ? "bg-expense-strong text-on-brand hover:bg-expense"
                  : "bg-brand-strong text-on-brand hover:bg-brand-strong-hover",
            )}
          >
            {pending ? <Spinner className="size-4" /> : null}
            {pending ? (pendingLabel ?? `${confirmLabel}…`) : confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
