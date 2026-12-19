"use client";

import { ArrowLeft, CircleAlert, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import { SectionError } from "@/components/dashboard/section-error";
import { useCurrency } from "@/components/layout/currency-provider";
import { cardClassName } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useToast } from "@/components/ui/toast-provider";
import { getCategories } from "@/lib/api/dashboard";
import {
  BULK_TRANSACTIONS_MAX,
  createTransactionsBulk,
} from "@/lib/api/transactions";
import type { TransactionCategory } from "@/lib/api/types";
import {
  BULK_GENERIC_SAVE_MESSAGE,
  mapBulkCreateTransactionsError,
  mapCategoryListError,
} from "@/lib/auth/errors";
import {
  BULK_INITIAL_ROWS_DESKTOP,
  BULK_INITIAL_ROWS_MOBILE,
  BULK_MOBILE_QUERY,
  BULK_UNDO_DURATION_MS,
  buildBulkSubmission,
  computeBulkRowState,
  computeBulkTotals,
  createBulkRow,
  createInitialBulkRows,
  findFirstBulkError,
  mapBulkServerErrors,
  summarizeBulkStatus,
  withoutServerErrorsForPatch,
  type BulkErrorKey,
  type BulkFieldName,
  type BulkRow,
  type BulkRowErrors,
  type BulkRowState,
  type BulkTouchedMap,
} from "@/lib/bulk-transactions";
import { requestTransactionsHeadingFocus } from "@/lib/transactions";
import { createValidationContext, localDateValue } from "@/lib/transaction-form";
import { cn } from "@/lib/utils";

import { BulkTransactionRow } from "./bulk-transaction-row";

interface SaveBanner {
  /** unconfirmed: network/5xx (writes may have happened); retry: plain 4xx; notice: limit/empty. */
  kind: "unconfirmed" | "retry" | "notice";
  message: string;
}

interface FocusRequest {
  rowId: string;
  field: BulkErrorKey;
  token: number;
}

interface DiscardRequest {
  /** Internal path to navigate to after discarding. */
  href: string;
  /** Element to refocus when the user chooses to keep editing. */
  opener: HTMLElement | null;
}

const bannerActionClassName =
  "focus-ring inline-flex h-11 shrink-0 items-center justify-center rounded-control border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60 md:h-10";

/* Hydration + media-query stores (useSyncExternalStore keeps SSR markup stable) */
const noopSubscribe = () => () => {};
const getTrue = () => true;
const getFalse = () => false;

function subscribeMobileQuery(onChange: () => void): () => void {
  const query = window.matchMedia(BULK_MOBILE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getMobileSnapshot(): boolean {
  return window.matchMedia(BULK_MOBILE_QUERY).matches;
}

function detectMobileViewport(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia(BULK_MOBILE_QUERY).matches
  );
}

/**
 * Bulk transaction entry page (`/transactions/bulk`).
 *
 * Rows live in a single responsive DOM (mobile cards, tablet two-line rows,
 * desktop grid). Only non-empty rows are validated and submitted; server
 * errors are mapped back through the submitted-index → row-id mapping so the
 * user's row order and data are preserved.
 */
export function BulkTransactionsView() {
  const router = useRouter();
  const currency = useCurrency();
  const { notify } = useToast();

  /* ---------------------------------------------------------------------- */
  /* State                                                                   */
  /* ---------------------------------------------------------------------- */

  const hydrated = useSyncExternalStore(noopSubscribe, getTrue, getFalse);
  const isMobile = useSyncExternalStore(
    subscribeMobileQuery,
    getMobileSnapshot,
    getFalse,
  );

  const rowIdCounterRef = useRef(0);
  const todayRef = useRef<string | null>(null);
  const makeRowId = useCallback(() => {
    rowIdCounterRef.current += 1;
    return `bulk-row-${rowIdCounterRef.current}`;
  }, []);

  // Initialized once on the client (the server renders the skeleton until
  // hydration completes, so local date and viewport-based count never
  // mismatch the served HTML).
  const [rows, setRows] = useState<BulkRow[]>(() => {
    const today = localDateValue(0);
    let initialId = 0;
    return createInitialBulkRows(
      detectMobileViewport()
        ? BULK_INITIAL_ROWS_MOBILE
        : BULK_INITIAL_ROWS_DESKTOP,
      today,
      () => {
        initialId += 1;
        return `bulk-row-initial-${initialId}`;
      },
    );
  });

  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoriesSettled, setCategoriesSettled] = useState(false);

  const [touchedByRow, setTouchedByRow] = useState<Record<string, BulkTouchedMap>>({});
  const [serverErrorsByRow, setServerErrorsByRow] = useState<
    Record<string, BulkRowErrors>
  >({});
  const [saveAttempted, setSaveAttempted] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [focusedRowId, setFocusedRowId] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<SaveBanner | null>(null);
  const [emptyError, setEmptyError] = useState(false);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [discardRequest, setDiscardRequest] = useState<DiscardRequest | null>(null);
  /** Set on success/discard so the dirty guards stop blocking navigation. */
  const [allowLeave, setAllowLeave] = useState(false);

  /* ---------------------------------------------------------------------- */
  /* Refs                                                                    */
  /* ---------------------------------------------------------------------- */

  const formRef = useRef<HTMLFormElement>(null);
  const categoriesRequestRef = useRef(0);
  const savingRef = useRef(false);
  const completedRef = useRef(false);
  const focusTokenRef = useRef(0);
  /** Mobile rows expanded only so a requested field can receive focus. */
  const autoExpandedRef = useRef<Set<string>>(new Set());

  /* ---------------------------------------------------------------------- */
  /* Derived values                                                          */
  /* ---------------------------------------------------------------------- */

  const validation = useMemo(
    () => createValidationContext(currency.fractionDigits),
    [currency.fractionDigits],
  );

  const rowStates = useMemo(() => {
    const states: Record<string, BulkRowState> = {};
    for (const row of rows ?? []) {
      states[row.id] = computeBulkRowState({
        row,
        context: validation,
        touched: touchedByRow[row.id],
        showAllClientErrors: saveAttempted,
        serverErrors: serverErrorsByRow[row.id],
      });
    }
    return states;
  }, [rows, validation, touchedByRow, saveAttempted, serverErrorsByRow]);

  const rowList = useMemo(() => rows ?? [], [rows]);
  const status = useMemo(
    () => summarizeBulkStatus(rowList, rowStates),
    [rowList, rowStates],
  );
  const totals = useMemo(
    () => computeBulkTotals(rowList, rowStates, currency.fractionDigits),
    [rowList, rowStates, currency.fractionDigits],
  );

  const showSkeleton = !hydrated || !categoriesSettled;
  const nonEmptyCount = status.nonEmptyCount;
  const dirty = nonEmptyCount > 0 && !allowLeave;

  const totalsText = `Income ${currency.formatMinorUnits(totals.incomeMinor, {
    signDisplay: "always",
  })} · Expenses ${currency.formatSignedMinorUnits(-totals.expenseMinor)}`;

  /* ---------------------------------------------------------------------- */
  /* Small helpers                                                           */
  /* ---------------------------------------------------------------------- */

  const announce = useCallback((message: string) => {
    setAnnouncement((current) =>
      current === message ? `${message}\u200B` : message,
    );
  }, []);

  const requestFocus = useCallback((rowId: string, field: BulkErrorKey) => {
    // On mobile a collapsed card renders only its summary, so its fields are
    // not in the DOM yet. Expand it just for this focus request; the expansion
    // is removed again when focus leaves the row.
    autoExpandedRef.current.add(rowId);
    setExpandedIds((current) => {
      if (current.has(rowId)) return current;
      const next = new Set(current);
      next.add(rowId);
      return next;
    });
    focusTokenRef.current += 1;
    setFocusRequest({ rowId, field, token: focusTokenRef.current });
  }, []);

  const resetManualExpansion = useCallback(() => {
    autoExpandedRef.current.clear();
    setExpandedIds(new Set());
  }, []);

  /** Clears transient inline messages when the user edits rows. */
  const clearTransientMessages = useCallback(() => {
    setEmptyError(false);
    setBanner((current) =>
      current && current.kind === "notice" ? null : current,
    );
  }, []);

  /**
   * Returns the form to a pristine state with fresh initial rows. Next's App
   * Router keeps previously visited routes mounted (hidden), so without this
   * the saved rows and the in-flight "Saving…" state would reappear when the
   * user navigates back to `/transactions/bulk`.
   */
  const resetFormState = useCallback(() => {
    const today = localDateValue(0);
    todayRef.current = today;
    setRows(
      createInitialBulkRows(
        detectMobileViewport()
          ? BULK_INITIAL_ROWS_MOBILE
          : BULK_INITIAL_ROWS_DESKTOP,
        today,
        makeRowId,
      ),
    );
    setTouchedByRow({});
    setServerErrorsByRow({});
    setSaveAttempted(false);
    setExpandedIds(new Set());
    autoExpandedRef.current.clear();
    setFocusedRowId(null);
    setSaving(false);
    setBanner(null);
    setEmptyError(false);
    setFocusRequest(null);
    setAnnouncement("");
    setDiscardRequest(null);
    setAllowLeave(false);
    savingRef.current = false;
    completedRef.current = false;
  }, [makeRowId]);

  /* ---------------------------------------------------------------------- */
  /* Categories                                                              */
  /* ---------------------------------------------------------------------- */

  const loadCategories = useCallback(async () => {
    const requestId = ++categoriesRequestRef.current;
    setCategoriesLoading(true);
    setCategoriesError(null);

    try {
      const result = await getCategories();
      if (requestId !== categoriesRequestRef.current) return;
      setCategories(
        result.categories.map(({ id, name, type }) => ({ id, name, type })),
      );
      setCategoriesLoading(false);
      setCategoriesSettled(true);
    } catch (error) {
      if (requestId !== categoriesRequestRef.current) return;
      const friendly = mapCategoryListError(error);
      if (friendly.sessionExpired) {
        // Reset and release dirty guards so this (now hidden) route cannot
        // intercept navigation on the sign-in page or reappear with stale rows.
        resetFormState();
        router.replace("/login?reason=expired");
        return;
      }
      setCategoriesLoading(false);
      setCategoriesError(friendly.message);
      setCategoriesSettled(true);
    }
  }, [router, resetFormState]);

  const retryCategories = useCallback(() => {
    void loadCategories();
  }, [loadCategories]);

  /* ---------------------------------------------------------------------- */
  /* Row operations                                                          */
  /* ---------------------------------------------------------------------- */

  const updateRow = useCallback(
    (rowId: string, patch: Partial<BulkRow>) => {
      setRows((current) =>
        current
          ? current.map((row) =>
              row.id === rowId ? { ...row, ...patch } : row,
            )
          : current,
      );
      setServerErrorsByRow((current) => {
        const existing = current[rowId];
        if (!existing) return current;
        const next = withoutServerErrorsForPatch(existing, patch);
        if (next === existing) return current;
        const copy = { ...current };
        if (next) copy[rowId] = next;
        else delete copy[rowId];
        return copy;
      });
      clearTransientMessages();
    },
    [clearTransientMessages],
  );

  const markTouchedField = useCallback(
    (rowId: string, field: BulkFieldName) => {
      setTouchedByRow((current) => {
        const existing = current[rowId];
        if (existing?.[field]) return current;
        return { ...current, [rowId]: { ...existing, [field]: true } };
      });
    },
    [],
  );

  const addRow = useCallback(() => {
    if (savingRef.current || rows === null || rows.length >= BULK_TRANSACTIONS_MAX) {
      return;
    }
    const previous = rows[rows.length - 1];
    const today = todayRef.current ?? localDateValue(0);
    const nextRow = createBulkRow(makeRowId(), {
      type: previous?.type ?? "EXPENSE",
      transactionDate: previous?.transactionDate || today,
    });
    setRows([...rows, nextRow]);
    // Adding collapses previously expanded valid cards on mobile.
    resetManualExpansion();
    clearTransientMessages();
    requestFocus(nextRow.id, "description");
  }, [rows, makeRowId, clearTransientMessages, requestFocus, resetManualExpansion]);

  const duplicateRow = useCallback(
    (rowId: string) => {
      if (savingRef.current || rows === null || rows.length >= BULK_TRANSACTIONS_MAX) {
        return;
      }
      const index = rows.findIndex((row) => row.id === rowId);
      if (index === -1) return;
      const source = rows[index];
      const copy = createBulkRow(makeRowId(), {
        type: source.type,
        transactionDate: source.transactionDate,
        description: source.description,
        categoryId: source.categoryId,
        amount: source.amount,
      });
      setRows([...rows.slice(0, index + 1), copy, ...rows.slice(index + 1)]);
      // Duplicating collapses previously expanded valid cards on mobile.
      resetManualExpansion();
      clearTransientMessages();
      requestFocus(copy.id, "amount");
    },
    [rows, makeRowId, clearTransientMessages, requestFocus, resetManualExpansion],
  );

  const removeRow = useCallback(
    (rowId: string) => {
      if (savingRef.current || rows === null) return;
      const index = rows.findIndex((row) => row.id === rowId);
      if (index === -1) return;
      const removed = rows[index];

      const forgetRowState = (id: string) => {
        setTouchedByRow((current) => {
          if (!(id in current)) return current;
          const copy = { ...current };
          delete copy[id];
          return copy;
        });
        setServerErrorsByRow((current) => {
          if (!(id in current)) return current;
          const copy = { ...current };
          delete copy[id];
          return copy;
        });
      };

      if (rows.length === 1) {
        // The last remaining row is cleared in place instead of removed.
        const today = todayRef.current ?? localDateValue(0);
        setRows([createBulkRow(removed.id, { type: "EXPENSE", transactionDate: today })]);
        forgetRowState(removed.id);
        setFocusedRowId((current) => (current === removed.id ? null : current));
        clearTransientMessages();
        requestFocus(removed.id, "description");
        return;
      }

      const nextRows = rows.filter((row) => row.id !== rowId);
      setRows(nextRows);
      forgetRowState(rowId);
      setFocusedRowId((current) => (current === rowId ? null : current));
      autoExpandedRef.current.delete(rowId);
      setExpandedIds((current) => {
        if (!current.has(rowId)) return current;
        const next = new Set(current);
        next.delete(rowId);
        return next;
      });
      clearTransientMessages();

      const neighbor = nextRows[Math.min(index, nextRows.length - 1)];
      if (neighbor) requestFocus(neighbor.id, "description");

      notify("Row removed", {
        tone: "info",
        durationMs: BULK_UNDO_DURATION_MS,
        action: {
          label: "Undo",
          onClick: () => {
            setRows((current) => {
              if (current === null) return current;
              if (current.some((row) => row.id === removed.id)) return current;
              const position = Math.min(index, current.length);
              return [
                ...current.slice(0, position),
                removed,
                ...current.slice(position),
              ];
            });
          },
        },
      });
    },
    [rows, clearTransientMessages, requestFocus, notify],
  );

  const handleAmountEnter = useCallback(
    (rowId: string) => {
      if (savingRef.current || rows === null) return;
      const index = rows.findIndex((row) => row.id === rowId);
      if (index === -1) return;
      const nextRow = rows[index + 1];
      if (nextRow) {
        requestFocus(nextRow.id, "description");
        return;
      }
      // Last row: add a new row below (copying Type/Date) while under the cap.
      addRow();
    },
    [rows, requestFocus, addRow],
  );

  const toggleRowExpanded = useCallback((rowId: string) => {
    autoExpandedRef.current.delete(rowId);
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(rowId)) next.delete(rowId);
      else next.add(rowId);
      return next;
    });
  }, []);

  const handleFocusWithinChange = useCallback(
    (rowId: string, focused: boolean) => {
      setFocusedRowId((current) => {
        if (focused) return rowId;
        return current === rowId ? null : current;
      });
      if (!focused && autoExpandedRef.current.delete(rowId)) {
        // Collapse a row that was only expanded to receive a focus request.
        setExpandedIds((current) => {
          if (!current.has(rowId)) return current;
          const next = new Set(current);
          next.delete(rowId);
          return next;
        });
      }
    },
    [],
  );

  /* ---------------------------------------------------------------------- */
  /* Saving                                                                  */
  /* ---------------------------------------------------------------------- */

  const handleSave = useCallback(async () => {
    if (savingRef.current || completedRef.current || rows === null) return;

    const currentRows = rows;
    const submission = buildBulkSubmission(currentRows);

    if (submission.payload.length === 0) {
      // All rows empty: the button looks unavailable but explains the fix.
      setEmptyError(true);
      setBanner(null);
      setSaveAttempted(false);
      announce("Add at least one transaction.");
      return;
    }

    // Re-check every non-empty row with the shared client rules before sending.
    const freshStates: Record<string, BulkRowState> = {};
    for (const row of currentRows) {
      freshStates[row.id] = computeBulkRowState({
        row,
        context: validation,
        touched: touchedByRow[row.id],
        showAllClientErrors: true,
        serverErrors: {},
      });
    }
    const invalidRows = currentRows.filter((row) => {
      const state = freshStates[row.id];
      return state !== undefined && !state.empty && state.hasErrors;
    });

    setEmptyError(false);
    setBanner(null);

    if (invalidRows.length > 0) {
      setSaveAttempted(true);
      setServerErrorsByRow({});
      const count = invalidRows.length;
      announce(`${count} ${count === 1 ? "row needs" : "rows need"} attention`);
      for (const row of invalidRows) {
        const first = freshStates[row.id]?.firstError;
        if (first) {
          requestFocus(row.id, first.field);
          break;
        }
      }
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setSaveAttempted(true);
    setServerErrorsByRow({});

    try {
      const result = await createTransactionsBulk(submission.payload);
      const count = result.count;
      // This route stays mounted (hidden) after navigating away; reset it now
      // so coming back never shows the saved rows stuck in "Saving…".
      resetFormState();
      requestTransactionsHeadingFocus();
      notify(
        `${count} ${count === 1 ? "transaction" : "transactions"} added`,
        { tone: "success" },
      );
      // Navigation remounts TransactionsView, which refetches on mount.
      router.replace("/transactions");
    } catch (error) {
      if (completedRef.current) return;
      const mapping = mapBulkCreateTransactionsError(error);

      if (mapping.kind === "session-expired") {
        // Unsaved rows cannot survive the redirect; reset and release the
        // guards so the hidden route does not intercept sign-in navigation.
        resetFormState();
        router.replace("/login?reason=expired");
        return;
      }

      if (mapping.kind === "validation") {
        const mapped = mapBulkServerErrors(
          mapping.errors,
          submission.submittedIndexToRowId,
        );
        if (mapped.rowIds.length === 0) {
          setBanner({ kind: "retry", message: BULK_GENERIC_SAVE_MESSAGE });
          return;
        }
        setServerErrorsByRow(mapped.byRowId);
        const count = mapped.rowIds.length;
        announce(`${count} ${count === 1 ? "row needs" : "rows need"} attention`);
        const first = findFirstBulkError(mapped.rowIds, mapped.byRowId);
        if (first) requestFocus(first.rowId, first.field);
        return;
      }

      if (mapping.kind === "unconfirmed") {
        setBanner({ kind: "unconfirmed", message: mapping.message });
      } else if (mapping.kind === "retry") {
        setBanner({ kind: "retry", message: mapping.message });
      } else {
        setBanner({ kind: "notice", message: mapping.message });
      }
    } finally {
      // On success resetFormState already cleared the saving state; on errors
      // (and the 401 redirect) re-enable the form here.
      if (!completedRef.current) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  }, [
    rows,
    validation,
    touchedByRow,
    announce,
    notify,
    requestFocus,
    router,
    resetFormState,
  ]);

  const retrySave = useCallback(() => {
    void handleSave();
  }, [handleSave]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void handleSave();
  }

  function handleFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter") return;
    if (event.metaKey || event.ctrlKey) {
      if (event.altKey) return;
      event.preventDefault();
      void handleSave();
      return;
    }
    if (event.nativeEvent.isComposing) return;
    // Inputs never submit accidentally (the Amount field handles its own
    // Enter first and calls preventDefault before this bubbles here).
    if (event.target instanceof HTMLInputElement) {
      event.preventDefault();
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Leaving with unsaved rows                                               */
  /* ---------------------------------------------------------------------- */

  const handleCancelClick = useCallback(() => {
    if (savingRef.current) return;
    if (dirty) {
      const active = document.activeElement;
      setDiscardRequest({
        href: "/transactions",
        opener: active instanceof HTMLElement ? active : null,
      });
      return;
    }
    router.push("/transactions");
  }, [dirty, router]);

  const cancelDiscard = useCallback(() => {
    const opener = discardRequest?.opener ?? null;
    setDiscardRequest(null);
    window.requestAnimationFrame(() => {
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    });
  }, [discardRequest]);

  const confirmDiscard = useCallback(() => {
    const target = discardRequest?.href ?? "/transactions";
    // Discarded rows should not linger in the hidden route if the user comes
    // back to the bulk page later.
    resetFormState();
    router.push(target);
  }, [discardRequest, router, resetFormState]);

  /* ---------------------------------------------------------------------- */
  /* Effects                                                                 */
  /* ---------------------------------------------------------------------- */

  // Cache today's local date for row add/clear operations.
  useEffect(() => {
    todayRef.current = localDateValue(0);
  }, []);

  // Load categories once on mount (deferred a tick so the loading state is
  // not set synchronously inside the effect body).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCategories();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      categoriesRequestRef.current += 1;
    };
  }, [loadCategories]);

  // Move focus/scroll to the requested row field once the DOM has updated
  // (for example after a mobile card expands to reveal an error).
  useEffect(() => {
    if (!focusRequest) return;
    const root = formRef.current;
    if (!root) return;
    const rowElement = root.querySelector<HTMLElement>(
      `[data-bulk-row-id="${focusRequest.rowId}"]`,
    );
    if (!rowElement) return;

    let scope: HTMLElement = rowElement;
    if (focusRequest.field !== "row") {
      const fieldElement = rowElement.querySelector<HTMLElement>(
        `[data-bulk-field="${focusRequest.field}"]`,
      );
      if (fieldElement) scope = fieldElement;
    }

    const target =
      scope.querySelector<HTMLElement>(
        'button[role="radio"][tabindex="0"]:not([disabled])',
      ) ??
      scope.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), button[role="radio"]:not([disabled])',
      ) ??
      rowElement.querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), button[role="radio"]:not([disabled])',
      );
    if (!target) return;

    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.focus({ preventScroll: true });
    target.scrollIntoView({
      block: "center",
      inline: "nearest",
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [focusRequest]);

  // Warn on tab close / reload while there are unsaved non-empty rows.
  useEffect(() => {
    if (!dirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  // Intercept internal anchor clicks (sidebar, back link, brand) while dirty.
  // App Router has no navigation-blocking API, so this capture listener covers
  // anchors; browser Back/Forward remains a documented limitation.
  useEffect(() => {
    if (!dirty) return;

    function handleAnchorClick(event: MouseEvent) {
      if (event.defaultPrevented) return;
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      setDiscardRequest({
        href: `${url.pathname}${url.search}${url.hash}`,
        opener: anchor,
      });
    }

    document.addEventListener("click", handleAnchorClick, true);
    return () => document.removeEventListener("click", handleAnchorClick, true);
  }, [dirty]);

  // Keep the focused field visible when the mobile on-screen keyboard resizes
  // the visual viewport.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    function ensureFocusedFieldVisible() {
      if (!window.matchMedia(BULK_MOBILE_QUERY).matches) return;
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !formRef.current?.contains(active)) {
        return;
      }
      if (!active.matches('input, select, textarea, [role="radio"]')) return;
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      active.scrollIntoView({
        block: "center",
        inline: "nearest",
        behavior: reduceMotion ? "auto" : "smooth",
      });
    }

    viewport.addEventListener("resize", ensureFocusedFieldVisible);
    return () =>
      viewport.removeEventListener("resize", ensureFocusedFieldVisible);
  }, []);

  /* ---------------------------------------------------------------------- */
  /* Render                                                                  */
  /* ---------------------------------------------------------------------- */

  const showTotals = status.readyCount > 0;
  const saveButtonDisabledStyle = nonEmptyCount === 0;
  const saveLabel = saving
    ? "Saving…"
    : nonEmptyCount === 0
      ? "Save transactions"
      : `Save ${nonEmptyCount} ${nonEmptyCount === 1 ? "transaction" : "transactions"}`;

  return (
    <>
      <form
        ref={formRef}
        noValidate
        onSubmit={handleSubmit}
        onKeyDown={handleFormKeyDown}
        aria-busy={saving || undefined}
        className="space-y-6 pb-24 md:pb-16"
      >
        <header className="space-y-3">
          <Link
            href="/transactions"
            className="focus-ring -ml-1 inline-flex h-11 items-center gap-1.5 rounded-control px-1 text-sm font-medium text-ink-secondary transition-colors duration-150 hover:text-ink sm:h-10"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Transactions
          </Link>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px] sm:leading-8">
              Add multiple transactions
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Enter up to {BULK_TRANSACTIONS_MAX} income and expenses, then save
              them together. Empty rows are ignored.
            </p>
          </div>
        </header>

        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {announcement}
        </p>

        {categoriesError !== null ? (
          <div className={cn(cardClassName, "px-4 py-4 sm:px-6")}>
            <SectionError
              title="Couldn't load categories"
              message={categoriesError}
              onRetry={retryCategories}
            />
          </div>
        ) : null}

        {showSkeleton ? (
          <BulkRowsSkeleton isMobile={isMobile} />
        ) : (
          <>
            <div
              className={cn(
                isMobile
                  ? "space-y-3"
                  : cn(cardClassName, "divide-y divide-line"),
              )}
            >
              {rowList.map((row, index) => {
                const state = rowStates[row.id];
                if (!state) return null;
                // Only valid, unfocused, non-empty cards may collapse; empty,
                // incomplete/error and focused cards always stay expanded.
                const forcedOpen =
                  state.empty || !state.ready || focusedRowId === row.id;
                const expanded =
                  !isMobile || forcedOpen || expandedIds.has(row.id);
                return (
                  <BulkTransactionRow
                    key={row.id}
                    row={row}
                    index={index}
                    state={state}
                    categories={categories}
                    categoriesLoading={categoriesLoading}
                    disabled={saving}
                    isMobile={isMobile}
                    expanded={expanded}
                    canDuplicate={rowList.length < BULK_TRANSACTIONS_MAX}
                    onUpdate={(patch) => updateRow(row.id, patch)}
                    onBlurField={(field) => markTouchedField(row.id, field)}
                    onToggleExpanded={() => toggleRowExpanded(row.id)}
                    onDuplicate={() => duplicateRow(row.id)}
                    onRemove={() => removeRow(row.id)}
                    onAmountEnter={() => handleAmountEnter(row.id)}
                    onFocusWithinChange={(focused) =>
                      handleFocusWithinChange(row.id, focused)
                    }
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={addRow}
                disabled={saving || rowList.length >= BULK_TRANSACTIONS_MAX}
                className="focus-ring inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 sm:h-10"
              >
                <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
                Add row
              </button>
              {rowList.length >= BULK_TRANSACTIONS_MAX ? (
                <p className="text-[13px] text-ink-secondary">
                  Maximum of {BULK_TRANSACTIONS_MAX} rows reached.
                </p>
              ) : null}
            </div>
          </>
        )}

        {/* Fixed action bar (inside the form so Save submits and Ctrl/Cmd+Enter works) */}
        <div className="fixed inset-x-0 bottom-0 z-30 bg-surface md:left-[var(--content-offset)]">
          <div className="border-t border-line">
            {emptyError || banner ? (
              <div className="border-b border-line">
                <div className="mx-auto w-full max-w-6xl px-4 py-3 sm:px-6 lg:px-8">
                  {emptyError ? (
                    <p
                      role="alert"
                      className="flex items-start gap-2 text-[13px] font-medium leading-snug text-expense"
                    >
                      <CircleAlert
                        className="mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Add at least one transaction.</span>
                    </p>
                  ) : banner ? (
                    <div
                      role="alert"
                      className="flex flex-col gap-2.5 rounded-control border border-expense-strong/25 bg-expense-soft px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        <CircleAlert
                          className="mt-0.5 size-4 shrink-0 text-expense-strong"
                          aria-hidden="true"
                        />
                        <p className="text-[13px] font-medium leading-snug text-expense-strong">
                          {banner.message}
                        </p>
                      </div>
                      {banner.kind === "unconfirmed" ? (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <a
                            href="/transactions"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={bannerActionClassName}
                          >
                            Open Transactions
                          </a>
                          <button
                            type="button"
                            onClick={retrySave}
                            disabled={saving}
                            className={bannerActionClassName}
                          >
                            Try again
                          </button>
                        </div>
                      ) : banner.kind === "retry" ? (
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={retrySave}
                            disabled={saving}
                            className={bannerActionClassName}
                          >
                            Retry
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:justify-between md:gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ink">{status.label}</p>
                  {showTotals ? (
                    <p className="mt-0.5 hidden text-xs text-ink-secondary tabular-nums md:block">
                      {totalsText}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-5 gap-2 md:flex md:shrink-0 md:items-center">
                  <button
                    type="button"
                    onClick={handleCancelClick}
                    disabled={saving}
                    className="focus-ring col-span-2 inline-flex h-11 items-center justify-center rounded-control border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50 md:h-10 md:px-4"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    aria-disabled={saveButtonDisabledStyle || undefined}
                    className={cn(
                      "focus-ring col-span-3 inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control px-4 text-sm font-medium transition-colors duration-150 md:h-10 md:min-w-[168px]",
                      saveButtonDisabledStyle
                        ? "cursor-not-allowed bg-line text-ink-secondary"
                        : "bg-brand-strong text-on-brand hover:bg-brand-strong-hover",
                      saving && "cursor-not-allowed opacity-80",
                    )}
                  >
                    {saving ? <Spinner className="size-4" /> : null}
                    {saveLabel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </form>

      {discardRequest ? (
        <ConfirmDialog
          title="Discard these transactions?"
          description={`You have ${nonEmptyCount} unsaved transaction${
            nonEmptyCount === 1 ? "" : "s"
          }.`}
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          tone="danger"
          pending={saving}
          onCancel={cancelDiscard}
          onConfirm={confirmDiscard}
        />
      ) : null}
    </>
  );
}

function BulkRowsSkeleton({ isMobile }: { isMobile: boolean }) {
  const rows = Array.from({ length: 3 }, (_, index) => index);
  return (
    <>
      <span role="status" className="sr-only">
        Loading categories and rows…
      </span>
      <div
        aria-hidden="true"
        className={cn(
          isMobile ? "space-y-3" : cn(cardClassName, "divide-y divide-line"),
        )}
      >
        {rows.map((index) =>
          isMobile ? (
            <div
              key={index}
              className="rounded-card border border-line bg-surface p-3 shadow-card"
            >
              <div className="flex min-h-14 items-center gap-2.5">
                <Skeleton className="size-8 shrink-0 rounded-full" />
                <Skeleton className="h-4 w-32 max-w-[40%]" />
                <Skeleton className="ml-auto h-4 w-16 shrink-0" />
              </div>
            </div>
          ) : (
            <div key={index} className="px-4 py-3.5">
              <div className="flex items-end gap-2">
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-10" />
                  <Skeleton className="h-10 w-32" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-8" />
                  <Skeleton className="h-10 w-32" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-10 w-full" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-14" />
                  <Skeleton className="h-10 w-28" />
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-14" />
                  <Skeleton className="h-10 w-24" />
                </div>
              </div>
            </div>
          ),
        )}
      </div>
    </>
  );
}
