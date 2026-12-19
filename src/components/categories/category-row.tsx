"use client";

import {
  CircleQuestionMark,
  Ellipsis,
  List,
  Pencil,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { CategoryIcon } from "@/components/dashboard/category-icon";
import { useCurrency } from "@/components/layout/currency-provider";
import { Skeleton } from "@/components/ui/skeleton";
import type { Category, CategoryExpense } from "@/lib/api/types";
import { formatCategorySpendingShare } from "@/lib/categories";
import { cn } from "@/lib/utils";

const desktopActionClassName =
  "focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150";

const menuItemClassName =
  "focus-ring flex h-11 w-full items-center gap-2 rounded-control px-3 text-left text-sm transition-colors duration-150";

function CategoryIconChip({
  categoryName,
  uncategorized = false,
}: {
  categoryName?: string;
  uncategorized?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-full bg-subtle-strong text-ink-secondary"
    >
      {uncategorized ? (
        <CircleQuestionMark className="size-[18px]" />
      ) : (
        <CategoryIcon categoryName={categoryName} className="size-[18px]" />
      )}
    </span>
  );
}

interface SpendingCellProps {
  spending: CategoryExpense | undefined;
  loading: boolean;
}

/**
 * Right-aligned spending amount for expense rows with the share percentage
 * underneath (hidden below `lg` so tablet rows never get crowded). Loading
 * shows a small skeleton bar in the amount slot; no spending shows a muted
 * em dash. Amounts are unsigned and use the shared currency formatter.
 */
function SpendingCell({ spending, loading }: SpendingCellProps) {
  const currency = useCurrency();

  if (loading) {
    return (
      <div className="flex shrink-0 flex-col items-end justify-center">
        <Skeleton className="h-4 w-16" />
      </div>
    );
  }

  const hasAmount =
    spending !== undefined &&
    !currency.isZeroAmount(spending.totalAmount) &&
    !currency.isNegativeAmount(spending.totalAmount);

  if (!spending || !hasAmount) {
    return (
      <div className="flex shrink-0 flex-col items-end justify-center">
        <span
          title="No spending in this period"
          className="text-sm font-medium text-ink-secondary"
        >
          <span aria-hidden="true">—</span>
          <span className="sr-only">No spending in this period</span>
        </span>
      </div>
    );
  }

  const amountLabel = currency.formatCurrency(spending.totalAmount);
  // A positive amount always has a positive share, even when a tiny
  // percentage rounds to "0.00" on the backend.
  const formattedShare = formatCategorySpendingShare(spending.percentage);
  const shareLabel = formattedShare === "0%" ? "<1%" : formattedShare;

  return (
    <div className="flex shrink-0 flex-col items-end justify-center text-right">
      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-ink">
        {amountLabel}
      </span>
      <span className="mt-0.5 hidden text-xs tabular-nums text-ink-secondary lg:block">
        {shareLabel}
      </span>
    </div>
  );
}

interface RowMenuProps {
  category: Category;
  transactionsHref: string;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}

/** Mobile-only 44px "⋯" trigger with a compact View / Edit / Delete menu. */
function RowMenu({ category, transactionsHref, onEdit, onDelete }: RowMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]')
      ?.focus();
  }, [open]);

  function handleMenuAction(action: (category: Category) => void) {
    // Move focus back to the row trigger before opening the dialog so it
    // becomes the dialog's opener and regains focus when the dialog closes.
    triggerRef.current?.focus();
    setOpen(false);
    action(category);
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    const active = document.activeElement;
    const currentIndex = active instanceof HTMLElement ? items.indexOf(active) : -1;
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % items.length;
    } else if (event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = items.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    items[nextIndex]?.focus();
  }

  function handleMenuBlur(event: ReactFocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setOpen(false);
  }

  const menuLabel = `Actions for ${category.name}`;

  return (
    <div
      className="relative shrink-0 md:hidden"
      onBlur={handleMenuBlur}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="focus-ring inline-flex size-11 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
      >
        <Ellipsis className="size-5" aria-hidden="true" />
      </button>

      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={menuLabel}
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 top-[calc(100%-0.25rem)] z-30 w-44 animate-fade-in rounded-xl border border-line bg-surface p-1 shadow-popover motion-reduce:animate-none"
        >
          <Link
            href={transactionsHref}
            role="menuitem"
            onClick={() => setOpen(false)}
            className={cn(menuItemClassName, "text-ink hover:bg-subtle")}
          >
            <List className="size-4 text-ink-secondary" aria-hidden="true" />
            View transactions
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction(onEdit)}
            className={cn(menuItemClassName, "text-ink hover:bg-subtle")}
          >
            <Pencil className="size-4 text-ink-secondary" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => handleMenuAction(onDelete)}
            className={cn(
              menuItemClassName,
              "text-expense-strong hover:bg-expense-soft",
            )}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}

interface CategoryRowProps {
  category: Category;
  /** Matching spending row for the selected period, if any. */
  spending: CategoryExpense | undefined;
  spendingLoading: boolean;
  transactionsHref: string;
  selected: boolean;
  onToggleSelect: (category: Category) => void;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}

/** One category row: checkbox, icon, linked name + description, spending and actions. */
export function CategoryRow({
  category,
  spending,
  spendingLoading,
  transactionsHref,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
}: CategoryRowProps) {
  const isExpense = category.type === "EXPENSE";

  return (
    <li className="group relative flex min-h-[60px] items-center gap-2 px-4 py-2.5 transition-colors duration-150 hover:bg-subtle sm:gap-3 sm:px-6">
      <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center md:size-8">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(category)}
          aria-label={`Select ${category.name}`}
          className="focus-ring size-4 shrink-0 cursor-pointer accent-brand-strong"
        />
      </label>
      <CategoryIconChip categoryName={category.name} />

      <div className="min-w-0 flex-1">
        <Link
          href={transactionsHref}
          title={category.name}
          className="focus-ring block truncate rounded-sm text-sm font-medium text-ink underline-offset-2 hover:underline focus-visible:underline"
        >
          {category.name}
        </Link>
        {category.description ? (
          <p
            title={category.description}
            className="mt-0.5 truncate text-[13px] leading-5 text-ink-secondary"
          >
            {category.description}
          </p>
        ) : null}
      </div>

      {isExpense ? (
        <SpendingCell spending={spending} loading={spendingLoading} />
      ) : null}

      <div className="hidden shrink-0 items-center gap-0.5 opacity-60 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 md:flex [@media(hover:none)]:opacity-100">
        <Link
          href={transactionsHref}
          aria-label={`View transactions for ${category.name}`}
          title="View transactions"
          className={cn(
            desktopActionClassName,
            "hover:bg-subtle-strong hover:text-ink",
          )}
        >
          <List className="size-4" aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => onEdit(category)}
          aria-label={`Edit ${category.name}`}
          aria-haspopup="dialog"
          title="Edit category"
          className={cn(
            desktopActionClassName,
            "hover:bg-subtle-strong hover:text-ink",
          )}
        >
          <Pencil className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(category)}
          aria-label={`Delete ${category.name}`}
          aria-haspopup="dialog"
          title="Delete category"
          className={cn(
            desktopActionClassName,
            "hover:bg-expense-soft hover:text-expense-strong",
          )}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>

      <RowMenu
        category={category}
        transactionsHref={transactionsHref}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </li>
  );
}

interface UncategorizedRowProps {
  spending: CategoryExpense;
}

/**
 * Pinned bottom row of the Expense section for spending with no category.
 * It cannot be edited or deleted; the Transactions page cannot filter
 * uncategorized transactions, so it renders no actions.
 */
export function UncategorizedRow({ spending }: UncategorizedRowProps) {
  return (
    <li className="flex min-h-[60px] items-center gap-2 px-4 py-2.5 transition-colors duration-150 hover:bg-subtle sm:gap-3 sm:px-6">
      <span aria-hidden="true" className="size-9 shrink-0 md:size-8" />
      <CategoryIconChip uncategorized />

      <div className="min-w-0 flex-1">
        <p
          title="Uncategorized"
          className="truncate text-sm font-medium text-ink"
        >
          Uncategorized
        </p>
        <p
          title="Transactions without a category"
          className="mt-0.5 truncate text-[13px] leading-5 text-ink-secondary"
        >
          Transactions without a category
        </p>
      </div>

      <SpendingCell spending={spending} loading={false} />
    </li>
  );
}
