"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleAlert,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/segmented-control";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { createCategory, updateCategory } from "@/lib/api/categories";
import type { Category, TransactionType } from "@/lib/api/types";
import {
  mapCreateCategoryError,
  mapUpdateCategoryError,
} from "@/lib/auth/errors";
import {
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_NAME_MIN_LENGTH,
  DUPLICATE_CATEGORY_NAME_MESSAGE,
  buildCategoryCreateInput,
  buildCategoryUpdateInput,
  hasDuplicateCategoryName,
  validateCategoryForm,
  type CategoryFormErrors,
  type CategoryFormField,
  type CategoryFormValues,
} from "@/lib/categories";
import { cn } from "@/lib/utils";

interface CategoryFormDialogProps {
  onClose: () => void;
  /** Called with the created or updated category after a successful save. */
  onSaved: (category: Category) => void;
  /** When provided, the dialog edits this category instead of creating one. */
  category?: Category;
  /** Type preselected when creating from a section's "Add one" link. */
  initialType?: TransactionType;
  /** Loaded categories used for the case-insensitive duplicate-name check. */
  existingCategories?: ReadonlyArray<Pick<Category, "id" | "name" | "type">>;
}

const TYPE_SEGMENT_OPTIONS: ReadonlyArray<
  SegmentedControlOption<TransactionType>
> = [
  {
    value: "EXPENSE",
    label: "Expense",
    icon: ArrowUpRight,
    tone: "expense",
  },
  {
    value: "INCOME",
    label: "Income",
    icon: ArrowDownLeft,
    tone: "income",
  },
];

function validateCategoryFormValues(
  values: CategoryFormValues,
  category: Category | undefined,
  existingCategories: ReadonlyArray<Pick<Category, "id" | "name" | "type">>
    | undefined,
): CategoryFormErrors {
  const errors = validateCategoryForm(values);
  if (
    !errors.name &&
    existingCategories &&
    hasDuplicateCategoryName(
      existingCategories,
      values.name,
      values.type,
      category?.id,
    )
  ) {
    errors.name = DUPLICATE_CATEGORY_NAME_MESSAGE;
  }
  return errors;
}

const CLOSE_ANIMATION_MS = 180;

const fieldBaseClassName =
  "focus-ring w-full min-w-0 rounded-input border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70";
const inputClassName = cn(fieldBaseClassName, "h-11 sm:h-10");
const textareaClassName = cn(
  fieldBaseClassName,
  "min-h-[4.5rem] resize-y py-2.5 leading-relaxed",
);
const errorFieldClassName =
  "border-expense/70 hover:border-expense focus:border-expense";
const fieldLabelClassName = "block text-[13px] font-medium leading-4 text-ink";
const fieldErrorClassName = "mt-1.5 text-xs leading-snug text-expense";
const fieldHintClassName = "mt-1.5 text-xs leading-snug text-ink-secondary";

function pickCategoryFieldErrors(
  fieldErrors?: Record<string, string>,
): Partial<Record<CategoryFormField, string>> {
  if (!fieldErrors) return {};
  const picked: Partial<Record<CategoryFormField, string>> = {};
  for (const field of ["name", "description", "type"] as const) {
    const message = fieldErrors[field];
    if (typeof message === "string" && message.trim()) {
      picked[field] = message;
    }
  }
  return picked;
}

/**
 * Compact modal form for adding or editing a category: centered dialog on
 * desktop/tablet, bottom sheet below 640px. Mounted only while open, so every
 * opening starts with a fresh form (or the saved category values when editing).
 */
export function CategoryFormDialog({
  onClose,
  onSaved,
  category,
  initialType,
  existingCategories,
}: CategoryFormDialogProps) {
  const isEditing = category !== undefined;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const submittingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const formId = useId();
  const router = useRouter();
  const { notify } = useToast();

  const [values, setValues] = useState<CategoryFormValues>(() =>
    category
      ? {
          name: category.name,
          description: category.description ?? "",
          type: category.type,
        }
      : { name: "", description: "", type: initialType ?? "EXPENSE" },
  );
  const [touched, setTouched] = useState<
    Partial<Record<"name" | "description", boolean>>
  >({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<
    Partial<Record<CategoryFormField, string>>
  >({});

  const clientErrors = useMemo(
    () => validateCategoryFormValues(values, category, existingCategories),
    [values, category, existingCategories],
  );
  const hasChanges = useMemo(() => {
    if (!category) return true;
    return Object.keys(buildCategoryUpdateInput(category, values)).length > 0;
  }, [category, values]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();
    nameRef.current?.focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  // Keep the focused field visible when an on-screen keyboard resizes the viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    function ensureFocusedVisible() {
      const active = document.activeElement;
      if (active instanceof HTMLElement && dialogRef.current?.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    }

    viewport.addEventListener("resize", ensureFocusedVisible);
    return () => viewport.removeEventListener("resize", ensureFocusedVisible);
  }, []);

  const ids = {
    title: `${formId}-title`,
    typeError: `${formId}-type-error`,
    name: `${formId}-name`,
    nameHint: `${formId}-name-hint`,
    nameError: `${formId}-name-error`,
    description: `${formId}-description`,
    descriptionHint: `${formId}-description-hint`,
    descriptionError: `${formId}-description-error`,
  };

  function setField(field: "name" | "description", value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (submitError) setSubmitError(null);
    setServerFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function handleTypeChange(type: TransactionType) {
    setValues((current) =>
      current.type === type ? current : { ...current, type },
    );
    if (submitError) setSubmitError(null);
    setServerFieldErrors((current) => {
      if (!current.type) return current;
      const next = { ...current };
      delete next.type;
      return next;
    });
  }

  function markTouched(field: "name" | "description") {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  function visibleClientError(field: "name" | "description"): string | undefined {
    return touched[field] || attemptedSubmit ? clientErrors[field] : undefined;
  }

  const nameError = serverFieldErrors.name ?? visibleClientError("name");
  const descriptionError =
    serverFieldErrors.description ?? visibleClientError("description");
  const typeError = serverFieldErrors.type;

  function requestClose() {
    if (submittingRef.current || submitting || closing) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      onClose();
      return;
    }

    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, CLOSE_ANIMATION_MS);
  }

  function handleFocusCapture() {
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = window.setTimeout(() => {
      scrollTimerRef.current = null;
      const active = document.activeElement;
      if (active instanceof HTMLElement && dialogRef.current?.contains(active)) {
        active.scrollIntoView({ block: "nearest" });
      }
    }, 250);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || closing) return;

    setAttemptedSubmit(true);
    if (submitError) setSubmitError(null);

    const currentErrors = validateCategoryFormValues(
      values,
      category,
      existingCategories,
    );
    if (Object.keys(currentErrors).length > 0) {
      if (currentErrors.name) nameRef.current?.focus();
      else if (currentErrors.description) descriptionRef.current?.focus();
      return;
    }

    if (category) {
      const updateInput = buildCategoryUpdateInput(category, values);
      if (Object.keys(updateInput).length === 0) return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setServerFieldErrors({});

    try {
      const result = category
        ? await updateCategory(
            category.id,
            buildCategoryUpdateInput(category, values),
          )
        : await createCategory(buildCategoryCreateInput(values));
      // The parent closes the dialog (returning focus to the opener), shows
      // the success toast and refreshes the list.
      onSaved(result.category);
    } catch (error) {
      const friendly = category
        ? mapUpdateCategoryError(error)
        : mapCreateCategoryError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      // Keep the dialog open with the entered values and surface both an
      // inline error and a toast.
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitError(friendly.message);
      const fieldErrors = pickCategoryFieldErrors(friendly.fieldErrors);
      if (Object.keys(fieldErrors).length > 0) setServerFieldErrors(fieldErrors);
      notify(category ? "Couldn't update category" : "Couldn't add category", {
        description: friendly.message,
        tone: "error",
      });
    }
  }

  const submitDisabled = submitting || (isEditing && !hasChanges);
  const submitLabel = isEditing
    ? submitting
      ? "Saving…"
      : "Save changes"
    : submitting
      ? "Adding…"
      : "Add category";

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={ids.title}
      aria-busy={submitting || undefined}
      onCancel={(event) => {
        // Handle Escape ourselves so focus return and the submitting guard
        // follow the same path as the close button.
        event.preventDefault();
        requestClose();
      }}
      onMouseDown={(event) => {
        if (event.target === dialogRef.current) requestClose();
      }}
      className={cn(
        // Mobile: full-width bottom sheet anchored to the bottom edge.
        "fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none max-h-[90dvh] flex-col overflow-hidden rounded-t-card rounded-b-none border-x border-t border-line bg-surface p-0 text-ink shadow-dialog",
        "open:flex",
        // Desktop/tablet: compact centered dialog, height from content.
        "sm:inset-0 sm:m-auto sm:max-h-[min(85vh,560px)] sm:w-[min(440px,calc(100vw-2rem))] sm:max-w-none sm:rounded-card sm:border",
        "backdrop:bg-overlay",
        closing
          ? "animate-sheet-out backdrop:animate-fade-out sm:animate-dialog-out"
          : "animate-sheet-in backdrop:animate-fade-in sm:animate-dialog-in",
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
        onFocusCapture={handleFocusCapture}
        className="flex min-h-0 flex-auto flex-col"
      >
        {/* Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 px-5 pt-2 sm:px-6 sm:pt-5">
          <h2
            id={ids.title}
            className="min-w-0 text-base font-semibold leading-6 tracking-tight text-ink sm:text-[17px]"
          >
            {isEditing ? "Edit category" : "Add category"}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            disabled={submitting}
            aria-label="Close"
            className="focus-ring -mr-2 flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 sm:size-8"
          >
            <X className="size-[18px]" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-3 pt-3 sm:px-6">
          {/* Category type segmented control */}
          <div className="shrink-0">
            <SegmentedControl
              value={values.type}
              options={TYPE_SEGMENT_OPTIONS}
              onChange={handleTypeChange}
              ariaLabel="Category type"
              describedBy={typeError ? ids.typeError : undefined}
              disabled={submitting}
              className="w-full"
            />
            {typeError ? (
              <p id={ids.typeError} className={fieldErrorClassName}>
                {typeError}
              </p>
            ) : null}
          </div>

          {/* Name */}
          <div className="shrink-0">
            <label htmlFor={ids.name} className={fieldLabelClassName}>
              Name
            </label>
            <input
              ref={nameRef}
              id={ids.name}
              name="name"
              type="text"
              maxLength={CATEGORY_NAME_MAX_LENGTH}
              placeholder="e.g. Groceries"
              autoComplete="off"
              value={values.name}
              disabled={submitting}
              onChange={(event) => setField("name", event.target.value)}
              onBlur={() => markTouched("name")}
              aria-required="true"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? ids.nameError : ids.nameHint}
              className={cn(
                inputClassName,
                "mt-1.5",
                nameError && errorFieldClassName,
              )}
            />
            {nameError ? (
              <p id={ids.nameError} className={fieldErrorClassName}>
                {nameError}
              </p>
            ) : (
              <p id={ids.nameHint} className={fieldHintClassName}>
                {CATEGORY_NAME_MIN_LENGTH}–{CATEGORY_NAME_MAX_LENGTH} characters.
              </p>
            )}
          </div>

          {/* Description */}
          <div className="shrink-0">
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor={ids.description} className={fieldLabelClassName}>
                Description{" "}
                <span className="font-normal text-ink-secondary">(optional)</span>
              </label>
              <span
                id={ids.descriptionHint}
                className="text-xs tabular-nums text-ink-secondary"
              >
                {values.description.length} / {CATEGORY_DESCRIPTION_MAX_LENGTH}
              </span>
            </div>
            <textarea
              ref={descriptionRef}
              id={ids.description}
              name="description"
              rows={2}
              maxLength={CATEGORY_DESCRIPTION_MAX_LENGTH}
              placeholder="e.g. Weekly groceries and household essentials"
              value={values.description}
              disabled={submitting}
              onChange={(event) => setField("description", event.target.value)}
              onBlur={() => markTouched("description")}
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={
                descriptionError ? ids.descriptionError : ids.descriptionHint
              }
              className={cn(
                textareaClassName,
                "mt-1.5",
                descriptionError && errorFieldClassName,
              )}
            />
            {descriptionError ? (
              <p id={ids.descriptionError} className={fieldErrorClassName}>
                {descriptionError}
              </p>
            ) : null}
          </div>
        </div>

        {submitError ? (
          <div className="shrink-0 px-5 pb-3 sm:px-6">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-input border border-expense/25 bg-expense-soft px-3 py-2 text-xs font-medium leading-snug text-expense-strong"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{submitError}</p>
            </div>
          </div>
        ) : null}

        {/* Footer */}
        <div className="grid shrink-0 grid-cols-2 items-center gap-2 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex sm:justify-end sm:px-6 sm:pb-4">
          <Button
            variant="secondary"
            onClick={requestClose}
            disabled={submitting}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <button
            type="submit"
            disabled={submitDisabled}
            title={isEditing && !hasChanges ? "No changes to save" : undefined}
            className={cn(
              "focus-ring inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-medium transition-colors duration-150 sm:h-10 sm:w-auto sm:min-w-[112px]",
              submitDisabled
                ? "cursor-not-allowed bg-line text-ink-secondary"
                : "bg-brand-strong text-on-brand hover:bg-brand-strong-hover",
            )}
          >
            {submitting ? <Spinner className="size-4" /> : null}
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
