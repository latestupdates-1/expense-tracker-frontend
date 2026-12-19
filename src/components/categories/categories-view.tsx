"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  Plus,
  SearchX,
  Tags,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { SectionError } from "@/components/dashboard/section-error";
import { useCurrency } from "@/components/layout/currency-provider";
import { useShell } from "@/components/layout/shell-context";
import { Button } from "@/components/ui/button";
import { cardClassName } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast-provider";
import { ApiError } from "@/lib/api/client";
import {
  deleteCategoriesBulk,
  deleteCategory,
  listCategories,
} from "@/lib/api/categories";
import { getCategorySpending } from "@/lib/api/dashboard";
import type {
  Category,
  CategoryExpense,
  CategorySpendingReport,
  TransactionType,
} from "@/lib/api/types";
import {
  mapCategoryListError,
  mapCategorySpendingError,
  mapDeleteCategoryError,
} from "@/lib/auth/errors";
import {
  CATEGORY_SEARCH_MAX_LENGTH,
  DEFAULT_CATEGORY_FILTERS,
  areCategoryFiltersEqual,
  buildCategorySearchParams,
  buildCategoryTransactionsHref,
  categoryMatchesFilters,
  categoryTypeLabel,
  getCategorySpendingRange,
  parseCategoryFilters,
  type CategoryFilters,
  type CategorySpendingPeriod,
} from "@/lib/categories";
import { toDateInputValue } from "@/lib/date";
import { cn, isAnyDialogOpen, isEditableTarget } from "@/lib/utils";

import { CategoriesToolbar, type CategoryCounts } from "./categories-toolbar";
import { CategoryFormDialog } from "./category-form-dialog";
import { CategoryRow, UncategorizedRow } from "./category-row";
import { DeleteCategoryDialog } from "./delete-category-dialog";

const SEARCH_DEBOUNCE_MS = 200;
const CATEGORIES_COLLAPSED_STORAGE_KEY = "my-finance:categories-collapsed";
const SKELETON_ROWS_PER_SECTION = 6;
const UNCATEGORIZED_NAME = "Uncategorized";
const UNCATEGORIZED_DESCRIPTION = "Transactions without a category";
const EMPTY_CATEGORIES: Category[] = [];

interface CategoriesState {
  data: Category[] | null;
  loading: boolean;
  error: string | null;
}

const INITIAL_CATEGORIES_STATE: CategoriesState = {
  data: null,
  loading: true,
  error: null,
};

interface SpendingState {
  data: CategorySpendingReport | null;
  loading: boolean;
  error: string | null;
}

const INITIAL_SPENDING_STATE: SpendingState = {
  data: null,
  loading: true,
  error: null,
};

type CollapsedSections = Record<TransactionType, boolean>;

interface CategoryGroupDefinition {
  type: TransactionType;
  title: string;
  icon: LucideIcon;
  iconClassName: string;
  emptyLabel: string;
}

const CATEGORY_GROUPS: ReadonlyArray<CategoryGroupDefinition> = [
  {
    type: "EXPENSE",
    title: "Expense",
    icon: ArrowUpRight,
    iconClassName: "bg-subtle-strong text-ink-secondary",
    emptyLabel: "No expense categories yet.",
  },
  {
    type: "INCOME",
    title: "Income",
    icon: ArrowDownLeft,
    iconClassName: "bg-income-soft text-income-strong",
    emptyLabel: "No income categories yet.",
  },
];

/**
 * Returns focus to the element that opened a dialog, falling back to a visible
 * Add Category trigger or the page heading when the opener is gone.
 */
function focusAfterDialogClose(
  preferred: HTMLElement | null,
  heading: HTMLElement | null,
) {
  const triggers = Array.from(
    document.querySelectorAll<HTMLElement>("[data-add-category-trigger]"),
  );
  const candidates = [preferred, ...triggers, heading];
  for (const candidate of candidates) {
    if (!candidate || !document.contains(candidate)) continue;
    if (candidate.getClientRects().length === 0) continue;
    candidate.focus();
    return;
  }
}

/** Case-insensitive alphabetical order within a section. */
function sortCategoriesByName(categories: Category[]): Category[] {
  return [...categories].sort((a, b) => {
    const primary = a.name.localeCompare(b.name, undefined, {
      sensitivity: "base",
    });
    return primary !== 0 ? primary : a.name.localeCompare(b.name);
  });
}

/**
 * The Uncategorized row lives in the Expense section and participates in
 * search by its display name and description. The Transactions page cannot
 * filter uncategorized transactions, so it has no actions.
 */
function uncategorizedMatchesFilters(filters: CategoryFilters): boolean {
  if (filters.type === "INCOME") return false;
  if (!filters.search) return true;
  const query = filters.search.toLowerCase();
  return (
    UNCATEGORIZED_NAME.toLowerCase().includes(query) ||
    UNCATEGORIZED_DESCRIPTION.toLowerCase().includes(query)
  );
}

/**
 * Categories page orchestrator.
 *
 * Loads the category list and the expense-by-category spending report
 * independently, narrows the list locally by type and debounced search, and
 * renders collapsible Expense and Income sections with spending per expense
 * row. Filters and the spending period are mirrored in the URL with the native
 * History API. Creates, edits and confirmed deletes go through the API, with
 * success/failure toasts, focus restoration and spending refresh.
 */
export function CategoriesView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currency = useCurrency();
  const { notify } = useToast();
  const { mobileNavOpen } = useShell();
  const idPrefix = useId();

  /* ---------------------------------------------------------------------- */
  /* State                                                                   */
  /* ---------------------------------------------------------------------- */

  const [filters, setFilters] = useState<CategoryFilters>(() =>
    parseCategoryFilters(searchParams.toString()),
  );
  const [searchInput, setSearchInput] = useState<string>(() => filters.search);

  const [state, setState] = useState<CategoriesState>(INITIAL_CATEGORIES_STATE);
  const [reloadToken, setReloadToken] = useState(0);

  const [spending, setSpending] = useState<SpendingState>(INITIAL_SPENDING_STATE);
  const [spendingReloadToken, setSpendingReloadToken] = useState(0);

  /** Local calendar date set after mount so SSR and first paint match. */
  const [todayIso, setTodayIso] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<CollapsedSections>(() => ({
    EXPENSE: false,
    INCOME: false,
  }));
  const [collapseLoaded, setCollapseLoaded] = useState(false);
  const [resultAnnouncement, setResultAnnouncement] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [addTypePreset, setAddTypePreset] = useState<TransactionType | undefined>(
    undefined,
  );
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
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
  /** URL query strings written by this page whose router echo can be ignored. */
  const pendingOwnWritesRef = useRef<Set<string>>(new Set());
  const searchTimerRef = useRef<number | null>(null);
  const categoriesRequestRef = useRef(0);
  const spendingRequestRef = useRef(0);
  const pageHeadingRef = useRef<HTMLHeadingElement>(null);
  const dialogOpenerRef = useRef<HTMLElement | null>(null);
  const deleteInFlightRef = useRef(false);
  const bulkDeleteInFlightRef = useRef(false);

  /* ---------------------------------------------------------------------- */
  /* Derived values                                                          */
  /* ---------------------------------------------------------------------- */

  const urlSearch = searchParams.toString();
  const formDialogOpen = addOpen || editingCategory !== null;
  const fabHidden =
    formDialogOpen ||
    deleteTarget !== null ||
    bulkDeleteIds !== null ||
    mobileNavOpen;
  const allCategories = state.data;
  const searchActive = filters.search !== "";
  const showUpdating = state.loading && allCategories !== null;
  const cardBusy = state.loading;

  const counts = useMemo<CategoryCounts | null>(() => {
    if (!allCategories) return null;
    let expense = 0;
    let income = 0;
    for (const category of allCategories) {
      if (category.type === "INCOME") income += 1;
      else expense += 1;
    }
    return { all: allCategories.length, expense, income };
  }, [allCategories]);

  const matchingCategories = useMemo(() => {
    if (!allCategories) return [];
    return allCategories.filter((category) =>
      categoryMatchesFilters(category, filters),
    );
  }, [allCategories, filters]);

  const spendingById = useMemo(() => {
    const map = new Map<string, CategoryExpense>();
    if (spending.data && !spending.error) {
      for (const item of spending.data.categories) {
        if (item.categoryId) map.set(item.categoryId, item);
      }
    }
    return map;
  }, [spending.data, spending.error]);

  const uncategorizedSpending = useMemo<CategoryExpense | null>(() => {
    if (!spending.data || spending.loading || spending.error) return null;
    const entry = spending.data.categories.find(
      (item) =>
        item.categoryId === null &&
        !currency.isZeroAmount(item.totalAmount) &&
        !currency.isNegativeAmount(item.totalAmount),
    );
    return entry ?? null;
  }, [currency, spending.data, spending.error, spending.loading]);

  const displayedGroups = useMemo(() => {
    if (!allCategories) return [];

    const sortedExpense = sortCategoriesByName(
      matchingCategories.filter((category) => category.type === "EXPENSE"),
    );
    const sortedIncome = sortCategoriesByName(
      matchingCategories.filter((category) => category.type === "INCOME"),
    );
    const showUncategorized =
      uncategorizedSpending !== null && uncategorizedMatchesFilters(filters);

    const groups = CATEGORY_GROUPS.map((definition) => {
      const categories =
        definition.type === "EXPENSE" ? sortedExpense : sortedIncome;
      const uncategorized =
        definition.type === "EXPENSE" && showUncategorized
          ? uncategorizedSpending
          : null;
      return {
        ...definition,
        categories,
        uncategorized,
        count: categories.length + (uncategorized ? 1 : 0),
      };
    })
      .filter((group) => filters.type === "" || group.type === filters.type)
      .filter((group) => !searchActive || group.count > 0);

    // Searching inside an already type-narrowed section makes its header
    // redundant; the rows (or the no-results state) speak for themselves.
    const hideHeader =
      searchActive && filters.type !== "" && groups.length === 1;
    return groups.map((group) => ({ ...group, hideHeader }));
  }, [allCategories, filters, matchingCategories, searchActive, uncategorizedSpending]);

  // Only rows the user can currently see (matching filters, expanded section)
  // can be selected. The Uncategorized row is not a real category and is never
  // selectable.
  const visibleSelectableIds = useMemo(() => {
    const ids: string[] = [];
    for (const group of displayedGroups) {
      const isCollapsed = !group.hideHeader && collapsed[group.type];
      if (isCollapsed) continue;
      for (const category of group.categories) ids.push(category.id);
    }
    return ids;
  }, [collapsed, displayedGroups]);

  const selectedVisibleIds = useMemo(
    () => visibleSelectableIds.filter((id) => selectedIds.has(id)),
    [selectedIds, visibleSelectableIds],
  );
  const allVisibleSelected =
    visibleSelectableIds.length > 0 &&
    selectedVisibleIds.length === visibleSelectableIds.length;

  const visibleCount = displayedGroups.reduce(
    (total, group) => total + group.count,
    0,
  );

  let countLabel = "Loading categories…";
  if (state.error) {
    countLabel = "Couldn't load categories";
  } else if (allCategories) {
    const total = allCategories.length;
    countLabel = `${total} ${total === 1 ? "category" : "categories"}`;
  }

  // The selector is hidden while filtering to Income, so income links do not
  // silently inherit a date range the user cannot see or change.
  const linkPeriod: CategorySpendingPeriod =
    todayIso === null || filters.type === "INCOME" ? "all" : filters.period;
  const getTransactionsHref = useCallback(
    (categoryId: string) =>
      buildCategoryTransactionsHref(
        categoryId,
        linkPeriod,
        todayIso ?? undefined,
      ),
    [linkPeriod, todayIso],
  );

  const resultMessage =
    allCategories !== null &&
    !state.error &&
    (searchActive || filters.type !== "")
      ? `${visibleCount} ${visibleCount === 1 ? "category" : "categories"} found`
      : "";

  const showSpendingNotice =
    spending.error !== null &&
    !state.error &&
    allCategories !== null &&
    allCategories.length > 0;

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
  const replaceFilters = useCallback((next: CategoryFilters) => {
    if (areCategoryFiltersEqual(filtersRef.current, next)) return;

    filtersRef.current = next;
    setFilters(next);
    // A changed filter view starts with an empty selection.
    setSelectedIds(new Set());

    const qs = buildCategorySearchParams(next);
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

  const loadCategories = useCallback(async () => {
    const requestId = ++categoriesRequestRef.current;
    setState((current) => ({
      // Keep the list visible while refreshing after a mutation.
      data: current.data,
      loading: true,
      error: null,
    }));

    try {
      const result = await listCategories();
      if (requestId !== categoriesRequestRef.current) return;
      setState({ data: result.categories, loading: false, error: null });
    } catch (error) {
      if (requestId !== categoriesRequestRef.current) return;
      const friendly = mapCategoryListError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
      }
      setState({ data: null, loading: false, error: friendly.message });
    }
  }, [router]);

  const retryCategories = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  const loadSpending = useCallback(
    async (period: CategorySpendingPeriod) => {
      const requestId = ++spendingRequestRef.current;
      setSpending({ data: null, loading: true, error: null });

      try {
        const range = getCategorySpendingRange(period, new Date());
        const report = await getCategorySpending(
          range.startDate && range.endDate
            ? { startDate: range.startDate, endDate: range.endDate }
            : {},
        );
        if (requestId !== spendingRequestRef.current) return;
        setSpending({ data: report, loading: false, error: null });
      } catch (error) {
        if (requestId !== spendingRequestRef.current) return;
        const friendly = mapCategorySpendingError(error);
        if (friendly.sessionExpired) {
          router.replace("/login?reason=expired");
        }
        setSpending({ data: null, loading: false, error: friendly.message });
      }
    },
    [router],
  );

  const retrySpending = useCallback(() => {
    setSpendingReloadToken((token) => token + 1);
  }, []);

  const handleSearchChange = useCallback(
    (value: string) => {
      setSearchInput(value);
      cancelSearchTimer();
      searchTimerRef.current = window.setTimeout(() => {
        searchTimerRef.current = null;
        const nextSearch = value
          .trim()
          .slice(0, CATEGORY_SEARCH_MAX_LENGTH);
        const current = filtersRef.current;
        if (current.search !== nextSearch) {
          replaceFilters({ ...current, search: nextSearch });
        }
      }, SEARCH_DEBOUNCE_MS);
    },
    [cancelSearchTimer, replaceFilters],
  );

  const handleClearSearch = useCallback(() => {
    cancelSearchTimer();
    setSearchInput("");
    const current = filtersRef.current;
    if (current.search !== "") {
      replaceFilters({ ...current, search: "" });
    }
  }, [cancelSearchTimer, replaceFilters]);

  const handleClearSearchAndFocus = useCallback(() => {
    handleClearSearch();
    // The empty-state button disappears once search clears; keep keyboard
    // focus on the search field (or the heading on narrow layouts).
    window.requestAnimationFrame(() => {
      const input = document.querySelector<HTMLInputElement>(
        "[data-category-search]",
      );
      if (input && input.getClientRects().length > 0) {
        input.focus({ preventScroll: true });
      } else {
        pageHeadingRef.current?.focus({ preventScroll: true });
      }
    });
  }, [handleClearSearch]);

  const handleTypeChange = useCallback(
    (type: "" | TransactionType) => {
      const current = filtersRef.current;
      if (current.type !== type) {
        replaceFilters({ ...current, type });
      }
    },
    [replaceFilters],
  );

  const handlePeriodChange = useCallback(
    (period: CategorySpendingPeriod) => {
      const current = filtersRef.current;
      if (current.period !== period) {
        replaceFilters({ ...current, period });
      }
    },
    [replaceFilters],
  );

  const toggleSection = useCallback((type: TransactionType) => {
    // Collapsing hides rows, so drop the selection instead of keeping hidden IDs.
    setSelectedIds(new Set());
    setCollapsed((current) => ({ ...current, [type]: !current[type] }));
  }, []);

  const openAddDialog = useCallback((initialType?: TransactionType) => {
    const active = document.activeElement;
    dialogOpenerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    setAddTypePreset(initialType);
    setAddOpen(true);
  }, []);

  const closeAddDialog = useCallback(() => {
    setAddOpen(false);
    setAddTypePreset(undefined);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;
    window.requestAnimationFrame(() =>
      focusAfterDialogClose(opener, pageHeadingRef.current),
    );
  }, []);

  const openEditDialog = useCallback((category: Category) => {
    const active = document.activeElement;
    dialogOpenerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    setEditingCategory(category);
  }, []);

  const closeEditDialog = useCallback(() => {
    setEditingCategory(null);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;
    window.requestAnimationFrame(() =>
      focusAfterDialogClose(opener, pageHeadingRef.current),
    );
  }, []);

  const handleCategorySaved = useCallback(
    (category: Category) => {
      const wasEditing = editingCategory !== null;
      notify(wasEditing ? "Category updated" : "Category added", {
        tone: "success",
        description: `${category.name} · ${categoryTypeLabel(category.type)}`,
      });

      if (wasEditing) closeEditDialog();
      else closeAddDialog();

      // Make sure a newly added or edited category is visible even when the
      // current type/search filter would hide it (the spending period stays).
      const current = filtersRef.current;
      if (!categoryMatchesFilters(category, current)) {
        cancelSearchTimer();
        setSearchInput("");
        replaceFilters({ ...DEFAULT_CATEGORY_FILTERS, period: current.period });
      }
      setReloadToken((token) => token + 1);
      setSpendingReloadToken((token) => token + 1);
    },
    [
      cancelSearchTimer,
      closeAddDialog,
      closeEditDialog,
      editingCategory,
      notify,
      replaceFilters,
    ],
  );

  const openDeleteDialog = useCallback((category: Category) => {
    const active = document.activeElement;
    dialogOpenerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    deleteInFlightRef.current = false;
    setDeleting(false);
    setDeleteError(null);
    setDeleteTarget(category);
  }, []);

  const closeDeleteDialog = useCallback((restoreToOpener: boolean) => {
    deleteInFlightRef.current = false;
    setDeleteTarget(null);
    setDeleting(false);
    setDeleteError(null);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;

    window.requestAnimationFrame(() => {
      if (restoreToOpener) {
        focusAfterDialogClose(opener, pageHeadingRef.current);
        return;
      }
      // The deleted row may be gone after the refresh; move focus to the page
      // heading rather than leaving it on <body>.
      pageHeadingRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const cancelDelete = useCallback(() => {
    if (deleteInFlightRef.current) return;
    closeDeleteDialog(true);
  }, [closeDeleteDialog]);

  const confirmDelete = useCallback(async () => {
    const target = deleteTarget;
    if (!target || deleteInFlightRef.current) return;

    deleteInFlightRef.current = true;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteCategory(target.id);
    } catch (error) {
      deleteInFlightRef.current = false;
      setDeleting(false);
      const friendly = mapDeleteCategoryError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        // The category is already gone on the server; refresh the list instead
        // of leaving a stale row on screen.
        notify("Category already deleted", {
          tone: "info",
          description: friendly.message,
        });
        closeDeleteDialog(false);
        setReloadToken((token) => token + 1);
        setSpendingReloadToken((token) => token + 1);
        return;
      }
      setDeleteError(friendly.message);
      notify("Couldn't delete category", {
        tone: "error",
        description: friendly.message,
      });
      return;
    }

    notify("Category deleted", {
      tone: "success",
      description: `${target.name} · ${categoryTypeLabel(target.type)}`,
    });
    closeDeleteDialog(false);
    setReloadToken((token) => token + 1);
    setSpendingReloadToken((token) => token + 1);
  }, [closeDeleteDialog, deleteTarget, notify, router]);

  const handleConfirmDelete = useCallback(() => {
    void confirmDelete();
  }, [confirmDelete]);

  const toggleSelectCategory = useCallback((category: Category) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(category.id)) next.delete(category.id);
      else next.add(category.id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  const toggleSelectAllCategories = useCallback(() => {
    setSelectedIds((current) => {
      const allSelected =
        visibleSelectableIds.length > 0 &&
        visibleSelectableIds.every((id) => current.has(id));
      if (allSelected) return new Set();
      return new Set(visibleSelectableIds);
    });
  }, [visibleSelectableIds]);

  const openBulkDeleteDialog = useCallback(() => {
    if (selectedVisibleIds.length === 0) return;
    const active = document.activeElement;
    dialogOpenerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    bulkDeleteInFlightRef.current = false;
    setBulkDeleting(false);
    setBulkDeleteError(null);
    setBulkDeleteIds([...selectedVisibleIds]);
  }, [selectedVisibleIds]);

  const closeBulkDeleteDialog = useCallback((restoreFocus: boolean) => {
    bulkDeleteInFlightRef.current = false;
    setBulkDeleteIds(null);
    setBulkDeleting(false);
    setBulkDeleteError(null);
    const opener = dialogOpenerRef.current;
    dialogOpenerRef.current = null;
    window.requestAnimationFrame(() => {
      if (restoreFocus) {
        focusAfterDialogClose(opener, pageHeadingRef.current);
        return;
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

    // One atomic request: either every selected category is deleted or none
    // is.
    let deletedCount: number;
    try {
      const result = await deleteCategoriesBulk(ids);
      deletedCount = result.deletedCount;
    } catch (error) {
      bulkDeleteInFlightRef.current = false;
      setBulkDeleting(false);
      const friendly = mapDeleteCategoryError(error);
      if (friendly.sessionExpired) {
        router.replace("/login?reason=expired");
        return;
      }
      if (error instanceof ApiError && error.status === 404) {
        // Nothing was deleted; refresh so rows that are already gone disappear.
        notify("Categories not deleted", {
          tone: "info",
          description:
            "One or more selected categories no longer exist. Nothing was deleted. The list has been refreshed.",
        });
        setSelectedIds(new Set());
        closeBulkDeleteDialog(false);
        setReloadToken((token) => token + 1);
        setSpendingReloadToken((token) => token + 1);
        return;
      }
      setBulkDeleteError(friendly.message);
      notify("Couldn't delete categories", {
        tone: "error",
        description: friendly.message,
      });
      return;
    }

    bulkDeleteInFlightRef.current = false;
    setBulkDeleting(false);

    notify(
      deletedCount === 1 ? "Category deleted" : `${deletedCount} categories deleted`,
      {
        tone: "success",
        description: "Linked transactions are now Uncategorized.",
      },
    );

    setSelectedIds(new Set());
    closeBulkDeleteDialog(false);
    setReloadToken((token) => token + 1);
    setSpendingReloadToken((token) => token + 1);
  }, [bulkDeleteIds, closeBulkDeleteDialog, notify, router]);

  const handleConfirmBulkDelete = useCallback(() => {
    void confirmBulkDelete();
  }, [confirmBulkDelete]);

  /* ---------------------------------------------------------------------- */
  /* Effects                                                                 */
  /* ---------------------------------------------------------------------- */

  // Keep the latest applied filters available to timers and async callbacks.
  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  // Adopt external URL changes (sidebar navigation, browser back/forward,
  // shared links) without echoing our own `replaceState` writes back into state.
  useEffect(() => {
    const currentKey = buildCategorySearchParams(filtersRef.current);
    if (urlSearch === currentKey) {
      pendingOwnWritesRef.current.delete(urlSearch);
      return;
    }
    if (pendingOwnWritesRef.current.has(urlSearch)) {
      pendingOwnWritesRef.current.delete(urlSearch);
      return;
    }

    const timer = window.setTimeout(() => {
      const parsed = parseCategoryFilters(urlSearch);
      if (areCategoryFiltersEqual(parsed, filtersRef.current)) return;
      pendingOwnWritesRef.current.clear();
      cancelSearchTimer();
      filtersRef.current = parsed;
      setFilters(parsed);
      setSearchInput(parsed.search);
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

  // Resolve "today" after mount so transaction links use the user's local
  // calendar date without a server/client hydration mismatch.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTodayIso(toDateInputValue(new Date()));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Restore collapsed sections for this browser session after mount.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let restored: CollapsedSections | null = null;
      try {
        const raw = window.sessionStorage.getItem(
          CATEGORIES_COLLAPSED_STORAGE_KEY,
        );
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            const record = parsed as Record<string, unknown>;
            restored = {
              EXPENSE: record.EXPENSE === true,
              INCOME: record.INCOME === true,
            };
          }
        }
      } catch {
        // Ignore unreadable or unavailable session storage.
      }
      if (restored) setCollapsed(restored);
      setCollapseLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Persist collapse toggles once the stored state has been restored.
  useEffect(() => {
    if (!collapseLoaded) return;
    try {
      window.sessionStorage.setItem(
        CATEGORIES_COLLAPSED_STORAGE_KEY,
        JSON.stringify(collapsed),
      );
    } catch {
      // Session persistence is best-effort.
    }
  }, [collapsed, collapseLoaded]);

  // Load the categories on mount and whenever a manual refresh is requested
  // (retry or a mutation).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCategories();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [reloadToken, loadCategories]);

  // Spending loads independently from the list and refetches on period
  // changes, retries and mutations.
  useEffect(() => {
    const period = filters.period;
    const timer = window.setTimeout(() => {
      void loadSpending(period);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [filters.period, spendingReloadToken, loadSpending]);

  // Announce search/filter result counts through the polite live region.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setResultAnnouncement((current) => {
        if (!resultMessage) return "";
        // Toggle an invisible suffix so a repeat count is announced again.
        return current === resultMessage
          ? `${resultMessage}\u200B`
          : resultMessage;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [resultMessage, filters.search, filters.type]);

  // `N` opens the Add Category dialog (ignored while typing or in a dialog).
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "n") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.repeat) return;
      if (isEditableTarget(event.target)) return;
      if (
        formDialogOpen ||
        deleteTarget !== null ||
        bulkDeleteIds !== null ||
        mobileNavOpen ||
        isAnyDialogOpen()
      ) {
        return;
      }

      event.preventDefault();
      openAddDialog();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [bulkDeleteIds, deleteTarget, formDialogOpen, mobileNavOpen, openAddDialog]);

  /* ---------------------------------------------------------------------- */
  /* Render                                                                  */
  /* ---------------------------------------------------------------------- */

  let cardBody: ReactNode;

  if (state.error) {
    cardBody = (
      <div className="border-t border-line px-4 py-5 sm:px-6">
        <SectionError
          title="Couldn't load categories"
          message={state.error}
          onRetry={retryCategories}
        />
      </div>
    );
  } else if (!allCategories) {
    cardBody = (
      <>
        <span role="status" className="sr-only">
          Loading categories…
        </span>
        <CategoryRowsSkeleton />
      </>
    );
  } else if (allCategories.length === 0) {
    cardBody = (
      <div className="border-t border-line">
        <EmptyState
          embedded
          icon={Tags}
          title="No categories yet."
          description="Create a category to start organising your transactions."
          action={
            <Button
              onClick={() => openAddDialog()}
              aria-haspopup="dialog"
              data-add-category-trigger=""
            >
              <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
              Add Category
            </Button>
          }
        />
      </div>
    );
  } else if (searchActive && visibleCount === 0) {
    cardBody = (
      <div className="border-t border-line">
        <EmptyState
          embedded
          icon={SearchX}
          title={`No categories match "${filters.search}".`}
          description="Try a different search, or clear it to see all your categories."
          action={
            <Button variant="secondary" onClick={handleClearSearchAndFocus}>
              <X className="size-4" aria-hidden="true" />
              Clear search
            </Button>
          }
        />
      </div>
    );
  } else {
    cardBody = (
      <div className="border-t border-line">
        {displayedGroups.map((group, index) => {
          const headingId = `${idPrefix}-section-${group.type.toLowerCase()}-heading`;
          const bodyId = `${idPrefix}-section-${group.type.toLowerCase()}-body`;
          // The collapse state is ignored when the header is hidden.
          const isCollapsed = !group.hideHeader && collapsed[group.type];
          const GroupIcon = group.icon;
          const countText = `${group.count} ${
            group.count === 1 ? "category" : "categories"
          }`;
          const hasRows =
            group.categories.length > 0 || group.uncategorized !== null;

          return (
            <section
              key={group.type}
              aria-labelledby={group.hideHeader ? undefined : headingId}
              aria-label={group.hideHeader ? group.title : undefined}
              className={cn(index > 0 && "border-t border-line")}
            >
              {group.hideHeader ? null : (
                <div className="flex min-h-11 items-center justify-between gap-2 bg-subtle/70 pl-4 pr-2 sm:min-h-10 sm:pl-6 sm:pr-4">
                  <h3
                    id={headingId}
                    className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md",
                        group.iconClassName,
                      )}
                    >
                      <GroupIcon className="size-3.5" strokeWidth={2.25} />
                    </span>
                    <span className="truncate">{group.title}</span>
                  </h3>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <p className="text-xs tabular-nums text-ink-secondary">
                      {countText}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleSection(group.type)}
                      aria-expanded={!isCollapsed}
                      aria-controls={bodyId}
                      aria-label={
                        isCollapsed
                          ? `Expand ${group.title} categories`
                          : `Collapse ${group.title} categories`
                      }
                      title={
                        isCollapsed
                          ? `Expand ${group.title}`
                          : `Collapse ${group.title}`
                      }
                      className="focus-ring inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-secondary transition-colors duration-150 hover:bg-subtle-strong hover:text-ink sm:size-8"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-4 transition-transform duration-150 motion-reduce:transition-none",
                          isCollapsed && "-rotate-90",
                        )}
                      />
                    </button>
                  </div>
                </div>
              )}

              <div id={bodyId} hidden={isCollapsed}>
                {hasRows ? (
                  <ul
                    className={cn(
                      "divide-y divide-line",
                      !group.hideHeader && "border-t border-line",
                    )}
                  >
                    {group.categories.map((category) => (
                      <CategoryRow
                        key={category.id}
                        category={category}
                        spending={
                          category.type === "EXPENSE"
                            ? spendingById.get(category.id)
                            : undefined
                        }
                        spendingLoading={
                          category.type === "EXPENSE" && spending.loading
                        }
                        transactionsHref={getTransactionsHref(category.id)}
                        selected={selectedIds.has(category.id)}
                        onToggleSelect={toggleSelectCategory}
                        onEdit={openEditDialog}
                        onDelete={openDeleteDialog}
                      />
                    ))}
                    {group.uncategorized ? (
                      <UncategorizedRow
                        key="uncategorized"
                        spending={group.uncategorized}
                      />
                    ) : null}
                  </ul>
                ) : (
                  <p className="border-t border-line px-4 py-4 text-[13px] text-ink-secondary sm:px-6">
                    {group.emptyLabel}{" "}
                    <button
                      type="button"
                      onClick={() => openAddDialog(group.type)}
                      aria-haspopup="dialog"
                      className="focus-ring rounded-sm font-medium text-brand-strong underline-offset-2 hover:underline"
                    >
                      Add one
                    </button>
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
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
              Categories
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Organise your income and expenses into categories.
            </p>
          </div>
          <Button
            onClick={() => openAddDialog()}
            aria-haspopup="dialog"
            aria-expanded={addOpen}
            title="Add category (N)"
            data-add-category-trigger=""
            className="hidden md:inline-flex"
          >
            <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
            Add Category
          </Button>
        </header>

        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {resultAnnouncement}
        </p>

        <section
          aria-label="Categories"
          aria-busy={cardBusy || undefined}
          className={cardClassName}
        >
          <CategoriesToolbar
            filters={filters}
            searchInput={searchInput}
            counts={counts}
            countLabel={countLabel}
            updating={showUpdating}
            onSearchChange={handleSearchChange}
            onClearSearch={handleClearSearch}
            onTypeChange={handleTypeChange}
            onPeriodChange={handlePeriodChange}
          />

          {showSpendingNotice ? (
            <div className="px-4 pb-3 sm:px-6">
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-expense/20 bg-expense-soft px-3 py-2"
              >
                <p className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink">
                  <TriangleAlert
                    aria-hidden="true"
                    className="size-4 shrink-0 text-expense-strong"
                  />
                  <span title={spending.error ?? undefined}>
                    {"Couldn't load spending."}
                    {spending.error ? (
                      <span className="sr-only"> {spending.error}</span>
                    ) : null}
                  </span>
                </p>
                <Button variant="secondary" size="sm" onClick={retrySpending}>
                  Retry
                </Button>
              </div>
            </div>
          ) : null}

          {selectedVisibleIds.length > 0 ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-subtle px-4 py-2.5 sm:px-6"
            >
              <p className="text-[13px] font-medium tabular-nums text-ink">
                {selectedVisibleIds.length}{" "}
                {selectedVisibleIds.length === 1 ? "category" : "categories"}{" "}
                selected
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {allVisibleSelected ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={toggleSelectAllCategories}
                    disabled={bulkDeleting}
                  >
                    Select all
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  disabled={bulkDeleting}
                >
                  Clear
                </Button>
                <button
                  type="button"
                  onClick={openBulkDeleteDialog}
                  disabled={bulkDeleting}
                  data-bulk-delete-trigger=""
                  className="focus-ring inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-control bg-expense-strong px-3 text-sm font-medium text-on-brand transition-colors duration-150 hover:bg-expense disabled:pointer-events-none disabled:opacity-50 sm:h-9"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete {selectedVisibleIds.length}
                </button>
              </div>
            </div>
          ) : null}

          {cardBody}
        </section>
      </div>

      {deleteTarget ? (
        <DeleteCategoryDialog
          category={deleteTarget}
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
              ? `Delete "${
                  allCategories?.find(
                    (category) => category.id === bulkDeleteIds[0],
                  )?.name ?? "category"
                }"?`
              : `Delete ${bulkDeleteIds.length} categories?`
          }
          description={
            bulkDeleteIds.length === 1
              ? "Transactions in this category won't be deleted. They'll become Uncategorized."
              : "Transactions in these categories won't be deleted. They'll become Uncategorized."
          }
          icon={Trash2}
          error={bulkDeleteError}
          errorTitle="Couldn't delete categories"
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

      {formDialogOpen ? (
        <CategoryFormDialog
          key={
            editingCategory
              ? `edit-${editingCategory.id}`
              : `create-${addTypePreset ?? "EXPENSE"}`
          }
          category={editingCategory ?? undefined}
          initialType={editingCategory ? undefined : addTypePreset}
          existingCategories={allCategories ?? EMPTY_CATEGORIES}
          onClose={editingCategory ? closeEditDialog : closeAddDialog}
          onSaved={handleCategorySaved}
        />
      ) : null}

      {fabHidden ? null : (
        <button
          type="button"
          onClick={() => openAddDialog()}
          aria-label="Add category"
          aria-haspopup="dialog"
          title="Add category (N)"
          data-add-category-trigger=""
          style={{ bottom: "calc(16px + env(safe-area-inset-bottom))" }}
          className="focus-ring fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-brand-strong text-on-brand shadow-popover transition-colors duration-150 hover:bg-brand-strong-hover md:hidden"
        >
          <Plus className="size-6" strokeWidth={2.25} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

interface CategorySectionSkeletonProps {
  rows?: number;
}

function CategorySectionSkeleton({
  rows = SKELETON_ROWS_PER_SECTION,
}: CategorySectionSkeletonProps) {
  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-2 bg-subtle/70 pl-4 pr-2 sm:min-h-10 sm:pl-6 sm:pr-4">
        <div className="flex items-center gap-2">
          <Skeleton className="size-6 rounded-md" />
          <Skeleton className="h-4 w-16" />
        </div>
        <div className="flex items-center gap-1.5">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="size-11 rounded-control sm:size-8" />
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {Array.from({ length: rows }, (_, index) => (
          <li
            key={index}
            className="flex min-h-[60px] items-center gap-2 px-4 py-2.5 sm:gap-3 sm:px-6"
          >
            <Skeleton className="mx-2.5 size-4 shrink-0 rounded-sm" />
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-28 max-w-full" />
              <Skeleton className="h-3.5 w-44 max-w-full" />
            </div>
            <Skeleton className="h-4 w-16 shrink-0" />
            <div className="hidden shrink-0 items-center gap-0.5 md:flex">
              <Skeleton className="size-8 rounded-control" />
              <Skeleton className="size-8 rounded-control" />
              <Skeleton className="size-8 rounded-control" />
            </div>
            <Skeleton className="size-11 shrink-0 rounded-control md:hidden" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Loading skeleton for the categories list: Expense and Income sections with
 * six rows each, matching the real row height and layout.
 */
export function CategoryRowsSkeleton({
  rows = SKELETON_ROWS_PER_SECTION,
}: CategorySectionSkeletonProps = {}) {
  return (
    <div aria-hidden="true" className="border-t border-line">
      {CATEGORY_GROUPS.map((group, index) => (
        <div
          key={group.type}
          className={cn(index > 0 && "border-t border-line")}
        >
          <CategorySectionSkeleton rows={rows} />
        </div>
      ))}
    </div>
  );
}

/** Suspense fallback shown while URL search params resolve. */
export function CategoriesPageSkeleton() {
  return (
    <div className="space-y-6">
      <span role="status" className="sr-only">
        Loading categories
      </span>
      <div aria-hidden="true" className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="space-y-2">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <Skeleton className="hidden h-10 w-36 rounded-control md:block" />
        </div>

        <div className={cardClassName}>
          <div className="px-4 pb-4 pt-4 sm:px-6">
            <Skeleton className="mb-2 h-5 w-24" />
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <Skeleton className="h-10 min-w-0 flex-1" />
              <Skeleton className="h-10 w-full md:w-64" />
              <Skeleton className="h-10 w-full md:w-36" />
            </div>
          </div>
          <CategoryRowsSkeleton />
        </div>
      </div>
    </div>
  );
}
