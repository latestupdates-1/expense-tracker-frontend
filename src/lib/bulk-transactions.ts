import type {
  CreateTransactionInput,
  TransactionCategory,
  TransactionType,
} from "@/lib/api/types";
import { parseDecimalToMinorUnits } from "@/lib/currency";
import {
  buildTransactionInput,
  validateTransactionForm,
  type TransactionFormErrors,
  type TransactionFormFieldName,
  type ValidationContext,
} from "@/lib/transaction-form";

/**
 * Pure model for the bulk transaction entry page (`/transactions/bulk`).
 *
 * Rows are kept as strings in memory and validated with the same shared rules
 * as the single Add Transaction dialog. Empty rows (blank description, blank
 * amount, no category) are ignored for validation, status and submission.
 */

export const BULK_INITIAL_ROWS_DESKTOP = 3;
export const BULK_INITIAL_ROWS_MOBILE = 2;
export const BULK_MOBILE_QUERY = "(max-width: 767px)";
export const BULK_DESKTOP_QUERY = "(min-width: 1024px)";
export const BULK_UNDO_DURATION_MS = 5000;

export interface BulkRow {
  /** Client-only stable identity; never sent to the API. */
  id: string;
  type: TransactionType;
  transactionDate: string;
  description: string;
  categoryId: string;
  amount: string;
}

export type BulkFieldName =
  | "type"
  | "transactionDate"
  | "description"
  | "categoryId"
  | "amount";

/** `row` carries row-level server errors (for example a non-object row). */
export type BulkErrorKey = BulkFieldName | "row";

export type BulkRowErrors = Partial<Record<BulkErrorKey, string>>;
export type BulkTouchedMap = Partial<Record<BulkFieldName, boolean>>;

/** Field order used for display/focus of row errors. */
export const BULK_FIELD_ORDER: ReadonlyArray<BulkFieldName> = [
  "type",
  "transactionDate",
  "description",
  "categoryId",
  "amount",
];

const ERROR_KEY_ORDER: ReadonlyArray<BulkErrorKey> = [
  ...BULK_FIELD_ORDER,
  "row",
];

const SERVER_FIELD_KEYS: ReadonlySet<string> = new Set<string>(BULK_FIELD_ORDER);

const CLIENT_FIELDS: ReadonlyArray<TransactionFormFieldName> = [
  "transactionDate",
  "description",
  "amount",
];

export interface BulkRowDefaults {
  type?: TransactionType;
  transactionDate: string;
  description?: string;
  categoryId?: string;
  amount?: string;
}

export function createBulkRow(id: string, defaults: BulkRowDefaults): BulkRow {
  return {
    id,
    type: defaults.type ?? "EXPENSE",
    transactionDate: defaults.transactionDate,
    description: defaults.description ?? "",
    categoryId: defaults.categoryId ?? "",
    amount: defaults.amount ?? "",
  };
}

export function createInitialBulkRows(
  count: number,
  today: string,
  makeId: () => string,
): BulkRow[] {
  return Array.from({ length: count }, () =>
    createBulkRow(makeId(), { type: "EXPENSE", transactionDate: today }),
  );
}

/** Empty = blank description (trimmed) + blank amount + no category. */
export function isBulkRowEmpty(
  row: Pick<BulkRow, "description" | "amount" | "categoryId">,
): boolean {
  return (
    row.description.trim() === "" &&
    row.amount.trim() === "" &&
    row.categoryId === ""
  );
}

/** Applies a type change, keeping the category only if it matches the new type. */
export function rowWithType(
  row: BulkRow,
  type: TransactionType,
  categories: ReadonlyArray<Pick<TransactionCategory, "id" | "type">>,
): BulkRow {
  if (row.type === type) return row;
  const categoryStillValid =
    row.categoryId !== "" &&
    categories.some(
      (category) => category.id === row.categoryId && category.type === type,
    );
  return {
    ...row,
    type,
    categoryId: categoryStillValid ? row.categoryId : "",
  };
}

export interface BulkRowStateInput {
  row: BulkRow;
  context: ValidationContext;
  touched?: BulkTouchedMap;
  /** True once a save has been attempted: every non-empty row shows errors. */
  showAllClientErrors?: boolean;
  serverErrors?: BulkRowErrors;
}

export interface BulkRowState {
  empty: boolean;
  /** All client validation errors, regardless of whether they are visible. */
  clientErrors: TransactionFormErrors;
  /** Errors currently displayed for this row (client messages win over server). */
  errors: BulkRowErrors;
  hasErrors: boolean;
  /** First displayed error in field order, or null when the row is clean. */
  firstError: { field: BulkErrorKey; message: string } | null;
  /** Non-empty and free of client and server errors. */
  ready: boolean;
}

export function computeBulkRowState({
  row,
  context,
  touched = {},
  showAllClientErrors = false,
  serverErrors = {},
}: BulkRowStateInput): BulkRowState {
  const empty = isBulkRowEmpty(row);
  const clientErrors = validateTransactionForm(row, context);

  const errors: BulkRowErrors = { ...serverErrors };
  if (!empty) {
    // Client messages win where both client and server report the same field.
    for (const field of CLIENT_FIELDS) {
      const message = clientErrors[field];
      if (message && (showAllClientErrors || touched[field])) {
        errors[field] = message;
      }
    }
  }

  let firstError: BulkRowState["firstError"] = null;
  for (const key of ERROR_KEY_ORDER) {
    const message = errors[key];
    if (message) {
      firstError = { field: key, message };
      break;
    }
  }

  return {
    empty,
    clientErrors,
    errors,
    hasErrors: firstError !== null,
    firstError,
    ready:
      !empty &&
      Object.keys(clientErrors).length === 0 &&
      Object.keys(serverErrors).length === 0,
  };
}

/** Clears server errors for fields touched by `patch` (client edits win). */
export function withoutServerErrorsForPatch(
  current: BulkRowErrors | undefined,
  patch: Partial<BulkRow>,
): BulkRowErrors | undefined {
  if (!current) return current;
  const next: BulkRowErrors = { ...current };
  let changed = false;
  for (const key of Object.keys(patch)) {
    if (key === "id") continue;
    const errorKey = key as BulkErrorKey;
    if (next[errorKey]) {
      delete next[errorKey];
      changed = true;
    }
  }
  // Any edit invalidates a row-level error as well.
  if (next.row) {
    delete next.row;
    changed = true;
  }
  if (!changed) return current;
  return Object.keys(next).length > 0 ? next : undefined;
}

export interface BulkSubmission {
  /** Non-empty rows only, in row order. */
  payload: CreateTransactionInput[];
  /** `submittedIndexToRowId[i]` is the row id sent at payload index `i`. */
  submittedIndexToRowId: string[];
}

/**
 * Builds the bulk request payload and the submitted-index → row-id mapping used
 * to route per-row server errors back to the rows the user still sees.
 */
export function buildBulkSubmission(rows: ReadonlyArray<BulkRow>): BulkSubmission {
  const payload: CreateTransactionInput[] = [];
  const submittedIndexToRowId: string[] = [];

  for (const row of rows) {
    if (isBulkRowEmpty(row)) continue;
    payload.push(buildTransactionInput(row));
    submittedIndexToRowId.push(row.id);
  }

  return { payload, submittedIndexToRowId };
}

export interface BulkServerErrorEntry {
  /** Zero-based index into the submitted rows array. */
  index: number;
  field: string;
  message: string;
}

export interface MappedBulkServerErrors {
  byRowId: Record<string, BulkRowErrors>;
  /** Distinct affected row ids, in submitted order. */
  rowIds: string[];
}

/** Maps indexed server errors back to row ids and known field keys. */
export function mapBulkServerErrors(
  errors: ReadonlyArray<BulkServerErrorEntry>,
  submittedIndexToRowId: ReadonlyArray<string>,
): MappedBulkServerErrors {
  const byRowId: Record<string, BulkRowErrors> = {};
  const affected = new Set<string>();

  for (const error of errors) {
    if (!Number.isInteger(error.index)) continue;
    // The mapping is by submitted array, not by visible row position.
    const rowId = submittedIndexToRowId[error.index];
    if (rowId === undefined) continue;
    const message = error.message.trim();
    if (!message) continue;

    const key: BulkErrorKey = SERVER_FIELD_KEYS.has(error.field)
      ? (error.field as BulkFieldName)
      : "row";
    const rowErrors = (byRowId[rowId] ??= {});
    // Keep the first server message per field; the backend already orders them.
    if (!rowErrors[key]) rowErrors[key] = message;
    affected.add(rowId);
  }

  return {
    byRowId,
    rowIds: submittedIndexToRowId.filter((rowId) => affected.has(rowId)),
  };
}

/** First error in submitted-row order, then field order. */
export function findFirstBulkError(
  rowIds: ReadonlyArray<string>,
  errorsByRowId: Record<string, BulkRowErrors | undefined>,
): { rowId: string; field: BulkErrorKey } | null {
  for (const rowId of rowIds) {
    const errors = errorsByRowId[rowId];
    if (!errors) continue;
    for (const field of ERROR_KEY_ORDER) {
      if (errors[field]) return { rowId, field };
    }
  }
  return null;
}

export interface BulkTotals {
  incomeMinor: bigint;
  expenseMinor: bigint;
}

/** Sums ready rows in integer minor units (BigInt, never floating point). */
export function computeBulkTotals(
  rows: ReadonlyArray<BulkRow>,
  states: Record<string, BulkRowState | undefined>,
  fractionDigits: number,
): BulkTotals {
  let incomeMinor = 0n;
  let expenseMinor = 0n;

  for (const row of rows) {
    const state = states[row.id];
    if (!state || !state.ready) continue;
    const minor = parseDecimalToMinorUnits(row.amount.trim(), fractionDigits);
    if (minor === null || minor <= 0n) continue;
    if (row.type === "INCOME") incomeMinor += minor;
    else expenseMinor += minor;
  }

  return { incomeMinor, expenseMinor };
}

export interface BulkStatusSummary {
  nonEmptyCount: number;
  readyCount: number;
  attentionCount: number;
  label: string;
}

/**
 * Status shown in the action bar. Ready rows are non-empty and clean; rows
 * needing attention are non-empty with a displayed (touched/save/server) error.
 * Untouched invalid rows count as neither until a save is attempted.
 */
export function summarizeBulkStatus(
  rows: ReadonlyArray<BulkRow>,
  states: Record<string, BulkRowState | undefined>,
): BulkStatusSummary {
  let nonEmptyCount = 0;
  let readyCount = 0;
  let attentionCount = 0;

  for (const row of rows) {
    const state = states[row.id];
    if (!state || state.empty) continue;
    nonEmptyCount += 1;
    if (state.ready) readyCount += 1;
    else if (state.hasErrors) attentionCount += 1;
  }

  let label: string;
  if (nonEmptyCount === 0) {
    label = "Nothing to save yet";
  } else if (attentionCount > 0) {
    label = `${readyCount} ready · ${attentionCount} needs attention`;
  } else if (readyCount > 0) {
    label = `${readyCount} ready`;
  } else {
    label = "0 ready";
  }

  return { nonEmptyCount, readyCount, attentionCount, label };
}
