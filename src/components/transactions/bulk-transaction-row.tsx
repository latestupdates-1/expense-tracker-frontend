"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  CircleAlert,
  Copy,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { useCurrency } from "@/components/layout/currency-provider";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/segmented-control";
import type {
  BulkErrorKey,
  BulkFieldName,
  BulkRow,
  BulkRowState,
} from "@/lib/bulk-transactions";
import { rowWithType } from "@/lib/bulk-transactions";
import type {
  TransactionCategory,
  TransactionType,
} from "@/lib/api/types";
import {
  MAX_DESCRIPTION_LENGTH,
  sanitizeAmountInput,
} from "@/lib/transaction-form";
import { cn } from "@/lib/utils";

export interface BulkTransactionRowProps {
  row: BulkRow;
  /** Zero-based visible position; used for "Transaction N" labels. */
  index: number;
  state: BulkRowState;
  categories: TransactionCategory[];
  categoriesLoading: boolean;
  /** True while a save is in flight: fields and row actions are disabled. */
  disabled: boolean;
  isMobile: boolean;
  /** Mobile card expansion state (ignored on tablet/desktop, always open). */
  expanded: boolean;
  canDuplicate: boolean;
  onUpdate: (patch: Partial<BulkRow>) => void;
  onBlurField: (field: BulkFieldName) => void;
  onToggleExpanded: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
  /** Enter (without modifiers) in the Amount field. */
  onAmountEnter: () => void;
  /** Field (not the summary toggle) focus enters or leaves this row. */
  onFocusWithinChange: (focused: boolean) => void;
}

const TYPE_OPTIONS: ReadonlyArray<SegmentedControlOption<TransactionType>> = [
  { value: "EXPENSE", label: "Expense", tone: "expense" },
  { value: "INCOME", label: "Income", tone: "income" },
];

const inputClassName =
  "focus-ring h-11 w-full min-w-0 rounded-input border border-line bg-surface px-2.5 text-sm text-ink placeholder:text-ink-muted transition-colors duration-150 hover:border-line-strong focus:border-brand disabled:cursor-not-allowed disabled:bg-subtle-strong disabled:text-ink-secondary disabled:opacity-70 md:h-10";

const errorInputClassName =
  "border-expense/70 hover:border-expense focus:border-expense";

const fieldLabelClassName =
  "mb-1.5 block text-xs font-medium leading-4 text-ink-secondary";

const menuItemBaseClassName =
  "focus-ring flex h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:text-ink-muted disabled:hover:bg-transparent md:h-10";

/**
 * One editable transaction row, shared by every breakpoint:
 * - below 768px it renders as a collapsible card with a summary header;
 * - 768–1023px CSS grid packs it into two lines;
 * - 1024px+ CSS grid lays all fields on one line.
 * DOM/tab order is always Type, Date, Description, Category, Amount, actions.
 */
export function BulkTransactionRow({
  row,
  index,
  state,
  categories,
  categoriesLoading,
  disabled,
  isMobile,
  expanded,
  canDuplicate,
  onUpdate,
  onBlurField,
  onToggleExpanded,
  onDuplicate,
  onRemove,
  onAmountEnter,
  onFocusWithinChange,
}: BulkTransactionRowProps) {
  const currency = useCurrency();
  const fieldId = useId();
  const errorId = `${fieldId}-error`;
  const bodyId = `${fieldId}-body`;
  const typeLabelId = `${fieldId}-type-label`;

  const ids = {
    type: `${fieldId}-type`,
    date: `${fieldId}-date`,
    description: `${fieldId}-description`,
    category: `${fieldId}-category`,
    amount: `${fieldId}-amount`,
  };

  const [menuOpenState, setMenuOpen] = useState(false);
  // A save in flight hides the menu without an effect (and disables the button).
  const menuOpen = menuOpenState && !disabled;
  const menuRootRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuItemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const { errors } = state;
  const hasError = (key: BulkErrorKey) => Boolean(errors[key]);

  const amountPlaceholder = useMemo(
    () => currency.minorUnitsToDecimalString(0n),
    [currency],
  );

  const filteredCategories = useMemo(
    () => categories.filter((category) => category.type === row.type),
    [categories, row.type],
  );

  // Close on outside click / Escape and focus the first item on open.
  useEffect(() => {
    if (!menuOpen) return;

    const frame = window.requestAnimationFrame(() => {
      const first = menuItemRefs.current.find(
        (item) => item !== null && !item.disabled,
      );
      first?.focus();
    });

    function handlePointerDown(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        menuRootRef.current &&
        !menuRootRef.current.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = menuItemRefs.current.filter(
      (item): item is HTMLButtonElement => item !== null && !item.disabled,
    );
    if (items.length === 0) return;
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next = items[(current + delta + items.length) % items.length];
    next?.focus();
  }

  function handleTypeChange(type: TransactionType) {
    const next = rowWithType(row, type, categories);
    if (next === row) return;
    const patch: Partial<BulkRow> = { type: next.type };
    if (next.categoryId !== row.categoryId) {
      patch.categoryId = next.categoryId;
    }
    onUpdate(patch);
  }

  function handleAmountKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (
      event.key !== "Enter" ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    onAmountEnter();
  }

  function handleDuplicateClick() {
    setMenuOpen(false);
    onDuplicate();
  }

  function handleRemoveClick() {
    setMenuOpen(false);
    onRemove();
  }

  const isIncome = row.type === "INCOME";
  const TypeIcon = isIncome ? ArrowDownLeft : ArrowUpRight;
  const trimmedDescription = row.description.trim();
  const summaryDescription = trimmedDescription || "No description";
  const summaryCategory = row.categoryId
    ? categories.find((category) => category.id === row.categoryId)?.name ??
      "No category"
    : "No category";
  const parsedAmount =
    row.amount.trim() !== ""
      ? currency.parseDecimalToMinorUnits(row.amount.trim())
      : null;
  const hasSummaryAmount = parsedAmount !== null && parsedAmount > 0n;
  const summaryAmount = hasSummaryAmount
    ? currency.formatSignedAmount(row.amount.trim(), row.type)
    : "—";
  const summaryAriaLabel = `Transaction ${index + 1}: ${
    isIncome ? "Income" : "Expense"
  }, ${summaryDescription}, ${summaryCategory}, ${summaryAmount}`;

  const showBody = !isMobile || expanded;

  return (
    <div
      role="group"
      aria-label={`Transaction ${index + 1}`}
      aria-describedby={errors.row ? errorId : undefined}
      data-bulk-row-id={row.id}
      onFocus={(event) => {
        const target = event.target;
        if (
          target instanceof HTMLElement &&
          target.closest("[data-bulk-summary]")
        ) {
          return;
        }
        onFocusWithinChange(true);
      }}
      onBlur={(event) => {
        const next = event.relatedTarget;
        const nextElement = next instanceof HTMLElement ? next : null;
        const staysInFields =
          nextElement !== null &&
          event.currentTarget.contains(nextElement) &&
          !nextElement.closest("[data-bulk-summary]");
        if (!staysInFields) onFocusWithinChange(false);
      }}
      className={cn(
        isMobile
          ? cn(
              "rounded-card border border-line bg-surface shadow-card",
              // Collapsed cards are just the one-line summary (~56px tall);
              // expanded cards pad their content instead.
              expanded ? "p-3" : "p-0",
            )
          : "px-4 py-3.5",
      )}
    >
      {isMobile ? (
        <button
          type="button"
          data-bulk-summary=""
          onClick={onToggleExpanded}
          aria-expanded={expanded}
          aria-controls={expanded ? bodyId : undefined}
          aria-label={`${summaryAriaLabel}, ${
            expanded ? "expanded" : "collapsed"
          }`}
          className={cn(
            "focus-ring flex min-h-14 w-full items-center gap-2.5 rounded-input text-left",
            !expanded && "px-3",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-full",
              isIncome
                ? "bg-income-soft text-income-strong"
                : "bg-expense-soft text-expense-strong",
            )}
          >
            <TypeIcon className="size-4" strokeWidth={2.25} />
          </span>
          <span
            aria-hidden="true"
            className="min-w-0 flex-1 truncate text-sm font-medium text-ink"
          >
            {summaryDescription}
          </span>
          <span
            aria-hidden="true"
            className="max-w-[32%] shrink-0 truncate text-xs text-ink-secondary"
          >
            {summaryCategory}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "shrink-0 text-sm font-semibold tabular-nums",
              !hasSummaryAmount
                ? "text-ink-secondary"
                : isIncome
                  ? "text-income-strong"
                  : "text-expense",
            )}
          >
            {summaryAmount}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 text-ink-secondary transition-transform duration-150 motion-reduce:transition-none",
              expanded && "rotate-180",
            )}
          />
        </button>
      ) : null}

      {showBody ? (
        <div
          id={bodyId}
          className={cn(
            "bulk-row-grid",
            isMobile && "mt-3 border-t border-line pt-3",
          )}
        >
          {/* Type */}
          <div
            className="bulk-row-type min-w-0"
            data-bulk-field="type"
          >
            <span id={typeLabelId} className={fieldLabelClassName}>
              Type
            </span>
            <SegmentedControl
              id={ids.type}
              value={row.type}
              options={TYPE_OPTIONS}
              onChange={handleTypeChange}
              ariaLabel={`Transaction ${index + 1} type`}
              describedBy={hasError("type") ? errorId : undefined}
              disabled={disabled}
              compact
              heightClassName="h-12 md:h-10"
              invalid={hasError("type")}
              className="w-full md:w-auto"
            />
          </div>

          {/* Date */}
          <div
            className="bulk-row-date min-w-0"
            data-bulk-field="transactionDate"
          >
            <label htmlFor={ids.date} className={fieldLabelClassName}>
              Date
            </label>
            <input
              id={ids.date}
              type="date"
              value={row.transactionDate}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({ transactionDate: event.target.value })
              }
              onBlur={() => onBlurField("transactionDate")}
              aria-label={`Transaction ${index + 1} date`}
              aria-required="true"
              aria-invalid={hasError("transactionDate") || undefined}
              aria-describedby={
                hasError("transactionDate") ? errorId : undefined
              }
              className={cn(
                inputClassName,
                "tabular-nums [color-scheme:light]",
                errors.transactionDate && errorInputClassName,
              )}
            />
          </div>

          {/* Description */}
          <div
            className="bulk-row-desc min-w-0"
            data-bulk-field="description"
          >
            <label htmlFor={ids.description} className={fieldLabelClassName}>
              Description
            </label>
            <input
              id={ids.description}
              type="text"
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="e.g. Lunch with the team"
              autoComplete="off"
              value={row.description}
              disabled={disabled}
              onChange={(event) =>
                onUpdate({ description: event.target.value })
              }
              onBlur={() => onBlurField("description")}
              aria-label={`Transaction ${index + 1} description`}
              aria-required="true"
              aria-invalid={hasError("description") || undefined}
              aria-describedby={hasError("description") ? errorId : undefined}
              className={cn(
                inputClassName,
                errors.description && errorInputClassName,
              )}
            />
          </div>

          {/* Category */}
          <div
            className="bulk-row-category min-w-0"
            data-bulk-field="categoryId"
          >
            <label htmlFor={ids.category} className={fieldLabelClassName}>
              Category{" "}
              <span className="font-normal text-ink-muted">(optional)</span>
            </label>
            <div className="relative">
              <select
                id={ids.category}
                value={row.categoryId}
                disabled={disabled || categoriesLoading}
                onChange={(event) =>
                  onUpdate({ categoryId: event.target.value })
                }
                aria-label={`Transaction ${index + 1} category`}
                aria-invalid={hasError("categoryId") || undefined}
                aria-describedby={
                  hasError("categoryId") ? errorId : undefined
                }
                className={cn(
                  inputClassName,
                  "appearance-none pr-8",
                  errors.categoryId && errorInputClassName,
                )}
              >
                <option value="">
                  {categoriesLoading ? "Loading…" : "No category"}
                </option>
                {filteredCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-secondary"
              />
            </div>
          </div>

          {/* Amount */}
          <div
            className="bulk-row-amount min-w-0"
            data-bulk-field="amount"
          >
            <label htmlFor={ids.amount} className={fieldLabelClassName}>
              Amount
            </label>
            <div
              className={cn(
                "has-focus-ring flex h-11 w-full min-w-0 items-center rounded-input border border-line bg-surface transition-colors duration-150 hover:border-line-strong focus-within:border-brand md:h-10",
                errors.amount && errorInputClassName,
                disabled &&
                  "cursor-not-allowed border-line bg-subtle-strong opacity-70 hover:border-line",
              )}
            >
              <span
                aria-hidden="true"
                className="shrink-0 select-none pl-2.5 pr-1 text-sm text-ink-secondary"
              >
                {currency.symbol}
              </span>
              <input
                id={ids.amount}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                placeholder={amountPlaceholder}
                value={row.amount}
                disabled={disabled}
                onChange={(event) =>
                  onUpdate({
                    amount: sanitizeAmountInput(
                      event.target.value,
                      currency.fractionDigits,
                    ),
                  })
                }
                onBlur={() => onBlurField("amount")}
                onKeyDown={handleAmountKeyDown}
                aria-label={`Transaction ${index + 1} amount`}
                aria-required="true"
                aria-invalid={hasError("amount") || undefined}
                aria-describedby={hasError("amount") ? errorId : undefined}
                className="h-full w-full min-w-0 flex-1 rounded-input bg-transparent px-0 pr-2.5 text-sm text-ink outline-none placeholder:text-ink-muted tabular-nums disabled:cursor-not-allowed disabled:text-ink-secondary"
              />
            </div>
          </div>

          {/* Row actions menu */}
          <div
            className="bulk-row-actions relative flex items-end justify-end"
            ref={menuRootRef}
          >
            <button
              ref={menuButtonRef}
              type="button"
              disabled={disabled}
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={`Transaction ${index + 1} actions`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="focus-ring flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 md:size-10"
            >
              <MoreHorizontal className="size-5" aria-hidden="true" />
            </button>
            {menuOpen ? (
              <div
                role="menu"
                aria-label={`Transaction ${index + 1} actions`}
                onKeyDown={handleMenuKeyDown}
                className="absolute right-0 top-full z-40 mt-1 w-44 rounded-control border border-line bg-surface p-1 shadow-popover md:bottom-full md:top-auto md:mb-1 md:mt-0"
              >
                <button
                  ref={(node) => {
                    menuItemRefs.current[0] = node;
                  }}
                  type="button"
                  role="menuitem"
                  disabled={disabled || !canDuplicate}
                  onClick={handleDuplicateClick}
                  className={cn(menuItemBaseClassName, "text-ink hover:bg-subtle-strong")}
                >
                  <Copy
                    className="size-4 shrink-0 text-ink-secondary"
                    aria-hidden="true"
                  />
                  Duplicate
                </button>
                <button
                  ref={(node) => {
                    menuItemRefs.current[1] = node;
                  }}
                  type="button"
                  role="menuitem"
                  disabled={disabled}
                  onClick={handleRemoveClick}
                  className={cn(
                    menuItemBaseClassName,
                    "text-expense-strong hover:bg-expense-soft",
                  )}
                >
                  <Trash2 className="size-4 shrink-0" aria-hidden="true" />
                  Remove
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.firstError ? (
        <p
          id={errorId}
          className="mt-2 flex items-start gap-1.5 text-xs font-medium leading-snug text-expense"
        >
          <CircleAlert
            className="mt-px size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{state.firstError.message}</span>
        </p>
      ) : null}
    </div>
  );
}
