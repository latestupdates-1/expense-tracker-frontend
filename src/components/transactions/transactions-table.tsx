"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ellipsis,
  Pencil,
  Trash2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";

import { CategoryIcon } from "@/components/dashboard/category-icon";
import { useCurrency } from "@/components/layout/currency-provider";
import { Skeleton } from "@/components/ui/skeleton";
import type { Transaction } from "@/lib/api/types";
import { formatTransactionDate } from "@/lib/date";
import type { TransactionSortOption } from "@/lib/transactions";
import { cn } from "@/lib/utils";

const desktopActionButtonClassName =
  "focus-ring inline-flex size-8 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150";

function CategoryBadge({ transaction }: { transaction: Transaction }) {
  const isIncome = transaction.type === "INCOME";
  const hasCategory = transaction.category !== null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full",
        hasCategory && isIncome
          ? "bg-income-soft text-income-strong"
          : "bg-subtle-strong text-ink-secondary",
      )}
    >
      <CategoryIcon categoryName={transaction.category?.name} className="size-4" />
    </span>
  );
}

interface TransactionActionsProps {
  transaction: Transaction;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

function TransactionActions({
  transaction,
  onEdit,
  onDelete,
}: TransactionActionsProps) {
  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(transaction)}
        aria-label={`Edit transaction: ${transaction.description}`}
        aria-haspopup="dialog"
        title="Edit transaction"
        className={cn(
          desktopActionButtonClassName,
          "hover:bg-subtle-strong hover:text-ink",
        )}
      >
        <Pencil className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(transaction)}
        aria-label={`Delete transaction: ${transaction.description}`}
        aria-haspopup="dialog"
        title="Delete transaction"
        className={cn(
          desktopActionButtonClassName,
          "hover:bg-expense-soft hover:text-expense-strong",
        )}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </button>
    </>
  );
}

interface TransactionTableRowProps extends TransactionActionsProps {
  selected: boolean;
  onToggleSelect: (id: string) => void;
}

/** One desktop table row: checkbox, description + category, date, type, amount, actions. */
function TransactionTableRow({
  transaction,
  selected,
  onToggleSelect,
  onEdit,
  onDelete,
}: TransactionTableRowProps) {
  const currency = useCurrency();
  const isIncome = transaction.type === "INCOME";
  const isUncategorized = transaction.category === null;
  const categoryLabel = transaction.category?.name ?? "Uncategorized";
  const amountLabel = currency.formatSignedAmount(
    transaction.amount,
    transaction.type,
  );
  const typeLabel = isIncome ? "Income" : "Expense";

  function handleRowClick(event: ReactMouseEvent<HTMLTableRowElement>) {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea")) return;
    onEdit(transaction);
  }

  return (
    <tr
      data-transaction-row=""
      onClick={handleRowClick}
      className="group h-[60px] cursor-pointer transition-colors duration-150 hover:bg-subtle"
    >
      <td className="w-11 border-b border-line py-0 pl-4 align-middle sm:pl-6">
        <label className="flex size-8 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(transaction.id)}
            aria-label={`Select transaction: ${transaction.description}`}
            className="focus-ring size-4 shrink-0 cursor-pointer accent-brand-strong mr-3"
          />
        </label>
      </td>
      <td className="border-b border-line py-0 pl-1 pr-2.5 align-middle sm:pr-3">
        <div className="flex min-w-0 items-center gap-3">
          <CategoryBadge transaction={transaction} />
          <div className="min-w-0 flex-1">
            <p
              title={transaction.description}
              className="truncate text-sm font-medium text-ink"
            >
              {transaction.description}
            </p>
            <p
              title={categoryLabel}
              className={cn(
                "mt-0.5 truncate text-xs text-ink-secondary sm:text-[13px]",
                isUncategorized && "italic",
              )}
            >
              {categoryLabel}
            </p>
          </div>
        </div>
      </td>
      <td className="border-b border-line whitespace-nowrap px-2.5 py-0 align-middle text-[13px] tabular-nums text-ink-secondary sm:px-3">
        {formatTransactionDate(transaction.transactionDate)}
      </td>
      <td className="hidden border-b border-line px-3 py-0 align-middle lg:table-cell">
        <span
          className={cn(
            "inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
            isIncome
              ? "bg-income-soft text-income-strong"
              : "bg-expense-soft text-expense-strong",
          )}
        >
          {typeLabel}
        </span>
      </td>
      <td
        title={amountLabel}
        className={cn(
          "border-b border-line whitespace-nowrap px-2.5 py-0 align-middle text-right text-sm font-semibold tabular-nums sm:px-3",
          isIncome ? "text-income-strong" : "text-expense-strong",
        )}
      >
        {amountLabel}
      </td>
      <td className="border-b border-line py-0 pl-2.5 pr-4 align-middle sm:pl-3 sm:pr-6">
        <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100">
          <TransactionActions
            transaction={transaction}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
      </td>
    </tr>
  );
}

interface MobileTransactionCardProps extends TransactionActionsProps {
  selected: boolean;
  onToggleSelect: (id: string) => void;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
}

/** Compact mobile card with a 44px "⋯" menu holding Edit and Delete. */
function MobileTransactionCard({
  transaction,
  selected,
  onToggleSelect,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onEdit,
  onDelete,
}: MobileTransactionCardProps) {
  const currency = useCurrency();
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const isIncome = transaction.type === "INCOME";
  const isUncategorized = transaction.category === null;
  const categoryLabel = transaction.category?.name ?? "Uncategorized";
  const amountLabel = currency.formatSignedAmount(
    transaction.amount,
    transaction.type,
  );
  const dateLabel = formatTransactionDate(transaction.transactionDate);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) {
        return;
      }
      onCloseMenu();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseMenu();
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, onCloseMenu]);

  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  return (
    <li
      data-transaction-row=""
      className="relative flex min-h-16 items-center gap-1 pr-2 transition-colors duration-150 hover:bg-subtle"
    >
      <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(transaction.id)}
          aria-label={`Select transaction: ${transaction.description}`}
          className="focus-ring size-4 shrink-0 cursor-pointer accent-brand-strong"
        />
      </label>
      <button
        type="button"
        onClick={() => onEdit(transaction)}
        aria-haspopup="dialog"
        className="focus-ring flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pl-1 pr-3 text-left sm:pr-4"
      >
        <CategoryBadge transaction={transaction} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span
              title={transaction.description}
              className="min-w-0 truncate text-sm font-medium text-ink"
            >
              {transaction.description}
            </span>
            <span
              title={amountLabel}
              className={cn(
                "shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums",
                isIncome ? "text-income-strong" : "text-expense-strong",
              )}
            >
              {amountLabel}
            </span>
          </span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-ink-secondary">
            <span
              title={categoryLabel}
              className={cn("min-w-0 truncate", isUncategorized && "italic")}
            >
              {categoryLabel}
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              {dateLabel}
            </span>
          </span>
        </span>
      </button>

      <button
        ref={triggerRef}
        type="button"
        onClick={onToggleMenu}
        aria-label={`Actions for ${transaction.description}`}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink"
      >
        <Ellipsis className="size-5" aria-hidden="true" />
      </button>

      {menuOpen ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Actions for ${transaction.description}`}
          className="absolute right-3 top-[calc(100%-0.25rem)] z-30 w-40 animate-fade-in rounded-xl border border-line bg-surface p-1 shadow-popover motion-reduce:animate-none"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onEdit(transaction);
            }}
            className="focus-ring flex h-11 w-full items-center gap-2 rounded-control px-3 text-left text-sm text-ink transition-colors duration-150 hover:bg-subtle"
          >
            <Pencil className="size-4 text-ink-secondary" aria-hidden="true" />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onDelete(transaction);
            }}
            className="focus-ring flex h-11 w-full items-center gap-2 rounded-control px-3 text-left text-sm text-expense-strong transition-colors duration-150 hover:bg-expense-soft"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Delete
          </button>
        </div>
      ) : null}
    </li>
  );
}

interface TransactionsListProps {
  transactions: Transaction[];
  sort: TransactionSortOption;
  selectedIds: ReadonlySet<string>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onToggleDateSort: () => void;
  onEdit: (transaction: Transaction) => void;
  onDelete: (transaction: Transaction) => void;
}

/** Header checkbox that also shows the mixed (some rows selected) state. */
function SelectAllCheckbox({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <input
      ref={ref}
      type="checkbox"
      checked={checked}
      onChange={onChange}
      aria-label="Select all transactions on this page"
      className="focus-ring size-4 shrink-0 cursor-pointer accent-brand-strong mr-4"
    />
  );
}

/**
 * Responsive transactions list:
 *   - below `md`: tappable compact cards with a 44px "⋯" action menu.
 *   - `md` and up: a fixed-layout semantic table with a sticky header,
 *     60px rows, hover-revealed actions and Type hidden below `lg`.
 */
export function TransactionsList({
  transactions,
  sort,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onToggleDateSort,
  onEdit,
  onDelete,
}: TransactionsListProps) {
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenuOpenId(null), []);

  const selectedCount = transactions.reduce(
    (count, transaction) => count + (selectedIds.has(transaction.id) ? 1 : 0),
    0,
  );
  const allSelected =
    transactions.length > 0 && selectedCount === transactions.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const dateSortDirection =
    sort === "newest" ? "descending" : sort === "oldest" ? "ascending" : "none";
  const isDateSorted = sort === "newest" || sort === "oldest";
  const DateSortIcon = sort === "oldest" ? ArrowUp : sort === "newest" ? ArrowDown : ArrowUpDown;
  const dateSortActionLabel =
    sort === "newest"
      ? "Date, newest first. Activate to show oldest first."
      : sort === "oldest"
        ? "Date, oldest first. Activate to show newest first."
        : "Date. Activate to sort newest first.";
  const dateSortTitle =
    sort === "newest"
      ? "Newest first — click for oldest first"
      : sort === "oldest"
        ? "Oldest first — click for newest first"
        : "Sort by date (newest first)";

  return (
    <>
      <ul
        data-transactions-list=""
        tabIndex={-1}
        aria-label="Transactions"
        className="divide-y divide-line focus:outline-none md:hidden"
      >
        {transactions.map((transaction) => (
          <MobileTransactionCard
            key={transaction.id}
            transaction={transaction}
            selected={selectedIds.has(transaction.id)}
            onToggleSelect={onToggleSelect}
            menuOpen={menuOpenId === transaction.id}
            onToggleMenu={() =>
              setMenuOpenId((current) =>
                current === transaction.id ? null : transaction.id,
              )
            }
            onCloseMenu={closeMenu}
            onEdit={(target) => {
              closeMenu();
              onEdit(target);
            }}
            onDelete={(target) => {
              closeMenu();
              onDelete(target);
            }}
          />
        ))}
      </ul>

      <div className="hidden md:block">
        <table
          data-transactions-table=""
          tabIndex={-1}
          className="focus-ring w-full table-fixed border-separate border-spacing-0 text-left text-sm"
        >
          <caption className="sr-only">Transactions</caption>
          <thead className="sticky top-0 z-10">
            <tr className="text-xs uppercase tracking-wide text-ink-secondary">
              <th
                scope="col"
                className="h-11 w-11 border-b border-line bg-subtle py-0 pl-4 align-middle sm:pl-6"
              >
                <label className="flex size-8 cursor-pointer items-center justify-center">
                  <SelectAllCheckbox
                    checked={allSelected}
                    indeterminate={someSelected}
                    onChange={onToggleSelectAll}
                  />
                </label>
              </th>
              <th
                scope="col"
                className="h-11 border-b border-line bg-subtle py-0 pl-1 pr-2.5 text-left font-medium sm:pr-3"
              >
                Description
              </th>
              <th
                scope="col"
                aria-sort={dateSortDirection}
                className="h-11 w-[8.5rem] border-b border-line bg-subtle px-2.5 py-0 text-left font-medium sm:px-3"
              >
                <button
                  type="button"
                  onClick={onToggleDateSort}
                  aria-label={dateSortActionLabel}
                  title={dateSortTitle}
                  className="focus-ring -mx-2 inline-flex h-8 items-center gap-1 rounded-sm px-2 text-xs font-medium uppercase tracking-wide text-ink-secondary transition-colors duration-150 hover:text-ink"
                >
                  Date
                  <DateSortIcon
                    className={cn(
                      "size-3.5",
                      isDateSorted ? "text-ink" : "text-ink-secondary",
                    )}
                    aria-hidden="true"
                  />
                </button>
              </th>
              <th
                scope="col"
                className="hidden h-11 w-[6rem] border-b border-line bg-subtle px-3 py-0 text-left font-medium lg:table-cell"
              >
                Type
              </th>
              <th
                scope="col"
                className="h-11 w-[8.5rem] border-b border-line bg-subtle px-2.5 py-0 text-right font-medium sm:px-3 lg:w-[9.5rem]"
              >
                Amount
              </th>
              <th
                scope="col"
                className="h-11 w-[7rem] border-b border-line bg-subtle py-0 pl-2.5 pr-4 text-right font-medium sm:pl-3 sm:pr-6"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>td]:border-b-0">
            {transactions.map((transaction) => (
              <TransactionTableRow
                key={transaction.id}
                transaction={transaction}
                selected={selectedIds.has(transaction.id)}
                onToggleSelect={onToggleSelect}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * First-load placeholder: 8 rows matching the real 60px desktop table layout
 * and the compact mobile card list so swapping in data never shifts the page.
 */
export function TransactionsListSkeleton() {
  return (
    <div aria-hidden="true" className="border-t border-line">
      <ul className="divide-y divide-line md:hidden">
        {Array.from({ length: 8 }, (_, index) => (
          <li key={index} className="flex min-h-16 items-center gap-3 py-3 pl-1 pr-4">
            <Skeleton className="mx-2.5 size-4 shrink-0 rounded-sm" />
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-2/5 min-w-20" />
                <Skeleton className="h-4 w-16 shrink-0" />
              </div>
              <Skeleton className="mt-2 h-3 w-1/3 min-w-16" />
            </div>
            <Skeleton className="size-11 shrink-0 rounded-control" />
          </li>
        ))}
      </ul>

      <div className="hidden md:block">
        <table className="w-full table-fixed border-separate border-spacing-0 text-left">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-ink-secondary">
              <th
                scope="col"
                className="h-11 w-11 border-b border-line bg-subtle py-0 pl-4 sm:pl-6"
              >
                <Skeleton className="mx-auto size-4 rounded-sm" />
              </th>
              <th
                scope="col"
                className="h-11 border-b border-line bg-subtle py-0 pl-1 pr-2.5 text-left font-medium sm:pr-3"
              >
                Description
              </th>
              <th
                scope="col"
                className="h-11 w-[8.5rem] border-b border-line bg-subtle px-2.5 py-0 text-left font-medium sm:px-3"
              >
                Date
              </th>
              <th
                scope="col"
                className="hidden h-11 w-[6rem] border-b border-line bg-subtle px-3 py-0 text-left font-medium lg:table-cell"
              >
                Type
              </th>
              <th
                scope="col"
                className="h-11 w-[8.5rem] border-b border-line bg-subtle px-2.5 py-0 text-right font-medium sm:px-3 lg:w-[9.5rem]"
              >
                Amount
              </th>
              <th
                scope="col"
                className="h-11 w-[7rem] border-b border-line bg-subtle py-0 pl-2.5 pr-4 text-right font-medium sm:pl-3 sm:pr-6"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>td]:border-b-0">
            {Array.from({ length: 8 }, (_, index) => (
              <tr key={index} className="h-[60px]">
                <td className="w-11 border-b border-line py-0 pl-4 align-middle sm:pl-6">
                  <Skeleton className="mx-auto size-4 rounded-sm" />
                </td>
                <td className="border-b border-line py-0 pl-1 pr-2.5 align-middle sm:pr-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-8 shrink-0 rounded-full" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton className="h-4 w-2/5 min-w-24" />
                      <Skeleton className="h-3 w-1/4 min-w-16" />
                    </div>
                  </div>
                </td>
                <td className="border-b border-line px-2.5 py-0 align-middle sm:px-3">
                  <Skeleton className="h-4 w-20" />
                </td>
                <td className="hidden border-b border-line px-3 py-0 align-middle lg:table-cell">
                  <Skeleton className="h-5 w-14 rounded-full" />
                </td>
                <td className="border-b border-line px-2.5 py-0 align-middle sm:px-3">
                  <Skeleton className="ml-auto h-4 w-16" />
                </td>
                <td className="border-b border-line py-0 pl-2.5 pr-4 align-middle sm:pl-3 sm:pr-6">
                  <div className="flex justify-end gap-1">
                    <Skeleton className="size-8 rounded-control" />
                    <Skeleton className="size-8 rounded-control" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
