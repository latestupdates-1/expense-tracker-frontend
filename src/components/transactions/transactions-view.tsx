"use client";

import {
  ChevronDown,
  ListPlus,
  Plus,
  ReceiptText,
  RotateCcw,
  SearchX,
  Trash2,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { AddTransactionDialog } from "@/components/dashboard/add-transaction-dialog";
import { SectionError } from "@/components/dashboard/section-error";
import { useCurrency } from "@/components/layout/currency-provider";
import { useShell } from "@/components/layout/shell-context";
import { Button } from "@/components/ui/button";
import { cardClassName } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterChips, type FilterChipItem } from "@/components/ui/filter-chips";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/client";
import { getCategories } from "@/lib/api/dashboard";
import {
  deleteTransaction,
  deleteTransactionsBulk,
  listTransactions,
} from "@/lib/api/transactions";
import type {
  ListTransactionsQuery,
  Transaction,
  TransactionCategory,
  TransactionListResponse,
} from "@/lib/api/types";
import {
  GENERIC_ERROR_MESSAGE,
  NETWORK_ERROR_MESSAGE,
  isUnauthorizedError,
  mapDeleteTransactionError,
  mapTransactionListError,
} from "@/lib/auth/errors";
import {
  TRANSACTION_SEARCH_MAX_LENGTH,
  areTransactionFiltersEqual,
  buildListTransactionsQuery,
  buildTransactionSearchParams,
  consumeTransactionsHeadingFocusRequest,
  formatTransactionDateRangeLabel,
  formatTransactionDateRangeShortLabel,
  getTransactionDatePresets,
  hasTransactionFilterCriteria,
  parseTransactionFilters,
  resolveCategoryForType,
  toggleTransactionDateSort,
  type TransactionFilters,
  type TransactionPageSize,
} from "@/lib/transactions";
import { cn, isAnyDialogOpen, isEditableTarget } from "@/lib/utils";

import { DeleteTransactionDialog } from "./delete-transaction-dialog";
import { TransactionsFilterBar } from "./transactions-filter-bar";
import {
  TransactionsFilterSheet,
  type TransactionFilterSheetValues,
} from "./transactions-filter-sheet";
import { TransactionsPagination } from "./transactions-pagination";
import {
  TransactionsList,
  TransactionsListSkeleton,
} from "./transactions-table";

const SEARCH_DEBOUNCE_MS = 300;

interface ListState {
  /** Last successful result; kept visible (dimmed) while a new view loads. */
  data: TransactionListResponse | null;
  /** Canonical filter key the current data belongs to. */
  loadedKey: string;
  loading: boolean;
  error: string | null;
}

const INITIAL_LIST_STATE: ListState = {
  data: null,
  loadedKey: "",
  loading: false,
  error: null,
};

function getLoadErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return NETWORK_ERROR_MESSAGE;
    if (error.status === 401) {
      return "Your session has expired. Please sign in again.";
    }
    if (error.status === 403) {
      return "We couldn't verify that request. Refresh the page and try again.";
    }
    if (error.status >= 500) return GENERIC_ERROR_MESSAGE;
    return fallback;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Returns focus to the element that opened a dialog, falling back to a visible
 * Add Transaction trigger when the opener is no longer on the page.
 */
function focusAfterDialogClose(preferred: HTMLElement | null) {
  const triggers = Array.from(
    document.querySelectorAll<HTMLElement>("[data-add-transaction-trigger]"),
  );
  const candidates = [preferred, ...triggers];
  for (const candidate of candidates) {
    if (!candidate || !document.contains(candidate)) continue;
    if (candidate.getClientRects().length === 0) continue;
    candidate.focus();
    return;
  }
}

/**
 * After a deletion, focuses the first control in the row that took the
 * deleted row's place (or the new last row). Falls back to the table/list
 * itself, returning false when neither is rendered (for example empty state).
 */
function focusAfterRowRemoval(rowIndex: number): boolean {
  const rows = Array.from(
    document.querySelectorAll<HTMLElement>("[data-transaction-row]"),
  ).filter((row) => row.getClientRects().length > 0);

  if (rows.length > 0) {
    const targetRow = rows[Math.min(Math.max(rowIndex, 0), rows.length - 1)];
    const control = targetRow?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])',
    );
    if (control) {
      control.focus({ preventScroll: true });
      return true;
    }
  }

  const table = document.querySelector<HTMLElement>("[data-transactions-table]");
  if (table && table.getClientRects().length > 0) {
    table.focus({ preventScroll: true });
    return true;
  }
  const list = document.querySelector<HTMLElement>("[data-transactions-list]");
  if (list && list.getClientRects().length > 0) {
    list.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/**
 * Transactions page orchestrator.
 *
 * Filters and pagination mirror the URL (`q`, `type`, `category`, `from`,
 * `to`, `sort`, `page`, `limit`) with the native History API, so views can be
 * shared, refreshed and restored. The page loads categories and the paginated
 * list independently, supports create/edit through the shared Add Transaction
 * dialog, and confirms deletes before mutating.
 */
export function TransactionsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currency = useCurrency();
  const { notify } = useToast();
  const { mobileNavOpen } = useShell();

  /* ---------------------------------------------------------------------- */
  /* State                                                                   */
  /* ---------------------------------------------------------------------- */

  const [now] = useState(() => new Date());
  const datePresets = useMemo(() => getTransactionDatePresets(now), [now]);

  const [filters, setFilters] = useState<TransactionFilters>(() =>
    parseTransactionFilters(searchParams.toString()),
  );
  const [searchInput, setSearchInput] = useState<string>(() => filters.search);

  const [list, setList] = useState<ListState>(INITIAL_LIST_STATE);
  const [reloadToken, setReloadToken] = useState(0);
  const [resultAnnouncement, setResultAnnouncement] = useState("");

  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[] | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  /* ---------------------------------------------------------------------- */
  /* Refs                                                                    */
  /* ---------------------------------------------------------------------- */

  const filtersRef = useRef(filters);
  const categoriesRef = useRef<TransactionCategory[]>([]);
  /** URL query strings written by this page whose router echo can be ignored. */
  const pendingOwnWritesRef = useRef<Set<string>>(new Set());
  const searchTimerRef = useRef<number | null>(null);
  const transactionsRequestRef = useRef(0);
  const categoriesRequestRef = useRef(0);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const listAnchorRef = useRef<HTMLElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const pendingPageFocusRef = useRef(false);
  const pendingPageSizeFocusRef = useRef(false);
  const pendingDeleteFocusRef = useRef<{ index: number } | null>(null);
  const dialogOpenerRef = useRef<HTMLElement | null>(null);
  const deleteInFlightRef = useRef(false);
  const bulkDeleteInFlightRef = useRef(false);
  const addSplitRef = useRef<HTMLDivElement>(null);
  const addMenuMoreRef = useRef<HTMLButtonElement>(null);
  const addMenuItemRef = useRef<HTMLButtonElement>(null);

  /* ---------------------------------------------------------------------- */
  /* Derived values                                                          */
  /* ---------------------------------------------------------------------- */

  const urlSearch = searchParams.toString();
  const filtersKey = buildTransactionSearchParams(filters);
  const hasCriteria = hasTransactionFilterCriteria(filters);

  const data = list.data;
  const selectedOnPage = useMemo(
    () =>
      data
        ? data.transactions
            .filter((transaction) => selectedIds.has(transaction.id))
            .map((transaction) => transaction.id)
        : [],
    [data, selectedIds],
  );
  const isStale = data !== null && list.loadedKey !== filtersKey;
  /** True while previous rows stay visible (dimmed) during a refetch. */
  const showUpdating = data !== null && !list.error && (list.loading || isStale);
  const cardBusy = !list.error && (list.loading || data === null || isStale);

  const transactionDialogOpen = addOpen || editingTransaction !== null;
  const fabHidden =
    transactionDialogOpen ||
    deleteTarget !== null ||
    bulkDeleteIds !== null ||
    mobileNavOpen ||
    filterSheetOpen;

  const dateRangeLabel = formatTransactionDateRangeShortLabel(
    filters.startDate,
    filters.endDate,
    datePresets,
  );
  const activeFilterCount =
    (filters.type ? 1 : 0) +
    (filters.categoryId ? 1 : 0) +
    (filters.startDate && filters.endDate ? 1 : 0);

  const selectedCategory = filters.categoryId
    ? categories.find((category) => category.id === filters.categoryId)
    : undefined;

  /* ---------------------------------------------------------------------- */
  /* Callbacks                                                               */
  /* ---------------------------------------------------------------------- */

  const cancelSearchTimer = useCallback(() => {
    if (searchTimerRef.current !== null) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
  }, []);

  /**
   * Applies a filter change locally right away and mirrors it into the URL
   * with the native History API (no navigation, no server round-trip).
   */
  const replaceFilters = useCallback((next: TransactionFilters) => {
    if (areTransactionFiltersEqual(filtersRef.current, next)) return;

    pendingPageSizeFocusRef.current = false;
    filtersRef.current = next;
    setFilters(next);
    // Selection is scoped to the page and filter view that produced it.
    setSelectedIds(new Set());

    const qs = buildTransactionSearchParams(next);
    const pending = pendingOwnWritesRef.current;
    pending.add(qs);
    if (pending.size > 20) {
      pending.clear();
      pending.add(qs);
    }

    try {
      const url = new URL(window.location.href);
      url.search = qs;
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    } catch {
      // URL sync is best-effort; filters still apply locally.
    }
  }, []);

  const scrollListIntoView = useCallback(() => {
    window.requestAnimationFrame(() => {
      const prefersReducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      listAnchorRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    });
  }, []);

  const loadTransactions = useCallback(
    async (query: ListTransactionsQuery, key: string) => {
      const requestId = ++transactionsRequestRef.current;
      setList((current) => ({ ...current, loading: true, error: null }));

      try {
        const result = await listTransactions(query);
        if (requestId !== transactionsRequestRef.current) return;

        const lastPage = Math.max(1, result.totalPages);
        const requestedPage = query.page ?? 1;
        const current = filtersRef.current;
        if (requestedPage > lastPage) {
          // The requested page no longer exists (for example after deleting
          // the last row, or from an old bookmarked URL). Clamp to the last
          // page that has data and let the filter effect fetch it.
          if (current.page === requestedPage) {
            pendingPageFocusRef.current = false;
            pendingPageSizeFocusRef.current = false;
            replaceFilters({ ...current, page: lastPage });
          }
          return;
        }
        // Ignore a response that belongs to a view the user already left.
        if (
          current.page !== requestedPage ||
          buildTransactionSearchParams(current) !== key
        ) {
          return;
        }

        setList({ data: result, loadedKey: key, loading: false, error: null });

        const message = `${result.total} ${
          result.total === 1 ? "transaction" : "transactions"
        } found`;
        setResultAnnouncement((currentAnnouncement) =>
          currentAnnouncement === message ? `${message}\u200B` : message,
        );

        if (pendingPageFocusRef.current) {
          pendingPageFocusRef.current = false;
          pendingPageSizeFocusRef.current = false;
          window.requestAnimationFrame(() => {
            pageHeadingRef.current?.focus({ preventScroll: true });
          });
        } else if (pendingPageSizeFocusRef.current) {
          // The footer unmounts while the new page size loads; return focus to
          // the rows-per-page select once it is back in the document.
          pendingPageSizeFocusRef.current = false;
          window.requestAnimationFrame(() => {
            document
              .querySelector<HTMLSelectElement>("[data-transactions-page-size]")
              ?.focus({ preventScroll: true });
          });
        }

        const pendingDeleteFocus = pendingDeleteFocusRef.current;
        if (pendingDeleteFocus) {
          pendingDeleteFocusRef.current = null;
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => {
              if (!focusAfterRowRemoval(pendingDeleteFocus.index)) {
                pageHeadingRef.current?.focus({ preventScroll: true });
              }
            });
          });
        }
      } catch (error) {
        if (requestId !== transactionsRequestRef.current) return;
        pendingPageFocusRef.current = false;
        pendingPageSizeFocusRef.current = false;
        pendingDeleteFocusRef.current = null;
        const friendly = mapTransactionListError(error);
        if (friendly.sessionExpired) {
          router.replace("/login?reason=expired");
        }
        setList({
          data: null,
          loadedKey: key,
          loading: false,
          error: friendly.message,
        });
      }
    },
    [replaceFilters, router],
  );

  const loadCategories = useCallback(async () => {
    const requestId = ++categoriesRequestRef.current;
    setCategoriesLoading(true);
    setCategoriesError(null);

    try {
      const result = await getCategories();
      if (requestId !== categoriesRequestRef.current) return;
      const mapped = result.categories.map(({ id, name, type }) => ({
        id,
        name,
        type,
      }));
      categoriesRef.current = mapped;
      setCategories(mapped);
      setCategoriesLoading(false);

      // A category filter from the URL (or selected before categories loaded)
      // must still exist and match the selected type.
      const current = filtersRef.current;
      if (current.categoryId) {
        const selected = mapped.find(
          (category) => category.id === current.categoryId,
        );
        const resolved = resolveCategoryForType(
          current.categoryId,
          current.type,
          mapped,
        );
        if (!selected || resolved !== current.categoryId) {
          replaceFilters({ ...current, categoryId: "", page: 1 });
        }
      }
    } catch (error) {
      if (requestId !== categoriesRequestRef.current) return;
      if (isUnauthorizedError(error)) router.replace("/login?reason=expired");
      setCategoriesLoading(false);
      setCategoriesError(
        getLoadErrorMessage(error, "We couldn't load your categories right now."),
      );
    }
  }, [replaceFilters, router]);

  const retryTransactions = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const retryCategories = useCallback(() => {
    void loadCategories();
  }, [loadCategories]);

  const applySearchNow = useCallback(
    (value: string) => {
      cancelSearchTimer();
      setSearchInput(value);
      const nextSearch = value.trim().slice(0, TRANSACTION_SEARCH_MAX_LENGTH);
      const current = filtersRef.current;
      if (current.search !== nextSearch) {
        replaceFilters({ ...current, search: nextSearch, page: 1 });
      }
    },
    [cancelSearchTimer, replaceFilters],
  );

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value);
      cancelSearchTimer();
      searchTimerRef.current = window.setTimeout(() => {
        searchTimerRef.current = null;
        const nextSearch = value.trim().slice(0, TRANSACTION_SEARCH_MAX_LENGTH);
        const current = filtersRef.current;
        if (current.search !== nextSearch) {
          replaceFilters({ ...current, search: nextSearch, page: 1 });
        }
      }, SEARCH_DEBOUNCE_MS);
    },
    [cancelSearchTimer, replaceFilters],
  );

  const handleFilterChange = useCallback(
    (patch: Partial<TransactionFilters>) => {
      const current = filtersRef.current;
      let next: TransactionFilters = {
        ...current,
        ...patch,
        page: patch.page ?? 1,
      };

      // Changing the type drops a category that no longer belongs to it.
      if (
        patch.type !== undefined &&
        patch.type !== current.type &&
        next.categoryId
      ) {
        next = {
          ...next,
          categoryId: resolveCategoryForType(
            next.categoryId,
            next.type,
            categories,
          ),
        };
      }

      replaceFilters(next);
    },
    [categories, replaceFilters],
  );

  const handleClear = useCallback(() => {
    cancelSearchTimer();
    setSearchInput("");
    // Clearing filters keeps the sort order and rows-per-page preference.
    replaceFilters({
      ...filtersRef.current,
      search: "",
      type: "",
      categoryId: "",
      startDate: "",
      endDate: "",
      page: 1,
    });
    // The Clear filters button disappears once filters reset; keep keyboard
    // focus on the page heading instead of dropping it onto <body>.
    window.requestAnimationFrame(() => {
      pageHeadingRef.current?.focus({ preventScroll: true });
    });
  }, [cancelSearchTimer, replaceFilters]);

  const handleToggleDateSort = useCallback(() => {
    const current = filtersRef.current;
    replaceFilters({
      ...current,
      sort: toggleTransactionDateSort(current.sort),
      page: 1,
    });
  }, [replaceFilters]);

  const handlePageSizeChange = useCallback(
    (limit: TransactionPageSize) => {
      const current = filtersRef.current;
      if (current.limit === limit) return;
      pendingPageFocusRef.current = false;
      pendingDeleteFocusRef.current = null;
      replaceFilters({ ...current, limit, page: 1 });
      // Set after replaceFilters, which resets the page-size focus flag for
      // filter changes that don't originate from the selector.
      pendingPageSizeFocusRef.current = true;
      if (current.page !== 1) scrollListIntoView();
    },
    [replaceFilters, scrollListIntoView],
  );

  const goToPage = useCallback(
    (page: number) => {
      const current = filtersRef.current;
      if (page < 1 || page === current.page) return;
      pendingPageSizeFocusRef.current = false;
      pendingDeleteFocusRef.current = null;
      replaceFilters({ ...current, page });
      pendingPageFocusRef.current = true;
      scrollListIntoView();
    },
    [replaceFilters, scrollListIntoView],
  );

  const openFilterSheet = useCallback(() => {
    setFilterSheetOpen(true);
  }, []);

  const closeFilterSheet = useCallback(() => {
    setFilterSheetOpen(false);
    window.requestAnimationFrame(() => {
      const button = filterButtonRef.current;
      if (button && button.getClientRects().length > 0) button.focus();
    });
  }, []);

  const applyFilterSheet = useCallback(
    (values: TransactionFilterSheetValues) => {
      const current = filtersRef.current;
      replaceFilters({
        ...current,
        type: values.type,
        categoryId: resolveCategoryForType(
          values.categoryId,
          values.type,
          categories,
        ),
        sort: values.sort,
        startDate: values.startDate,
        endDate: values.endDate,
        page: 1,
      });
      closeFilterSheet();
    },
    [categories, closeFilterSheet, replaceFilters],
  );

  const openAddDialog = useCallback(() => {
    const active = document.activeElement;
    dialogOpenerRef.current = active instanceof HTMLElement ? active : null;
    setAddMenuOpen(false);
    setAddOpen(true);
  }, []);

  const closeAddMenu = useCallback((restoreFocus: boolean) => {
    setAddMenuOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => addMenuMoreRef.current?.focus());
    }
  }, []);

  const toggleAddMenu = useCallback(() => {
    setAddMenuOpen((open) => !open);
  }, []);

  const handleAddMultiple = useCallback(() => {
    setAddMenuOpen(false);
    router.push("/transactions/bulk");
  }, [router]);

  const closeAddDialog = useCallback(() => {
    setAddOpen(false);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;
    window.requestAnimationFrame(() => focusAfterDialogClose(opener));
  }, []);

  const openEditDialog = useCallback((transaction: Transaction) => {
    const active = document.activeElement;
    dialogOpenerRef.current = active instanceof HTMLElement ? active : null;
    setEditingTransaction(transaction);
  }, []);

  const closeEditDialog = useCallback(() => {
    setEditingTransaction(null);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;
    window.requestAnimationFrame(() => focusAfterDialogClose(opener));
  }, []);

  const handleTransactionSaved = useCallback(
    (transaction: Transaction) => {
      const wasEditing = editingTransaction !== null;
      notify(wasEditing ? "Transaction updated" : "Transaction added", {
        tone: "success",
        description: `${transaction.description} · ${currency.formatSignedAmount(transaction.amount, transaction.type)}`,
      });

      if (wasEditing) {
        closeEditDialog();
        setReloadToken((token) => token + 1);
        return;
      }

      closeAddDialog();
      const current = filtersRef.current;
      if (current.page !== 1) {
        // A newly added transaction belongs at the top of the first page.
        replaceFilters({ ...current, page: 1 });
      } else {
        setReloadToken((token) => token + 1);
      }
    },
    [
      closeAddDialog,
      closeEditDialog,
      currency,
      editingTransaction,
      notify,
      replaceFilters,
    ],
  );

  const openDeleteDialog = useCallback((transaction: Transaction) => {
    const active = document.activeElement;
    dialogOpenerRef.current = active instanceof HTMLElement ? active : null;
    pendingDeleteFocusRef.current = null;
    deleteInFlightRef.current = false;
    setDeleting(false);
    setDeleteError(null);
    setDeleteTarget(transaction);
  }, []);

  const closeDeleteDialog = useCallback(
    (restoreFocus: "opener" | "heading" | "none") => {
      deleteInFlightRef.current = false;
      setDeleteTarget(null);
      setDeleting(false);
      setDeleteError(null);
      const opener = dialogOpenerRef.current;
      dialogOpenerRef.current = null;

      if (restoreFocus === "none") return;

      window.requestAnimationFrame(() => {
        if (restoreFocus === "opener") {
          focusAfterDialogClose(opener);
        } else {
          pageHeadingRef.current?.focus({ preventScroll: true });
        }
      });
    },
    [],
  );

  const cancelDelete = useCallback(() => {
    if (deleteInFlightRef.current) return;
    closeDeleteDialog("opener");
  }, [closeDeleteDialog]);

  const confirmDelete = useCallback(async () => {
    const target = deleteTarget;
    if (!target || deleteInFlightRef.current) return;

    deleteInFlightRef.current = true;
    setDeleting(true);
    setDeleteError(null);

    const removeIndex = list.data
      ? list.data.transactions.findIndex((item) => item.id === target.id)
      : -1;

    try {
      await deleteTransaction(target.id);
    } catch (error) {
      deleteInFlightRef.current = false;
      setDeleting(false);
      const friendly = mapDeleteTransactionError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        // The transaction is already gone on the server; refresh the list
        // instead of leaving a stale row on screen.
        notify("Transaction already deleted", {
          tone: "info",
          description: friendly.message,
        });
        pendingDeleteFocusRef.current = { index: Math.max(0, removeIndex) };
        closeDeleteDialog("none");
        setReloadToken((token) => token + 1);
        return;
      }
      setDeleteError(friendly.message);
      notify("Couldn't delete transaction", {
        tone: "error",
        description: friendly.message,
      });
      return;
    }

    notify("Transaction deleted", {
      tone: "success",
      description: `${target.description} · ${currency.formatSignedAmount(target.amount, target.type)}`,
    });

    const current = filtersRef.current;
    const itemsOnPage = list.data?.transactions.length ?? 0;
    const targetPage =
      itemsOnPage <= 1 && current.page > 1 ? current.page - 1 : current.page;

    pendingPageFocusRef.current = false;
    pendingPageSizeFocusRef.current = false;
    pendingDeleteFocusRef.current = { index: Math.max(0, removeIndex) };

    closeDeleteDialog("none");
    if (targetPage !== current.page) {
      replaceFilters({ ...current, page: targetPage });
      scrollListIntoView();
    } else {
      setReloadToken((token) => token + 1);
    }
  }, [
    closeDeleteDialog,
    currency,
    deleteTarget,
    list.data,
    notify,
    replaceFilters,
    router,
    scrollListIntoView,
  ]);

  const handleConfirmDelete = useCallback(() => {
    void confirmDelete();
  }, [confirmDelete]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const toggleSelectAll = useCallback(() => {
    if (!data) return;
    setSelectedIds((current) => {
      const allSelected =
        data.transactions.length > 0 &&
        data.transactions.every((transaction) => current.has(transaction.id));
      if (allSelected) return new Set();
      return new Set(data.transactions.map((transaction) => transaction.id));
    });
  }, [data]);

  const openBulkDeleteDialog = useCallback(() => {
    if (selectedOnPage.length === 0) return;
    bulkDeleteInFlightRef.current = false;
    pendingDeleteFocusRef.current = null;
    setBulkDeleting(false);
    setBulkDeleteError(null);
    setBulkDeleteIds([...selectedOnPage]);
  }, [selectedOnPage]);

  const closeBulkDeleteDialog = useCallback((restoreFocus: boolean) => {
    bulkDeleteInFlightRef.current = false;
    setBulkDeleteIds(null);
    setBulkDeleting(false);
    setBulkDeleteError(null);
    window.requestAnimationFrame(() => {
      if (restoreFocus) {
        const trigger = document.querySelector<HTMLElement>(
          "[data-bulk-delete-trigger]",
        );
        if (trigger && trigger.getClientRects().length > 0) {
          trigger.focus();
          return;
        }
      }
      pageHeadingRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const cancelBulkDelete = useCallback(() => {
    if (bulkDeleteInFlightRef.current) return;
    closeBulkDeleteDialog(true);
  }, [closeBulkDeleteDialog]);

  const confirmBulkDelete = useCallback(async () => {
    const ids = bulkDeleteIds;
    if (!ids || ids.length === 0 || bulkDeleteInFlightRef.current) return;

    bulkDeleteInFlightRef.current = true;
    setBulkDeleting(true);
    setBulkDeleteError(null);

    // One atomic request: either every selected transaction is deleted or
    // none is.
    let deletedCount: number;
    try {
      const result = await deleteTransactionsBulk(ids);
      deletedCount = result.deletedCount;
    } catch (error) {
      bulkDeleteInFlightRef.current = false;
      setBulkDeleting(false);
      const friendly = mapDeleteTransactionError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        // Nothing was deleted; refresh so rows that are already gone disappear.
        notify("Transactions not deleted", {
          tone: "info",
          description:
            "One or more selected transactions no longer exist. Nothing was deleted. The list has been refreshed.",
        });
        setSelectedIds(new Set());
        closeBulkDeleteDialog(false);
        setReloadToken((token) => token + 1);
        return;
      }
      setBulkDeleteError(friendly.message);
      notify("Couldn't delete transactions", {
        tone: "error",
        description: friendly.message,
      });
      return;
    }

    bulkDeleteInFlightRef.current = false;
    setBulkDeleting(false);

    notify(
      deletedCount === 1
        ? "Transaction deleted"
        : `${deletedCount} transactions deleted`,
      { tone: "success" },
    );

    pendingDeleteFocusRef.current = null;
    setSelectedIds(new Set());
    closeBulkDeleteDialog(false);

    const current = filtersRef.current;
    const itemsOnPage = data?.transactions.length ?? 0;
    if (deletedCount >= itemsOnPage && current.page > 1) {
      replaceFilters({ ...current, page: current.page - 1 });
      scrollListIntoView();
    } else {
      setReloadToken((token) => token + 1);
    }
  }, [
    bulkDeleteIds,
    closeBulkDeleteDialog,
    data,
    notify,
    replaceFilters,
    router,
    scrollListIntoView,
  ]);

  const handleConfirmBulkDelete = useCallback(() => {
    void confirmBulkDelete();
  }, [confirmBulkDelete]);

  /* ---------------------------------------------------------------------- */
  /* Effects                                                                 */
  /* ---------------------------------------------------------------------- */

  // Focus the page heading once after a successful bulk save redirected here.
  useEffect(() => {
    if (!consumeTransactionsHeadingFocusRequest()) return;
    window.requestAnimationFrame(() => {
      pageHeadingRef.current?.focus({ preventScroll: true });
    });
  }, []);

  // Focus the menu item on open; close on outside click or Escape.
  useEffect(() => {
    if (!addMenuOpen) return;

    const focusFrame = window.requestAnimationFrame(() => {
      addMenuItemRef.current?.focus();
    });

    function handlePointerDown(event: MouseEvent) {
      if (
        event.target instanceof Node &&
        addSplitRef.current &&
        !addSplitRef.current.contains(event.target)
      ) {
        setAddMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeAddMenu(true);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [addMenuOpen, closeAddMenu]);

  // Keep the latest applied filters available to timers and async callbacks.
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  useEffect(() => {
    categoriesRef.current = categories;
  }, [categories]);

  // Adopt external URL changes (sidebar navigation, browser back/forward,
  // shared links) without overwriting local filter edits or echoing our own
  // `replaceState` writes back into state.
  useEffect(() => {
    const currentKey = buildTransactionSearchParams(filtersRef.current);
    if (urlSearch === currentKey) {
      // The URL caught up with the latest local write; drop any superseded
      // entries so a later external navigation to an older URL still applies.
      pendingOwnWritesRef.current.clear();
      return;
    }
    if (pendingOwnWritesRef.current.has(urlSearch)) {
      pendingOwnWritesRef.current.delete(urlSearch);
      return;
    }

    const timer = window.setTimeout(() => {
      const parsed = parseTransactionFilters(urlSearch);
      const resolved =
        categoriesRef.current.length > 0
          ? {
              ...parsed,
              categoryId: resolveCategoryForType(
                parsed.categoryId,
                parsed.type,
                categoriesRef.current,
              ),
            }
          : parsed;
      if (areTransactionFiltersEqual(resolved, filtersRef.current)) return;
      pendingOwnWritesRef.current.clear();
      cancelSearchTimer();
      filtersRef.current = resolved;
      setFilters(resolved);
      setSearchInput(resolved.search);
      pendingPageFocusRef.current = false;
      pendingPageSizeFocusRef.current = false;
      pendingDeleteFocusRef.current = null;
    }, 0);
    return () => window.clearTimeout(timer);
  }, [urlSearch, cancelSearchTimer]);

  // Clear a pending search debounce when the page unmounts.
  useEffect(() => {
    return () => {
      if (searchTimerRef.current !== null) {
        window.clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
      }
    };
  }, []);

  // Load categories once for the filter selects, edit dialog and chips.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCategories();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCategories]);

  // Fetch whenever the applied filters change, or a manual refresh is asked
  // for (retry, or a mutation of the current page).
  useEffect(() => {
    const key = filtersKey;
    const timer = window.setTimeout(() => {
      const query = buildListTransactionsQuery(filtersRef.current);
      void loadTransactions(query, key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filtersKey, reloadToken, loadTransactions]);

  // `N` opens the Add Transaction dialog (ignored while typing or in a dialog).
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "n") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.repeat) return;
      if (isEditableTarget(event.target)) return;
      if (
        transactionDialogOpen ||
        deleteTarget !== null ||
        bulkDeleteIds !== null ||
        mobileNavOpen ||
        filterSheetOpen ||
        isAnyDialogOpen()
      ) {
        return;
      }

      event.preventDefault();
      openAddDialog();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [
    bulkDeleteIds,
    deleteTarget,
    filterSheetOpen,
    mobileNavOpen,
    openAddDialog,
    transactionDialogOpen,
  ]);

  /* ---------------------------------------------------------------------- */
  /* Render                                                                  */
  /* ---------------------------------------------------------------------- */

  const chips: FilterChipItem[] = [
    ...(filters.search
      ? [
          {
            key: "search",
            label: `Search: "${filters.search}"`,
            onRemove: () => applySearchNow(""),
          },
        ]
      : []),
    ...(filters.type
      ? [
          {
            key: "type",
            label: filters.type === "INCOME" ? "Income" : "Expense",
            onRemove: () => handleFilterChange({ type: "" }),
          },
        ]
      : []),
    ...(filters.categoryId
      ? [
          {
            key: "category",
            label: selectedCategory?.name ?? "Category",
            onRemove: () => handleFilterChange({ categoryId: "" }),
          },
        ]
      : []),
    ...(filters.startDate && filters.endDate
      ? [
          {
            key: "date",
            label: formatTransactionDateRangeLabel(
              filters.startDate,
              filters.endDate,
            ),
            onRemove: () => handleFilterChange({ startDate: "", endDate: "" }),
          },
        ]
      : []),
  ];

  let cardBody: ReactNode;

  if (list.error) {
    cardBody = (
      <div className="border-t border-line px-4 py-5 sm:px-6">
        <SectionError
          title="Couldn't load transactions"
          message={list.error}
          onRetry={retryTransactions}
        />
      </div>
    );
  } else if (!data) {
    cardBody = (
      <>
        <span role="status" className="sr-only">
          Loading transactions…
        </span>
        <TransactionsListSkeleton />
      </>
    );
  } else if (data.transactions.length === 0) {
    cardBody = (
      <>
        <div
          className={cn(
            "border-t border-line transition-opacity duration-150",
            showUpdating && "opacity-60",
          )}
        >
          <EmptyState
            embedded
            icon={hasCriteria ? SearchX : ReceiptText}
            title={
              hasCriteria
                ? "No transactions match your filters."
                : "No transactions yet."
            }
            description={
              hasCriteria
                ? "Try adjusting your search or filters, or clear them to see everything."
                : "Record your first income or expense to get started."
            }
            action={
              hasCriteria ? (
                <Button variant="secondary" onClick={handleClear}>
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Clear filters
                </Button>
              ) : (
                <Button
                  onClick={openAddDialog}
                  aria-haspopup="dialog"
                  data-add-transaction-trigger=""
                >
                  <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
                  Add Transaction
                </Button>
              )
            }
          />
        </div>
        <TransactionsPagination
          data={data}
          loading={list.loading}
          onPageChange={goToPage}
          onPageSizeChange={handlePageSizeChange}
        />
      </>
    );
  } else {
    cardBody = (
      <>
        <div
          className={cn(
            "border-t border-line transition-opacity duration-150",
            showUpdating && "opacity-60",
          )}
        >
          <TransactionsList
            transactions={data.transactions}
            sort={filters.sort}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
            onToggleDateSort={handleToggleDateSort}
            onEdit={openEditDialog}
            onDelete={openDeleteDialog}
          />
        </div>
        <TransactionsPagination
          data={data}
          loading={showUpdating || list.loading}
          onPageChange={goToPage}
          onPageSizeChange={handlePageSizeChange}
        />
      </>
    );
  }

  return (
    <>
      <div className="space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <h1
              ref={pageHeadingRef}
              tabIndex={-1}
              className="focus-ring rounded-sm text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-8"
            >
              Transactions
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Review and manage your income and expenses.
            </p>
          </div>
          <div
            ref={addSplitRef}
            className="relative hidden shrink-0 sm:block"
          >
            <div className="flex items-stretch">
              <button
                type="button"
                onClick={openAddDialog}
                aria-haspopup="dialog"
                aria-expanded={addOpen}
                title="Add transaction (N)"
                data-add-transaction-trigger=""
                className="focus-ring inline-flex h-10 items-center gap-2 rounded-l-control bg-brand-strong px-4 text-sm font-medium text-on-brand transition-colors duration-150 hover:bg-brand-strong-hover"
              >
                <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
                Add Transaction
              </button>
              <button
                ref={addMenuMoreRef}
                type="button"
                onClick={toggleAddMenu}
                aria-label="More add options"
                aria-haspopup="menu"
                aria-expanded={addMenuOpen}
                className="focus-ring inline-flex h-10 w-9 items-center justify-center rounded-r-control border-l border-on-brand/30 bg-brand-strong text-on-brand transition-colors duration-150 hover:bg-brand-strong-hover"
              >
                <ChevronDown
                  className={cn(
                    "size-4 transition-transform duration-150",
                    addMenuOpen && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
            </div>
            {addMenuOpen ? (
              <div
                role="menu"
                aria-label="More add options"
                className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-control border border-line bg-surface p-1 shadow-popover"
              >
                <button
                  ref={addMenuItemRef}
                  type="button"
                  role="menuitem"
                  onClick={handleAddMultiple}
                  className="focus-ring flex h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle-strong"
                >
                  <ListPlus
                    className="size-4 shrink-0 text-ink-secondary"
                    aria-hidden="true"
                  />
                  Add multiple…
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {resultAnnouncement}
        </p>

        <section
          ref={listAnchorRef}
          aria-label="Transactions"
          aria-busy={cardBusy || undefined}
          className={cn(cardClassName, "scroll-mt-6")}
        >
          <TransactionsFilterBar
            filters={filters}
            searchInput={searchInput}
            categories={categories}
            categoriesLoading={categoriesLoading}
            categoriesError={categoriesError}
            onRetryCategories={retryCategories}
            onSearchChange={handleSearchChange}
            onClearSearch={() => applySearchNow("")}
            onFilterChange={handleFilterChange}
            datePresets={datePresets}
            dateRangeLabel={dateRangeLabel}
            activeFilterCount={activeFilterCount}
            filterSheetOpen={filterSheetOpen}
            filterButtonRef={filterButtonRef}
            onOpenFilterSheet={openFilterSheet}
          />

          <FilterChips
            chips={chips}
            onClearAll={handleClear}
            className="px-4 pb-3 sm:px-6"
          />

          {selectedOnPage.length > 0 ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-subtle px-4 py-2.5 sm:px-6"
            >
              <p className="text-[13px] font-medium tabular-nums text-ink">
                {selectedOnPage.length}{" "}
                {selectedOnPage.length === 1
                  ? "transaction"
                  : "transactions"}{" "}
                selected
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  disabled={bulkDeleting}
                >
                  Clear selection
                </Button>
                <button
                  type="button"
                  onClick={openBulkDeleteDialog}
                  disabled={bulkDeleting}
                  data-bulk-delete-trigger=""
                  className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control bg-expense-strong px-3 text-sm font-medium text-on-brand transition-colors duration-150 hover:bg-expense disabled:pointer-events-none disabled:opacity-50 sm:h-9"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete {selectedOnPage.length}
                </button>
              </div>
            </div>
          ) : null}

          {cardBody}
        </section>
      </div>

      {filterSheetOpen ? (
        <TransactionsFilterSheet
          filters={filters}
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onRetryCategories={retryCategories}
          datePresets={datePresets}
          onApply={applyFilterSheet}
          onClose={closeFilterSheet}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteTransactionDialog
          transaction={deleteTarget}
          deleting={deleting}
          error={deleteError}
          onCancel={cancelDelete}
          onConfirm={handleConfirmDelete}
        />
      ) : null}

      {bulkDeleteIds ? (
        <ConfirmDialog
          title={
            bulkDeleteIds.length === 1
              ? "Delete this transaction?"
              : `Delete ${bulkDeleteIds.length} transactions?`
          }
          description="This can't be undone."
          icon={Trash2}
          error={bulkDeleteError}
          errorTitle="Couldn't delete transactions"
          pending={bulkDeleting}
          pendingLabel="Deleting…"
          confirmLabel={
            bulkDeleteIds.length === 1
              ? "Delete"
              : `Delete ${bulkDeleteIds.length}`
          }
          cancelLabel="Cancel"
          onCancel={cancelBulkDelete}
          onConfirm={handleConfirmBulkDelete}
        />
      ) : null}

      {transactionDialogOpen ? (
        <AddTransactionDialog
          key={editingTransaction ? `edit-${editingTransaction.id}` : "create"}
          categories={categories}
          categoriesLoading={categoriesLoading}
          categoriesError={categoriesError}
          onRetryCategories={retryCategories}
          transaction={editingTransaction ?? undefined}
          onClose={editingTransaction ? closeEditDialog : closeAddDialog}
          onSaved={handleTransactionSaved}
        />
      ) : null}

      {fabHidden ? null : (
        <button
          type="button"
          onClick={openAddDialog}
          aria-label="Add transaction"
          aria-haspopup="dialog"
          title="Add transaction (N)"
          data-add-transaction-trigger=""
          style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
          className="focus-ring fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-brand-strong text-on-brand shadow-popover transition-colors duration-150 hover:bg-brand-strong-hover sm:hidden"
        >
          <Plus className="size-6" strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

/** Suspense fallback shown while URL search params resolve. */
export function TransactionsPageSkeleton() {
  return (
    <div className="space-y-6">
      <span role="status" className="sr-only">
        Loading transactions
      </span>
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>

        <div className={cardClassName}>
          <div className="flex items-center gap-3 px-4 pb-3 pt-4 sm:px-6">
            <Skeleton className="h-10 min-w-0 flex-1" />
            <Skeleton className="h-10 w-24 shrink-0 md:hidden" />
            <Skeleton className="hidden h-10 w-56 shrink-0 md:block" />
            <Skeleton className="hidden h-10 w-36 shrink-0 xl:block" />
          </div>
          <TransactionsListSkeleton />
        </div>
      </div>
    </div>
  );
}
