"use client";

import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { createTransaction } from "@/lib/api/dashboard";
import { updateTransaction } from "@/lib/api/transactions";
import type {
  Transaction,
  TransactionCategory,
  TransactionType,
} from "@/lib/api/types";
import {
  mapCreateTransactionError,
  mapUpdateTransactionError,
} from "@/lib/auth/errors";
import { minorUnitsToDecimalString } from "@/lib/currency";
import {
  MAX_DESCRIPTION_LENGTH,
  amountForInput,
  buildTransactionInput,
  createValidationContext,
  localDateValue,
  sanitizeAmountInput,
  validateTransactionForm,
  type TransactionFormFieldName as FieldName,
  type TransactionFormValues as FormValues,
} from "@/lib/transaction-form";
import { cn } from "@/lib/utils";

interface AddTransactionDialogProps {
  categories: TransactionCategory[];
  onClose: () => void;
  /** Called with the created or updated transaction after a successful save. */
  onSaved: (transaction: Transaction) => void;
  /** When provided, the dialog edits this transaction instead of creating one. */
  transaction?: Transaction;
  /** Optional category-loading state; categories stay optional either way. */
  categoriesLoading?: boolean;
  /** Optional category-load failure message; retry is shown when provided. */
  categoriesError?: string | null;
  onRetryCategories?: () => void;
}

const TYPE_OPTIONS: ReadonlyArray<{ value: TransactionType; label: string }> = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
];

const CLOSE_ANIMATION_MS = 180;

const dialogInputClassName =
  "focus-ring h-11 w-full min-w-0 rounded-input border border-line bg-surface px-3 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70 sm:h-10";

const dialogErrorInputClassName =
  "border-expense/70 hover:border-expense focus:border-expense";

const fieldLabelClassName = "block text-[13px] font-medium leading-4 text-ink";

const fieldErrorClassName = "mt-1.5 text-xs leading-snug text-expense";

function amountSizeClass(length: number): string {
  if (length <= 8) return "text-[36px]";
  if (length <= 12) return "text-[28px]";
  return "text-[22px]";
}

/**
 * Compact modal form for recording an income or expense: centered short dialog
 * on desktop/tablet, bottom sheet below 640px.
 * Mounted only while open, so every opening starts with a fresh form and today's date.
 * The amount stays a decimal string from input through validation and submission.
 */
export function AddTransactionDialog({
  categories,
  onClose,
  onSaved,
  transaction,
  categoriesLoading = false,
  categoriesError = null,
  onRetryCategories,
}: AddTransactionDialogProps) {
  const isEditing = transaction !== undefined;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const formId = useId();
  const router = useRouter();
  const currency = useCurrency();
  const { notify } = useToast();
  const [todayValue] = useState(() => localDateValue(0));
  const [yesterdayValue] = useState(() => localDateValue(-1));
  const [values, setValues] = useState<FormValues>(() => {
    if (transaction) {
      return {
        type: transaction.type,
        amount: amountForInput(transaction.amount, currency.fractionDigits),
        description: transaction.description,
        categoryId: transaction.categoryId ?? "",
        transactionDate: transaction.transactionDate,
      };
    }
    return {
      type: "EXPENSE",
      amount: "",
      description: "",
      categoryId: "",
      transactionDate: todayValue,
    };
  });
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [closing, setClosing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const fractionDigits = currency.fractionDigits;
  const validation = useMemo(
    () => createValidationContext(fractionDigits),
    [fractionDigits],
  );
  const amountPlaceholder = useMemo(
    () => minorUnitsToDecimalString(0n, fractionDigits),
    [fractionDigits],
  );
  const errors = useMemo(
    () => validateTransactionForm(values, validation),
    [values, validation],
  );
  const isValid = Object.keys(errors).length === 0;
  const currencySymbol = currency.symbol;

  const filteredCategories = useMemo(
    () => categories.filter((category) => category.type === values.type),
    [categories, values.type],
  );

  const categoryErrorMessage =
    categoriesError === null
      ? null
      : categoriesError.trim() || "Couldn't load categories.";
  const showCategoryError = !categoriesLoading && categoryErrorMessage !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();
    amountRef.current?.focus();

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
    amount: `${formId}-amount`,
    amountError: `${formId}-amount-error`,
    description: `${formId}-description`,
    descriptionError: `${formId}-description-error`,
    category: `${formId}-category`,
    categoryError: `${formId}-category-error`,
    date: `${formId}-date`,
    dateError: `${formId}-date-error`,
  };

  function setField<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    if (submitError) setSubmitError(null);
  }

  function handleTypeChange(type: TransactionType) {
    setValues((current) => {
      if (current.type === type) return current;
      // Keep the category only when it still belongs to the new type.
      const categoryStillValid =
        current.categoryId !== "" &&
        categories.some(
          (category) => category.id === current.categoryId && category.type === type,
        );
      return {
        ...current,
        type,
        categoryId: categoryStillValid ? current.categoryId : "",
      };
    });
    if (submitError) setSubmitError(null);
  }

  function markTouched(field: FieldName) {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  function visibleError(field: FieldName): string | undefined {
    return touched[field] || attemptedSubmit ? errors[field] : undefined;
  }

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

  function handleAddSeveral() {
    if (submittingRef.current || submitting || closing) return;
    onClose();
    router.push("/transactions/bulk");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || closing) return;

    setAttemptedSubmit(true);
    const currentErrors = validateTransactionForm(values, validation);
    if (Object.keys(currentErrors).length > 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    // The amount stays a string until the API boundary; the backend expects a
    // JSON number.
    const input = buildTransactionInput(values);

    try {
      const result = transaction
        ? await updateTransaction(transaction.id, input)
        : await createTransaction(input);
      // The parent closes the dialog (returning focus to the opener), shows
      // the success toast and refreshes the list.
      onSaved(result.transaction);
    } catch (error) {
      const friendly = isEditing
        ? mapUpdateTransactionError(error)
        : mapCreateTransactionError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      // Keep the dialog open with the entered values and surface both an
      // inline error and a toast.
      submittingRef.current = false;
      setSubmitting(false);
      setSubmitError(friendly.message);
      notify(isEditing ? "Couldn't update transaction" : "Couldn't add transaction", {
        description: friendly.message,
        tone: "error",
      });
    }
  }

  const amountError = visibleError("amount");
  const descriptionError = visibleError("description");
  const dateError = visibleError("transactionDate");

  const amountDisplay = values.amount || amountPlaceholder;
  const amountFontClass = amountSizeClass(amountDisplay.length);
  const submitDisabled = !isValid || submitting;
  const submitLabel = isEditing
    ? submitting
      ? "Saving…"
      : "Save changes"
    : submitting
      ? "Adding…"
      : values.type === "INCOME"
        ? "Add income"
        : "Add expense";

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
        "sm:inset-0 sm:m-auto sm:max-h-[min(85vh,560px)] sm:w-[min(520px,calc(100vw-2rem))] sm:max-w-none sm:rounded-card sm:border",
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
            {isEditing ? "Edit transaction" : "Add transaction"}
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
          {/* Transaction type segmented control */}
          <div
            role="radiogroup"
            aria-label="Transaction type"
            className="grid h-10 shrink-0 grid-cols-2 gap-1 rounded-control bg-subtle-strong p-1"
          >
            {TYPE_OPTIONS.map((option) => {
              const checked = values.type === option.value;
              const isIncome = option.value === "INCOME";
              const Icon = isIncome ? ArrowDownLeft : ArrowUpRight;

              return (
                <label
                  key={option.value}
                  className={cn(
                    "has-focus-ring relative flex items-center justify-center gap-1.5 rounded-md border text-sm font-medium transition-colors duration-150",
                    checked
                      ? cn(
                          "border-line bg-surface shadow-card",
                          isIncome ? "text-income-strong" : "text-expense",
                        )
                      : "border-transparent bg-transparent text-ink-secondary hover:text-ink",
                    submitting ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                  )}
                >
                  <input
                    type="radio"
                    name={`${formId}-type`}
                    value={option.value}
                    role="radio"
                    aria-checked={checked}
                    checked={checked}
                    disabled={submitting}
                    onChange={() => handleTypeChange(option.value)}
                    className="sr-only"
                  />
                  <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                  <span>{option.label}</span>
                </label>
              );
            })}
          </div>

          {/* Amount hero */}
          <div className="shrink-0">
            <label htmlFor={ids.amount} className="sr-only">
              Amount
            </label>
            <div className="flex min-h-16 items-center justify-center gap-1.5 px-1">
              <span
                aria-hidden="true"
                className="shrink-0 select-none text-[22px] font-medium leading-none text-ink-secondary"
              >
                {currencySymbol}
              </span>
              <div className="relative inline-flex max-w-full items-center justify-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    "invisible whitespace-pre font-semibold leading-none tracking-tight tabular-nums",
                    amountFontClass,
                  )}
                >
                  {amountDisplay}
                </span>
                <input
                  ref={amountRef}
                  id={ids.amount}
                  name="amount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={amountPlaceholder}
                  value={values.amount}
                  disabled={submitting}
                  onChange={(event) =>
                    setField(
                      "amount",
                      sanitizeAmountInput(event.target.value, fractionDigits),
                    )
                  }
                  onBlur={() => markTouched("amount")}
                  aria-required="true"
                  aria-invalid={amountError ? true : undefined}
                  aria-describedby={amountError ? ids.amountError : undefined}
                  className={cn(
                    "focus-ring absolute inset-0 h-full w-full rounded-md border-0 bg-transparent p-0 text-center font-semibold leading-none tracking-tight text-ink outline-none placeholder:text-ink-muted tabular-nums disabled:opacity-70",
                    amountFontClass,
                  )}
                />
              </div>
            </div>
            {amountError ? (
              <p id={ids.amountError} className={cn(fieldErrorClassName, "text-center")}>
                {amountError}
              </p>
            ) : null}
          </div>

          {/* Description */}
          <div className="shrink-0">
            <label htmlFor={ids.description} className={fieldLabelClassName}>
              Description
            </label>
            <input
              id={ids.description}
              name="description"
              type="text"
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="e.g. Lunch with the team"
              autoComplete="off"
              value={values.description}
              disabled={submitting}
              onChange={(event) => setField("description", event.target.value)}
              onBlur={() => markTouched("description")}
              aria-required="true"
              aria-invalid={descriptionError ? true : undefined}
              aria-describedby={descriptionError ? ids.descriptionError : undefined}
              className={cn(
                dialogInputClassName,
                "mt-1.5",
                descriptionError && dialogErrorInputClassName,
              )}
            />
            {descriptionError ? (
              <p id={ids.descriptionError} className={fieldErrorClassName}>
                {descriptionError}
              </p>
            ) : null}
          </div>

          {/* Category and Date */}
          <div className="grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
            <div className="min-w-0">
              <label htmlFor={ids.category} className={fieldLabelClassName}>
                Category{" "}
                <span className="font-normal text-ink-secondary">(optional)</span>
              </label>
              <div className="relative mt-1.5">
                <select
                  id={ids.category}
                  name="categoryId"
                  value={values.categoryId}
                  disabled={submitting || categoriesLoading}
                  onChange={(event) => setField("categoryId", event.target.value)}
                  aria-describedby={showCategoryError ? ids.categoryError : undefined}
                  className={cn(dialogInputClassName, "appearance-none pr-9")}
                >
                  <option value="">{categoriesLoading ? "Loading…" : "No category"}</option>
                  {!categoriesLoading &&
                    filteredCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
                />
              </div>
              {showCategoryError ? (
                <p id={ids.categoryError} className={fieldErrorClassName}>
                  {categoryErrorMessage}
                  {onRetryCategories ? (
                    <>
                      {" "}
                      <button
                        type="button"
                        onClick={onRetryCategories}
                        disabled={submitting}
                        className="focus-ring rounded-sm font-medium underline underline-offset-2 hover:text-expense-strong disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Retry
                      </button>
                    </>
                  ) : null}
                </p>
              ) : null}
            </div>

            <div className="min-w-0">
              <label htmlFor={ids.date} className={fieldLabelClassName}>
                Date
              </label>
              <input
                id={ids.date}
                name="transactionDate"
                type="date"
                value={values.transactionDate}
                disabled={submitting}
                onChange={(event) => setField("transactionDate", event.target.value)}
                onBlur={() => markTouched("transactionDate")}
                aria-required="true"
                aria-invalid={dateError ? true : undefined}
                aria-describedby={dateError ? ids.dateError : undefined}
                className={cn(
                  dialogInputClassName,
                  "mt-1.5 tabular-nums [color-scheme:light]",
                  dateError && dialogErrorInputClassName,
                )}
              />
              <div
                role="group"
                aria-label="Quick date options"
                className="mt-1 flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setField("transactionDate", todayValue)}
                  disabled={submitting}
                  aria-pressed={values.transactionDate === todayValue}
                  className={cn(
                    "focus-ring inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 sm:h-6",
                    values.transactionDate === todayValue
                      ? "bg-brand-soft text-brand-strong"
                      : "text-ink-secondary hover:bg-subtle-strong hover:text-ink",
                  )}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setField("transactionDate", yesterdayValue)}
                  disabled={submitting}
                  aria-pressed={values.transactionDate === yesterdayValue}
                  className={cn(
                    "focus-ring inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 sm:h-6",
                    values.transactionDate === yesterdayValue
                      ? "bg-brand-soft text-brand-strong"
                      : "text-ink-secondary hover:bg-subtle-strong hover:text-ink",
                  )}
                >
                  Yesterday
                </button>
              </div>
              {dateError ? (
                <p id={ids.dateError} className={fieldErrorClassName}>
                  {dateError}
                </p>
              ) : null}
            </div>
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
        <div className="flex shrink-0 flex-col gap-1 border-t border-line px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:gap-2 sm:justify-end sm:px-6 sm:pb-4">
          {!isEditing ? (
            <button
              type="button"
              onClick={handleAddSeveral}
              disabled={submitting}
              className="focus-ring order-2 mx-auto inline-flex h-11 items-center justify-center gap-1.5 rounded-control px-2 text-sm font-medium text-ink-secondary transition-colors duration-150 hover:text-ink disabled:cursor-not-allowed disabled:opacity-60 sm:order-none sm:mr-auto sm:h-10"
            >
              Add several at once
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <div className="order-1 grid grid-cols-2 items-center gap-2 sm:contents">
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
        </div>
      </form>
    </dialog>
  );
}
